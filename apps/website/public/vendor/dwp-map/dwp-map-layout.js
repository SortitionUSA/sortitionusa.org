export function mountLayout(root,signal,cleanup){
 const panel=root.querySelector('.case-panel'),header=root.querySelector('[data-dwp-map-header]');
 if(!panel)return;
 // Beside the map, the list is no taller than the map and scrolls within that.
 const shell=root.querySelector('.map-shell');
 if(shell&&typeof ResizeObserver!=='undefined'){
  const matchMap=()=>{if(window.matchMedia('(min-width:701px)').matches)panel.style.maxHeight=Math.round(shell.getBoundingClientRect().height)+'px';else panel.style.removeProperty('max-height')};
  const observer=new ResizeObserver(matchMap);observer.observe(shell);cleanup.push(()=>observer.disconnect());matchMap();
 }
 // Impact's and Other's menus open under their buttons; one that would run past the map or the
 // window moves back inside both. Narrow layouts already center them.
 const menus=[...root.querySelectorAll('#power-menu,#comparison-menu')];
 let menuFrame=0;
 const fitMenus=()=>{
  menuFrame=0;
  for(const menu of menus){
   const popup=menu.querySelector('.map-power-popover');
   if(!popup)continue;
   popup.style.removeProperty('translate');popup.style.removeProperty('max-width');
   if(!menu.open||window.matchMedia('(max-width:850px)').matches)continue;
   const box=root.getBoundingClientRect(),viewport=window.visualViewport,left=viewport?.offsetLeft??0;
   const usableLeft=Math.max(box.left,left)+8;
   const usableRight=Math.min(box.right,left+(viewport?.width??document.documentElement.clientWidth),document.documentElement.clientWidth)-8;
   if(usableRight<=usableLeft)continue;
   popup.style.maxWidth=(usableRight-usableLeft)+'px';
   const at=popup.getBoundingClientRect();
   popup.style.translate=(Math.max(usableLeft,Math.min(at.left,usableRight-at.width))-at.left)+'px 0';
  }
 };
 const scheduleMenus=()=>{if(!menuFrame)menuFrame=requestAnimationFrame(()=>{if(!signal.aborted)fitMenus()})};
 for(const menu of menus)menu.addEventListener('toggle',scheduleMenus,{signal});
 for(const target of [window,window.visualViewport].filter(Boolean))target.addEventListener('resize',scheduleMenus,{passive:true,signal});
 if(root.classList.contains('dwp-map-embed'))return;
 function fitSidebarToViewport(){
  if(!window.matchMedia('(min-width:701px)').matches){panel.style.removeProperty('height');return}
  const viewport=window.visualViewport;
  const height=viewport?viewport.height:window.innerHeight;
  const viewportTop=viewport?viewport.offsetTop:0;
  const top=panel.getBoundingClientRect().top;
  const available=height-Math.max(0,top-viewportTop)-12;
  panel.style.height=Math.floor(Math.min(height*.85,Math.max(120,available)))+'px';
 }
 let frame=0;
 function scheduleSidebarFit(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;if(!signal.aborted)fitSidebarToViewport()})}
 for(const target of [window,window.visualViewport].filter(Boolean)){
  target.addEventListener('resize',scheduleSidebarFit,{passive:true,signal});
  target.addEventListener('scroll',scheduleSidebarFit,{passive:true,signal});
 }
 if(header&&typeof ResizeObserver!=='undefined'){
  const observer=new ResizeObserver(scheduleSidebarFit);observer.observe(header);cleanup.push(()=>observer.disconnect());
 }
 fitSidebarToViewport();
}
