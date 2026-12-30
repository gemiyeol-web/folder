// Only group names. A matching name or size never authorizes removal.
function duplicateKey(name) {
  const dot=name.lastIndexOf('.');
  if(dot<=0)return name.toLowerCase();
  let base=name.slice(0,dot).trim().toLowerCase();
  const ext=name.slice(dot).toLowerCase();
  let prev;
  do {
    prev=base;
    base=base.replace(/^(?:copy of|복사본\s*[-_])\s*/i,'')
      .replace(/(?:\s*\(\d+\)|[\s_-]+(?:복사본|copy)(?:\s*\d+)?)$/i,'').trim();
  } while(base && base!==prev);
  return (base||name.slice(0,dot).toLowerCase())+ext;
}
function docPathKey(file) {
  return hubBridge.isTauri ? file.path.replaceAll('/','\\').toLowerCase() : file.path;
}
function duplicateGroups() {
  const groups=new Map();
  for(const file of getVisibleBaseFiles()){
    const key=duplicateKey(file.name);
    if(!groups.has(key))groups.set(key,new Map());
    const group=groups.get(key);
    if(!group.has(docPathKey(file))||state.pinned.has(file.path))group.set(docPathKey(file),file);
  }
  return groups;
}
const reviewDialog=document.getElementById('docReview');
const reviewList=document.getElementById('docCandidates');
const reviewText=document.getElementById('docReviewText');
const reviewSubmit=document.getElementById('docReviewSubmit');
const reviewBack=document.getElementById('docReviewBack');
let reviewId=0;
function closeReview(){
  if(!state.isDeleting){reviewId++;reviewDialog.close()}
}
reviewDialog.oncancel=e=>{e.preventDefault();closeReview()};
document.getElementById('docReviewClose').onclick=closeReview;

async function identicalDocuments(a,b) {
  if(a.isDemo || b.isDemo || !a.size || a.size!==b.size || docPathKey(a)===docPathKey(b))return false;
  if(hubBridge.isTauri){
    const answer=await hubBridge.compareDocuments(a.path,b.path);
    if(typeof answer==='boolean')return answer;
    if(a.size>40*1024*1024)throw Error('런처 0.1.34 이상 필요');
    const x=await hubBridge.readFileBase64(a.path);
    const y=await hubBridge.readFileBase64(b.path);
    if(typeof x!=='string'||typeof y!=='string'||!x||!y)throw Error('읽기 실패');
    return x===y;
  }
  if(!a.handle||!b.handle)throw Error('읽기 실패');
  if(await a.handle.isSameEntry(b.handle))return false;
  const [x,y]=await Promise.all([a.handle.getFile(),b.handle.getFile()]);
  if(x.size!==y.size||x.size!==a.size)return false;
  const block=1024*1024;
  for(let i=0;i<x.size;i+=block){
    const p=new Uint8Array(await x.slice(i,i+block).arrayBuffer());
    const q=new Uint8Array(await y.slice(i,i+block).arrayBuffer());
    if(p.length!==q.length || !p.every((v,j)=>v===q[j]))return false;
  }
  return true;
}

