// Set insertion order tracks the most recently selected remaining document.
const pickedPaths = new Set();
let batchAnchor = null;
const batchBar = document.getElementById("docSelection");
const batchDialog = document.getElementById("docDeleteDialog");
function showPicked() {
  batchBar.hidden = !pickedPaths.size;
  document.getElementById("docPickedCount").textContent = pickedPaths.size + "개 선택";
  for (const el of document.querySelectorAll("#filesRenderHost .file-item-node")) {
    el.classList.toggle("is-selected", pickedPaths.has(el.dataset.docPath) || state.selectedFile?.path === el.dataset.docPath);
  }
}
function clearPicked() {
  if (pickedPaths.size && state.selectedFile) closeQuickPreview();
  pickedPaths.clear();
  batchAnchor = null;
  showPicked();
}
function pickDocument(file) {
  if (state.isDeleting) return;
  if (!pickedPaths.size && state.selectedFile) pickedPaths.add(state.selectedFile.path);
  if (pickedPaths.has(file.path)) pickedPaths.delete(file.path);
  else pickedPaths.add(file.path);
  batchAnchor = pickedPaths.has(file.path) ? file.path : Array.from(pickedPaths).pop();
  const latest = batchAnchor === file.path ? file :
    state.currentFilteredList.find(item => item.path === batchAnchor);
  if (!latest) closeQuickPreview();
  else if (state.selectedFile?.path !== latest.path) openQuickPreview(latest, true);
  showPicked();
}
document.getElementById("docClear").onclick = clearPicked;
document.getElementById("docDelete").onclick = requestBatchDelete;
function requestBatchDelete() {
  if (!pickedPaths.size || batchDialog.open || state.isDeleting) return;
  const seen = new Set();
  const files = getFilteredFiles().filter(f => {
    if (!pickedPaths.has(f.path) || state.pinned.has(f.path) || seen.has(f.path)) return false;
    seen.add(f.path);
    return true;
  });
  const excluded = pickedPaths.size - files.length;
  if (!files.length) return showToast("삭제할 수 있는 문서가 없습니다. 고정 문서는 보호됩니다.", "warn");
  const verb = files.every(f=>f.isDemo) ? "샘플 목록에서 제거" : hubBridge.isTauri ? "휴지통으로 이동" : "영구 삭제";
  const submit = document.getElementById("docConfirm");
  document.getElementById("docDeleteNote").textContent =
    (excluded ? "고정 또는 숨겨진 문서 "+excluded+"개 제외. " : "") +
    (verb==="영구 삭제" ? "브라우저에서는 휴지통을 거치지 않아 복구할 수 없습니다." : "아래 문서를 "+verb+"합니다.");
  submit.textContent = files.length+"개 "+verb;
  const list = document.getElementById("docTargets");
  list.replaceChildren(...files.map(f=>{
    const li=document.createElement("li");
    li.textContent=f.path;
    return li;
  }));
  submit.onclick = async () => {
    if (state.isDeleting || !batchDialog.open) return;
    state.isDeleting = true;
    submit.disabled = true;
    const removed = new Set(), failed = [];
    try {
      if (state.selectedFile) closeQuickPreview();
      for (const file of files) {
        if (!pickedPaths.has(file.path) || state.pinned.has(file.path) || !state.allFiles.includes(file)) continue;
        try {
          await removeDocument(file);
          removed.add(file.path);
          delete state.tagsMap[file.path];
        } catch (error) {
          failed.push(file.name+" · "+getErrorMessage(error));
        }
      }
      state.allFiles = state.allFiles.filter(f=>!removed.has(f.path));
      if (removed.size) saveState();
      clearPicked();
      updateCounts();
      renderQuickTagBar();
      renderFiles();
      showToast(removed.size+"개 "+verb+" 완료"+(failed.length ? " · 실패 "+failed.length+"개" : ""), failed.length?"warn":"success");
      if (failed.length) {
        document.getElementById("docDeleteNote").textContent="다음 파일은 삭제하지 못했습니다.";
        list.replaceChildren(...failed.map(msg=>{const li=document.createElement("li");li.textContent=msg;return li}));
        submit.hidden=true;
        document.getElementById("docCancel").textContent="닫기";
      } else batchDialog.close();
    } finally {
      state.isDeleting=false;
      submit.disabled=false;
    }
  };
  submit.hidden=false;
  document.getElementById("docCancel").textContent="취소";
  batchDialog.showModal();
  list.scrollTop=0;
};
batchDialog.oncancel=e=>{if(state.isDeleting)e.preventDefault()};
document.getElementById("docCancel").onclick=()=>{if(!state.isDeleting)batchDialog.close()};
