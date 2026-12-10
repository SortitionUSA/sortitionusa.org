export function mountLayout(root,signal,cleanup){
 const panel=root.querySelector('.case-panel'),header=root.querySelector('[data-dwp-map-header]');
 if(!panel||root.classList.contains('dwp-map-embed'))return;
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