async function reviewDuplicates(seed){
  if(state.isDeleting||reviewDialog.open)return;
  const id=++reviewId;
  const files=Array.from(duplicateGroups().get(duplicateKey(seed.name))?.values()||[]);
  const equal=new Set(),rows=new Map(),pinned=f=>state.pinned.has(f.path);
  let keep,confirming=false;
  const current=()=>reviewId===id && reviewDialog.open;
  const targets=()=>files.filter(f=>f!==keep && equal.has(f) && !pinned(f));
  const verb=hubBridge.isTauri?'휴지통으로 이동':'영구 삭제';
  const element=(parent,tag,text)=>{
    const el=document.createElement(tag);el.textContent=text;parent.append(el);return el;
  };
  function paint(){
    const n=targets().length;
    for(const [file,row] of rows){
      row.radio.checked=file===keep;
      row.radio.disabled=confirming || !equal.has(file);
      row.label.classList.toggle('kept',file===keep);
      if(equal.has(file))row.status.textContent=file===keep?'남길 파일':pinned(file)?'고정 보호':confirming?'삭제 대상':'내용 동일';
    }
    reviewBack.hidden=!confirming;
    reviewSubmit.disabled=!n;
    reviewSubmit.textContent=confirming?n+'개 '+verb:'중복 정리 검토 ('+n+')';
    reviewText.textContent=confirming?
      (hubBridge.isTauri?'삭제 대상으로 표시된 파일만 휴지통으로 옮깁니다.':'영구 삭제하면 복구할 수 없습니다.')+' 남길 파일은 '+keep.name+'입니다.':
      !equal.size?'내용이 같은 파일을 확인하지 못했습니다.':
      '내용이 같은 파일 '+equal.size+'개 중 남길 파일을 선택하세요. 고정 문서와 내용이 다른 파일은 보호됩니다.';
  }
  reviewBack.hidden=true;
  reviewBack.onclick=()=>{confirming=false;paint()};
  reviewSubmit.disabled=true;
  reviewSubmit.textContent='비교 중';
  reviewText.textContent='연결된 폴더에서 같은 이름과 복사본을 찾았습니다. 선택한 파일과 내용을 비교합니다.';
  reviewList.replaceChildren();
  for(const f of files){
    const label=element(reviewList,'label','');
    const radio=element(label,'input','');
    radio.type='radio';radio.name='keep-file';radio.disabled=true;
    radio.onchange=()=>{keep=f;paint()};
    const info=element(label,'div','');
    element(info,'strong',(pinned(f)?'★ ':'')+f.name);
    element(info,'p',f.path);
    element(info,'small',formatBytes(f.size)+' · '+formatDate(f.mtime)+(f===seed?' · 선택한 파일':''));
    const status=element(label,'b',f===seed?'기준 파일':'비교 중');
    rows.set(f,{label,radio,status});
  }
  reviewDialog.showModal();
  reviewList.scrollTop=0;
  reviewSubmit.onclick=null;
  for(const file of files){
    if(!current())return;
    if(file===seed)continue;
    const row=rows.get(file);
    if(file.size!==seed.size){row.status.textContent='크기 다름';continue}
    if(!file.size||file.isDemo||seed.isDemo){row.status.textContent='비교 제외';continue}
    try{
      if(await identicalDocuments(seed,file)){
        equal.add(seed);equal.add(file);row.status.textContent='내용 동일';
      }else row.status.textContent='내용 다름';
    }catch(e){row.status.textContent=e.message==='런처 0.1.34 이상 필요'?e.message:'확인 불가'}
  }
  if(!current())return;
  keep=[...equal].find(pinned) || [...equal].find(f=>f.name.toLowerCase()===duplicateKey(f.name)) || seed;
  if(!equal.size && rows.has(seed))rows.get(seed).status.textContent='보호';
  paint();
  reviewSubmit.onclick=async()=>{
    if(!current()||state.isDeleting||!targets().length)return;
    if(!confirming){confirming=true;paint();return}
    state.isDeleting=true;
    reviewSubmit.disabled=reviewBack.disabled=true;
    const removed=new Set();
    const todo=targets();
    try{
      let index=0;
      for(const f of todo){
        reviewText.textContent='내용 재확인 중 '+(++index)+' / '+todo.length;
        const valid=()=>state.allFiles.includes(f)&&state.allFiles.includes(keep)&&!pinned(f)&&f!==keep;
        try{
          if(!valid()||!(await identicalDocuments(keep,f))||!valid())continue;
          await removeDocument(f);
          removed.add(docPathKey(f));
          delete state.tagsMap[f.path];
        }catch{ /* Leave unreadable or changed files untouched. */ }
      }
      if(removed.size){
        if(state.selectedFile && removed.has(docPathKey(state.selectedFile)))closeQuickPreview();
        state.allFiles=state.allFiles.filter(f=>!removed.has(docPathKey(f)));
        saveState();updateCounts();renderQuickTagBar();renderFiles();
      }
      const skipped=todo.length-removed.size;
      showToast(removed.size+'개 '+verb+' 완료'+(skipped?' · 변경 또는 확인 실패 '+skipped+'개 제외':''),skipped?'warn':'success');
    }finally{
      state.isDeleting=false;
      reviewBack.disabled=false;
      closeReview();
    }
  };
}
