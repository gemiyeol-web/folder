window.lucide?.createIcons();
(function ui(){
const $=id=>document.getElementById(id);
const rail=$('odRail'),shell=$('odShell'),lens=$('odLens'),fold=$('odFold'),root=document.documentElement;
const nav=[...rail.querySelectorAll('.od-nav')],reduced=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
function move(mark,btn,ms,animate){
 if(!btn||!btn.offsetWidth)return;
 if(mark.offsetLeft===btn.offsetLeft&&mark.offsetTop===btn.offsetTop&&mark.offsetWidth===btn.offsetWidth&&mark.offsetHeight===btn.offsetHeight)return;
 const prev=mark.getBoundingClientRect();
 mark.getAnimations().forEach(a=>a.cancel());
 Object.assign(mark.style,{left:btn.offsetLeft+'px',top:btn.offsetTop+'px',width:btn.offsetWidth+'px',height:btn.offsetHeight+'px'});
 if(!animate||reduced()||!prev.width)return;
 const next=mark.getBoundingClientRect(),dx=prev.x-next.x,dy=prev.y-next.y;
 if(Math.hypot(dx,dy)<1)return;
 mark.animate([{transform:`translate(${dx}px,${dy}px)`},{transform:`translate(${dx*.45}px,${dy*.45}px) scale(${dy ? .96 : 1.18},${dy?1.18:.96})`,offset:.38},{transform:`translate(${-Math.sign(dx)*4}px,${-Math.sign(dy)*4}px)`,offset:.75},{transform:'none'}],{duration:ms,easing:'cubic-bezier(.24,.64,.3,1)'});
 mark.animate([{filter:'brightness(1)'},{filter:'brightness(1.22)'},{filter:'brightness(1)'}],490)
}
function setTrack(id,selected,animate){
 const track=$(id);
 let mark=track.querySelector('.od-marker');
 if(!mark){mark=document.createElement('span');mark.className='od-marker';track.prepend(mark)}
 for(const b of track.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b===selected));
 move(mark,selected,340,animate)
}

function sync(animate=false){
 move(lens,rail.querySelector('[aria-current="page"]'),420,animate);
 setTrack('odTheme',rail.querySelector('[data-theme-pref="'+(root.dataset.zalnetPref||'sync')+'"]'),animate);

 const page=nav.find(b=>b.getAttribute('aria-current')==='page');
 if(page)$('deskTitle').textContent=page.getAttribute('aria-label');
 if($('gridSwitch'))setTrack('gridSwitch',$(state.viewMode==='list'?'btnViewList':'btnViewGrid'),animate);
 if($('modeSwitch'))setTrack('modeSwitch',$(simCalcMode==='forward'?'forward':'reverse'),animate);
}
window.refreshGlass=sync;
const tools=$('docTools'),trigger=$('openFilters');
window.focusDocSearch=()=>{
 if(tools.hasAttribute('popover')&&!tools.matches(':popover-open'))tools.showPopover();
 $('searchInput').focus()
};
trigger.onclick=()=>tools.matches(':popover-open')?tools.hidePopover():window.focusDocSearch();
$('dismissFilters').onclick=()=>tools.hidePopover();
tools.addEventListener('toggle',()=>{trigger.setAttribute('aria-expanded',String(tools.matches(':popover-open')));sync()});
new MutationObserver(()=>sync(true)).observe(root,{attributes:true,attributeFilter:['data-zalnet-pref']});
let timer;
function layout(){
 const cs=getComputedStyle(root);
 document.body.style.setProperty('--top',cs.paddingTop);
 document.body.style.setProperty('--bottom',cs.paddingBottom);
 const mini=shell.classList.contains('folded')||matchMedia('(max-width:900px)').matches;
 shell.classList.toggle('compact',mini);
 const view=$('gridSwitch');
 if(mini && view.parentElement!==tools)tools.append(view);
 if(!mini && view.parentElement!==rail)rail.insertBefore(view,$('btnChangeDirInline'));
 if(mini&&!tools.hasAttribute('popover'))tools.setAttribute('popover','auto');
 if(!mini&&tools.hasAttribute('popover'))tools.removeAttribute('popover');
 fold.setAttribute('aria-expanded',String(!mini));fold.setAttribute('aria-label',mini?'사이드바 펼치기':'사이드바 접기');
 [...nav,...rail.querySelectorAll('#odTools [aria-label]')].forEach(b=>{if(mini)b.title=b.getAttribute('aria-label');else b.removeAttribute('title')});
 sync()
}
fold.onclick=()=>{
 shell.classList.add('moving');shell.classList.toggle('folded');clearTimeout(timer);
 timer=setTimeout(()=>shell.classList.remove('moving'),260);layout()
};
const observer=new ResizeObserver(()=>sync());
[rail,...document.querySelectorAll('.od-track')].forEach(el=>observer.observe(el));
window.addEventListener('resize',layout);
window.addEventListener('load',layout);
// Only the host inset stylesheet can change the launcher offsets.
let insetFrame=0;
new MutationObserver(records=>{
 if(insetFrame||!records.some(r=>r.target.id==='z-v70-child-pad'||r.target.parentElement?.id==='z-v70-child-pad'||[...r.addedNodes,...r.removedNodes].some(el=>el.id==='z-v70-child-pad')))return;
 insetFrame=requestAnimationFrame(()=>{insetFrame=0;layout()})
}).observe(document.head,{childList:true,subtree:true,characterData:true});
layout()
})();