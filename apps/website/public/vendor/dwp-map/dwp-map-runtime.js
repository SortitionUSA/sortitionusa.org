

import {writeMapHash} from './dwp-map-host.mjs';
const historyIndex={"documentedYears":{"sfb-310":[1996,1997,1998],"9dd49f54f3d7":[2016,2017,2018]},"areas":{"sfb-50":"region:USA:Minnesota","sfb-51":"region:USA:Minnesota","sfb-52":"region:USA:Minnesota","sfb-54":"region:USA:Minnesota","sfb-76":"region:USA:Minnesota","sfb-154":"nation:GBR:England","sfb-374":"region:CAN:Ontario","sfb-377":"region:CAN:Ontario","sfb-401":"region:CAN:Ontario","sfb-596":"country:GBR","sfb-599":"country:BGR","sfb-600":"country:DNK","sfb-615":"country:NLD","sfb-618":"country:ROU","sfb-1197":"region:AUT:Vorarlberg","sfb-1228":"region:USA:California","sfb-1654":"region:AUS:Victoria","sfb-1696":"region:AUS:Victoria","sfb-1726":"region:DEU:Baden-W\u00fcrttemberg","new51-5974b16a2889":"region:USA:Colorado","new51-2a3438a7bd6d":"nation:GBR:Wales","new51-8071e26e1b48":"region:DEU:Baden-W\u00fcrttemberg","new51-cb6741eb7209":"nation:GBR:England","new51-ea8d01064b93":"region:FRA:Centre-Val de Loire","md-f2aca1cb3169":"country:FRA","md-d25d23e8fb85":"nation:GBR:England","md-baf1ab820074":"region:USA:Colorado","md-b2f09d6230cd":"region:USA:Washington State","audit75-queensland-plan-review-2014":"region:AUS:Queensland","audit75-wa-biobanking-public-2008":"region:AUS:Western Australia","audit75-vorarlberg-energy-thueringen-2010":"region:AUT:Vorarlberg","audit75-vorarlberg-energy-sulz-2010":"region:AUT:Vorarlberg","audit75-vorarlberg-energy-hittisau-2010":"region:AUT:Vorarlberg","audit75-nhs-citizen-agenda-jury-2015":"nation:GBR:England","dip-valle-alto-school-2014":"country:BOL","uk-rethinking-water-ouseburn-2021":"nation:GBR:England","uk-rethinking-water-chilterns-2021":"nation:GBR:England","uk-rethinking-water-estuary-2022":"nation:GBR:England","uk-ippr-tees-durham-climate-2020":"nation:GBR:England"},"excluded":["proposal-vermont-h920-2026","proposal-colorado-scale-2026","proposal-act-permanent-2026","proposal-bloom-public-assembly-ai","proposal-101-demands-rev21","proposal-uk-in-one-room-nsp-2027","proposal-greater-manchester-citizens-assembly-858","finland-work-based-immigration-assembly-2026","proposal-geneva-thematic-assemblies-2026","pritzwalk-insek-citizens-council-2027","wwviews2015-context-bangladesh","wwviews2015-context-japan","wwviews2015-context-portugal","wwviews2015-context-qu-bec","wwviews2015-context-argentina","wwviews2015-context-ontario","wwviews2015-context-massachusetts","wwviews2015-context-colorado","wwviews2015-context-india","wwviews2015-context-abruzzo","wwviews2015-context-afghanistan","wwviews2015-context-aquitaine","wwviews2015-context-arizona","wwviews2015-context-atsinanana","wwviews2015-context-auvergne","wwviews2015-context-bahamas","wwviews2015-context-barbados","wwviews2015-context-benin","wwviews2015-context-bosnia-and-herzegovina","wwviews2015-context-brazil","wwviews2015-context-burkina-faso","wwviews2015-context-burundi","wwviews2015-context-cameroon","wwviews2015-context-cape-verde","wwviews2015-context-chad","wwviews2015-context-chile","wwviews2015-context-china","wwviews2015-context-comoros","wwviews2015-context-costa-rica","wwviews2015-context-denmark","wwviews2015-context-dominican-republic","wwviews2015-context-dr-congo","wwviews2015-context-ethiopia","wwviews2015-context-fiji","wwviews2015-context-gabon","wwviews2015-context-gambia","wwviews2015-context-georgia","wwviews2015-context-ghana","wwviews2015-context-greece","wwviews2015-context-grenada","wwviews2015-context-guadeloupe","wwviews2015-context-guatemala","wwviews2015-context-guyana","wwviews2015-context-haiti","wwviews2015-context-ile-de-france","wwviews2015-context-indonesia","wwviews2015-context-iran","wwviews2015-context-kenya","wwviews2015-context-malaysia","wwviews2015-context-mauritania","wwviews2015-context-mauritius","wwviews2015-context-morocco","wwviews2015-context-mozambique","wwviews2015-context-myanmar","wwviews2015-context-nepal","wwviews2015-context-niger","wwviews2015-context-nigeria","wwviews2015-context-pakistan","wwviews2015-context-palestinian-territories","wwviews2015-context-peru","wwviews2015-context-philippines","wwviews2015-context-rhone-alpes","wwviews2015-context-romania","wwviews2015-context-russia","wwviews2015-context-rwanda","wwviews2015-context-saint-lucia","wwviews2015-context-senegal","wwviews2015-context-seychelles","wwviews2015-context-south-africa","wwviews2015-context-spain","wwviews2015-context-sri-lanka","wwviews2015-context-togo","wwviews2015-context-toscane","wwviews2015-context-tunisia","wwviews2015-context-turkey","wwviews2015-context-uganda","wwviews2015-context-united-kingdom-scotland","wwviews2015-context-vakinankaratra","wwviews2015-context-vietnam","wwviews2015-context-zambia","wwviews2015-context-zimbabwe","proposal-neuchatel-citizens-conventions-2026","proposal-chenove-residents-council-2026","euskadi-energy-climate-assembly-2027","proposal-pernambuco-capibaribe-climate-assembly-2026"]};

// Optional DWP preview. No synthetic pins, state persistence, or changes to the normal hit targets.
function installHistory({autoIntro,root, stage, map, events, features, rows, pointKeys, remit, eligible, plannedKind, whenMode, redraw, mapsSelection, signal, index, countries, matchQuery, reset, isNarrowed, restoreYearList}){
 const by=(s)=>root.querySelector(s), trigger=by('#map-history-open'), controls=by('#map-history-controls');
 const replay=by('#map-intro-replay'), skip=by('#map-history-skip'), range=by('#map-history-year'), shown=by('#map-history-shown'), only=by('#map-history-only'), through=by('#map-history-through'), close=by('#map-history-close');
 const yearBadge=by('#map-history-year-badge'), throughCaption=by('#map-history-through-caption'), onlyCaption=by('#map-history-only-caption');
 const returnButton=by('#map-history-return'), heading=by('#case-heading');
 const previousYear=by('#map-history-previous'), nextYear=by('#map-history-next');
 function syncYearSteps(){
  previousYear?.setAttribute('aria-disabled',String(+range.value<=+range.min));
  nextYear?.setAttribute('aria-disabled',String(+range.value>=+range.max));
 }
 function stepYear(delta){
  if(mode!=='history')return;
  const before=range.value;
  if(delta<0)range.stepDown();else range.stepUp();
  if(range.value!==before)range.dispatchEvent(new Event('input',{bubbles:true}));
 }
 const motion=matchMedia('(prefers-reduced-motion: reduce)');
 let baseAt=new Map(), introElapsed=-1, replaying=false, replayMarks=null;
 let startupCancelled=false, mode='', raf=0, idle=0, year, first, last, selectedYears, timeline, animSource, layer, animStyles, shownYear;
 const reveal=1500, hold=105, tail=650;
 const listen=(target,type,fn,opts={})=>target.addEventListener(type,fn,{...opts,signal});
 const recordYear=row=>{
  const text=String(row.date_start||row.source_start_date||row.year||'');
  const n=Number(text.match(/^\d{4}(?=\b)/)?.[0]);
  return n>1800?n:null;
 };
 function build(){
  if(timeline)return timeline.length>0;
  const lookup=new Map(features.filter(f=>f.getGeometry()&&!f.get('comparison')&&!f.get('proposedOnly')).map(f=>[f.get('key'),f]));
  selectedYears=new Map();
  const markRows=new Map(), heldYears=[];
  for(const row of rows){
   const planned=plannedKind(row);
   if(planned){
    // A proposal appears by its recorded proposal/listing year, never as a historical flash.
    const y=recordYear(row);
    if(y){
     const end=planned==='scheduled'?Number(String(row.date_end||'').match(/^\d{4}(?=\b)/)?.[0]):null;
     selectedYears.set(row.id,end>y?[y,end]:[y]);
    }
    continue;
   }
   if(!eligible(row)||index.excluded.includes(row.id))continue;
   const y=recordYear(row);if(!y||y>new Date().getFullYear())continue;
   const dates=new Set([y]);
   const end=String(row.date_end||'').match(/^\d{4}(?=\b)/)?.[0];
   if(/^(completed|held)\b/i.test(row.status||'')&&end&&+end>=y&&+end<=new Date().getFullYear())dates.add(+end);
   // NREL Table/notes and Irish assembly records document these years separately.
   for(const confirmed of index.documentedYears[row.id]||[])dates.add(confirmed);
   selectedYears.set(row.id,[...dates].sort((a,b)=>a-b));
   heldYears.push(...dates);
   const contextKey=index.areas[row.id],keys=new Map();
   for(const k of pointKeys.get(row.id)||[])if(lookup.get(k)?.get('kind')==='point')keys.set(k,'point');
   const geo=remit(row);
   if(geo)keys.set(geo,'region');
   else if(row.level!=='national'&&lookup.get(row.map_key)?.get('kind')==='region')keys.set(row.map_key,'region');
   if(contextKey&&lookup.has(contextKey))keys.set(contextKey,'context');
   else if(row.level==='national'&&(!keys.size||row.map_key?.startsWith('country:')||row.map_key==='uk:GBR'||keys.has(row.map_key))){
    for(const c of countries(row))if(lookup.has('country:'+c))keys.set('country:'+c,'country');
   }
   for(const [key,kind] of keys){
    const orig=lookup.get(key);if(!orig)continue;
    const mk=kind+':'+key;
    if(!markRows.has(mk)){
     const f=new ol.Feature({geometry:orig.getGeometry(),kind,key});
     markRows.set(mk,{feature:f,kind,rows:[],first:y});
    }
    const m=markRows.get(mk);m.first=Math.min(m.first,y);m.rows.push(row);
   }
  }
  const years=[...selectedYears.values()].flat();
  if(!years.length){timeline=[];return false;}
  first=Math.min(...years);last=Math.max(...years);
  range.min=first;range.max=last;
  timeline=[...markRows.values()].sort((a,b)=>a.first-b.first);
  const yearCounts=new Map(), indexByYear=new Map();
  for(const m of timeline)yearCounts.set(m.first,(yearCounts.get(m.first)||0)+1);
  const slot=reveal/Math.max(1,Math.max(...heldYears)-first+1);
  for(const m of timeline){
   const offset=indexByYear.get(m.first)||0;
   indexByYear.set(m.first,offset+1);
   m.at=(m.first-first)*slot+.8*slot*offset/yearCounts.get(m.first);
   const key=m.feature.get('key');
   baseAt.set(key,Math.min(baseAt.get(key)??Infinity,m.at));
  }
  const lastAt=timeline.at(-1)?.at||1;
  for(const m of timeline)m.at=m.at*reveal/lastAt;
  for(const [k,t] of baseAt)baseAt.set(k,t*reveal/lastAt);
  animSource=new ol.source.Vector({wrapX:true});animStyles=new Map();
  layer=new ol.layer.Vector({source:animSource,zIndex:11,style:f=>{
   const kind=f.get('kind'),p=f.get('pulse')||0,l=f.get('light')??24,key=kind+':'+p+':'+l;
   if(animStyles.has(key))return animStyles.get(key);
   const bright=p/5, alpha=l/24, st=(color,width)=>new ol.style.Stroke({color,width}), fi=color=>new ol.style.Fill({color});
   const options=kind==='point'?{image:new ol.style.Circle({radius:3+4.2*bright,fill:fi([17,103,77,.92*alpha]),stroke:st([191,255,240,alpha],1+1.3*bright)}),zIndex:3}:
    kind==='country'?{fill:fi([50,164,111,.61*alpha]),stroke:st([27,97,66,.70*alpha],.8),zIndex:0}:
    kind==='context'?{stroke:st([170,117,10,alpha],1.15+bright*1.25),zIndex:2}:
    {fill:fi([247,192,45,.27*alpha]),stroke:st([170,117,10,alpha],1.15+bright*1.25),zIndex:1};
   const s=new ol.style.Style(options);animStyles.set(key,s);return s;
  }});
  layer.set('dwpTimeline',true);map.addLayer(layer);layer.setVisible(false);
  return true;
 }
 function included(row, n=year){
  const ys=selectedYears?.get(row.id);
  return !!ys&&(only.checked?ys.includes(n):ys[0]<=n);
 }
 const listTitle=()=>{
  if(mode!=='history'||!Number.isFinite(year))return null;
  const noun=whenMode()==='proposed'?'Proposals':'Events';
  return only.checked?year+' '+noun:noun+' through '+year;
 };
 function syncHeading(){
  const label=listTitle();
  if(label&&heading.textContent!==label)heading.textContent=label;
 }
 const titleObserver=new MutationObserver(syncHeading);
 titleObserver.observe(heading,{childList:true,characterData:true,subtree:true});
 signal.addEventListener('abort',()=>titleObserver.disconnect());
 function syncReturn(){
  const show=mode==='history'&&isNarrowed();
  returnButton.hidden=!show;
  if(show){
   const label=only.checked?'Back to all '+year+' events':'Back to all events through '+year;
   if(returnButton.textContent!==label)returnButton.textContent=label;
  }
 }
 function fitList(){
  mapsSelection(row=>included(row));
  redraw();
 }
 function syncMarks(current){
  const next=new Set(current);
  for(const f of animSource.getFeatures())if(!next.has(f))animSource.removeFeature(f);
  const add=current.filter(f=>!animSource.hasFeature(f));if(add.length)animSource.addFeatures(add);
 }
 function paint(n){
  if(n===shownYear)return;shownYear=n;
  const marks=timeline.filter(m=>m.kind==='context'&&m.rows.some(row=>included(row,n)&&matchQuery(row))).map(m=>m.feature);
  for(const f of marks){f.set('pulse',0,true);f.set('light',24,true);}
  syncMarks(marks);
  layer.changed();
 }
 function paintIntro(elapsed){
  const current=[];
  for(const m of (replayMarks||timeline)){
   const age=elapsed-m.at;
   if(age<0)break;
   if(age>=hold+tail)continue;
   // Each flash has its own hold and fade, both relative to its reveal.
   const u=Math.min(1,Math.max(0,(age-hold)/tail));
   const light=24-Math.round(24*u*u*(3-2*u));
   if(!light)continue;
   const f=m.feature;
   f.set('pulse',Math.round(5*Math.max(0,1-age/290)),true);
   f.set('light',light,true);current.push(f);
  }
  syncMarks(current);layer.changed();
 }
 function setYear(n){
  year=n;range.value=String(n);shown.value=String(n);shown.textContent=String(n);shownYear=null;
  syncYearSteps();
  yearBadge.textContent=String(n);
  throughCaption.textContent='Through '+n;
  onlyCaption.textContent=n+' only';
  fitList();paint(n);
 }
 function stopIntroFrame(){if(raf)cancelAnimationFrame(raf);raf=0;}
 function endIntro(){
  if(mode!=='intro')return;
  const restoreFocus=document.activeElement===skip;
  stopIntroFrame();mode='';skip.hidden=true;replay.hidden=false;replayMarks=null;
  if(restoreFocus)(replaying?replay:trigger).focus({preventScroll:true});
  replaying=false;
  events.changed();layer.setVisible(false);animSource.clear();shownYear=null;
 }
 function endManual(refocus=false){
  if(mode!=='history')return;mode='';layer.setVisible(false);animSource.clear();shownYear=null;
  root.removeAttribute('data-history-sidebar');syncReturn();yearBadge.hidden=true;controls.hidden=true;trigger.hidden=false;replay.hidden=motion.matches;trigger.setAttribute('aria-expanded','false');redraw();
  if(refocus)trigger.focus({preventScroll:true});
 }
 function startIntro(explicit=false){
  if((startupCancelled&&!explicit)||mode||motion.matches||document.hidden||!build())return;
  replaying=explicit;replayMarks=explicit?timeline.filter(m=>m.rows.some(matchQuery)):null;
  if(explicit&&!replayMarks.length){replayMarks=null;return;}
  const lastFlash=(replayMarks||timeline).at(-1)?.at??reveal;
  mode='intro';let start;shownYear=null;skip.hidden=false;introElapsed=-1;events.changed();layer.setVisible(true);
  function tick(t){
   if(mode!=='intro')return;
   if(start===undefined)start=t;
   const e=(t-start)*(explicit ? 1 / 2.6 : 1);
   if(e>=lastFlash+hold+tail){endIntro();return;}
   const previous=introElapsed;introElapsed=e;
   if(previous<reveal)events.changed();
   paintIntro(e);
   raf=requestAnimationFrame(tick);
  }
  raf=requestAnimationFrame(tick);
  if(explicit){
   const off=stage.getBoundingClientRect();
   if(off.top<0||off.bottom>window.innerHeight)stage.scrollIntoView({block:'start',behavior:'instant'});
   skip.focus({preventScroll:true});
  }
 }
 function restore(state){
  if(!state){endManual();return;}
  if(!build()||!Number.isInteger(state.year)||state.year<first||state.year>last){endManual();return;}
  endIntro();mode='history';trigger.hidden=true;replay.hidden=true;trigger.setAttribute('aria-expanded','true');
  root.setAttribute('data-history-sidebar','');controls.hidden=false;layer.setVisible(true);
  (state.only?only:through).checked=true;
  setYear(state.year);yearBadge.hidden=false;
 }
 function startManual(){
  if(!build())return;endIntro();mode='history';trigger.hidden=true;replay.hidden=true;trigger.setAttribute('aria-expanded','true');
  root.setAttribute('data-history-sidebar','');controls.hidden=false;layer.setVisible(true);through.checked=true;
  setYear(first);yearBadge.hidden=false;range.focus({preventScroll:true});
 }
 trigger.hidden=false;replay.hidden=motion.matches;
 listen(replay,'click',()=>{if(mode==='intro')endIntro();startIntro(true);});
 listen(trigger,'click',startManual);
 listen(skip,'click',()=>endIntro());
 listen(close,'click',()=>endManual(true));
 listen(returnButton,'click',()=>{
  restoreYearList();
  heading.focus({preventScroll:true});
 });
 if(previousYear)listen(previousYear,'click',()=>stepYear(-1));
 if(nextYear)listen(nextYear,'click',()=>stepYear(1));
 listen(range,'input',()=>setYear(+range.value));
 for(const choice of [through,only])listen(choice,'change',()=>{if(choice.checked)setYear(year);});
 listen(reset,'click',()=>endManual(),{capture:true});
 listen(window,'popstate',()=>{endIntro();endManual();});
 listen(window,'hashchange',()=>endIntro());
 listen(document,'visibilitychange',()=>{if(document.hidden)endIntro();});
 listen(motion,'change',()=>{if(motion.matches)endIntro();replay.hidden=motion.matches||mode==='history';});
 const cancelStartup=()=>{startupCancelled=true;if(idle){clearTimeout(idle);idle=0;}endIntro();};
 for(const type of ['pointerdown','keydown','wheel','touchstart'])listen(window,type,e=>{
  if(type==='keydown'&&e.key==='Escape'&&mode==='intro'){e.preventDefault();cancelStartup();return;}
  if(!e.target?.closest?.('#map-history-skip'))cancelStartup();
  if(type==='keydown'&&e.key==='Escape'&&mode==='history'){e.preventDefault();endManual(controls.contains(document.activeElement));}
 },{capture:true,passive:type!=='keydown'});
 // Autoshow on a clean load or reload, never on a shared view or back navigation.
 const plainStart=()=>autoIntro&&window.top===window&&!location.hash&&[...new URLSearchParams(location.search)].every(([k,v])=>k==='from'&&['dwp','book'].includes(v))&&!motion.matches&&
  performance.getEntriesByType('navigation')[0]?.type!=='back_forward';
 if(plainStart()){
  map.once('postrender',()=>{if(!signal.aborted)idle=setTimeout(()=>{idle=0;if(plainStart())startIntro();},100);});
  map.render();
 }
 signal.addEventListener('abort',()=>{clearTimeout(idle);stopIntroFrame();if(layer)map.removeLayer(layer);});
 return {restore,state:()=>mode==='history'?{year,only:only.checked}:null,listTitle,browsing:()=>mode==='history', showsBase:f=>mode!=='intro'||!baseAt.has(f.get('key'))||baseAt.get(f.get('key'))<=introElapsed,matches:row=>mode!=='history'||included(row), refreshContext:()=>{syncHeading();syncReturn();if(mode==='history'){shownYear=null;paint(year);}}};
}

export function mountRuntime(root, options) {
let historyLens,historyOpenTarget,editorialFilter="",editorialTimeSaved=null,editorialTimeSet=null;
const highlights={"sfb-737": {"kind": "landmark", "reason": "Before the assembly made its recommendation, B.C. promised that if citizens proposed a new voting system, the public would get to vote on it. The government couldn’t simply shelve the report.", "source": "https://www.bclaws.gov.bc.ca/civix/document/id/consol14/consol14/00_04047_01", "label": "Referendum Act"}, "9dd49f54f3d7": {"kind": "landmark", "reason": "No seats were reserved for politicians. The government had to respond to the assembly’s recommendations, and its work on abortion helped lead to the 2018 referendum.", "source": "https://citizensassembly.ie/previous-assemblies/2016-2018-citizens-assembly/", "label": "Assembly archive"}, "proposal-global-citizens-assembly-ai": {"kind": "watch", "reason": "The proposal asks who should get a say in the pace of AI development: it would give people chosen by lottery from around the world a standing role.", "source": "https://www.humanity-sets-the-pace.ai/", "label": "Campaign proposal"}, "proposal-101-demands-rev21": {"kind": "watch", "reason": "Rather than campaign for a single assembly, the organizers are trying to build a network of national campaigns calling for citizens’ assemblies.", "source": "https://101demands.org/#map-preview", "label": "Campaign hub map"}};
const highlightNames={landmark:'Landmarks',watch:'Worth watching'};
const highlightFor=id=>options.editorialFilters&&Object.hasOwn(highlights,id)?highlights[id]:null;

const {embed, signal, cleanup, showPhotos, markerOutlines=true, selectedOutline=1}=options;
const pick=id=>root.querySelector('#'+CSS.escape(id));
function scopedListen(target,type,fn,params={}){
 target.addEventListener(type,fn,{...(typeof params==='boolean'?{capture:params}:params),signal});
}
function observe(Type,fn,node,params){
 const observer=new Type(fn);observer.observe(node,params);cleanup.push(()=>observer.disconnect());
}
const requestAnimationFrame=fn=>window.requestAnimationFrame(time=>{if(!signal.aborted)fn(time);});
const setTimeout=(fn,delay)=>window.setTimeout(()=>{if(!signal.aborted)fn();},delay);
const localMapLink=hash=>embed?.shareBase ? Object.assign(new URL(embed.shareBase),{hash}).href : hash;
const releaseContent=options.releaseContent;
const released=key=>structuredClone(releaseContent[key]);
const publishedSitePath=path=>new URL(path,options.publishedSiteBase).href;
if(!options.snapshot?.context||options.snapshot.records.length!==2){
 const heading=pick('case-heading');
 if(heading)heading.textContent='The map data could not load. Try refreshing.';
 delete options.snapshot;
 return;
}
const data=options.snapshot.records.flat(),search=pick('search'),level=pick('level'),stage=pick('map-stage'),list=pick('cases'),heading=pick('case-heading');let active=null,ordinaryListed=0,zoom=1,limit=75,selectedEvent=null;const norm=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();function countryCodesFor(a){return [...new Set([a.country_code,...(a.country_codes||[])].filter(c=>/^[A-Z]{3}$/.test(c)))]}function countryName(code){return ({LIE:'Liechtenstein'})[code]||data.find(a=>a.country_code===code)?.country||code}function proposedRecord(a){return a.counting_status==='proposed_initiative'}function scheduledRecord(a){return a.counting_status==='scheduled_not_convened'}function discoverable(a){return scopeVisible(a)||proposedRecord(a)||scheduledRecord(a)}function scopeVisible(a){return a.sortition_included===true&&a.counting_status!=='non_additive_context'&&!scheduledRecord(a)&&['documented_random_selection','mixed_random_and_nonrandom'].includes(a.sortition_status)}function updateScopeMap(){stage.classList.toggle('programme-view',!!programmeFocus);const keys=new Set(data.filter(a=>programmeFocus?visible(a):discoverable(a)||(relatedVisible()&&relatedRecord(a)&&visible(a))).flatMap(a=>[a.map_key,...(a.map_alias_keys||[])]));root.querySelectorAll('[data-map-key]').forEach(el=>{const k=el.dataset.mapKey,on=programmeFocus&&el.matches('circle.city-marker')?programmeFocus.keys.includes(k):k.startsWith('nation:')||k.startsWith('county:')||k.startsWith('uk:')||keys.has(k)||(k.startsWith('country:')&&data.some(a=>discoverable(a)&&countryCodesFor(a).includes(k.slice(8))));el.classList.toggle('scope-inactive',!on);el.setAttribute('tabindex',on?'0':'-1')})}const eventTime=pick('event-time'),defaultWhen='all';
// December 8 card review: two completed cases and two separate historical cases.
for(const [id,patch] of Object.entries(released("value1"))){const row=data.find(r=>r.id===id);if(!row)throw Error("Missing reviewed case "+id);Object.assign(row,patch);}
data.push(...released("value2"));
data.push(released("value3"));
data.push(...released("value4"));
data.push(...released("value5"));
{const row=data.find(r=>r.id==='new51-a688025e7b2d');if(row?.developments?.[0])Object.assign(row.developments[0],released("value6"));}
for(const [id,patch] of Object.entries(released("value7"))){
 const row=data.find(item=>item.id===id);
 if(row)Object.assign(row,patch);
}
for(const [id,fix] of Object.entries(released("value8"))){
 const row=data.find(item=>item.id===id);
 const i=row?.sources?.indexOf(fix.old)??-1;
 if(i>=0){
  row.sources=row.sources.slice(); row.sources[i]=fix.new;
  row.source_labels=(row.source_labels||[]).slice(); row.source_labels[i]=fix.label;
 }
}
// The Akron TEDx talk is commentary on the existing assembly, not a separate case.
const akronHousingCaseId='new51-bf8f4a10017f';
const akronHousingCase=data.find(row=>row.id===akronHousingCaseId);
const akronResponseOld='https://www.akronohio.gov/news_detail_T17_R527.php';
const akronResponseUrl='https://www.unifyakron.org/blog/govt-response-housing-2026';
const akronResponseLabel='Unify Akron: the city’s November response and next steps';
const responseIndex=akronHousingCase?.sources?.indexOf(akronResponseOld)??-1;
if(responseIndex>=0){
 akronHousingCase.sources=akronHousingCase.sources.slice();
 akronHousingCase.source_labels=(akronHousingCase.source_labels||[]).slice();
 akronHousingCase.sources[responseIndex]=akronResponseUrl;
 akronHousingCase.source_labels[responseIndex]=akronResponseLabel;
}
const akronFilmUrl='https://www.unifyakron.org/#block-yui_3_17_2_1_1796398858273_2923';
if(akronHousingCase?.sources&&!akronHousingCase.sources.includes(akronFilmUrl)){
 akronHousingCase.sources=[akronFilmUrl,...akronHousingCase.sources];
 akronHousingCase.source_labels=['Watch Unify Akron’s civic assembly film (4:49)',...(akronHousingCase.source_labels||[])];
}
const akronTedxUrl='https://www.youtube.com/watch?v=LaeJ-qA8ffc';
if(akronHousingCase?.sources&&!akronHousingCase.sources.includes(akronTedxUrl)){
 akronHousingCase.sources=[...akronHousingCase.sources,akronTedxUrl,'https://www.akroncitycouncil.org/legislationminutes'];
 akronHousingCase.source_labels=[...(akronHousingCase.source_labels||[]),'Watch Harry Nathan Gottlieb’s TEDx talk on the Akron assembly','Akron City Council: November zoning change (Ordinance No. 335-2026)'];
}
// Display the recruitment locality, not a hotel, for the New Haven grouping.
const newHavenJury=data.find(row=>row.id==='sfb-66');
if(newHavenJury&&newHavenJury.map_key==='city:USA:New Haven'&&newHavenJury.place==='Greater New Haven, Connecticut; Park Plaza Hotel, New Haven'){
 const sourcePlace=newHavenJury.place;
 newHavenJury.search_aliases=[...new Set([...(newHavenJury.search_aliases||[]),sourcePlace])];
 newHavenJury.place='Greater New Haven, Connecticut';
 if(typeof newHavenJury.event_summary==='string'){
  newHavenJury.event_summary=newHavenJury.event_summary.replace('at New Haven’s Park Plaza Hotel on','in New Haven on');
 }
}
// Compute the local calendar date once per results refresh, not for every
// record tested by every rendered map feature.
const EU_SCOPE='scope:EU27',EU_TITLE='European Union · EU-wide panels';
const UK_CHIP_LONLAT=[-4.6,53.8],EU_CHIP_LONLAT=[3,52.6];
const euWidePanelIds=new Set(released("value9"));
function isEuWidePanel(a){return !!a&&euWidePanelIds.has(a.id)&&a.country_code==='EU';}
const kaunasDistrictRecord=data.find(a=>a.id==='md-4549525b735a');
if(kaunasDistrictRecord){
 kaunasDistrictRecord.location_precision='municipality_boundary';
 kaunasDistrictRecord.public_location_note="The outline marks Kaunas District Municipality, not a meeting venue. Boundary: Lithuania Address Register / Registrų centras, CC BY 4.0; simplified for this map.";
 kaunasDistrictRecord.sources.push("https://boundaries.biip.lt/v1/municipalities/52/geometry");
 kaunasDistrictRecord.source_labels.push('Kaunas District boundary source (CC BY 4.0)');
}
if(!data.some(row=>row.id==="proposal-global-citizens-assembly-ai"))data.push(released("value10"));
const aiAssemblyProposal=data.find(row=>row.id==="proposal-global-citizens-assembly-ai");
if(aiAssemblyProposal){
 const source="https://www.linkedin.com/feed/update/urn:li:activity:7533271665531633665/", label="Democracy R&D: December 10 briefing";
 const urls=Array.isArray(aiAssemblyProposal.sources)?[...aiAssemblyProposal.sources]:[];
 const labels=urls.map((url,i)=>aiAssemblyProposal.source_labels?.[i]||url);
 if(!urls.includes(source)){urls.push(source);labels.push(label);}
 aiAssemblyProposal.sources=urls; aiAssemblyProposal.source_labels=labels;
}
const locationCopy=Object.freeze(released("value11"));
const publicLocationCopy=a=>{
 const copy=Object.hasOwn(locationCopy,a.id)?locationCopy[a.id]:a.public_location_note;
 return copy?.replace(/(?:^|(?<=\. )|(?<=\.))\s*The (?:pin marks the city, not the building|pins mark (?:the )?cities, not (?:the )?buildings)\.(?=\s|$)/gi,'').trim();
};
const englishCardTitles=Object.freeze(released("value12"));
const displayCardTitle=a=>englishCardTitles[a.id]||a.name;
const comparisonRows=released("comparisonRows");
comparisonRows.push(released("value13"));
comparisonRows.push(released("value14"));
data.push(released("value15"));
data.push(...comparisonRows);
const plainEnglishFieldOverrides=released("plainEnglishFieldOverrides");
for(const row of data){if(Object.hasOwn(plainEnglishFieldOverrides,row.id))Object.assign(row,plainEnglishFieldOverrides[row.id]);}

let comparisonKinds=new Set(),comparisonOnly=false;
const comparisonMenu=pick('comparison-menu'),comparisonLegend=pick('comparison-legend');
const comparisonBoxes=[...comparisonMenu.querySelectorAll('input[type=checkbox][value]')];
const comparisonSwitch=pick('comparison-switch'),comparisonOnlyBox=pick('comparison-only');
const comparisonCountLabel=pick('comparison-count');
const comparisonOnlyActive=()=>comparisonOnly&&(comparisonKinds.size>0||relatedVisible())&&relatedAvailable();
const comparisonRecord=a=>!!a.comparison_selection;
const comparisonLabel=a=>a.comparison_selection==='none'?'No lottery':'Selection unverified';
const comparisonVisible=a=>comparisonKinds.has(a.comparison_selection)&&relatedAvailable();
let showRelated=false,relatedOnly=false,refreshRelatedViewport=()=>{};
const relatedButton=pick('related-deliberations'),relatedLegend=pick('related-legend');
function relatedRecord(a){return a.programme_context_only===true&&a.program_key==='wwviews2015'}
function relatedAvailable(){return !programmeFocus&&(eventTime.value==='past'||eventTime.value==='all')}
function relatedVisible(){return showRelated&&relatedAvailable()}
function relatedOnlyActive(){return relatedVisible()&&relatedOnly}
let programmeFocus=null,programmeGeneration=0,programmePointIndex=null;
const marseilleRecurring=data.find(r=>r.id==="04c59d320135");
if(marseilleRecurring)Object.assign(marseilleRecurring,released("value16"));
const lilleDemocracy=data.find(row=>row.id==="md-ed9d47a54758");
if(lilleDemocracy){
 const key="city:FRA:Lille";
 lilleDemocracy.map_alias_keys=[...new Set([...(lilleDemocracy.map_alias_keys||[]),key])];
 lilleDemocracy.map_alias_places={...(lilleDemocracy.map_alias_places||{}),[key]:'Lille'};
 lilleDemocracy.public_location_note='The French convention met at L’Atelier de Sciences Po Lille. The pin marks the city, not the building.';
 lilleDemocracy.sources=[...lilleDemocracy.sources,"https://newsroom.univ-lille.fr/actualite/une-convention-citoyenne-pour-repenser-la-democratie"];
 lilleDemocracy.source_labels=[...lilleDemocracy.source_labels,'University of Lille: host venue and national remit'];
}
const centreValDeLoirePanel=data.find(row=>row.id==="sfb-1734"),
 lotEtGaronneCouncil=data.find(row=>row.id==="md-fc2dc1fa9f3b");
if(centreValDeLoirePanel){
 const row=centreValDeLoirePanel;
 row.map_key="region:FRA:Centre-Val de Loire";row.scope_boundary_key="region:FRA:Centre-Val de Loire";row.program_key="centre-val-de-loire-cop-2019";
 row.meeting_locations=released("value17");
 row.map_alias_keys=[...new Set([...(row.map_alias_keys||[]).filter(key=>key!=="city:FRA:Centre-Val de Loire, France"),...row.meeting_locations.map(loc=>loc.key)])];
 row.public_location_note='The shaded area shows the region covered by the panel. The same 23 members met in Orléans, Blois and Tours and online. The pins mark cities, not buildings.';
 row.sources=[row.sources[0],"https://www.centre-valdeloire.fr/sites/default/files/media/document-ressource/2020-10/20_03_03_COP.pdf"];row.source_labels=[row.source_labels[0],'Regional agreement: panel meeting dates and locations'];
}
if(lotEtGaronneCouncil)lotEtGaronneCouncil.scope_boundary_key="region:FRA:Lot-et-Garonne";
const regionGeometryPatch=released("regionGeometryPatch");
const scopedOutlines=released("scopedOutlines");
const replacedScopePoints=new Map();
for(const [id,[from,to,who]] of Object.entries(scopedOutlines)){
 const row=data.find(row=>row.id===id);
 const metroScope=['md-c857df9de9ec','md-d4e2f00241e3','new51-19eca02d57ec','new51-3cbc1b470391'].includes(id);
 if(!row||(row.level!=='regional'&&!(metroScope&&row.level==='local'))||(row.map_key!==from&&row.map_key!==to))continue;
 if(metroScope){row.level='regional';row.place=to.slice('region:FRA:'.length);}
 row.map_key=to;row.scope_boundary_key=to;
 if(id==='new51-5fa28398bc9f')row.place='North of Tyne';
 row.map_alias_keys=(row.map_alias_keys||[]).filter(k=>k!==from);
 row.public_location_note=metroScope?'The outline shows '+who+'.':'The outline covers '+who+', not a meeting venue.';
 if(!data.some(a=>a!==row&&(a.map_key===from||(a.map_alias_keys||[]).includes(from))))replacedScopePoints.set(from,to);
}
const rouenCity=data.find(x=>x.id==='new51-d0387552cbb7');
const rouenBadKey="city:FRA:286 Bois d'Oissel, 27190 Glisolles, France";
if(rouenCity?.map_key===rouenBadKey){
 const to='city:FRA:Rouen';
 rouenCity.map_key=to;rouenCity.place='Rouen';rouenCity.lat=49.44369;rouenCity.lon=1.0872;
 rouenCity.map_alias_keys=(rouenCity.map_alias_keys||[]).filter(k=>k!==rouenBadKey&&k!==to);
 rouenCity.public_location_note='The pin marks Rouen. We don’t know the exact meeting site.';
 if(!data.some(a=>a!==rouenCity&&(a.map_key===rouenBadKey||(a.map_alias_keys||[]).includes(rouenBadKey))))replacedScopePoints.set(rouenBadKey,to);
}

const GRAND_DEBAT='sfb-857',GRAND_DEBAT_GROUP='grand-debat-2019';
const grandDebatCopy=released("grandDebatCopy");
const grandDebatParent=data.find(row=>row.id===GRAND_DEBAT);
if(grandDebatParent){grandDebatParent.program_key=GRAND_DEBAT_GROUP;grandDebatParent.event_summary=released("value18");}
const ELECTION_DAY_GROUP='election-deliberation-day-2004';
const electionDayParent=data.find(row=>row.id==='sfb-316');
if(electionDayParent)electionDayParent.program_key=ELECTION_DAY_GROUP;
// Existing multi-site parent records. Alias points stay as-is; this enables a view, not new records.
// Verified sites belong to their existing record, never separate case rows.
const verifiedMeetingSites= new Map();
for(const row of data){
 if(!Array.isArray(row.verified_meeting_sites)||!row.verified_meeting_sites.length||typeof row.program_key!=='string'||!/^[-a-z0-9]+$/.test(row.program_key)||typeof row.program_label!=='string'||!row.program_label.trim())continue;
 const seen=new Set();
 const sites=row.verified_meeting_sites.filter(s=>{
  if(!s||typeof s.id!=='string'||!/^[-a-z0-9]+$/.test(s.id)||typeof s.key!=='string'||!/^city:[A-Z]{3}:.+$/.test(s.key)||seen.has(s.id)||seen.has(s.key)||
     !Number.isFinite(s.lon)||Math.abs(s.lon)>180||!Number.isFinite(s.lat)||Math.abs(s.lat)>85||
     ![s.place,s.date,s.heading,s.summary].every(v=>typeof v==='string'&&v.trim())||
     !Array.isArray(s.sources)||!s.sources.length||!s.sources.every(item=>Array.isArray(item)&&item.length===2&&typeof item[0]==='string'&&typeof item[1]==='string'&&/^https?:\/\//.test(item[1])))return false;
  seen.add(s.id);seen.add(s.key);return true;
 });
 if(sites.length){
  verifiedMeetingSites.set(row.id,sites);
  row.map_alias_keys=[...new Set([...(row.map_alias_keys||[]),...sites.map(s=>s.key)])];
 }
}
const singleParentLocationGroups=Object.freeze(released("value19"));
for(const row of data){const group=singleParentLocationGroups[row.id];if(group)row.program_key=group[0];}
const programmeGroups=new Map(),programmeLabels={ [ELECTION_DAY_GROUP]:'By the People · 2004 Election Deliberation Day', "centre-val-de-loire-cop-2019":'Centre-Val de Loire Regional COP · Meeting locations', 'grand-debat-2019':'Grand Débat National · Citizen conferences',wwviews2015:'World Wide Views on Climate and Energy · 2015',ecc2009:'European Citizens’ Consultations · 2009','democratic-toolbox2009':'European Citizens’ Panel on participation','democracy-in-practice-bolivia-2014':'Democracy in Practice · Bolivia, 2014'};
for(const row of data)if(verifiedMeetingSites.has(row.id))programmeLabels[row.program_key]=row.program_label;
function programmeEligible(row){return discoverable(row)||relatedRecord(row)}
for(const row of data)if(typeof row.program_key==='string'&&row.program_key&&programmeEligible(row)){
 if(!programmeGroups.has(row.program_key))programmeGroups.set(row.program_key,[]);
 programmeGroups.get(row.program_key).push(row);
}
function programmePointsFor(row){
 if(row.id===GRAND_DEBAT){
  const documented=(row.meeting_locations||[]).filter(loc=>Object.hasOwn(grandDebatCopy,loc.key)).map(loc=>loc.key);
  if(realReady)return documented.filter(key=>pointFeatures.has(key));
  if(!programmePointIndex)programmePointIndex=new Map([...world.querySelectorAll('circle.city-marker')].map(el=>[el.dataset.mapKey,el]));
  return documented.filter(key=>programmePointIndex.has(key));
 }
 if(row.id==='sfb-316'&&realReady)return (row.map_alias_keys||[]).filter(key=>pointFeatures.has(key));
 if(realReady)return [...(recordPointKeys.get(row.id)||[])];
 if(!programmePointIndex)programmePointIndex=new Map([...world.querySelectorAll('circle.city-marker')].map(el=>[el.dataset.mapKey,el]));
 return [row.map_key,...(row.map_alias_keys||[])].filter(k=>programmePointIndex.has(k));
}
function programmeInfo(key){
 const rows=programmeGroups.get(key);
 if(!rows)return null;
 const keys=[...new Set(rows.flatMap(programmePointsFor))];
 return keys.length>=2?{rows,keys}:null;
}
for(const [key,label] of Object.values(singleParentLocationGroups))programmeLabels[key]=label;
programmeLabels['buergerforum-germany-2011']='Germany’s Citizens’ Forum · 2011';
function programmeTitle(key){return Object.hasOwn(programmeLabels,key)?programmeLabels[key]:'Event locations'}
function appendParentEventLink(card,row,label,group){
 const programme=document.createElement('p');programme.className='kind programme-parent';
 const link=document.createElement('a');link.className='programme-parent-link';link.textContent=label;
 const params=new URLSearchParams({dwp:'1'});
 params.set(group?'programme':'event',group||row.id);link.href='#'+params;
 link.onclick=e=>{
  if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  if(group){if(startProgramme(group,row.id))e.preventDefault();return}
  e.preventDefault();choose(row.map_key,row.id);selectSidebarEvent(row);
 };
 programme.append('Part of ',link);card.append(programme);
}
const WWVIEWS_TITLE='World Wide Views on Climate and Energy';
const wwviewsOverview=Object.freeze(released("value20"));
const baseProgrammeStories=Object.freeze({
 wwviews2015:wwviewsOverview,
 ecc2009:released("value21"),
 'democratic-toolbox2009':released("value22"),
 'democracy-in-practice-bolivia-2014':released("value23"),
 'buergerforum-germany-2011':released("value24")
});
function sharedLocationTreatment(row,site){
 return Object.hasOwn(baseProgrammeStories,row.program_key)||((row===electionDayParent||row===centreValDeLoirePanel)&&!!site);
}
function sharedLocationLead(row){
 return baseProgrammeStories[row.program_key]?.lead||'What should governments do about climate and energy ahead of the Paris talks?';
}
const centreVenueLeads=Object.freeze(released("value25"));
function appendLocationOverview(card,row){
 const group=row.program_key;
 const name=document.createElement('p');name.className='kind programme-parent';
 if(group==='wwviews2015'){
  const link=document.createElement('a');link.className='programme-parent-link';
  link.textContent=WWVIEWS_TITLE;link.href=localMapLink('#dwp=1&programme=wwviews2015&overview=1');
  link.onclick=e=>{
   if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
   if(startProgramme(group,row.id,{fromShare:true,overview:true})){
    e.preventDefault();pick('wwviews-overview-title')?.focus({preventScroll:true});
   }
  };
  name.append('Part of ',link,' · 2015');
 }else if(row===electionDayParent){
  const link=document.createElement('a');link.className='programme-parent-link';
  link.textContent=programmeTitle(group);link.href=localMapLink('#'+new URLSearchParams({dwp:'1',event:row.id}));
  link.onclick=e=>{
   if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
   e.preventDefault();clearProgramme();clearWorldSearch();choose(row.map_key,row.id);selectSidebarEvent(row,undefined,{animatePoint:false});
   const title=list.querySelector('.sidebar-event-select[data-event-id="'+row.id+'"]:not([data-site-id])');
   title?.focus({preventScroll:true});if(title)centerClickedSidebarTitle(title);
  };
  name.append('Part of ',link);
 }else name.textContent='Part of '+programmeTitle(group);
 card.append(name);
 const story=baseProgrammeStories[group]||editedEventStories[row.id];
 if(story){
  const details=document.createElement('details'),summary=document.createElement('summary');
  details.className='event-story programme-overview';summary.textContent='Event overview';details.append(summary);
  appendFullStory(details,null,{edited:story},'');placeStoryAndSelection(card,details);
 }
 if(programmeInfo(group)&&(!programmeFocus||active||selectedEvent)){
  const button=btn('Show all locations',()=>startProgramme(group,row.id));
  button.className='programme-focus-toggle';
  button.title='Zoom the map to the locations documented here';
  card.append(button);
 }
}
function appendLocationSources(card,sources){
 const details=document.createElement('details'),summary=document.createElement('summary');
 details.className='more-sources programme-sources';details.append(summary);
 for(const [label,url] of sources){
  if(!/^https?:\/\//.test(url))continue;
  const link=document.createElement('a');link.href=url;link.target='_blank';link.rel='noopener noreferrer';
  link.className='event-source-link';link.textContent=label+'\u00a0↗';link.dataset.mapSource='';details.append(link);
 }
 if(details.children.length>1){summary.textContent='Sources ('+(details.children.length-1)+')';card.append(details);}
}
function appendGroupedParentLink(card,row){
 if(row.id===GRAND_DEBAT||row.id===centreValDeLoirePanel?.id||row===electionDayParent||(Object.hasOwn(singleParentLocationGroups,row.id)||verifiedMeetingSites.has(row.id))||!row.program_key||
    (programmeFocus&&!selectedEvent&&!active)||!programmeInfo(row.program_key))return;
 appendParentEventLink(card,row,programmeTitle(row.program_key),row.program_key);
}
function addProgrammeButton(card,row){
 if(programmeFocus){
  if(!programmePointsFor(row).length){const note=document.createElement('p');note.className='kind';note.textContent='No meeting point mapped for this record.';card.append(note)}
  return;
 }
 if(!row.program_key||!programmeInfo(row.program_key))return;
 const label=Object.hasOwn(singleParentLocationGroups,row.id)||row===centreValDeLoirePanel?'Show all locations':'Show all locations for this event';
 const button=btn(label,()=>startProgramme(row.program_key,row.id));
 button.className='programme-focus-toggle';button.setAttribute('aria-label',label);button.title='Show the locations documented on this map, not a complete worldwide list';card.append(button);
}
let captureProgrammeMap=()=>null,restoreProgrammeMap=()=>{},fitProgrammeMap=keys=>{
 const points=keys.map(k=>programmePointIndex?.get(k)).filter(Boolean).map(markerPoint);
 if(!points.length)return;
 const xs=points.map(p=>p.x),ys=points.map(p=>p.y),left=Math.min(...xs),top=Math.min(...ys),
  w=Math.max(2,Math.max(...xs)-left),h=Math.max(2,Math.max(...ys)-top);
 setView(main,{x:left-w*.12,y:top-h*.18,w:w*1.24,h:h*1.36});
};
function copyProgrammeScene(scene){return {view:scene.view&&{...scene.view},spoke:scene.spoke,spokeKeys:scene.spokeKeys?.slice(),page:scene.page,returnState:scene.returnState}}
function clearProgramme(){
 if(!programmeFocus)return;
 backButton.hidden=programmeFocus.previous.backHidden;programmeFocus=null;programmeGeneration++;clearMapChooser();active=null;selectedEvent=null;sidebarFocus=null;viewPlaceKeys=new Set();
 main.spoke=null;main.spokeKeys=null;detail.spoke=null;detail.spokeKeys=null;detailPanel.hidden=true;
}
function fitAllProgrammeLocations(){
 if(!programmeFocus)return;
 programmeFocus.awaitingSidebarIntent=true;
 clearMapChooser();active=null;selectedEvent=null;sidebarFocus=null;viewPlaceKeys=new Set();
 detailPanel.hidden=true;main.spoke=null;main.spokeKeys=null;detail.spoke=null;detail.spokeKeys=null;
 render();draw();fitProgrammeMap(programmeFocus.keys);
 const panel=list.closest('.case-panel');if(panel)panel.scrollTop=0;
}
function startProgramme(key,triggerId=null,{fromShare=false,overview=false}={}){
 overview=key==='wwviews2015'&&overview;
 const info=programmeInfo(key);if(!info)return false;
 if(programmeFocus?.key===key){programmeFocus.overview=overview;fitAllProgrammeLocations();return true}
 if(programmeFocus)endProgramme({focus:false,scroll:false});
 const panel=list.closest('.case-panel');
 const openCards=[...list.querySelectorAll('.case')].flatMap(card=>{
  const button=card.querySelector('.sidebar-event-select');
  const open=[...card.querySelectorAll('details')].flatMap((el,i)=>el.open?[i]:[]);
  return button&&open.length?[{eventId:button.dataset.eventId,siteId:button.dataset.siteId,open}]:[];
 });
 const previous={openCards,active,selectedEvent,sidebarFocus:sidebarFocus&&{...sidebarFocus},search:search.value,level:level.value,topic:topic.value,power:powerFilter,result:resultFilter,powerEnabled,
  time:eventTime.value,limit,viewKeys:viewPlaceKeys===null?null:new Set(viewPlaceKeys),
  main:copyProgrammeScene(main),detail:copyProgrammeScene(detail),detailHidden:detailPanel.hidden,history:history.slice(),
  backHidden:backButton.hidden,panelScroll:panel?.scrollTop||0,pageScroll:window.scrollY||0,note:pick('sidebar-location-note')?.textContent,ol:captureProgrammeMap()};
 programmeFocus={key,keys:info.keys,rows:info.rows,previous,triggerId,overview};const serial=++programmeGeneration;
 search.value='';level.value='all';topic.value='';setPowerFilters();eventTime.value='past';limit=75;backButton.hidden=false;
 fitAllProgrammeLocations();
 if(!fromShare){
  pick('programme-view-back')?.focus({preventScroll:true});
  if(!embed?.directHistory&&window.matchMedia('(max-width:700px)').matches)requestAnimationFrame(()=>{
   if(serial===programmeGeneration)stage.scrollIntoView({block:'start',behavior:'instant'});
  });
 }
 return true;
}
function endProgramme({focus=true,scroll=true}={}){
 if(!programmeFocus)return false;
 const {previous:p,triggerId}=programmeFocus;
 clearProgramme();const serial=programmeGeneration;
 active=p.active;selectedEvent=p.selectedEvent;sidebarFocus=p.sidebarFocus;search.value=p.search;level.value=p.level;topic.value=p.topic;setPowerFilters(p.power,p.result,p.powerEnabled);
 eventTime.value=p.time;limit=p.limit;viewPlaceKeys=p.viewKeys;
 Object.assign(main,p.main);Object.assign(detail,p.detail);detailPanel.hidden=p.detailHidden;history=p.history;
 backButton.hidden=p.backHidden;
 if(main.view)world.setAttribute('viewBox',[main.view.x,main.view.y,main.view.w,main.view.h].join(' '));
 if(detail.svg&&detail.view)detail.svg.setAttribute('viewBox',[detail.view.x,detail.view.y,detail.view.w,detail.view.h].join(' '));
 render();draw();restoreProgrammeMap(p.ol);
 if(p.note!==undefined&&sidebarFocus){
  let note=pick('sidebar-location-note');
  if(!note){note=document.createElement('p');note.id='sidebar-location-note';note.setAttribute('role','status');stage.after(note)}
  note.textContent=p.note;
 }
 const panel=list.closest('.case-panel');
 const restoreOpenCards=()=>{
  if(!p.openCards.length)return;
  for(const card of list.querySelectorAll('.case')){
   const button=card.querySelector('.sidebar-event-select');
   const match=button&&p.openCards.find(x=>x.eventId===button.dataset.eventId&&x.siteId===button.dataset.siteId);
   if(match){const details=card.querySelectorAll('details');for(const i of match.open)if(details[i])details[i].open=true;}
  }
 };
 restoreOpenCards();
 if(scroll&&panel)panel.scrollTop=p.panelScroll;
 if(focus&&triggerId)Array.from(list.querySelectorAll('.programme-focus-toggle')).find(b=>b.closest('.case')?.querySelector('.sidebar-event-select')?.dataset.eventId===triggerId)?.focus({preventScroll:true});
 if(scroll)requestAnimationFrame(()=>{if(serial===programmeGeneration){restoreOpenCards();if(panel)panel.scrollTop=p.panelScroll;if(window.scrollY!==p.pageScroll)window.scrollTo({top:p.pageScroll,behavior:'instant'})}});
 return true;
}
function renderWwviewsOverview(){
 heading.textContent='Initiative overview';
 renderAreaNav();
 const card=document.createElement('section');card.className='case wwviews-overview-card';
 const title=document.createElement('h3');title.id='wwviews-overview-title';title.tabIndex=-1;title.textContent=WWVIEWS_TITLE;
 const date=document.createElement('p');date.className='event-dates';date.textContent='6 June 2015 · Worldwide consultation';
 card.append(title,date);
 appendFullStory(card,null,{edited:wwviewsOverview},'');
 const locations=btn('Show all locations on this map',()=>{
  programmeFocus.overview=false;fitAllProgrammeLocations();
  pick('programme-view-back')?.focus({preventScroll:true});
 });
 locations.className='programme-focus-toggle';card.append(locations);consolidateCardSources(card);list.append(card);
}
function renderProgrammeNav(nav){
 const back=btn('Back to previous view',()=>endProgramme());back.id='programme-view-back';
 nav.append(back);
 if(programmeFocus.overview)return;
 if((active||selectedEvent)&&!(programmeFocus.key===GRAND_DEBAT_GROUP&&findLocalSite(grandDebatParent,sidebarFocus?.key)))nav.append(btn('Show all event locations',fitAllProgrammeLocations));
 const note=document.createElement('p');
 if(programmeFocus.key==='wwviews2015'){
  note.append('Partial map coverage. The organizers reported ');
  const report=document.createElement('a');report.href='https://climateandenergy.wwviews.org/wp-content/uploads/2015/09/WWviews-Result-Report_english_low.pdf';report.target='_blank';report.rel='noopener noreferrer';report.textContent='97 debates in 76 countries ↗';
  note.append(report,'. Dashed dots are participating locations, not counted sortition records.');
 }else if(programmeFocus.key===GRAND_DEBAT_GROUP){
  note.textContent='One programme: 19 conferences and two workshops. Only documented meeting locations have dots. Unplotted locations are listed in the overview.';
 }else if(programmeFocus.key==='centre-val-de-loire-cop-2019'){
  note.textContent='One regional citizen panel met in Orléans, Blois and Tours, and online. The pins mark cities, not separate panels.';
 }else if(programmeFocus.key==='democracy-in-practice-bolivia-2014'){
  note.textContent='Three school pilots are listed; only locations with a reliable map point have pins. These were school councils, not public offices.';
 }else note.textContent='Only locations with a mapped point are shown. The wider event may have included other meetings.';
 nav.append(note);
}

function localCalendarDate(){const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
let statusToday=localCalendarDate();
function currentEventStatus(a,today=statusToday){
 if(standingInstitution(a)||(standingBodies[a.id]&&!recentStanding(a)))return null;
 const status=String(a.status||'').toLowerCase();
 if(/completed|cancelled|canceled|rejected/.test(status))return null;
 if(status==='planned')return 'Upcoming';
 if(a.require_completion_verification&&status==='ongoing')return 'Ongoing';
 const dateEdge=(value,end)=>{
  const v=String(value||'');
  if(/^\d{4}-\d{2}-\d{2}$/.test(v))return v;
  if(/^\d{4}-\d{2}$/.test(v)){const [y,m]=v.split('-').map(Number);return v+'-'+(end?new Date(y,m,0).getDate():'01');}
  return null;
 };
 const start=dateEdge(a.date_start,false),end=dateEdge(a.date_end,true);
 if(end&&end<today)return null;
 if(start&&start>today)return 'Upcoming';
 if(end&&start&&start<=today)return 'Ongoing';
 if(/^(ongoing|underway|continuing institution|continuing programme|established)$/.test(status))return 'Ongoing';
 return null;
}
function upcomingSortKey(a){
 const raw=String(a.date_start||'');
 if(/^\d{4}(-\d{2})?(-\d{2})?$/.test(raw))return Date.parse(raw.length===4?raw+'-01-01':raw.length===7?raw+'-01':raw);
 return Infinity;
}
function syncFilterLabels(){root.querySelectorAll('.map-filter-control').forEach(el=>el.classList.toggle('at-default',el.querySelector('select').value===el.dataset.default))}
function standingInstitution(a){return standingBodies[a.id]?.institution===true}
const activeStandingCycles=released("activeStandingCycles");
function currentStandingCycle(a,today=statusToday){
 const cycle=Object.hasOwn(activeStandingCycles,a.id)?activeStandingCycles[a.id]:null;
 return cycle&&cycle.start<=today&&today<=cycle.through?cycle:null;
}
function activityGroup(a,mode=eventTime.value,today=statusToday){
 if(mode==='ongoing')return currentStandingCycle(a,today)?'Active standing cycles':'One-off assemblies underway';
 if(mode!=='upcoming')return '';
 const date=String(a.date_start||'');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return 'Announced · dates pending';
 return date<today?'Scheduled start passed · awaiting confirmation':'Scheduled starts';
}
function timeMatches(a,mode=eventTime.value){
 if(mode==='all')return true;
 if(mode==='proposed')return proposedRecord(a);
 if(proposedRecord(a))return false;
 if(scheduledRecord(a))return mode==='upcoming';
 if(mode==='past-only'){
  // Time filter for map listings, not evidence that a panel met or implemented its advice.
  const state=String(a.status||'').trim();
  const completed=/^(?:completed|held)\b/i.test(state);
  if(standingInstitution(a)||currentStandingCycle(a)||(!completed&&recentStanding(a)))return false;
  if(/^(?:ongoing|underway|active|established|continuing|recurring|planned|scheduled|proposed|cancell?ed|rejected|research lead)\b/i.test(state))return false;
  if(currentEventStatus(a))return false;
  const dateLimit=(value,end)=>{
   const m=String(value||'').trim().match(/^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/);
   if(!m)return null;
   const [,year,month,day]=m;
   if(!month)return year+(end?'-12-31':'-01-01');
   return year+'-'+month+'-'+(day||(end?String(new Date(Number(year),Number(month),0).getDate()):'01'));
  };
  const start=dateLimit(a.date_start,false)||dateLimit(a.source_start_date,false);
  const end=dateLimit(a.date_end,true)||dateLimit(a.source_end_date,true);
  if(start&&start>statusToday||end&&end>=statusToday)return false;
  if(completed||end)return true;
  const year=Number(a.year),calendarYear=Number(statusToday.slice(0,4));
  return Number.isInteger(year)&&year>0&&year<calendarYear||!!start&&Number(start.slice(0,4))<calendarYear;
 }
 if(mode==='standing')return recentStanding(a);
 if(mode==='ongoing')return !!currentStandingCycle(a)||!standingInstitution(a)&&currentEventStatus(a)==='Ongoing';
 if(mode==='upcoming')return !standingInstitution(a)&&currentEventStatus(a)==='Upcoming';
 return currentEventStatus(a)!=='Upcoming'; // Default overview includes standing institutions as well as finite events.
}
const topic=pick('event-topic');
let topicCountryScope=null;
const toritamaRecord=data.find(a=>a.id==="md-3bf28954325d");
if(toritamaRecord){
 toritamaRecord.search_aliases=[...(toritamaRecord.search_aliases||[]),"Assembleia Cidadã RespirAR Puro","Respirar Puro"];
 toritamaRecord.event_summary=released("value26");
 toritamaRecord.source_labels=["Delibera Brasil: organizer’s account (Portuguese)","Marco Zero: how denim supports Toritama households (reporting, Portuguese)"];
 toritamaRecord.sources=[toritamaRecord.sources[0],"https://marcozero.org/trabalho-precario-de-mulheres-sustenta-industria-do-jeans-em-toritama/"];
}
const topicById=released("topicById");
const powerEvidence=released("powerEvidence");
powerEvidence["deliberation-porto-alegre-participatory-budgeting"]=released("value27");
powerEvidence["md-3bf28954325d"]=released("value28");
const mariahilfResultsRecord=data.find(a=>a.id==="audit75-vienna-klimateam-mariahilf-2023");
if(mariahilfResultsRecord){
 mariahilfResultsRecord.story_override=released("value29");
 mariahilfResultsRecord.event_summary=released("value30");
 mariahilfResultsRecord.search_aliases=[...(mariahilfResultsRecord.search_aliases||[]),'Wiener Klimateam','Corneliusgasse','Vienna Climate Team'];
 mariahilfResultsRecord.sources=[...mariahilfResultsRecord.sources,"https://presse.wien.gv.at/presse/2026/07/08/ein-klima-himmel-fuer-die-volksschule-corneliusgasse-wiener-klimateam-bringt-mehr-schatten-und-begruenung-nach-mariahilf","https://www.wien.gv.at/mariahilf/freundschaftsbaum-klimahimmel-corneliusgasse","https://presse.wien.gv.at/presse/2026/12/05/so-wirkt-das-wiener-klimateam-aus-ideen-der-wiener-innen-werden-konkrete-verbesserungen-im-graetzl"];
 mariahilfResultsRecord.source_labels=[...mariahilfResultsRecord.source_labels,'City of Vienna: school project and jury decision','Mariahilf district: installation completed','City of Vienna: results across all districts'];
}
powerEvidence["audit75-vienna-klimateam-mariahilf-2023"]=released("value31");
powerEvidence["barking-imagine-galleon-citizens-panel-2025"]=released("value32");
powerEvidence["deliberation-reykjavik-my-neighborhood-2023"]=released("value33");
powerEvidence["sfb-210"]=released("value34");
Object.assign(powerEvidence,released("value35"));
const powerCopyBackedit=released("powerCopyBackedit");
for(const [id,copy] of Object.entries(powerCopyBackedit))if(powerEvidence[id])powerEvidence[id][3]=copy;
powerEvidence["my-budget-south-korea-2020-panel"]=released("value36");
let powerFilter='',resultFilter='',powerEnabled=false;
const powerMenu=pick('power-menu'),powerForm=pick('power-form');
const powerSelect=pick('event-power'),resultSelect=pick('event-result'),powerSwitch=pick('power-switch');
function setPowerFilters(power='',result='',enabled=false){
 powerFilter=['binding','ballot'].includes(power)?power:'';
 resultFilter=['effective','law','practice','plan','failed'].includes(result)?result:'';
 const n=Number(!!powerFilter)+Number(!!resultFilter),badge=pick('power-count');
 powerEnabled=!!(enabled||n);badge.textContent=n?'('+n+')':'';badge.hidden=!powerEnabled||!n;
 powerSwitch.hidden=!powerEnabled;
 powerSwitch.setAttribute('aria-checked',String(powerEnabled));
 powerSwitch.parentElement.toggleAttribute('data-active',powerEnabled);
 powerMenu.toggleAttribute('data-active',powerEnabled);
 powerSelect.value=powerFilter;resultSelect.value=resultFilter;
}
function powerMatches(a){
 const entry=powerEvidence[a.id];
 return !powerEnabled||!!entry&&(!powerFilter||entry[0]===powerFilter)&&(!resultFilter||entry[1]===resultFilter);
}
function appendPowerEvidence(card,a){
 const entry=powerEvidence[a.id];if(!entry)return;
 const p=document.createElement('p'),strong=document.createElement('strong'),source=document.createElement('a');
 p.className='case-power-evidence';strong.textContent=entry[2]+': ';
 source.textContent=entry[5]+' ↗';source.href=entry[4];source.target='_blank';source.rel='noopener noreferrer';source.dataset.mapSource='';
 p.append(strong,entry[3]+' ',source);
 if(entry[6]){const more=source.cloneNode();more.href=entry[6];more.textContent=entry[7]+' ↗';p.append(' · ',more);}
 card.append(p);
}
function topicMatches(a){
 if(!topic.value)return true;
 const override=options.topicOverrides?.[a.id];
 const tags=Array.isArray(override)?override:a.trial_topics||topicById[a.id];
 return !!tags?.includes(topic.value);
}
function visible(a){if(historyLens&&!historyLens.matches(a))return false;if(programmeFocus)return programmeEligible(a)&&a.program_key===programmeFocus.key;return timeMatches(a)&&passesNonTimeFilters(a)}
function passesNonTimeFilters(a){return (!editorialFilter||highlightFor(a.id)?.kind===editorialFilter)&&(comparisonOnlyActive()?(comparisonVisible(a)||relatedVisible()&&relatedRecord(a)):relatedOnlyActive()?relatedRecord(a):(!comparisonRecord(a)&&discoverable(a))||relatedVisible()&&relatedRecord(a)||comparisonVisible(a))&&topicMatches(a)&&powerMatches(a)&&(level.value==='all'||a.level===level.value||level.value==='international'&&countryCodesFor(a).length>1)}let showMeetingLocation=()=>{},meetingPanTarget=null;
function appendMeetingLocations(card,a){
 if(!a.meeting_locations?.length)return;
 const section=document.createElement('section');section.className='meeting-locations';
 const label=document.createElement('strong');label.textContent='Meeting cities';section.append(label);
 const cities=document.createElement('p');cities.className='meeting-city-links';
 for(const [i,loc] of a.meeting_locations.filter(l=>l.key).entries()){
  if(i)cities.append(document.createTextNode(' · '));const link=document.createElement('a');link.href='#map-stage';link.textContent=loc.name.split(' · ')[0];link.title=loc.name+' · '+loc.date;link.dataset.locationKey=loc.key;link.setAttribute('aria-label','Highlight '+loc.name+' on the map');
  link.onclick=e=>{e.preventDefault();
   if((a.id===GRAND_DEBAT||a.id===centreValDeLoirePanel?.id)&&findLocalSite(a,loc.key)){choose(a.map_key,a.id);selectSidebarEvent(a,loc.key);crumb(e,'place');return;}
   showMeetingLocation(a,loc);section.querySelectorAll('[aria-current]').forEach(el=>el.removeAttribute('aria-current'));link.setAttribute('aria-current','location')};cities.append(link);
 }section.append(cities);
 const unresolved=a.meeting_locations.filter(l=>!l.key);if(unresolved.length){const note=document.createElement('p');note.className='meeting-location-note';note.append(document.createTextNode('Regions where we don’t know the host town: '));for(const [i,loc] of unresolved.entries()){if(i)note.append(document.createTextNode(' · '));const link=document.createElement('a');link.href='#map-stage';link.textContent=loc.name.replace(' · overseas workshop','');link.dataset.territoryName=loc.name;link.title='Zoom to region; no meeting location plotted';link.onclick=e=>{e.preventDefault();
   if((a.id===GRAND_DEBAT||a.id===centreValDeLoirePanel?.id)&&findLocalSite(a,loc.key)){choose(a.map_key,a.id);selectSidebarEvent(a,loc.key);crumb(e,'place');return;}
   showMeetingLocation(a,loc);section.querySelectorAll('[aria-current]').forEach(el=>el.removeAttribute('aria-current'));link.setAttribute('aria-current','location')};note.append(link)}section.append(note)}
 const sources=document.createElement('details');sources.className='meeting-location-sources';const summary=document.createElement('summary');summary.textContent='Location sources and dates';sources.append(summary);const ul=document.createElement('ul');
 for(const loc of a.meeting_locations){const li=document.createElement('li'),link=document.createElement('a');link.href=loc.source;link.textContent=loc.name+' · '+loc.date+' ↗';link.target='_blank';link.rel='noopener noreferrer';li.append(link);ul.append(li)}sources.append(ul);section.append(sources);card.append(section);
}
function appendGrandDebatFeature(card,a,{embedded=false}={}){
 if(a.id!==GRAND_DEBAT||!(embedded||programmeFocus?.key===GRAND_DEBAT_GROUP||selectedEvent===a.id))return;
 const section=document.createElement('section');section.className='featured-case';section.setAttribute('aria-label','Featured story: Grand Débat citizen conferences');
 const kicker=document.createElement('p');kicker.className='featured-kicker';kicker.textContent='Featured story · France, 2018–2020';
 const title=document.createElement('h4');title.textContent='From street protests to citizen deliberation';section.append(kicker,title);
 for(const [heading,text] of released("value37")){const para=document.createElement('p'),strong=document.createElement('strong');strong.textContent=heading+'. ';para.append(strong);
  const name='Citizens’ Convention for Climate',at=text.indexOf(name);
  if(at>=0){
   const link=contextTerm(name,'climate');
   appendStoryContext(para,text.slice(0,at));para.append(link);appendStoryContext(para,text.slice(at+name.length));
  }else appendStoryContext(para,text);
  section.append(para)}
 const details=document.createElement('details');details.className='grand-debat-story';const summary=document.createElement('summary');summary.textContent='What changed—and what did not';details.append(summary);
 const meaning=document.createElement('p');meaning.textContent=released("value38");details.append(meaning);
 for(const [url,label] of [[a.sources[0],'Organiser: the citizen conferences'],released("value39"),['https://ideas.repec.org/p/hal/psewpa/halshs-04978077.html','Observer study: participation and recruitment'],['https://www.assemblee-nationale.fr/dyn/opendata/RAPPANR5L15B3301.html','Parliament: the later climate convention']]){const link=document.createElement('a');link.href=url;link.textContent=label+' ↗';link.target='_blank';link.rel='noopener noreferrer';details.append(link)}
 section.append(details);card.append(section);
}
function addCasePhoto(card, record) {
  if(!showPhotos)return card;
  // Photo-only thumbnails; caption, linked attribution and license in enlargement.
  if (record.photos && !record._singlePhoto) { for (const photo of record.photos) addCasePhoto(card, {...record, photo, _singlePhoto:true}); return card; }
 const photo = record.photo;
  if (!photo || !photo.src || photo.publication_approved !== true) return card;
  const figure = document.createElement('figure');
  figure.className = 'case-photo';
  const enlarge = document.createElement('button');
  enlarge.type = 'button';
  enlarge.setAttribute('aria-label', 'Enlarge photo: ' + photo.alt);
  figure.append(enlarge);
  const story = photo.placement === 'story-inset' ? card.querySelector('.event-story') : null;
  const dates = card.querySelector('.event-dates');
  if (story) { figure.classList.add('story-photo-inset'); story.querySelector('summary').after(figure); }
  else if (dates) dates.after(figure); else card.append(figure);
  const image = document.createElement('img');
  image.alt = photo.alt;
  image.width = photo.width;
  image.height = photo.height;
  image.loading = 'lazy';
  image.decoding = 'async';
  image.addEventListener('error', () => figure.remove(), {once:true});
  if (story) {
    const loadPhoto = () => { if (story.open && !image.getAttribute('src')) image.src = photo.src; };
    story.addEventListener('toggle', loadPhoto); loadPhoto();
  } else image.src = photo.src;
  enlarge.append(image);
  enlarge.addEventListener('click', () => {
    const dialog = document.createElement('dialog');
    dialog.className = 'case-photo-dialog';
    dialog.setAttribute('aria-label', photo.caption);
    const close = document.createElement('button');
    close.type = 'button'; close.textContent = 'Close ×';
    const full = document.createElement('img');
    full.alt = photo.alt; full.src = photo.full_src || photo.src;
    const description = document.createElement('p');
    description.textContent = photo.caption;
    const attribution = document.createElement('p');attribution.className='photo-attribution';
    const creditUrl=photo.credit_url||photo.source_url;
    if(creditUrl){const credit=document.createElement('a');credit.href=creditUrl;credit.textContent=photo.credit||'Source';credit.target='_blank';credit.rel='noopener noreferrer';attribution.append(credit)}else if(photo.credit)attribution.textContent=photo.credit;
    dialog.append(close, full, description);
    if(attribution.childNodes.length)dialog.append(attribution);
    const rights = document.createElement('p');rights.className='photo-rights';
    const seenUrls=new Set(creditUrl?[creditUrl]:[]);
    for(const [url,label] of [[photo.source_url,'Source'],[photo.license_url,photo.license]]){
      if(!url||seenUrls.has(url))continue;seenUrls.add(url);
      if(rights.childNodes.length)rights.append(' · ');
      const link=document.createElement('a');link.href=url;link.textContent=label;link.target='_blank';link.rel='noopener noreferrer';rights.append(link);
    }
    if(photo.modification_notice){if(rights.childNodes.length)rights.append(' · ');rights.append(photo.modification_notice)}
    if(rights.childNodes.length)dialog.append(rights);
    close.addEventListener('click', () => dialog.close());
    full.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const r=dialog.getBoundingClientRect();
      if(event.clientX<r.left || event.clientX>r.right || event.clientY<r.top || event.clientY>r.bottom)dialog.close();
    });
    dialog.addEventListener('close', () => {dialog.remove();enlarge.focus();}, {once:true});
    root.append(dialog); dialog.showModal();
  });
  return card;
}

function appendClimateFeature(card,a){
 if(a.id!=='93ec79569ae6')return;
 const box=document.createElement('section');box.className='featured-case climate-feature';box.setAttribute('aria-label','Featured story: France’s Citizens’ Convention for Climate');
 const tag=document.createElement('p');tag.className='featured-kicker';tag.textContent='Featured story · France, 2019–2020';
 const title=document.createElement('h4');title.textContent='Climate action that people could afford';box.append(tag,title);
 const intro=document.createElement('p');intro.textContent=released("value40");box.append(intro);
 const details=document.createElement('details');details.className='climate-story';const summary=document.createElement('summary');summary.textContent='How the convention worked—and what followed';details.append(summary);
 for(const [label,text] of released("value41")){const p=document.createElement('p'),strong=document.createElement('strong');strong.textContent=label+'. ';p.append(strong,document.createTextNode(text));details.append(p)}
 for(const [url,label] of released("value42")){const p=document.createElement('p'),link=document.createElement('a');link.href=url;link.textContent=label+' ↗';link.target='_blank';link.rel='noopener noreferrer';p.append(link);details.append(p)}
 box.append(details);card.append(box);
}

function appendFeaturedCase(card,a){
 if(a.id!=='9dd49f54f3d7')return;
 const box=document.createElement('section');box.className='featured-case';box.setAttribute('aria-label','Featured story: Ireland’s abortion deliberations');
 const tag=document.createElement('p');tag.className='featured-kicker';tag.textContent='Featured story · Abortion deliberations, 2016–17';
 const title=document.createElement('h4');title.textContent='Citizens help open the way to a national decision';box.append(tag,title);
 const teaser=document.createElement('p');teaser.className='featured-teaser';teaser.textContent='99 citizens examined a divisive question. Their recommendations helped pave the way for Ireland’s 2018 abortion referendum.';
 const toggle=document.createElement('button');toggle.type='button';toggle.className='featured-expand';toggle.textContent='Expand story +';toggle.setAttribute('aria-expanded','false');
 const body=document.createElement('div');body.className='featured-body';body.id='featured-ireland-story';body.hidden=true;toggle.setAttribute('aria-controls',body.id);box.append(teaser,toggle,body);
 toggle.addEventListener('click',()=>{const expanded=toggle.getAttribute('aria-expanded')!=='true';toggle.setAttribute('aria-expanded',String(expanded));body.hidden=!expanded;teaser.hidden=expanded;box.classList.toggle('is-expanded',expanded);toggle.textContent=expanded?'Collapse story −':'Expand story +'});
 for(const [label,text] of released("value43")){const p=document.createElement('p'),strong=document.createElement('strong');strong.textContent=label+'. ';p.append(strong,document.createTextNode(text));body.append(p)}
 const links=released("links");for(const [label,text,url] of links){const p=document.createElement('p'),small=document.createElement('span'),link=document.createElement('a');small.className='featured-link-label';small.textContent=label;link.textContent=text+' ↗';link.href=url;link.target='_blank';link.rel='noopener noreferrer';link.dataset.mapSource='';p.append(small,link);body.append(p)}
 const note=document.createElement('p');note.className='featured-note';note.textContent=released("value44");body.append(note);card.append(box);
}

function appendLexingtonFeature(card,a){
 if(a.id!=='new51-a688025e7b2d')return;
 const box=document.createElement('section');box.className='featured-case';box.setAttribute('aria-label','Featured story: Lexington’s civic assembly');
 const tag=document.createElement('p');tag.className='featured-kicker';tag.textContent='Featured story · Lexington, Kentucky, 2026';
 const title=document.createElement('h4');title.textContent='A citizens’ lottery helps change the city’s rules';
 const teaser=document.createElement('p');teaser.className='featured-teaser';teaser.textContent='Thirty residents deliberated. Council put their three proposals on the ballot. Voters approved all three, including a recurring lottery-selected charter review.';
 const toggle=document.createElement('button');toggle.type='button';toggle.className='featured-expand';toggle.textContent='Expand story +';toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-controls','featured-lexington-story');
 const body=document.createElement('div');body.id='featured-lexington-story';body.className='featured-body';body.hidden=true;
 for(const [label,text] of released("value45")){const p=document.createElement('p'),strong=document.createElement('strong');strong.textContent=label+'. ';p.append(strong,document.createTextNode(text));body.append(p)}
 for(const [label,text,url] of released("value46")){const p=document.createElement('p'),small=document.createElement('span'),link=document.createElement('a');small.className='featured-link-label';small.textContent=label;link.textContent=text+' ↗';link.href=url;link.target='_blank';link.rel='noopener noreferrer';link.dataset.mapSource='';p.append(small,link);body.append(p)}
 const note=document.createElement('p');note.className='featured-note';note.textContent=released("value47");body.append(note);
 box.append(tag,title,teaser,toggle,body);card.append(box);
 toggle.addEventListener('click',()=>{const expanded=toggle.getAttribute('aria-expanded')!=='true';toggle.setAttribute('aria-expanded',String(expanded));body.hidden=!expanded;teaser.hidden=expanded;box.classList.toggle('is-expanded',expanded);toggle.textContent=expanded?'Collapse story −':'Expand story +'});
}

/* Context notes for map stories. All terms use the same accessible interaction. */
const contextNotes=released("contextNotes");
// A note can be reused, but its use is scoped to the story in which it helps.
const caseTermNotes=Object.assign({
 scale:{title:'SCALE',text:'State Civic Assemblies Legally Empowered. This proposed model would let an annual, lottery-selected state assembly draft a bill. If lawmakers do not enact it, the proposal can go to voters. Colorado’s campaign draws on the model; it is not law.',links:[['Read the SCALE model','https://hopefordemocracy.org/model.html']]},
 cir:{title:'Citizens’ Initiative Review (CIR)',text:'A panel of voters chosen by lottery studies a ballot measure, hears arguments on both sides, and writes a short guide for other voters. The panel does not decide whether the measure passes.',links:[['How the review works','https://healthydemocracy.org/citizens-initiative-review/']]},
 rahvakogu:{title:'Rahvakogu',text:'Estonian for “People’s Assembly.” In this 2013 reform project, anyone could suggest changes online. A separately drawn panel then weighed a shortlist in person.',links:[['Estonian Cooperation Assembly’s account','https://kogu.ee/en/activity/peoples-assembly/']]}
},released("caseTermNotes")||{});
Object.assign(contextNotes,caseTermNotes);
const caseTerms=Object.assign({
 'proposal-colorado-scale-2026':[['SCALE','scale']],
 'sfb-589':[['Rahvakogu','rahvakogu']],
 'sfb-1054':[['Citizens’ Initiative Review','cir'],['CIR','cir']],
 'sfb-1055':[['Citizens’ Initiative Review','cir'],['CIR','cir']]
},released("caseTerms")||{});
function appendCaseTerms(parent,text,recordId,used){
 const terms=caseTerms[recordId];
 if(!terms){parent.append(document.createTextNode(text));return;}
 const candidates=terms.filter(([term,key])=>term&&Object.hasOwn(caseTermNotes,key)&&!used.has(key));
 let from=0;
 while(from<text.length){
  const hits=candidates.flatMap(([term,key])=>{
   if(used.has(key))return [];
   let at=text.indexOf(term,from);
   while(at!==-1&&(/[\p{L}\p{N}_]/u.test(text[at-1]||'')||/[\p{L}\p{N}_]/u.test(text[at+term.length]||'')))at=text.indexOf(term,at+term.length);
   return at<0?[]:[{term,key,at}];
  }).sort((a,b)=>a.at-b.at||b.term.length-a.term.length);
  if(!hits.length)break;
  const {term,key,at}=hits[0];
  parent.append(document.createTextNode(text.slice(from,at)),contextTerm(term,key));
  used.add(key);from=at+term.length;
 }
 if(from<text.length)parent.append(document.createTextNode(text.slice(from)));
}
let contextPopup,contextTrigger=null,contextTimer=0,contextPinned=false;
function contextClearTimer(){clearTimeout(contextTimer);contextTimer=0}
function contextClose(restore=false){
 contextClearTimer();if(!contextTrigger)return;
 const old=contextTrigger;contextTrigger=null;contextPinned=false;
 old.setAttribute('aria-expanded','false');
 contextPopup.hidden=true;contextPopup.replaceChildren();
 if(restore&&old.isConnected)old.focus({preventScroll:true});
}
function contextPosition(){
 if(!contextTrigger)return;
 if(!contextTrigger.isConnected||!contextTrigger.getClientRects().length){contextClose();return}
 const r=contextTrigger.getBoundingClientRect(),clip=contextTrigger.closest('.case-panel')?.getBoundingClientRect(),w=window.innerWidth,h=window.innerHeight;
 if(r.bottom<Math.max(0,clip?.top??0)||r.top>Math.min(h,clip?.bottom??h)){contextClose();return}
 const width=contextPopup.offsetWidth,height=contextPopup.offsetHeight,gap=7;
 const left=Math.max(8,Math.min(r.left,w-width-8));
 const above=r.top-height-gap,below=r.bottom+gap;
 const top=below+height<=h-8?below:above>=8?above:Math.max(8,h-height-8);
 contextPopup.style.left=left+'px';contextPopup.style.top=top+'px';
}
function contextScheduleClose(){
 contextClearTimer();if(!contextPinned)contextTimer=setTimeout(()=>{if(!contextPopup?.contains(root.ownerDocument.activeElement))contextClose()},225);
}
function contextSetup(){
 if(contextPopup)return;
 const popup=document.createElement('section');popup.id='map-context-note';popup.className='map-context-note';popup.hidden=true;popup.setAttribute('role','dialog');popup.setAttribute('aria-labelledby','map-context-title');
 popup.addEventListener('pointerenter',contextClearTimer);popup.addEventListener('pointerleave',contextScheduleClose);
 root.append(popup);contextPopup=popup;
 // Plain card content normally centers the card. If a note was open, this
 // particular pointer click just dismisses it. Explicit controls still work.
 const cardControls='a,button,summary,input,select,textarea,label,[contenteditable],[role="button"],[role="link"]';
 const plainCard=target=>target.closest?.('.case')&&!target.closest?.(cardControls);
 let dismissalCard=null;
 scopedListen(root.ownerDocument,'pointerdown',e=>{
  dismissalCard=null;
  if(!contextTrigger||popup.contains(e.target)||e.target.closest?.('.map-context-trigger'))return;
  if(e.button===0&&plainCard(e.target))dismissalCard=e.target.closest('.case');
  contextClose();
 },true);
 scopedListen(root.ownerDocument,'pointercancel',()=>{dismissalCard=null},true);
 scopedListen(root.ownerDocument,'click',e=>{
  const card=dismissalCard;dismissalCard=null;
  if(card&&e.detail>0&&plainCard(e.target)&&e.target.closest('.case')===card)e.preventDefault();
 },true);
 scopedListen(root,'keydown',e=>{if(e.key==='Escape'&&contextTrigger){const restore=popup.contains(root.ownerDocument.activeElement);contextClose(restore);e.stopPropagation()}},true);
 scopedListen(root,'scroll',e=>{if(!popup.contains(e.target))contextPosition()},true);scopedListen(window,'resize',contextPosition);scopedListen(window,'scroll',contextPosition,{passive:true});
}
function contextOpen(button,key,pinned=false,keyboard=false){
 contextSetup();contextClearTimer();
 if(contextTrigger===button){if(pinned)contextPinned=true;if(keyboard)contextPopup.querySelector('button')?.focus();return}
 contextClose();const info=contextNotes[key];if(!info)return;
 contextTrigger=button;contextPinned=pinned;button.setAttribute('aria-expanded','true');
 const title=document.createElement('h3');title.id='map-context-title';title.textContent=info.title;
 const close=document.createElement('button');close.type='button';close.className='map-context-close';close.setAttribute('aria-label','Close note');close.textContent='×';close.addEventListener('click',()=>contextClose(true));
 const body=document.createElement('div');body.className='map-context-text';
 const text=document.createElement('p');text.textContent=info.text;
 if(showPhotos&&info.photo){
  const photo=document.createElement('img');photo.src=info.photo;photo.alt='Portrait of Bev Craig';photo.width=65;photo.height=87;photo.decoding='async';photo.addEventListener('error',()=>photo.remove(),{once:true});body.append(photo);
 }
 body.append(text);contextPopup.append(title,close,body);
 if(info.credit){const credit=document.createElement('small');credit.textContent=info.credit;contextPopup.append(credit)}
 if(info.links?.length){const links=document.createElement('div');links.className='map-context-links';for(const [label,url] of info.links)links.append(pilotLink(label,url,true));contextPopup.append(links)}
 for(const [label,pair] of [['On this map',info.mapLink],['Further reading',info.articleLink]]){
  if(!pair)continue;
  const row=document.createElement('div');row.className='map-context-destination';
  const type=document.createElement('strong');type.textContent=label;
  const link=pilotLink(...pair);link.target='_blank';link.rel='noopener noreferrer';link.setAttribute('aria-label',pair[0]+' (opens in a new tab)');
  row.append(type,link);contextPopup.append(row);
 }
 addVideoThumbnails(contextPopup);contextPopup.hidden=false;contextPosition();if(keyboard&&!contextPopup.hidden)close.focus();
}
function contextTerm(label,key){
 const button=document.createElement('button');button.type='button';button.className='map-context-trigger';button.textContent=label;button.dataset.contextKey=key;button.setAttribute('aria-haspopup','dialog');button.setAttribute('aria-controls','map-context-note');button.setAttribute('aria-expanded','false');
 button.addEventListener('pointerenter',e=>{if(e.pointerType!=='mouse'||contextPinned)return;contextClearTimer();contextTimer=setTimeout(()=>contextOpen(button,key),155)});
 button.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse')contextScheduleClose()});
 button.addEventListener('click',e=>{if(contextTrigger===button&&contextPinned)contextClose(true);else contextOpen(button,key,true,e.detail===0)});
 return button;
}
function appendStoryContext(target,text){
 const keys=released("keys");
 const rx=/\b(?:Hustings|Our Home, Our Say|Bev Craig|Yellow Vests|Emmanuel Macron|Macron|Grand Débat(?: National)?)\b/gi;
 let from=0;
 for(const m of text.matchAll(rx)){
  const label=m[0],key=Object.keys(keys).find(k=>k.toLowerCase()===label.toLowerCase());
  if(!key)continue;
  target.append(document.createTextNode(text.slice(from,m.index)),contextTerm(label,keys[key]));from=m.index+label.length;
 }
 if(from<text.length)target.append(document.createTextNode(text.slice(from)));
}

const pilotFeatures=released("pilotFeatures");
function pilotLink(label,url,inline=false){
 const link=document.createElement('a');link.textContent=label+(inline?'':' ↗');link.href=url;
 if(inline)link.className='pilot-inline-link';
 if(url.startsWith('https:')){link.target='_blank';link.rel='noopener noreferrer';link.dataset.mapSource=''}
 return link;
}
function appendPilotFeature(card,key){
 const f=pilotFeatures[key];if(!f)return false;
 const el=document.createElement('section');el.className='featured-case feature-pilot';el.setAttribute('aria-label',f.tag);
 const tag=document.createElement('p');tag.className='featured-kicker';tag.textContent=f.tag;
 const title=document.createElement('h4');title.textContent=f.title;
 const lead=document.createElement('p');lead.className='featured-teaser';lead.textContent=f.lead;
 const photo=document.createElement('div');photo.className='pilot-photo-slot';
 addCasePhoto(photo,{photo:{publication_approved:true,src:'assets/dwp-st85-pilot-'+key+'.jpg',full_src:'assets/dwp-st85-pilot-'+key+'-full.jpg',width:f.size[0],height:f.size[1],alt:f.alt,caption:f.caption,credit:f.credit,source_url:'https://commons.wikimedia.org/wiki/File:'+f.photo,license:'CC BY-SA '+f.license,license_url:'https://creativecommons.org/licenses/by-sa/'+f.license+'/',modification_notice:'Resized'}});
 const details=document.createElement('details');details.className='pilot-details';
 const summary=document.createElement('summary');summary.className='featured-expand';
 const open=document.createElement('span');open.className='pilot-open';open.textContent='Expand story +';
 const close=document.createElement('span');close.className='pilot-close';close.textContent='Collapse story −';
 summary.append(open,close);details.append(summary);
 const body=document.createElement('div');body.className='featured-body';
 for(const chunks of f.paragraphs){const p=document.createElement('p');for(const piece of chunks)p.append(Array.isArray(piece)?Object.hasOwn(contextNotes,piece[1])?contextTerm(...piece):pilotLink(...piece,true):document.createTextNode(piece));body.append(p)}
 const links=document.createElement('div');links.className='pilot-feature-links';
 for(const pair of f.links)links.append(pilotLink(...pair));
 body.append(links);details.append(body);el.append(tag,title,lead,photo,details);card.append(el);
 return true;
}

function appendBritishColumbiaFeature(card,a){
 if(a.id!=='sfb-737')return;
 card.append(makeSpotlightLink('Case spotlight:','Most voters said yes. Why didn’t it pass?',publishedSitePath("spotlights/british-columbia-electoral-reform.html")));
}

function appendMichiganFeature(card,a){
if(a.id!=='featured-michigan-covid-2020')return;
const box=document.createElement('section');box.className='featured-case';box.setAttribute('aria-label','Featured story: Michigan Citizens’ Panel on COVID-19');
const tag=document.createElement('p');tag.className='featured-kicker';tag.textContent='Featured documentary · Michigan, 2020';
const title=document.createElement('h4');title.textContent='Thirty strangers take on a divided state’s pandemic response';
const teaser=document.createElement('p');teaser.className='featured-teaser';teaser.textContent='Chosen by lottery, 30 residents worked through their differences and produced 12 recommendations. Watch their story.';
const toggle=document.createElement('button');toggle.type='button';toggle.className='featured-expand';toggle.textContent='Expand story +';toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-controls','featured-michigan-story');
const body=document.createElement('div');body.id='featured-michigan-story';body.className='featured-body';body.hidden=true;
for(const [label,text]of released("value48")){const p=document.createElement('p'),strong=document.createElement('strong');strong.textContent=label+'. ';p.append(strong,document.createTextNode(text));body.append(p)}
const link=document.createElement('a');link.href='https://goodbyepoliticians.movie/';link.textContent='Watch Goodbye Politicians, Hello Democracy ↗';link.target='_blank';link.rel='noopener noreferrer';link.setAttribute('data-map-source','');
const note=document.createElement('p');note.className='featured-note';note.textContent='Free · 76 minutes · No signup. Documentary by the organising nonprofit OF BY FOR; its account of official responses is attributed to the filmmakers.';body.append(link,note);box.append(tag,title,teaser,toggle,body);card.append(box);
toggle.onclick=()=>{const expanded=toggle.getAttribute('aria-expanded')!=='true';toggle.setAttribute('aria-expanded',String(expanded));body.hidden=!expanded;teaser.hidden=expanded;box.classList.toggle('is-expanded',expanded);toggle.textContent=expanded?'Collapse story −':'Expand story +'};
}

let sidebarFocus=null;
// Sidebar navigation frames recognizable geography; it does not change an event's remit.
function sidebarContextView(scene,a,p,bounds){
 const contextBox=context.sidebarContext?.[a.map_key==='uk:GBR'?'country:GBR':a.map_key]?.bounds;
 let b=contextBox?{x:contextBox[0],y:contextBox[1],w:contextBox[2],h:contextBox[3]}:bounds?{x:p.x-bounds.w/2,y:p.y-bounds.h/2,...bounds}:{x:p.x-18,y:p.y-12,w:36,h:24};
 const cx=b.x+b.w/2,cy=b.y+b.h/2,w=Math.max(18,b.w*1.22),h=Math.max(12,b.h*1.22);
 // Include the actual marker even when it sits just outside coarse boundary geometry.
 const x=Math.min(cx-w/2,p.x-2),y=Math.min(cy-h/2,p.y-2);
 const target=fit({x,y,w:Math.max(cx+w/2,p.x+2)-x,h:Math.max(cy+h/2,p.y+2)-y},scene),v=scene.view;
 // Keep useful zoom, but always pan to the selected location.
 if(v.w>=target.w*.65&&v.w<=target.w*1.3)return {x:p.x-v.w/2,y:p.y-v.h/2,w:v.w,h:v.h};
 target.x=p.x-target.w/2;target.y=p.y-target.h/2;
 return target;
}
function cancelSidebarMotion(scene){if(scene)scene.sidebarMotion=(scene.sidebarMotion||0)+1}
function animateSidebarView(scene,target){
 cancelSidebarMotion(scene);const token=scene.sidebarMotion,start={...scene.view};
 const apply=v=>{scene.view=v;scene.svg.setAttribute('viewBox',`${v.x} ${v.y} ${v.w} ${v.h}`);draw()};
 if(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){apply(target);return}
 let began;
 const frame=now=>{
  if(token!==scene.sidebarMotion)return;
  if(!Number.isFinite(now)){apply(target);return} // nonvisual renderers
  if(began===undefined)began=now;
  const t=Math.min(1,(now-began)/450),e=t*t*(3-2*t),v={};
  for(const k of ['x','y','w','h'])v[k]=start[k]+(target[k]-start[k])*e;
  apply(v);if(t<1)requestAnimationFrame(frame);
 };
 requestAnimationFrame(frame);
}

function pulseSelectedRegion(a,animate=true){
 root.querySelectorAll('.regional-selection-feedback').forEach(p=>{p.classList.remove('regional-selection-feedback','regional-selection-pulse')});
 if(!['regional','national'].includes(a.level)&&!a.map_key?.startsWith('region:'))return;
 const outlineKey=a.level==='national'&&a.country_code?'country:'+a.country_code:a.map_key;
 const paths=[...root.querySelectorAll('path[data-map-key]')].filter(p=>p.dataset.mapKey===outlineKey);
 for(const p of paths){p.dataset.feedbackOwner=a.map_key;p.classList.add('regional-selection-feedback');if(animate){p.getBoundingClientRect();p.classList.add('regional-selection-pulse')}}
}
function selectSidebarEvent(a){
 cancelSidebarMotion(main);cancelSidebarMotion(detail);
 main.spoke=null;main.spokeKeys=[];main.page=0;
 detail.spoke=null;detail.spokeKeys=[];detail.page=0;detail.returnState=null;
 detailPanel.hidden=true;
 sidebarFocus={id:a.id,key:a.map_key};
 pulseSelectedRegion(a);
 root.querySelectorAll('.sidebar-event-select').forEach(b=>{const yes=b.dataset.eventId===a.id;b.setAttribute('aria-pressed',String(yes));b.closest('.case').classList.toggle('sidebar-selected',yes)});
 const scene=detail.svg&&!detailPanel.hidden?detail:main;
 const shapes=[...scene.svg.querySelectorAll('[data-map-key]')].filter(el=>el.dataset.mapKey===a.map_key);
 const dot=shapes.find(el=>el.matches('circle.city-marker'));let p=null,bounds=null;
 const region=context.regions.find(r=>r[8]===a.country_code&&('region:'+r[8]+':'+r[0])===a.map_key);
 if(dot)p=markerPoint(dot);
 else if(region){p={x:(region[1]+region[3])/2,y:(region[2]+region[4])/2};bounds={w:region[3]-region[1],h:region[4]-region[2]}}
 else{const path=shapes.find(el=>el.tagName.toLowerCase()==='path');if(path&&typeof path.getBBox==='function'){const b=path.getBBox();if(b.width>0&&b.height>0)p={x:b.x+b.width/2,y:b.y+b.height/2};bounds={w:b.width,h:b.height}}}
 // Country shapes may include distant territories; use the established home-country frame.
 const homeContext=a.map_key.startsWith('country:')||a.map_key==='uk:GBR'?context.sidebarContext?.[a.map_key==='uk:GBR'?'country:GBR':a.map_key]?.bounds:null;
 if(homeContext){p={x:homeContext[0]+homeContext[2]/2,y:homeContext[1]+homeContext[3]/2};bounds={x:homeContext[0],y:homeContext[1],w:homeContext[2],h:homeContext[3]}}
 // Unlocated records have no marker. Use country context without inventing an event location.
 if(!p){const country=[...scene.svg.querySelectorAll('path[data-hover-country]')].find(el=>el.dataset.hoverCountry===a.country_code&&!el.classList.contains('regional'));if(country&&typeof country.getBBox==='function'){const b=country.getBBox();if(b.width>0&&b.height>0){p={x:b.x+b.width/2,y:b.y+b.height/2};bounds={w:b.width,h:b.height};sidebarFocus.key='country:'+a.country_code}}}
 let note=pick('sidebar-location-note');if(!note){note=document.createElement('p');note.id='sidebar-location-note';note.setAttribute('role','status');pick('map-stage').after(note)}
 note.textContent=worldwideRecord(a)?'Worldwide scope. No location pin.':comparisonRecord(a)?(publicLocationCopy(a)||'Selected: '+displayCardTitle(a)):a.map_key.startsWith('inventory:')?'The map shows the country. This event has no location pin.':p?'Selected: '+displayCardTitle(a):'No location pin for this event.';
 if(p)animateSidebarView(scene,sidebarContextView(scene,a,p,bounds));
 draw();
}

// Editorial rule: surface the public question first. Extract whole, existing sentences;
// leave the underlying account, qualifiers, credits and source URLs intact.
const caseLeadOverrides = released("caseLeadOverrides");
const noAutoFollow=new Set(['3b7187a7dd7b','sfb-1438','sfb-1482','sfb-233']);
const leadFeatureIds=new Set(['93ec79569ae6','9dd49f54f3d7','new51-a688025e7b2d','sfb-737','featured-michigan-covid-2020','md-38fcc00b5e6e','proposal-greater-manchester-citizens-assembly-858']);
const splitCardSentences=typeof Intl.Segmenter==='function'?new Intl.Segmenter('en',{granularity:'sentence'}):null;
const cardSentences=text=>(splitCardSentences?[...splitCardSentences.segment(text)].map(x=>x.segment):text.split(/(?<=[.!?])\s+(?=[A-Z])/)).map(s=>s.trim()).filter(Boolean);
function cardLeadFor(a,{local=false}={}){
 if(comparisonRecord(a))return {lead:a.event_question};
 if(!local&&leadFeatureIds.has(a.id))return null;
 if(!local&&Object.hasOwn(caseLeadOverrides,a.id))return caseLeadOverrides[a.id];
 const text=(local?a.summary:a.event_summary)||'';
 if(text.trim().split(/\s+/).length<(local?61:65))return null;
 const sentences=cardSentences(text);
 // Don't lift a sentence that depends on earlier context or carves an unqualified claim out of a caveat.
 const standalone=s=>s.length<=330&&!/^(?:they|it|these|those|this|that|its|their|there|however|instead|also|both|once|respectively|as a result|the former|the latter|the same|the other)\b/i.test(s)&&!s.endsWith(':')&&/^[„“"‘'\p{Lu}\d]/u.test(s)&&!(/^(?:this|the|a) (?:map|entry|record|listing|source|database|archive|catalogue|retrospective|study)\b/i.test(s));
 const subject=/\b(?:residents?|citizens?|participants?|members?|jurors?|jury|juries|panell?ists?|panels?|assembl(?:y|ies)|forum|council|convention|deliberat\w+|planning cells?|polls?|workshops?|consultation|committee|process|organizers?|organisers?|cohort)\b/i;
 const task=/\b(?:(?:convened|met|asked|gathered|brought together|commissioned|selected|held|appointed|organis\w+|organiz\w+|invited|charged|tasked|formed|used)\b.{0,180}\bto (?:consider|examine|advise|assess|weigh|decide|discuss|deliberate|review|develop|propose|explore|recommend|help shape|debate|identify|investigate|answer|evaluate|study|address|compare|prioriti[sz]e|consider how|set|shape|inform)\b|(?:consider(?:ed|ing|s)|discuss(?:ed|ing|es)|examin(?:ed|es|ing)|deliberat(?:ed|es|ing)|debat(?:ed|es|ing)|weigh(?:ed|ing|s)|explor(?:ed|es|ing)|focused|advis(?:ed|es|ing)|assess(?:ed|es|ing)|review(?:ed|ing|s)) (?:on |about |the |how |whether |what |which |several |options |proposals |ways |future |local |public |national |city |both |a |an )|(?:citizens’ assembly|citizens’ jury|planning cells?|deliberative poll|public consultation|residents’ panel|citizens’ council) (?:on|about|concerning) \S)/i;
 const sourceCaveat=/\b(?:not (?:verified|documented|confirmed|recovered)|unverified|was reported as|may have|not clear|could not confirm|not establish|not known|exact (?:date|location|attendance)|catalogue (?:lists|records)|secondary source|public file does not)\b/i;
 const topic=/\b(?:what|how|when|where|which|whether)\b|\b(?:on|about|concerning|recommendations? (?:on|about|for)|(?:to|for) (?:prepar\w+|design\w+|draft\w+|redesign\w+|shap\w+)|priorities for) \S/i;
 const processOnly=/\b(?:considered options|discussed options in|considered (?:the )?(?:options|proposals|issues|evidence)\s*[.,;]|deliberated in (?:facilitated |small )?groups|planning cells? (?:on|about) \d{1,2} \p{Lu}[a-z]+|workshops? on \d{1,2} \p{Lu}[a-z]+|polls? on \d{1,2} \p{Lu}[a-z]+)\b/iu;
 const contextual=s=>/^(?:They|The (?:group|members|panel|assembly|residents|participants|jury|jurors|convention))\s+(?:considered|discussed|examined|deliberated on|weighed|explored|asked|looked at|developed proposals on|made recommendations on|compared|assessed|called for|debated)\b/.test(s);
 const meaningful=s=>!processOnly.test(s)&&!sourceCaveat.test(s)&&!/\b(?:discussed|considered) (?:the )?(?:results|issues) in\b|\bdiscussed the results\b/i.test(s);
 const reportedOutcome=/\b(?:(?:implementation|policy adoption|follow-through) (?:remains? (?:unverified|unclear)|has not been (?:verified|documented))|(?:reviewed sources|available sources|published sources|the (?:case|organizer’s|organiser’s|published|available) (?:report|account|record)) (?:do not|does not) (?:establish|document|show|verify) (?:whether|policy|government|council|implementation|adoption))\b/i;
 const direct=s=>standalone(s)&&subject.test(s)&&meaningful(s)&&(task.test(s)||(/\b(?:asked|set out|commissioned|focused on|tasked with|discussed|examined|developed (?:recommendations|proposals)|sought input|addressed|compared|gave advice|wanted to|provided advice)\b/i.test(s)&&topic.test(s)));
 const i=sentences.findIndex(s=>direct(s));
 const k=sentences.findIndex(s=>s.length<=250&&contextual(s)&&meaningful(s)&&!/^They\b/.test(s)&&topic.test(s));
 const leadIndex=i>=0?i:k;
 if(leadIndex<0)return null;
 const lead=sentences[leadIndex];
 if(noAutoFollow.has(a.id))return {lead};
 // Only promote explicit status or outcome lines; never recast a recommendation as implementation.
 const officialChange=/\b(?:parliament|voters|(?:city|municipal|regional|provincial|borough|elected|local) council|(?:the|national|regional|city) government|(?:the|a) referendum|(?:the|a) (?:law|legislature|minist\w+)|(?:the|a) official response)\b.{0,110}\b(?:approved|adopted|rejected|accepted|authorized|endorsed|enacted|signed|passed|published its response|placed (?:it|.{0,28}) on the ballot|voted|committed to|promises? to|ruled out)\b/i;
 const mandate=/\b(?:cannot (?:set|pass|enact|bind|change|implement)|could not (?:enact|pass|bind|adopt)|did not (?:control|hold (?:power|authority|a vote)|possess (?:power|authority)|have (?:any |the )?(?:power|authority))|(?:were|was|are|is) (?:advisory only|not binding)|had no (?:formal |legal |direct |decision-making )?(?:authority|power)|retained (?:final|decision-making|the final|control|authority))\b/i;
 const qualifying=/\b(?:not (?:proof|evidence|verified|established|necessarily)|does not (?:show|establish|prove|mean)|did not (?:mean|establish)|remains? (?:unclear|unverified|unconfirmed)|not all|in full|rather than (?:proof|implementation)|implementation (?:is |was )?(?:unverified|unclear|remains))\b/i;
 const j=sentences.findIndex((s,k)=>k>leadIndex&&standalone(s)&&officialChange.test(s)&&!sourceCaveat.test(s)&&!/\b(?:would|could|if|propos(?:ed|al) to establish|invited to)\b/i.test(s));
 const q=sentences.findIndex((s,k)=>k>leadIndex&&standalone(s)&&mandate.test(s));
 let follow;
 if(j>=0){
  const caveat=sentences.slice(j+1,j+3).find(s=>qualifying.test(s)&&s.length<=240);
  follow=[/\b(?:committed to|promises? to)\b/i.test(sentences[j])?'What was promised':'What happened next',sentences[j]+(caveat?' '+caveat:'')];
 }else if(q>=0){follow=['What they could decide',sentences[q]];}
 else if(!local&&a.status==='completed'){
  const outcome=sentences.slice(leadIndex+1).find(s=>standalone(s)&&reportedOutcome.test(s));
  if(outcome)follow=['What happened next',outcome];
 }
 const recruitment=/^(?:(?:Recruitment|Participant selection) (?:used|combined|began|started|drew|relied|was|took)|(?:Organisers|Organizers|The city|The municipality|The organisers|The organizers) (?:sent|mailed|drew|invited|recruited|randomly selected)|(?:A|The) (?:stratified|random|lottery|two-stage|civic lottery|representative) (?:sample|draw|process)|Invitations (?:went|were sent))\b/;
 const methodLines=sentences.filter((s,k)=>k!==leadIndex&&standalone(s)&&recruitment.test(s)&&/\b(?:lottery|random\w*|stratif\w*|sample|quota|draw)\b/i.test(s));
 const caveatedRecruitment=sentences.some(s=>/\b(?:not all|not every|not (?:a |an |entirely |fully |uniformly )?(?:random\w*|lottery\b)|mixed (?:recruitment|participation|process)|non-random|separate (?:open|voluntary)|selection (?:remains|is unclear|could not)|selection.{0,40}(?:unverified|not (?:verified|recovered|documented))|not evidence of|not proof of|not necessarily)\b/i.test(s));
 const method=!local&&!caveatedRecruitment&&a.sortition_status==='documented_random_selection'&&methodLines.length>=1&&methodLines.join(' ').length>=145&&methodLines.join(' ').length<=430?methodLines.join(' '):null;
 return {lead,follow,method};
}
function storyHook(lead){
 const first=cardSentences(lead)[0];
 if(first&&first!==lead&&first.length<=175)return first;
 if(lead.length<=125||lead.endsWith('?')||!/\b(?:met|convened|took part|came together|brought together|gathered|selected|invited)\b/i.test(lead))return lead;
 const m=lead.match(/\bto (?:consider|examine|discuss|deliberate on|explore|advise on|review|study)\s+(.{18,130})[.]$/i);
 if(!m||/\b(?:not|unverified|unclear|instead|but|although|however|despite|would have|could have)\b/i.test(lead))return lead;
 const t=m[1].trim();
 if(!t||t.includes(';')||/\b(?:they|their|former|latter|these|those)\b/i.test(t))return lead;
 return t[0].toLocaleUpperCase('en')+t.slice(1)+(t.endsWith('?')?'':'.');
}
// The feed's one-line summary for a card, shown under its title whether it is open or closed.
// It may replace the opened card's intro with one that doesn't repeat it (lead: text), or
// drop the intro (lead: null). A feed without summaries leaves cards as they were.
const cardSummaries=options.cardSummaries&&typeof options.cardSummaries==='object'?options.cardSummaries:{};
function cardSummaryFor(id){
 const item=Object.hasOwn(cardSummaries,id)?cardSummaries[id]:null;
 return typeof item?.line==='string'&&item.line.trim()?item:null;
}
function appendCardSummary(h,a){
 const summary=cardSummaryFor(a.id);if(!summary)return;
 const line=document.createElement('span');line.className='card-summary';line.textContent=summary.line;h.append(line);
}
// Cases listed twice become one card. The feed names the card that stayed, so old links open it.
const mergedCards=options.mergedCards&&typeof options.mergedCards==='object'?options.mergedCards:{};
function currentCardId(id){
 const kept=id&&Object.hasOwn(mergedCards,id)?mergedCards[id]:null;
 return typeof kept==='string'&&kept?kept:id;
}
function appendCaseLead(card,brief,label){
 if(!brief)return;
 const block=document.createElement('div');block.className='case-brief';
 const heading=document.createElement('p'),strong=document.createElement('strong');
 strong.textContent=label+': ';heading.append(strong,document.createTextNode(storyHook(brief.lead)));block.append(heading);
 card.append(block);
}

const storySpecific=released("storySpecific");
const nieuwegeinFollowup=released("nieuwegeinFollowup");
const outcomeSources=released("outcomeSources");
const storyCaveat=s=>/\b(?:but|although|however|not all|not necessarily|only|unverified|did not|does not|no evidence|no confirmed|remain(?:s|ed)? (?:unknown|unclear|unverified)|not (?:known|recovered|verified|established|confirmed))\b/i.test(s);
const storyActor='(?:members?|participants?|citizens?|residents?|juro(?:r|rs)|the (?:group|panel|assembly|convention|forum|jury|council))';
const storyAdvice=new RegExp('^(?:'+storyActor+released("value49"),'i');
const storyAdviceObject=/\b(?:recommendations?|proposals?|priorities|action plan|advice|report|guidelines|principles|measures|options|verdict|reforms?)\b/i;
const storyPolicy=/\b(?:recommendations?|proposals?|measures?|plan|ordinance|vision|report|referendum|motions?|recommendation|bill|framework|law|policy|changes|funding|projects?|programme|program)\b.{0,110}\b(?:was|were|has been|have been)\s+(?:(?:formally|later|subsequently|partly|partially|unanimously)\s+){0,2}(?:approved|adopted|passed|enacted|rejected|accepted|funded|implemented|put to (?:a |the )?vote|placed on (?:a |the )?ballot)\b|\b(?:municipal executive|(?:city|municipal|regional|provincial|borough|local) council|parliament|voters|government|ministry)\b.{0,40}\b(?:approved|adopted|passed|enacted|rejected|authorized|implemented|funded|accepted|responded to)\b/i;
const storyRecruitment= s=>{
 if(/\b(?:lottery|random\w*|sortition|stratif\w*|quotas?|demographic\w*|recruit\w*|invitations?)\b/i.test(s)&&/\b(?:select\w*|chose|chosen|invite\w*|recruit\w*|drawn|drew|sampl\w*|lottery|sortition|volunteer\w*)\b/i.test(s)){
  if(/\b(?:asked|advis\w*|assess\w*|examin\w*|explor\w*|review\w*|help shape|concerning|to develop|to compare|to consider|to address|recommend\w*|adopt\w*|approv\w*|enact\w*|legislat\w*|deliberat\w*|consider\w*|discuss\w*|examin\w*|propos\w*|weigh\w*|decid\w*|report(?:ed)? that)\b/i.test(s))return false;
  return true;
 }
 return /^(?:Selected membership|These figures (?:refer|describe)|This is selected membership|Other residents and organizations supplied input without becoming additional assembly members)\b/i.test(s);
};
// Source-checked copy takes precedence over inferred paragraph order.
const editedEventStories=Object.freeze({...options.editedEventStories,...released("value50"),...released("value51"),"proposal-global-citizens-assembly-ai":released("value52"),...(options.editedEventStories?.[akronHousingCaseId]?{[akronHousingCaseId]:{...options.editedEventStories[akronHousingCaseId],paragraphs:released("value53")}}:{}),'wwviews2015-context-qu-bec':released("value54")});
delete options.editedEventStories;
const plainEnglishStoryOverrides=Object.freeze(released("value55"));
const retrospectiveEditorialStories=Object.freeze(released("value56"));
function storyParts(a,{local=false}={}){
 const edited=!local&&(retrospectiveEditorialStories[a.id]||plainEnglishStoryOverrides[a.id]||a.story_override||editedEventStories[a.id]);
 if(edited)return {brief:{lead:edited.lead},sentences:[],method:[],legacy:false,edited};
 const text=((local?a.summary:a.event_summary)||'').trim(), sentences=cardSentences(text);
 const previous=cardLeadFor(a,{local});
 if(!local&&leadFeatureIds.has(a.id))return {brief:null,sentences,method:[],legacy:true};
 const methodSet=new Set(sentences.filter(storyRecruitment));
 const standalone=s=>!!s&&s.length<=345&&!/^(?:therefore|this|that|they|it|its|these|those|such|their|however|in contrast|as a result|the latter|the former)\b/i.test(s);
 const clearPurpose=s=>standalone(s)&&!methodSet.has(s)&&/\b(?:residents?|citizens?|members?|participants?|panel|jury|community|forum|assembly|convention|planning cells|workshops?|deliberati\w+|poll|governments?|council)\b/i.test(s)&&/\b(?:set (?:their|its) own agenda|developed (?:their|its) own agenda|asked (?:how|whether|what|which)|how (?:to|could|should)|what (?:to|should)|whether (?:to|the)|(?:asked|tasked|charged) (?:the |a )?[^.]{1,75} to (?:consider|decide|study|review|advise|recommend|develop|assess|propose|prioriti[sz]e|examine))\b/i.test(s);
 const opening=sentences.slice(0,2).join(' ');
 const fallback=sentences.find(clearPurpose)||sentences.find(s=>standalone(s)&&!methodSet.has(s)&&/\b(?:assessed?|weighed|examined|focused on|addressed|considered|discussed|deliberat\w+ (?:on|about))\s+(?:(?:the|its|their) )?(?:future of|ways to|how|whether|what|proposals for|options for|competing|several|a fair|.{1,80}(?:reform|plan|policy|development|budget|change|strategy))\b/i.test(s)&&!/\b(?:facilitated groups|municipal procedures|the results|expert evidence|the recommendations|the document)\b/i.test(s));
 const brief=(!local&&storySpecific[a.id])||previous||(fallback&&sentences.length>=3?{lead:fallback}:null);
 let clean=brief?{...brief}:null;
 const namedQuestion=sentences.slice(0,4).find(x=>/^[“‘"']?(?:How (?:can|could|should|might|do|does|would)|What (?:can|could|should|would|are|is)|Which (?:of|option))\b[^.?!]{8,170}\?[”’"']?$/.test(x));
 if(clean&&namedQuestion&&!storySpecific[a.id])clean.lead=namedQuestion.replace(/^[“‘"']|[”’"']$/g,'');

 if(clean?.lead&&methodSet.has(clean.lead)){
  if(fallback&&!methodSet.has(fallback))clean={...clean,lead:fallback};
  else if(previous)methodSet.delete(clean.lead);
  else clean=null;
 }
 if(clean&&(!clean.follow||clean.follow[0]==='What they could decide')&&!clean.plainResult&&sentences.length>=3){
  const leadIndex=sentences.indexOf(clean.lead);
  const gate=sentences.findIndex((s,k)=>k!==leadIndex&&standalone(s)&&!methodSet.has(s)&&storyPolicy.test(s)&&!/^(?:Not|No|Whether|Instead of|Acceptance of|The evidence|The sources|The recovered record)\b/i.test(s)&&!/\b(?:would|could|propos(?:es|ed|al) to|planned to|expected to|asked to|if)\b/i.test(s));
  const outs=sentences.map((s,k)=>[s,k]).filter(([s,k])=>k!==leadIndex&&standalone(s)&&!methodSet.has(s)&&storyAdvice.test(s)&&storyAdviceObject.test(s)&&!/\b(?:draft|would|could|plan(?:ned)? to|expected to|in small groups)\b/i.test(s));
  const rank=s=>(/\b(?:including|such as|covering|calling for|on topics|on housing|on transport)\b/i.test(s)?4:0)+(s.length>95?2:0)+(/\b(?:also|further)\b/i.test(s)?-2:0);
  outs.sort((a,b)=>rank(b[0])-rank(a[0]));const out=outs[0]?.[1]??-1;
  const transfer=sentences.findIndex((s,k)=>k!==leadIndex&&standalone(s)&&!methodSet.has(s)&&/\b(?:report|recommendations|proposals|advice|results)\b.{0,35}\b(?:went to|was sent|were sent|was presented|were presented|was submitted|were submitted|was delivered|were delivered|was published|were published)\b/i.test(s)&&!/\b(?:would|planned|could|expected)\b/i.test(s));
  const index=gate>=0?gate:out>=0?out:transfer;
  if(index>=0){
   const fact=sentences[index], next=sentences[index+1];
   const qualification=next&&storyCaveat(next)&&!methodSet.has(next)&&next.length<=255&&/\b(?:proposals?|recommendations?|implementation|adoption|policy|authority|binding|delivered|powers?|decision|plan)\b/i.test(next)?next:'';
   if(!clean.lead.includes(fact))clean.follow=[gate>=0||index===transfer?'What happened next':'What they recommended',fact+(qualification?' '+qualification:'')];
  }
 }
 // Keep compact records compact, unless a substantive fact is actually buried.
 if(!previous&&!(a.id in storySpecific)&&clean&&opening.includes(clean.lead)&&!clean.follow)clean=null;
 const shouldNest=!!clean||sentences.length>=3||!sentences.length||!!a.selection_method;
 const method=shouldNest?[...methodSet]:[];
 if(!local&&shouldNest){
  const extra=a.selection_method||(a.sortition_status==='mixed_random_and_nonrandom'?'This event has a documented random-selection component. Not every participant or phase necessarily used a lottery.':'');
  if(extra&&!method.some(s=>s.includes(extra)))method.push(extra);
 }
 // If a selection sentence introduces a later dependent caveat, keep the pair together.
 if(method.length)for(let i=1;i<sentences.length;i++){
  const s=sentences[i];
  if(method.includes(sentences[i-1])&&!method.includes(s)&&/^(?:That (?:figure|number)|These (?:figures|numbers)|This (?:figure|number|sample|selection|does not establish a second)|The (?:selected group|smaller participating group)|Of (?:these|those))\b/i.test(s)&&!storyPolicy.test(s))method.splice(method.indexOf(sentences[i-1])+1,0,s);
 }
 return {brief:clean,sentences,method,legacy:false};
}
const eventSourceGuides=Object.freeze(released("value57"));
// Keep the reading and recruitment disclosures independently expandable.
// Give each citation URL one home per card. Keep page anchors and links worked
// into a sentence where they help; file standalone report links under Sources.
// An editorially chosen story preview, not an automatic decoration on every card.
const fullStoryPreviews=Object.freeze({
 "md-3bf28954325d":{src:publishedSitePath("assets/toritama-smoke-preview.webp"),credit:'Still from Delibera Brasil’s Toritama film'}
});
// Make an opened story readable without using scrollIntoView, which can move the page.
let holdStorySidebarFocus=()=>{};
function storyScrollDelta(summaryTop,storyBottom,visibleTop,visibleBottom,nextRowBottom){
 const inset=12, room=visibleBottom-visibleTop;
 if(room<72)return 0;
 const wholeStoryFits=storyBottom-summaryTop<=room-2*inset;
 if(!wholeStoryFits)return Math.max(0,summaryTop-visibleTop-inset);
 const end=nextRowBottom>=storyBottom&&nextRowBottom-summaryTop<=room-2*inset
  ?nextRowBottom:storyBottom;
 return end<=visibleBottom?0:end-visibleBottom+inset;
}
function nextCardLineBottom(details){
 for(let row=details.nextElementSibling;row;row=row.nextElementSibling){
  const line=row.matches('details')?row.querySelector(':scope > summary'):
   row.matches('a,button')?row:null;
  if(line?.getClientRects().length&&getComputedStyle(line).visibility==='visible')
   return line.getBoundingClientRect().bottom;
 }
}
// When a secondary section fits, reveal it with the smallest possible move.
function secondaryDisclosureDelta(headingTop,contentBottom,visibleTop,visibleBottom,nextRowBottom){
 const room=visibleBottom-visibleTop,inset=12;
 if(room<72)return 0;
 if(contentBottom-headingTop>room-2*inset)return headingTop-visibleTop-inset;
 if(headingTop<visibleTop)return headingTop-visibleTop-inset;
 const end=nextRowBottom>=contentBottom&&nextRowBottom-headingTop<=room-2*inset
  ?nextRowBottom:contentBottom;
 if(end<=visibleBottom)return 0;
 return Math.min(end-visibleBottom+inset,headingTop-visibleTop);
}
function revealCardDisclosure(details,fullStory=true){
 requestAnimationFrame(()=>{
  if(!details.isConnected||!details.open)return;
  const summary=details.querySelector(':scope > summary');
  const panel=details.closest('.case-panel');
  if(!summary||!panel)return;
  const box=panel.getBoundingClientRect(), viewport=window.visualViewport;
  const top=Math.max(box.top+panel.clientTop,viewport?.offsetTop||0);
  const bottom=Math.min(box.top+panel.clientTop+panel.clientHeight,(viewport?.offsetTop||0)+(viewport?.height||window.innerHeight));
  const content=details.getBoundingClientRect(),heading=summary.getBoundingClientRect();
  const cue=nextCardLineBottom(details);
  const delta=fullStory
   ?storyScrollDelta(heading.top,content.bottom,top,bottom,cue)
   :secondaryDisclosureDelta(heading.top,content.bottom,top,bottom,cue);
  const target=Math.max(0,Math.min(panel.scrollHeight-panel.clientHeight,panel.scrollTop+delta));
  if(Math.abs(target-panel.scrollTop)<2)return;
  const soft=!window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  holdStorySidebarFocus();
  panel.scrollTo({top:target,behavior:soft?'smooth':'instant'});
 });
}
const closingSingleDisclosure=new WeakMap();
function singleCardCloseTop(start,max,cardTop,cardHeight,paneHeight){
 const pad=12;
 if(cardHeight+2*pad>paneHeight)return Math.min(start,max);
 const floor=cardTop+cardHeight+pad-paneHeight,ceiling=cardTop-pad;
 return Math.max(0,Math.min(max,Math.max(floor,Math.min(start,ceiling))));
}
function softenSingleDisclosureClose(details){
 const card=details.closest('.case'),pane=details.closest('.case-panel');
 if(!details.open||!card||!pane||list.querySelectorAll(':scope > .case').length!==1||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches)return false;
 const prior=closingSingleDisclosure.get(pane);
 if(prior?.details===details)return true;
 prior?.finish();
 const summary=details.querySelector(':scope > summary');
 if(!summary)return false;
 const css=getComputedStyle(details),summaryCss=getComputedStyle(summary);
 const px=(style,key)=>parseFloat(style[key])||0;
 const from=details.getBoundingClientRect().height;
 const to=summary.getBoundingClientRect().height-px(summaryCss,'borderBottomWidth')+
          px(css,'borderTopWidth')+px(css,'borderBottomWidth')+px(css,'paddingTop')+px(css,'paddingBottom');
 if(from-to<8)return false;
 const start=pane.scrollTop, paneTop=pane.getBoundingClientRect().top+pane.clientTop;
 const cardBox=card.getBoundingClientRect(),heightLoss=from-to;
 const end=singleCardCloseTop(start,Math.max(0,pane.scrollHeight-heightLoss-pane.clientHeight),
                         start+cardBox.top-paneTop,cardBox.height-heightLoss,pane.clientHeight);
 const oldHeight=details.style.height,oldSizing=details.style.boxSizing,oldOverflow=details.style.overflow,oldAnchor=pane.style.overflowAnchor;
 details.style.boxSizing='border-box';details.style.height=from+'px';details.style.overflow='clip';pane.style.overflowAnchor='none';
 closingSingleDisclosure.set(pane,{details,finish});holdStorySidebarFocus();
 let began,frame;
 function finish(){
  cancelAnimationFrame(frame);
  details.open=false;
  details.style.height=oldHeight;details.style.boxSizing=oldSizing;details.style.overflow=oldOverflow;
  pane.style.overflowAnchor=oldAnchor;closingSingleDisclosure.delete(pane);
 }
 function step(now){
  if(!details.isConnected||!details.open){finish();return;}
  began??=now;
  const t=Math.min(1,(now-began)/520), progress=t*t*(3-2*t);
  details.style.height=(from-heightLoss*progress)+'px';
  pane.scrollTop=start+(end-start)*progress;
  if(t<1)frame=requestAnimationFrame(step);
  else finish();
 }
 frame=requestAnimationFrame(step);
 return true;
}
list.addEventListener('click',e=>{
 const summary=e.target.closest?.('details.event-story > summary, details.more-sources > summary, details.meeting-location-sources > summary');
 if(e.defaultPrevented||!summary?.closest('.case'))return;
 const details=summary.parentElement;
 const fullStory=details.classList.contains('event-story')&&summary.textContent.trim()==='Full story';
 if(!fullStory&&!details.matches('details.more-sources:not(.map-event-credits), details.meeting-location-sources'))return;
 if(!details.open){
  closingSingleDisclosure.get(details.closest('.case-panel'))?.finish();
  revealCardDisclosure(details,fullStory);
 }else if(softenSingleDisclosureClose(details))e.preventDefault();
});
function addFullStoryPreview(details,summary,eventId){
 if(!showPhotos)return;
 const item=fullStoryPreviews[eventId];
 if(summary.textContent!=='Full story'||!item)return;
 const button=document.createElement('button'),img=document.createElement('img');
 button.type='button';button.className='full-story-preview-button';
 button.title=item.credit;button.setAttribute('aria-label','Toggle Full story');
 const sync=()=>button.setAttribute('aria-expanded',String(details.open));
 details.addEventListener('toggle',sync);sync();
 button.onclick=()=>{if(details.open&&softenSingleDisclosureClose(details))return;details.open=!details.open;sync();if(details.open)revealCardDisclosure(details);};
 img.className='full-story-preview';
 img.width=120;img.height=58;img.alt='';img.loading='lazy';img.decoding='async';
 img.addEventListener('error',()=>button.remove(),{once:true});img.src=item.src;
 button.append(img);details.before(button);details.classList.add('has-full-story-preview');
}
function mapVideoThumbnail(url){
 if(url.href===akronFilmUrl)return {key:akronFilmUrl,src:new URL('assets/akron-assembly-film-preview.svg', document.baseURI).href};
 const host=url.hostname.replace(/^www\./,'');
 const path=url.pathname.split('/').filter(Boolean);
 let id='';
 if(host==='youtu.be')id=path[0]||'';
 else if(host==='youtube.com'||host==='m.youtube.com'||host==='youtube-nocookie.com'){
  id=path[0]==='watch'?url.searchParams.get('v')||'':['shorts','embed','live'].includes(path[0])?path[1]||'':'';
 }else if(host==='civilnet.am'&&/^\/en\/video\/694494\/?$/.test(url.pathname))id='41QVJiMLIgo';
 else if(host==='tf1info.fr'&&url.pathname.endsWith('-2115661.html'))return released("value58");
 if(/^[A-Za-z0-9_-]{11}$/.test(id))return {key:id,src:'https://i.ytimg.com/vi/'+id+'/mqdefault.jpg'};
 if(/\.(mp4|webm)$/i.test(url.pathname))return {key:url.href,src:''};
 return null;
}
function addVideoThumbnails(root){
 if(!showPhotos)return;
 const seen=new Set();
 for(const a of root.querySelectorAll('a[href]')){
  let url;try{url=new URL(a.href);}catch{continue;}
  if(url.protocol!=='https:')continue;
  const v=mapVideoThumbnail(url);
  if(!v||seen.has(v.key))continue;
  seen.add(v.key);
  if(a.matches('.case-video-link,.case-thumbnailed-video')||a.querySelector('img'))continue;
  const thumb=document.createElement('span'),play=document.createElement('span');
  thumb.className='map-source-video-thumb';thumb.setAttribute('aria-hidden','true');
  if(v.src){
   const img=document.createElement('img');img.width=320;img.height=180;img.loading='lazy';img.decoding='async';img.alt='';img.referrerPolicy='no-referrer';
   img.addEventListener('error',()=>{img.hidden=true;},{once:true});img.src=v.src;thumb.append(img);
  }
  play.className='map-source-video-play';play.textContent='▶';thumb.append(play);
  a.classList.add('case-thumbnailed-video');
  if(a.classList.contains('event-source-link')||!a.parentElement.textContent.trim().replace(a.textContent.trim(),'').trim()){
   const caption=document.createElement('span');caption.append(...a.childNodes);a.append(thumb,caption);
   a.classList.add('map-source-video-row');
  }else a.prepend(thumb,document.createTextNode(' '));
 }
}
function consolidateCardSources(card,catalogue=null){
 const listDetails=[...card.querySelectorAll(':scope > details.more-sources:not(.selection-detail):not(.map-event-credits)')].filter(d=>
   /^(?:More sources|Sources|Title and sources)(?:\s*\(|$)/i.test(d.querySelector(':scope > summary')?.textContent||''));
 const direct=[...card.querySelectorAll(':scope > a.event-source-link')].filter(a=>a.hasAttribute('data-map-source'));
 const listed=[...listDetails.flatMap(d=>[...d.querySelectorAll(':scope > a')]),...direct];
 const inline=[...card.querySelectorAll('a[data-story-citation]')];
 const key=a=>/^https?:$/.test(a.protocol)?a.href:'';
 const groups=new Map();
 for(const a of [...listed,...inline]){
  const url=key(a);if(!url)continue;
  if(!groups.has(url))groups.set(url,[]);
  groups.get(url).push(a);
 }
 let sources=listDetails[0];
 const ensureSources=()=>{
  if(sources)return sources;
  sources=document.createElement('details');sources.className='more-sources';
  sources.append(document.createElement('summary'));
  card.insertBefore(sources,card.querySelector(':scope > .map-event-credits')||null);
  listDetails.push(sources);return sources;
 };
 const precise=a=>a.hasAttribute('data-story-citation')&&
   (a.hash.length>1||a.dataset.storyCitation==='inline');
 for(const anchors of groups.values()){
  const exact=anchors.find(precise);
  if(exact){for(const a of anchors)if(a!==exact&&(!precise(a)||a.dataset.storyCitation!=='inline'))a.remove();continue;}
  const citation=anchors.find(a=>a.hasAttribute('data-story-citation'));
  if(!citation){for(const a of anchors.slice(1))a.remove();continue;}
  const keep=anchors.find(a=>!a.hasAttribute('data-story-citation'))||citation;
  if(keep.parentElement===card||!listDetails.includes(keep.parentElement)){
   keep.classList.remove('event-inline-link');keep.classList.add('event-source-link');
   keep.removeAttribute('data-story-citation');keep.dataset.mapSource='';
   if(!keep.textContent.endsWith('↗'))keep.textContent=keep.textContent.trim()+' ↗';
   ensureSources().append(keep);
  }
  for(const a of anchors)if(a!==keep)a.remove();
 }
 if(catalogue?.childElementCount)ensureSources().append(catalogue);
 for(const details of listDetails){
  const heading=details.querySelector(':scope > summary'),count=details.querySelectorAll(':scope > a').length;
  if(!heading)continue;
  if(details.children.length===1){details.remove();continue;}
  heading.textContent=count?'Sources ('+count+')':catalogue?.parentElement===details?'Sources':'Original title';
 }
 addVideoThumbnails(card);
}

function placeStoryAndSelection(card,story,before=null){
 const selection=story.querySelector(':scope > details.selection-detail');
 selection?.remove();
 if(story.children.length>1)card.insertBefore(story,before);
 if(selection)card.insertBefore(selection,before);
}
// Small leads ship with the sidebar; full editorial text and citations arrive
// only when a reader opens a story (or its separate selection details).
const lazyStoryShards=new Map();
function loadStoryShard(bucket){
 if(lazyStoryShards.has(bucket))return lazyStoryShards.get(bucket);
 const controller=new AbortController(),deadline=setTimeout(()=>controller.abort(),12000);
 const request=options.fetchStory(bucket,controller.signal).catch(error=>{lazyStoryShards.delete(bucket);throw error;}).finally(()=>clearTimeout(deadline));
 lazyStoryShards.set(bucket,request);return request;
}
function deferStory(card,details,parts,leadLabel,id){
 const stub=parts.edited;
 const placeholder=document.createElement('p');
 placeholder.setAttribute('role','status');placeholder.textContent='Loading story…';details.append(placeholder);
 let selection=null, selectionPlaceholder=null;
 if(stub.deferredSelection){
  selection=document.createElement('details');selection.className='more-sources selection-detail';
  const title=document.createElement('summary');title.textContent='How participants were chosen';
  selectionPlaceholder=document.createElement('p');selectionPlaceholder.setAttribute('role','status');
  selectionPlaceholder.textContent='Loading selection details…';selection.append(title,selectionPlaceholder);
  details.append(selection);
 }
 let loaded=false,pending=false;
 const start=async()=>{
  if(loaded||pending)return;
  pending=true;
  placeholder.textContent='Loading story…';
  if(selectionPlaceholder)selectionPlaceholder.textContent='Loading selection details…';
  try{
   const stories=await loadStoryShard(stub.deferredStory);
   const story=Object.hasOwn(stories,id)?stories[id]:null;
   if(!story||story.lead!==stub.lead||!Array.isArray(story.paragraphs)||
      !Array.isArray(story.selection)||Boolean(story.selection.length)!==stub.deferredSelection)
    throw new Error('Story file does not match this map revision');
   if(!card.isConnected)return;
   const contents=document.createDocumentFragment();
   appendFullStory(contents,null,{...parts,edited:story},leadLabel,id);
   const method=contents.querySelector('details.selection-detail');
   if(method&&selectionPlaceholder){
    method.querySelector('summary').remove();
    selectionPlaceholder.replaceWith(...method.childNodes);method.remove();
   }
   placeholder.replaceWith(contents);
   consolidateCardSources(card);
   loaded=true;
   if(details.open)revealCardDisclosure(details);
   else if(selection?.open)revealCardDisclosure(selection,false);
  }catch{
   lazyStoryShards.delete(stub.deferredStory);
   const retry=(el,label)=>{
    if(!el?.isConnected)return;
    const b=document.createElement('button');b.type='button';b.textContent='Try again';
    b.addEventListener('click',start);el.replaceChildren(label+' ',b);
   };
   retry(placeholder,'Story didn’t load.');retry(selectionPlaceholder,'Selection details didn’t load.');
  }finally{pending=false;}
 };
 for(const panel of [details,selection].filter(Boolean)){
  panel.addEventListener('toggle',()=>{if(panel.open)start();});
 }
}

function appendFullStory(details,body,parts,leadLabel,recordId){
 const {brief,sentences,method,legacy,edited}=parts;
 const usedCaseTerms=new Set();
 const storyWords=text=>{
  if(recordId===akronHousingCaseId)return text.replace('The city reported launching a public database of housing-code violations on November 13, with delegate input.','A public database of housing-code violations went live in November.');
  if(recordId==='proposal-colorado-scale-2026')return text.replace(/^The campaign proposes/, 'The SCALE-inspired campaign proposes');
  if(recordId==='sfb-1054'||recordId==='sfb-1055')return text.replace(/^(The (?:first|second) Massachusetts) review examined/, '$1 Citizens’ Initiative Review examined');
  return text;
 };
 if(edited){
  const addParagraph=(parent,segments,seen)=>{
   const p=document.createElement('p');
   for(const segment of segments){
    if(typeof segment==='string'){appendCaseTerms(p,storyWords(segment),recordId,usedCaseTerms);continue;}
    if(segment.em){const em=document.createElement('em');em.textContent=segment.em;p.append(em);continue;}
    const repaired=recordId===akronHousingCaseId&&segment[1]===akronResponseOld?[akronResponseLabel,akronResponseUrl]:segment;
    const [label,url]=repaired,key=JSON.stringify(repaired);
    if(seen.has(key))continue;
    seen.add(key);
    const a=document.createElement('a');
    a.href=url;a.textContent=label;a.className='event-inline-link';a.target='_blank';a.rel='noopener noreferrer';
    const previous=p.lastChild?.textContent?.trimEnd()||'';
    a.dataset.storyCitation=previous&&!/[.!?][”’"]?$/.test(previous)?'inline':'report';p.append(a);
   }
   parent.append(p);
  };
  const storySeen=new Set();
  for(const segments of edited.paragraphs)addParagraph(details,segments.filter(segment=>
   recordId!=='md-23bf6df2170c'||typeof segment==='string'||segment[1]!=='https://drive.google.com/file/d/1i93QxfDr26qImNWfsCFEtdJ4QZF3iJ4X/view'),storySeen);
  if(edited.selection.length){
   const nested=document.createElement('details'),title=document.createElement('summary');
   nested.className='more-sources selection-detail';title.textContent='How participants were chosen';nested.append(title);
   const selectionSeen=new Set();
   for(const segments of edited.selection)addParagraph(nested,segments,selectionSeen);
   details.append(nested);
  }
  return;
 }
 const p=text=>{const node=document.createElement('p');appendCaseTerms(node,storyWords(text),recordId,usedCaseTerms);details.append(node);};
 const result=brief?.plainResult||brief?.follow?.[1];
 const leadSentences=brief?cardSentences(brief.lead):[];
 const leadTail=leadSentences.length>1&&storyHook(brief.lead)===leadSentences[0]?leadSentences.slice(1).join(' '):'';
 if(leadTail||result)p([leadTail,result].filter(Boolean).join(' '));
 if(brief?.next)p('Next milestone: '+brief.next);
 if(brief?.expandedNote)p(brief.expandedNote);
 else if(legacy||body.children.length){if(body.textContent)details.append(body);}
 else {
  const normalized=s=>s.trim().replace(/^[“‘"']|[”’"']$/g,'');
  const hook=brief&&storyHook(brief.lead);
  const exact=new Set(brief?[hook,...cardSentences(leadTail),...cardSentences(result||''),...cardSentences(brief.next||'')].map(normalized):[]);
  const remaining=sentences.filter(s=>!method.includes(s)&&!exact.has(normalized(s)));
  if(!brief&&!remaining.length&&body.textContent&&!method.length)details.append(body);
  else for(let i=0;i<remaining.length;i+=3)p(remaining.slice(i,i+3).join(' '));
 }
 if(method.length){
  const nested=document.createElement('details'),title=document.createElement('summary');
  nested.className='more-sources selection-detail';title.textContent='How participants were chosen';nested.append(title);
  const p=document.createElement('p');p.textContent=method.join(' ');nested.append(p);details.append(nested);
 }
}

function appendEventSummary(p,a){
 appendCaseTerms(p,a.event_summary||'',a.id,new Set());
}
const localSiteCards=released("localSiteCards");
if(centreValDeLoirePanel)localSiteCards["sfb-1734"]=released("value59");
if(lilleDemocracy)localSiteCards["md-ed9d47a54758"]=released("value60");
if(grandDebatParent){
 localSiteCards[GRAND_DEBAT]=(grandDebatParent.meeting_locations||[]).flatMap(loc=>{
  if(!loc.key||!Object.hasOwn(grandDebatCopy,loc.key))return [];
  const item=grandDebatCopy[loc.key], city=loc.name.split(' · ')[0];
  const id=loc.key.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/-$/,'');
  return [{id,key:loc.key,heading:city+' · Grand Débat National',place:city,date:loc.date,programme:'Grand Débat National',summary:item.summary,sources:[[item.source_label,item.source]]}];
 });
}
for(const [id,sites] of verifiedMeetingSites)localSiteCards[id]=sites;
function findLocalSite(a,token){
 if(!a||!token||!Object.hasOwn(localSiteCards,a.id))return null;
 return localSiteCards[a.id].find(site=>site.key===token||site.id===token)||null;
}
// A shared city pin opens a chooser but still has a definite meeting location.
function grandDebatSiteForCity(row,key){
 return row?.id===GRAND_DEBAT?findLocalSite(row,key):null;
}
// Exact search keeps its existing rules. Only fall back within the current filters.
const rev21SearchRecord=data.find(a=>a.id==='proposal-101-demands-rev21');
if(rev21SearchRecord){
 rev21SearchRecord.search_aliases=[...(rev21SearchRecord.search_aliases||[]),'101 Demands','Rev21','101 demandes'];
 rev21SearchRecord.year_label='2026–27 campaign';
 const expiredSignup=(url)=>url.includes('2004214107347')||url==='https://events.humanitix.com/101-essentials-intro';
 const keepSource=rev21SearchRecord.sources.map(url=>!expiredSignup(url));
 rev21SearchRecord.sources=rev21SearchRecord.sources.filter((url,i)=>keepSource[i]);
 rev21SearchRecord.source_labels=rev21SearchRecord.source_labels.filter((label,i)=>keepSource[i]);
 const campaignUrl='https://101demands.org/';
 const campaignLabel='101 Demands: official campaign site and local hubs';
 const otherSources=rev21SearchRecord.sources
  .map((url,i)=>[url,rev21SearchRecord.source_labels[i]||url])
  .filter(([url])=>!/^https?:\/\/(?:www\.)?101demands\.org\/?$/i.test(url));
 rev21SearchRecord.sources=[campaignUrl,...otherSources.map(([url])=>url)];
 rev21SearchRecord.source_labels=[campaignLabel,...otherSources.map(([,label])=>label)];
 rev21SearchRecord.story_override={"lead": "Give citizens’ assemblies chosen by lottery the power to make legally binding decisions.", "paragraphs": [["The ", ["101 Demands campaign", campaignUrl], " asks people to meet locally and propose changes on issues like climate, poverty, AI and rights. Its ", ["earlier roadmap", "https://rev21.earth/2026/10/16/what-the-green-party-needs-to-do-now/"], " set July 3, 2027 as the target for an international gathering."], released("value61")], "selection": []};
}
const searchRecordIndex=new WeakMap();
let searchWordCache={query:null,results:new WeakMap()};
const searchTokens=s=>s.match(/[\p{L}\p{N}]+/gu)||[];
function recordSearchTerms(a){
 let index=searchRecordIndex.get(a);
 if(index)return index;
 const identity=[englishCardTitles[a.id],a.name,a.original_name,...(a.search_aliases||[]),a.country,a.place,
  ...(a.meeting_locations||[]).map(l=>l.name),...(localSiteCards[a.id]||[]).map(s=>s.place)];
 // Keep legacy exact text in its original field order.
 const names=norm([...identity.slice(0,identity.length-(a.meeting_locations||[]).length-(localSiteCards[a.id]||[]).length),
  a.year,a.format,a.issue,a.status,
  (a.meeting_locations||[]).map(l=>l.name).join(' '),...(localSiteCards[a.id]||[]).map(s=>s.place)].join(' '));
 index={names,words:[...new Set(searchTokens(names))],
  fuzzyWords:[...new Set(searchTokens(norm(identity.join(' '))).filter(w=>/^\p{L}{4,}$/u.test(w)))]};
 searchRecordIndex.set(a,index);
 return index;
}
function oneSearchEdit(a,b){
 const n=a.length,m=b.length;
 if(Math.abs(n-m)>1)return false;
 if(n===m){
  let i=0;while(i<n&&a[i]===b[i])i++;
  if(i===n)return false;
  if(a.slice(i+1)===b.slice(i+1))return true;
  return i+1<n&&a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2);
 }
 const short=n<m?a:b,long=n<m?b:a;
 let i=0;while(i<short.length&&short[i]===long[i])i++;
 return short.slice(i)===long.slice(i+1);
}
function eventSearchMatcher(value){
 const query=norm(value).trim();
 if(!query)return ()=>true;
 if(query===norm(ostAssemblyQuery))return a=>ostAssemblyIds.has(a.id);
 const inventoryId=String(value??'').trim().match(/^id\s*[:#]?\s*(\d+)$/i)?.[1];
 const matchesInventory=(record,id)=>String(record.source_inventory_id)===id||(record.source_inventory_ids||[]).some(n=>String(n)===id);
 if(inventoryId)return record=>matchesInventory(record,inventoryId);
 if(/^(?:19|20)\d{2}$/.test(query))return record=>String(record.year)===query;
 if(/^\d+$/.test(query))return ()=>false;
 const words=searchTokens(query);
 const exactWord=(term,word)=>word===term||(!/^\d+$/.test(term)&&term.length>=3&&word.startsWith(term));
 if(searchWordCache.query!==query)searchWordCache={query,results:new WeakMap()};
 const {results}=searchWordCache;
 const match=(a,fuzzy)=>{
  let result=results.get(a);
  if(!result){result={};results.set(a,result);}
  const type=fuzzy?'near':'exact';
  if(result[type]!==undefined)return result[type];
  const terms=recordSearchTerms(a);
  if(!fuzzy)return result.exact=terms.names.includes(query)||
   (words.length>=2&&words.every(term=>terms.words.some(word=>exactWord(term,word))));
  const missing=words.filter(term=>!terms.words.some(word=>exactWord(term,word)));
  return result.near=missing.length===1&&/^\p{L}{5,}$/u.test(missing[0])&&
   terms.fuzzyWords.some(word=>oneSearchEdit(missing[0],word));
 };
 const exact=a=>match(a,false);
 if(query.length>100||!words.some(w=>/^\p{L}{5,}$/u.test(w))||data.some(a=>visible(a)&&exact(a)))return exact;
 const near=a=>match(a,true);
 near.isFuzzy=true;
 return near;
}
// For a clear named match outside When, show the actual card without changing filters.
function otherTimeSearchRows(q){
 if(active||selectedEvent||programmeFocus)return [];
 const phrase=s=>searchTokens(norm(s)).join(' ');
 const query=phrase(q);
 if(query.length<4)return [];
 const tokens=query.split(' '),multi=tokens.length>1,last=tokens.at(-1);
 const prefix=multi&&/^\p{L}{3,}$/u.test(last);
 const matchesName=name=>{
  const normalized=phrase(name);
  if(normalized===query||(multi&&normalized.startsWith(query+' ')))return true;
  if(!prefix)return false;
  const words=normalized.split(' ');
  return words.length>=tokens.length&&tokens.slice(0,-1).every((token,i)=>token===words[i])&&words[tokens.length-1].startsWith(last);
 };
 const matches=data.filter(a=>{
  if(timeMatches(a)||comparisonRecord(a)||relatedRecord(a)||!passesNonTimeFilters(a))return false;
  return [englishCardTitles[a.id],a.name,a.original_name,...(a.search_aliases||[])].some(matchesName);
 });
 return matches.length<=6?matches:[];
}
function searchLocalSite(row,query){
 if(!query||query.length<3)return null;
 const matches=(localSiteCards[row?.id]||[]).filter(site=>{
  const place=norm(site.place).trim(),city=place.split(/,| · /,1)[0].trim();
  return query===city||query===place;
 });
 return matches.length===1?matches[0]:null;
}
function cardCenterTarget(before,height,viewport,current,maximum){
 const inner=height>viewport-24?12:(viewport-height)/2;
 return Math.min(Math.max(0,maximum),Math.max(0,current+before-inner));
}
function sidebarCardCenter(card,panel){
 const box=card.getBoundingClientRect(),bounds=panel.getBoundingClientRect();
 const panelTop=bounds.top+panel.clientTop;
 const visibleTop=Math.max(0,panelTop),visibleBottom=Math.min(innerHeight,panelTop+panel.clientHeight);
 const visibleHeight=visibleBottom-visibleTop;
 if(visibleHeight<=0)return panel.scrollTop;
 // An opening card may still be animating from its collapsed height.
 // Its contents already have their final layout, even while clipped.
 const height=Math.max(box.height,card.scrollHeight+card.offsetHeight-card.clientHeight);
 return cardCenterTarget(box.top-visibleTop,height,visibleHeight,panel.scrollTop,panel.scrollHeight-panel.clientHeight);
}
let deferSidebarCenter=()=>false;
function centerClickedSidebarTitle(title){
 const panel=root.querySelector('.case-panel');
 const replacement=[...list.querySelectorAll('.sidebar-event-select')].find(b=>b.dataset.eventId===title.dataset.eventId&&b.dataset.siteId===title.dataset.siteId);
 const card=(title.isConnected?title:replacement)?.closest('.case');
 if(!card||!panel)return;
 const target=sidebarCardCenter(card,panel);
 panel.scrollTo({top:target,behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
}
let canZoomSidebarCountry=()=>false,zoomSidebarCountry=()=>false;
function appendSidebarCountry(node,label,code){
 if(!canZoomSidebarCountry(code)){node.append(document.createTextNode(label));return;}
 const button=document.createElement('button');
 const action='Show '+label+' events';
 button.type='button';button.className='sidebar-country-zoom';button.textContent=label;
 button.title=action;button.setAttribute('aria-label',action);
 button.onclick=e=>{e.stopPropagation();crumb(e,'place');zoomSidebarCountry(code);};
 node.append(button);
}
function setSidebarCountryHeading(label,code,country=countryName(code)){
 heading.textContent=label;
 if(!label||!country||!canZoomSidebarCountry(code))return;
 if(label===country){
  heading.replaceChildren();appendSidebarCountry(heading,country,code);return;
 }
 for(const sep of [' · ', ', ']){
  if(label.endsWith(sep+country)){
   heading.textContent=label.slice(0,-country.length);appendSidebarCountry(heading,country,code);return;
  }
 }
 if(code==='GBR'&&label==='United Kingdom · UK-wide'){
  heading.replaceChildren();appendSidebarCountry(heading,'United Kingdom',code);heading.append(' · UK-wide');
 }
}
let canZoomSidebarRegion=()=>false,zoomSidebarRegion=()=>false;
function sidebarRemitLabel(key){
 if(key===ostKey)return 'German-speaking Community of Belgium';
 if(key==='region:BEL:Brabant wallon')return 'Walloon Brabant';
 return placeName(key);
}
function sameRemitLabel(label,key){
 const canonical=plain=>norm(plain).replace(/[^\p{L}\p{N}]/gu,'');
 return !!label&&(canonical(label)===canonical(sidebarRemitLabel(key))||canonical(label)===canonical(placeName(key)));
}
function appendSidebarRemit(node,key,label=sidebarRemitLabel(key)){
 const button=document.createElement('button');
 button.type='button';button.className='sidebar-country-zoom sidebar-region-zoom sidebar-remit-link';
 button.textContent=label;button.title='Show '+label+' events';
 button.onclick=e=>{
  e.stopPropagation();crumb(e,'place');clearProgramme();choose(key);zoomSidebarRegion(key);
  heading.tabIndex=-1;heading.focus({preventScroll:true});
 };
 node.append(button);
}
function linkSidebarGeographicHeading(){
 linkSidebarCountryHeading();
 const row=selectedEvent&&data.find(r=>r.id===selectedEvent);
 const key=row?recordRegionBoundary(row):active;
 if(!key||!canZoomSidebarRegion(key))return;
 const label=sidebarRemitLabel(key);
 const first=heading.firstChild,value=first?.nodeType===Node.TEXT_NODE?first.textContent:'';
 if(!label || !(value===label||value.startsWith(label+' · ')||value.startsWith(label+', ')))return;
 const button=document.createElement('button');
 button.type='button';button.className='sidebar-country-zoom sidebar-region-zoom';button.textContent=label;
 const action='Zoom to '+label;
 button.title=action;button.setAttribute('aria-label',action);
 button.onclick=e=>{if(zoomSidebarRegion(key))crumb(e,'place');};
 first.replaceWith(button,document.createTextNode(value.slice(label.length)));
}
function linkSidebarCountryHeading(){
 const key=active||'',row=selectedEvent&&data.find(r=>r.id===selectedEvent);
 if(row){
  const site=sidebarFocus?.id===row.id?findLocalSite(row,sidebarFocus.key):null;
  if(site){
   const code=site.key.startsWith('city:')?site.key.split(':')[1]:null;
   if(code)setSidebarCountryHeading(heading.textContent,code);
   return;
  }
  if(countryCodesFor(row).length===1)setSidebarCountryHeading(heading.textContent,row.country_code,row.country);
 }else if(/^(country|region|county|uk):/.test(key)){setSidebarCountryHeading(heading.textContent,key.split(':')[1]);}
}
const compactKnownCities=Object.freeze({FRA:['paris'],KOR:['seoul','seoul metro'],GBR:['london'],DEU:['berlin'],JPN:['tokyo'],ITA:['rome'],ESP:['madrid'],NLD:['amsterdam'],AUS:['sydney']});
const compactLevelNames=Object.freeze({local:'Local',municipal:'Local',regional:'Regional',national:'National',international:'International',institutional:'Institutional',location:'Local'});
function mapBrowseYear(a,site){
 const raw=String(site?.date||a.year_label||'');
 const start=String(site?'':a.date_start||'').match(/^(\d{4})(?:-|$)/)?.[1];
 const end=String(site?'':a.date_end||'').match(/^(\d{4})(?:-|$)/)?.[1];
 if(start&&end&&end!==start)return start+'–'+end;
 const range=raw.match(/\b(\d{4})\s*[–—-]\s*(\d{2}|\d{4})\b(?!-\d)/);
 if(range&&!raw.match(/\b\d{4}-\d{2}-\d{2}\b/)){
  return range[1]+'–'+(range[2].length===2?range[1].slice(0,2)+range[2]:range[2]);
 }
 return (site?raw.match(/\b\d{4}\b/)?.[0]:null)||start||
  (/^\d{4}$/.test(String(a.year||''))?String(a.year):null)||(!site?raw.match(/\b\d{4}\b/)?.[0]:null)||'Year not recorded';
}
const compactGeoWords=v=>String(v||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().match(/[\p{L}\p{N}]+/gu)?.join(' ')||'';
function compactTitleIncludes(title,place){
 const words=compactGeoWords(place);
 return !!words&&(' '+compactGeoWords(title)+' ').includes(' '+words+' ');
}
function mapBrowseCountry(a,site=null){
 const siteCode=String(site?.key||'').match(/^city:([A-Z]{3}):/)?.[1];
 const code=siteCode||a.country_code;
 const country=code==='USA'?'US':code==='EU'?'European Union':(siteCode?countryName(siteCode):null)||a.country||'';
 return {siteCode,code,country};
}
const compactUkNations=['Northern Ireland','Scotland','Wales','England'];
// Match known place names on this feed, not the nearest point or a national event's venue.
const compactUkPlaces={
 'Northern Ireland':['Belfast','Omagh','Derry','Creggan'],
 Scotland:['Aberdeenshire','Edinburgh','Glasgow','Peterhead','Perth'],
 Wales:['Blaenau Gwent'],
 England:['Adur','Barnet','Birmingham','Blackburn','Blackpool','Borough of Brent','Bristol','Brighton','Bude','Cambridge','Camden','Cheshire East','Copeland','Coventry','Cumbria','Devon','Dudley','Durham','Furness','Hackney','Herefordshire','Huntingdon','Kendal','Kingston upon Thames','Lambeth','Lancashire','Lancaster','Leeds','Leicester','Lewisham','London','Lower Tyne','Manchester','Newcastle upon Tyne','Newham','Nottingham','Oxford','Oxfordshire','Preston','Romsey','Shipley','Southampton','Southwark','Stoke-on-Trent','Sutton Coldfield','Tees Valley','Thurrock','Waltham Forest','Wandsworth','Warwick','West Midlands','Westminster','Windermere','Yorkshire']
};
const compactUkShortPlaces={
 'sfb-154':'Cumbria and Durham, England',
 'sfb-160':'Cambridge and Huntingdon, England',
 'sfb-161':'Lewisham, England',
 'sfb-1132':'Brent, England',
 'sfb-1620':'Sutton Coldfield, England',
 'new51-a5ab102e1d1d':'Preston, England',
 'new51-cb6741eb7209':'England',
 'new51-d5511999fb6f':'Thurrock, England',
 'md-78794903d966':'Derry, Northern Ireland',
 'md-f65b014c0cd8':'Cumbria, England',
 'md-fed4a1975ee4':'Oxford, England',
 'md-793cfaf76753':'South Yorkshire, England',
 'md-01843e86566e':'Waltham Forest, England',
 'md-356e774d5e38':'Waltham Forest, England',
 'md-2209e28cb925':'West Midlands, England',
 'uk-rethinking-water-wharfe-2021':'Yorkshire, England',
 'uk-rethinking-water-estuary-2022':'Thames Estuary, England',
 'uk-rethinking-water-windermere-2022':'Windermere, England'
};
function compactUkPlace(a,site,raw,caption){
 const short=!site&&compactUkShortPlaces[a.id];
 if(short){
  const parts=short.split(', ');
  return parts.length>1&&compactTitleIncludes(caption,parts[0])?parts[1]:short;
 }
 const key=site?.key||a.map_key||'';
 if(!site&&(a.level==='national'||/^(?:country|uk):GBR$/.test(key)))return 'United Kingdom';
 const mapped=key.match(/^nation:GBR:(.+)$/)?.[1];
 const place=raw.replace(/\s*\((?:proposed )?regional (?:recruitment|scope)\)$/i,'')
  .replace(/,\s*(?:UK|United Kingdom|Storbritannien)$/i,'').replace(/\s+participant remit$/i,'').trim();
 const nation=(compactUkNations.includes(mapped)?mapped:null)
  ||compactUkNations.find(n=>compactTitleIncludes(place,n))
  ||compactUkNations.find(n=>compactUkPlaces[n].some(t=>compactTitleIncludes(place,t)));
 if(!nation)return !place||/^(?:UK|United Kingdom)$/i.test(place)?'United Kingdom':[place,'United Kingdom'].join(', ');
 if(compactGeoWords(place)===compactGeoWords(nation))return nation;
 const city=place.split(',')[0].trim().replace(/\s+(?:city|borough|district)$/i,'');
 if(compactTitleIncludes(caption,city)||compactTitleIncludes(caption,place))return nation;
 const area=place.replace(/,\s*(?:(?:north|south)(?:[- ](?:east|west))?\s+)?(?:Northern Ireland|Scotland|Wales|England)$/i,'');
 return [area,nation].filter(Boolean).join(', ');
}
function compactCanadaPlace(place,caption){
 place=place.replace(/\s*\((?:ONA membership assembly|hospital service-area panel|province-wide youth initiative)\)$/i,'')
  .replace(/^Central-east Toronto\b/i,'Toronto')
  .replace(/,\s*Canada$/i,'').trim();
 if(!place||/^(?:Canada|unknown|not recorded|not specified|tbc|to be confirmed)$/i.test(place))return 'Canada';
 const components=place.split(',').map(c=>c.trim()).filter(Boolean);
 if(components.length>1&&compactTitleIncludes(caption,components[0]))components.shift();
 return [...components,'Canada'].join(', ');
}
const previewShortPlaces={"sfb-65": "Minnesota’s 1st District, US", "sfb-67": "Twin Cities metro, Minnesota, US", "sfb-75": "Western Wisconsin, US", "sfb-310": "Texas, US", "sfb-1036": "Ohio, US", "sfb-1037": "Summit County, Ohio, US", "sfb-1038": "Summit County, Ohio, US", "sfb-1039": "Summit County, Ohio, US", "sfb-1075": "Munich region, Germany", "sfb-1076": "Braunschweig region, Germany", "sfb-1077": "Holzkirchen, Germany", "sfb-1157": "Mauthausen area, Austria", "sfb-1313": "Oberneukirchen, Austria", "sfb-1686": "Borne, Netherlands", "sfb-1726": "Baden-Württemberg, Germany", "sfb-1802": "Brussels canal area, Belgium", "sfb-1807": "French Community, Belgium", "sfb-1808": "French Community, Belgium", "sfb-2222": "Rosignano Solvay, Italy", "sfb-2231": "Media Valle del Serchio, Italy", "new51-8071e26e1b48": "Baden-Württemberg, Germany", "new51-270c28acfab5": "Two regions, Denmark", "md-7017d6392a9e": "Eastern Austria", "md-220400710864": "Wolkersdorf, Austria", "md-eb87e74dfe3c": "Vahrn / Varna, Italy", "new51-10b50113b7b2": "Rivne, Ukraine", "new51-f38ea0941fd0": "West Midlands, England", "new51-07d291563554": "Osterburg, Germany", "md-c3560e3cf991": "Sarajevo, Bosnia & Herz.", "firda-school-assembly-2025": "Friesland & Flevoland, NL", "new51-cf0d0938f747": "Paris", "md-a808159be45e": "Amager, Copenhagen, Denmark", "new51-f024399a7034": "Villeurbanne, France", "new51-ef8e5b533d4c": "Montpellier, France", "new51-67e0d29f1613": "South Tyrol, Italy", "new51-dd123d623b53": "Paris", "md-2663f6181358": "Sursee-Mittelland, Switzerland", "md-d6cc4916a147": "East Belgium", "md-d50edb54e768": "France & Switzerland", "new51-447ef33284d1": "Freiburg region, Germany", "md-645da0e5ce19": "Eppan / Appiano, Italy", "md-84376f951418": "Merano, Italy", "deliberation-scotland-education-discussion-2022": "Scotland", "md-bf843b831b22": "Barrow, England", "md-6262c2d0439b": "East Belgium", "md-343919feaab6": "Narbonne area, France", "md-68e3f2df4ab3": "Northern Wipptal, Austria", "md-a626a5e3513b": "East Belgium", "audit75-schenna-community-2021": "Schenna / Scena, Italy", "audit75-schenna-landscape-2021": "Schenna / Scena, Italy", "audit75-schenna-economy-2021": "Schenna / Scena, Italy", "audit75-schenna-youth-2021": "Schenna / Scena, Italy", "md-784458282b64": "East Belgium", "sfb-1281": "East Belgium", "sfb-351": "Skopje, North Macedonia", "sfb-405": "Toronto–Hamilton, Canada", "sfb-976": "Mühlhausen, Germany", "sfb-974": "Tambach-Dietharz, Germany", "audit75-queensland-plan-review-2014": "Queensland, Australia", "sfb-1287": "Vöckla-Ager, Austria", "sfb-1288": "Traunstein region, Austria", "sfb-1289": "Mühlviertler Kernland, Austria", "sfb-1532": "Tempelhof, Berlin", "sfb-389": "Toronto–Hamilton, Canada", "sfb-2194": "Foiano della Chiana, Italy", "sfb-1183": "Austria & Liechtenstein", "sfb-251": "Castelfranco di Sotto, Italy", "sfb-2201": "Livorno & Stagno, Italy", "sfb-2235": "San Miniato area, Italy", "sfb-1926": "Aizubange, Japan", "sfb-1973": "Hikone & Inukami, Japan", "sfb-2208": "Montale, Italy", "sfb-2218": "Poppi, Italy", "demo-deliberation-tps": "US", "sfb-2219": "Prato, Italy", "sfb-598": "Brussels, Belgium", "sfb-374": "Ontario, Canada", "sfb-2216": "Pisa, Italy", "sfb-307": "Zeguo, Zhejiang, China", "sfb-305": "Zeguo, Zhejiang, China", "sfb-1365": "Rhône & Languedoc, France", "sfb-1360": "Irish border, Ireland & UK", "sfb-1361": "Hungary–Slovakia border", "deliberation-new-orleans-recovery-2006": "New Orleans, Louisiana, US", "sfb-297": "Taiwan", "sfb-232": "Carine, Perth, Australia", "sfb-218": "Perth, Australia", "sfb-1351": "Berlin-Wedding, Germany", "sfb-1352": "Berlin-Tiergarten, Germany", "sfb-54": "Minneapolis, Minnesota, US", "proposal-act-permanent-2026": "Capital Territory, Australia", "md-084dd93d671d": "Austria", "md-9884588d6759": "Bnei Shimon, Israel", "md-2b3e69f689df": "Debagoiena, Spain", "new51-9f250b851845": "Germany", "md-5ab589a998e0": "Copenhagen, Denmark", "md-53fc99b45629": "St. Florian, Austria", "md-a509dc219626": "Grenoble metro, France", "md-f867faadf182": "Budapest, Hungary", "new51-d506fb396ccb": "Germany", "md-23bf6df2170c": "Porto Alegre, Brazil", "new51-0aa229dea374": "Brussels, Belgium", "new51-0d14dff8ed8d": "Copenhagen, Denmark", "sfb-857": "France", "gr-west-achaea-consultation-committee-2019": "West Achaea, Greece", "sfb-1622": "Hwasun, South Korea", "sfb-1696": "Nillumbik, Australia", "sfb-1243": "Naturns / Naturno, Italy", "sfb-404": "Duncan & N. Cowichan, Canada", "sfb-973": "Suhl, Germany", "sfb-975": "Gera, Germany", "11a477d6de21": "Luxembourg province, Belgium", "wwviews2015-context-dr-congo": "DR Congo", "sfb-482": "Grenoble metro, France", "md-b4dd48c9ee2d": "Naturns / Naturno, Italy", "sfb-2093": "Ginowan, Okinawa, Japan", "sfb-131": "Monteveglio, Italy", "sfb-2199": "Grosseto, Italy", "sfb-921": "Lindau district, Germany", "sfb-2198": "Grosseto province, Italy", "deliberation-nyc-first-pb-2011": "New York City, US", "sfb-1919": "Nishiyodogawa, Osaka, Japan", "sfb-622": "Brussels, Belgium", "sfb-372": "West Northumberland, Canada", "sfb-1357": "Wunsiedel, Germany", "sfb-1356": "Landshut area, Germany", "sfb-1359": "Flevoland, Netherlands", "sfb-154": "England", "sfb-238": "Perth, Australia", "sfb-235": "NE Perth, Australia", "sfb-221": "North Fremantle, Australia"};
function mapBrowsePlace(a,site=null,caption=''){
 if(!site&&previewShortPlaces[a.id])return previewShortPlaces[a.id];
 const {siteCode,code,country}=mapBrowseCountry(a,site);
 const siteCity=siteCode?String(site.key).split(':').slice(2).join(':'):'';
 let place=(site?.place||siteCity||a.place||'').split(';')[0].trim()
  .replace(/^Kaunas District Municipality(?: \(Kauno rajonas\))?$/i,'Kaunas District')
  .replace(/\s*\((?:EU-wide panel|Belgian national summit)\)$/i,'')
  .replace(/^United States of America\b/i,'US')
  .replace(/^Seoul metropolitan area$/i,'Seoul metro')
  .replace(/^German-speaking Community of Belgium$/i,'East Belgium');
 if(code==='GBR')return compactUkPlace(a,site,place,caption);
 if(code==='CAN')return compactCanadaPlace(place,caption);
 if(code==='USA'){
  const usOnly=/^(?:U\.?\s*S\.?(?:A\.?)?|United States(?: of America)?)(?=$|\s*[(—–-])/i;
  place=place.replace(/,\s*(?:U\.?\s*S\.?(?:A\.?)?|United States(?: of America)?)$/i,'').trim();
  if(!place||usOnly.test(place)||/^(?:unknown|not recorded|not specified|tbc|to be confirmed)$/i.test(place))return 'US';
  // Meeting-site notes belong to the expanded card, not the place/year line.
  place=place.replace(/\s*\((?:panel )?(?:meetings?|met)\b[^)]*\)$/i,'');
  const components=place.split(',').map(x=>x.trim()).filter(Boolean);
  while(components.length&&compactTitleIncludes(caption,components[0].replace(/\s+(?:city|municipality)$/i,'')))components.shift();
  return [...components,'US'].join(', ');
 }
 const titleHasCountry=compactTitleIncludes(caption,country)||(!site&&compactTitleIncludes(caption,a.country));
 const companion=titleHasCountry?'':country;
 if(!place||/^(?:unknown|not recorded|not specified|tbc|to be confirmed)$/i.test(place))return country?companion:'Place not recorded';
 if(code==='EU'&&!site)return companion;
 if(compactGeoWords(place)===compactGeoWords(country))return companion;
 const familiar=(compactKnownCities[code]||[]).includes(norm(place));
 const city=place.split(',')[0].trim().replace(/\s+(?:city|municipality)$/i,'');
 if(compactTitleIncludes(caption,place)||compactTitleIncludes(caption,city)){
  if(familiar)return '';
  return companion;
 }
 if(familiar||!country)return place;
 if(compactTitleIncludes(place,country))return place;
 return [place,companion].filter(Boolean).join(', ');
}
function removeRepeatedBrowseCountry(caption,a){
 const prefix=caption.match(/^(.+?)(?:\s*[:·]\s*|\s+[–—-]\s+)(\S.*)$/u);
 if(!prefix)return caption;
 const {country}=mapBrowseCountry(a);
 const aliases=[country,a.country,...(a.country_code==='USA'?['United States','U.S.','USA']:[])].map(compactGeoWords).filter(Boolean);
 if(!aliases.includes(compactGeoWords(prefix[1]))||!compactTitleIncludes(mapBrowsePlace(a,null,prefix[2]),country))return caption;
 const tail=prefix[2];
 return tail.charAt(0).toUpperCase()+tail.slice(1);
}
function appendMapBrowseLine(h,a,status,site=null){
 const place=mapBrowsePlace(a,site,h.querySelector('.sidebar-event-select')?.textContent),year=mapBrowseYear(a,site);
 const meta=document.createElement('span');meta.className='case-when compact-status-line compact-map-browse-line';
 const facts=document.createElement('span');facts.className='compact-map-browse-facts';
 const loc=document.createElement('span');loc.className='compact-map-browse-place'; const countrySuffix=place.match(/, (?:US|Canada|England|Scotland|Wales|Northern Ireland|United Kingdom)$/)?.[0];
 if(countrySuffix&&['USA','CAN','GBR'].includes(mapBrowseCountry(a,site).code)){
  const detail=document.createElement('span');detail.className='compact-map-browse-detail';detail.textContent=place.slice(0,-countrySuffix.length);
  const suffix=document.createElement('span');suffix.className='compact-map-browse-country';suffix.textContent=countrySuffix;
  loc.classList.add('compact-map-browse-place-with-country');loc.append(detail,suffix);
 }else loc.textContent=place;
 const when=document.createElement('span');when.className='compact-status-year';when.textContent=(place?'· ':'')+year;
 if(place)facts.append(loc);facts.append(when);meta.append(facts);
 meta.title=[place,year].filter(Boolean).join(' · ');
 const badge=['Proposed','Underway','Standing','Scheduled','Dates pending','Start not yet verified'].includes(status);
 if(badge){
  const pill=document.createElement('span');
  pill.className='compact-status-pill';if(status==='Standing')pill.classList.add('compact-status-standing');
  pill.textContent=status==='Standing'&&currentStandingCycle(a)?'Standing • Underway':status;
  meta.append(pill);
 }else if(compactLevelNames[a.level]){
  const scope=document.createElement('span');scope.className='compact-map-browse-scope';scope.textContent='· '+compactLevelNames[a.level];meta.append(scope);
 }
 // Place/date/badges are for scanning, not card or map navigation.
 meta.addEventListener('click',e=>e.stopPropagation());
 h.append(meta);
}

function appendLocalSiteCard(card,a,site,selected=true){
 card.classList.add('local-site-card');
 const label=document.createElement('div');label.className='kind';label.textContent='Participating location · '+site.date;
 const h=document.createElement('h3'),b=document.createElement('button');b.type='button';b.className='sidebar-event-select';b.dataset.eventId=a.id;b.dataset.siteId=site.id;b.textContent=site.heading;b.setAttribute('aria-pressed',String(selected));b.onclick=e=>{if(selectedEvent!==a.id)choose(a.map_key,a.id);selectSidebarEvent(a,site.key);crumb(e,'event')};h.append(b);
 const story=document.createElement('details'),summary=document.createElement('summary'),body=document.createElement('p');
 story.className='event-story';summary.textContent='What happened here';body.textContent=site.summary;story.append(summary,body);
 const remit=recordRegionBoundary(a);
 if(remit){label.append(' · Covers ');appendSidebarRemit(label,remit);}
 appendMapBrowseLine(h,a,'',site);
 card.append(h,label);
 const pilot=a.id===GRAND_DEBAT&&site.key==='city:FRA:Lille';
 if(sharedLocationTreatment(a,site)){
  const boise=site.id==='boise'&&a.id==='sfb-316';
  const lead=a===electionDayParent?'How should the U.S. handle national security and jobs in a global economy before the 2004 election?':centreVenueLeads[site.id]||sharedLocationLead(a);
  appendCaseLead(card,{lead},'What it’s about');
  summary.textContent='Full story';
  if(boise){
   body.textContent=released("value62");
   const method=document.createElement('details'),caption=document.createElement('summary'),copy=document.createElement('p');
   method.className='more-sources selection-detail';caption.textContent='How participants were chosen';
   copy.textContent='Idaho Public Television reports 117 participants recruited from a random sample covering ten southwest Idaho counties.';
   method.append(caption,copy);story.append(method);
  }
  placeStoryAndSelection(card,story);appendLocationOverview(card,a);appendLocationSources(card,site.sources);
  appendBoundaryCredit(card,a);if(selected)card.classList.add('sidebar-selected');
  return;
 }
 const parts=pilot?null:storyParts(site,{local:true}),brief=parts?.brief;
 if(brief||parts?.method.length){appendCaseLead(card,brief,'What happened here');summary.textContent='Full story';body.remove();appendFullStory(story,body,parts,'What happened here');}
 if(a.id!==GRAND_DEBAT)appendParentEventLink(card,a,site.programme,!verifiedMeetingSites.has(a.id)&&a.program_key&&programmeInfo(a.program_key)?a.program_key:null);
 if(!(pilot&&appendPilotFeature(card,'lille')))placeStoryAndSelection(card,story);
 for(const [text,url] of site.sources){
  const link=document.createElement('a');link.href=url;link.target='_blank';link.rel='noopener noreferrer';link.className='event-source-link';link.textContent=text+' ↗';card.append(link);
 }
 if(a.id===GRAND_DEBAT){
  const national=document.createElement('details'),summary=document.createElement('summary');
  national.className='event-story grand-debat-overview';summary.textContent='Grand Débat National overview';national.append(summary);
  const inset=document.createElement('div');inset.className='grand-debat-overview-body';national.append(inset);
  const intro=document.createElement('p');intro.textContent='France · March 2019 · 19 conferences and 2 workshop groupings';inset.append(intro);
  const overview=btn('Show all locations for this event',()=>startProgramme(GRAND_DEBAT_GROUP,a.id));
  overview.className='programme-focus-toggle';
  overview.title='Zoom the map to all documented locations for this event';
  inset.append(overview);
  const account=document.createElement('p');appendEventSummary(account,a);if(account.textContent)inset.append(account);
  appendMeetingLocations(inset,a);
  appendGrandDebatFeature(inset,a,{embedded:true});
  for(const [i,url] of a.sources.entries()){
   if(!/^https?:\/\//.test(url))continue;
   const link=document.createElement('a');link.href=url;link.target='_blank';link.rel='noopener noreferrer';link.className='event-source-link';link.textContent=(a.source_labels?.[i]||'Supporting source')+' ↗';link.dataset.mapSource='';inset.append(link);
  }
  card.append(national);
 }else{
  const overview=document.createElement('button');overview.type='button';overview.className='share-event site-overview';overview.textContent='View event overview';overview.onclick=e=>{choose(a.map_key,a.id);selectSidebarEvent(a);crumb(e,'event');};card.append(overview);
  addProgrammeButton(card,a);
 }appendBoundaryCredit(card,a);if(selected)card.classList.add('sidebar-selected');
}
function sidebarTimelinePage(rows,limit,offset=0){
 const safeOffset=offset>=0&&offset<rows.length?offset:0;
 return {offset:safeOffset,end:Math.min(safeOffset+limit,rows.length),cards:rows.slice(safeOffset,safeOffset+limit)};
}
const localClusterDistance=500;
function selectedLocationRelatedIds(){
 const relatedIds=new Set();
 if(!selectedEvent||!relatedVisible())return relatedIds;
 const selected=data.find(a=>a.id===selectedEvent);
 if(!selected||relatedRecord(selected)||!visible(selected))return relatedIds;
 const pinned=sidebarFocus?.id===selectedEvent?pointFeatures.get(sidebarFocus.key):null;
 const pointsFor=row=>[...(recordPointKeys.get(row.id)||[])].map(key=>pointFeatures.get(key)?.getGeometry().getCoordinates()).filter(Boolean);
 const selectedPoints=pinned?[pinned.getGeometry().getCoordinates()]:pointsFor(selected);
 for(const other of data){
  if(!relatedRecord(other)||!visible(other)||other.country_code!==selected.country_code)continue;
  if(selectedPoints.some(p=>pointsFor(other).some(q=>Math.hypot(p[0]-q[0],p[1]-q[1])<=localClusterDistance)))relatedIds.add(other.id);
  // The lightweight map has no projected point index. Use the same small
  // locality threshold only for records with known numeric coordinates.
  else if(!realReady&&[selected.lon,selected.lat,other.lon,other.lat].every(Number.isFinite)){
   const dx=(selected.lon-other.lon)*111320*Math.cos(selected.lat*Math.PI/180),dy=(selected.lat-other.lat)*111320;
   if(Math.hypot(dx,dy)<=localClusterDistance)relatedIds.add(other.id);
  }
 }
 return relatedIds;
}
function matchesSidebarSelection(a,relatedIds){
 return relatedIds.has(a.id)||(selectedEvent?a.id===selectedEvent:matchesArea(a,active));
}
let surpriseCardId=null;
const surpriseCasePanel=list.closest('.case-panel');
function syncSurprisePane(){
 if(surpriseCardId&&surpriseCardId!==selectedEvent)surpriseCardId=null;
 surpriseCasePanel.classList.toggle('surprise-card-only',!!surpriseCardId);
 if(surpriseCardId){
  surpriseCasePanel.removeAttribute('aria-labelledby');
  surpriseCasePanel.setAttribute('aria-label','Selected case');
 }else{
  surpriseCasePanel.removeAttribute('aria-label');
  surpriseCasePanel.setAttribute('aria-labelledby','case-heading');
 }
}
// These cases actually reviewed a ballot question. Same organizer does not imply CIR.
const ballotReviewIds=new Set(['e544767afac4','b8a7b3a752e1','134d038bcab9','5709fac5b9c0',
 'sfb-86','sfb-956','sfb-957','sfb-958','sfb-959','sfb-960','sfb-961','sfb-962','sfb-963',
 'sfb-1054','sfb-1055','editorial61-phoenix-cir-2014']);
function appendBallotReviewExplainer(card,row){
 if(!ballotReviewIds.has(row.id)||!scopeVisible(row))return;
 const disclosure=document.createElement('details'),label=document.createElement('summary');
 disclosure.className='more-sources cir-explainer';
 label.textContent='What’s a Citizens’ Initiative Review?';
 const intro=document.createElement('p'),job=document.createElement('p');
 const initiative=document.createElement('strong'),review=document.createElement('strong');
 initiative.textContent='citizen initiative';review.textContent='Citizens’ Initiative Review';
 intro.append('A ',initiative,' is one way to get a proposal onto the ballot: supporters gather the required signatures so voters can decide on it. A ',review,' helps voters make sense of a ballot question before they vote.');
 job.textContent='A small panel of voters chosen by lottery hears from supporters, opponents, and experts. The panel writes a short guide with its key findings and the main arguments for and against the measure. The guide may appear in an official voter pamphlet or be shared independently. Voters, not the panel, decide whether the measure passes.';
 disclosure.append(label,intro,job);
 const lead=card.querySelector(':scope > .case-brief');
 if(lead)lead.after(disclosure);else card.querySelector(':scope > .event-story')?.before(disclosure);
}
function render(){syncSurprisePane();topic.parentElement.classList.toggle('at-default',!topic.value);statusToday=localCalendarDate();updateScopeMap();
 stage.classList.toggle('related-deliberations-on',relatedVisible());
 relatedButton.checked=relatedVisible();
 const anyDeliberations=relatedVisible()||comparisonKinds.size>0;
 comparisonMenu.parentElement.hidden=!relatedAvailable();
 comparisonLegend.hidden=!relatedAvailable()||!comparisonKinds.size||relatedOnlyActive();
 comparisonMenu.toggleAttribute('data-active',anyDeliberations);
 comparisonSwitch.hidden=!anyDeliberations;
 comparisonSwitch.setAttribute('aria-checked',String(anyDeliberations));
 comparisonOnlyBox.checked=comparisonOnlyActive();
 for(const box of comparisonBoxes)box.checked=comparisonKinds.has(box.value);
 relatedLegend.hidden=!(relatedVisible()||programmeFocus?.key==='wwviews2015');list.replaceChildren();if(programmeFocus?.overview&&!active&&!selectedEvent){renderWwviewsOverview();return}const q=norm(search.value),matchesQuery=eventSearchMatcher(q),relatedIds=selectedLocationRelatedIds();let rows=data.filter(a=>visible(a)&&matchesSidebarSelection(a,relatedIds)&&matchesQuery(a));const outsideWhen=rows.length===0?otherTimeSearchRows(q):[];if(outsideWhen.length)rows=outsideWhen;const grouped=new Map();for(const record of rows){const generic=!!record.historical_directory_source||(record.sources.length===1&&record.sources[0]==='https://sfb1265.github.io/mini-publics/');const cir=record.format==="Citizens' Initiative Review (CIR)"&&record.source_inventory_id;const key=cir?JSON.stringify(['cir',record.country_code,record.place,record.year]):record.source_inventory_id&&record.name!=='not available'?JSON.stringify(['named',record.country_code,record.place,record.year,norm(record.name),(record.sources||[]).slice().sort()]):record.id;const scopedKey=(record.sortition_status||'pending')+'|'+key;if(!grouped.has(scopedKey))grouped.set(scopedKey,[]);grouped.get(scopedKey).push(record)}rows=Array.from(grouped.values(),members=>{if(members.length===1)return members[0];const first=members[0],sourcePairs=new Map(members.flatMap(m=>m.sources.map((u,i)=>[u,(m.source_labels||[])[i]||'Event source'])));return {...first,name:members.every(m=>norm(m.name)===norm(first.name))?first.name:(first.format||'Deliberative events')+' — '+(first.place||first.country)+(first.year?' ('+first.year+')':''),year_label:first.year?String(first.year):null,sources:Array.from(sourcePairs.keys()),source_labels:Array.from(sourcePairs.values()),event_summary:Array.from(new Set(members.map(m=>(members.every(x=>norm(x.name)===norm(first.name))?'':m.name+': ')+(m.event_summary||'')))).filter(Boolean).join(' '),catalogue_facts:Array.from(new Map(members.flatMap(m=>(m.catalogue_facts||[]).map(f=>[f.label+'|'+f.value,f]))).values()),grouped_dates:Array.from(new Set(members.map(m=>m.year_label).filter(Boolean))),note:'This card groups '+members.length+' related directory listings. The directory link covers the group; individual listings are: '+members.map(m=>m.name+(m.year_label?' ['+m.year_label+']':'')+(m.source_inventory_id?' (reference '+m.source_inventory_id+')':'')).join('; ')+'. These listings have not all been independently checked.',source_inventory_id:null,issue:Array.from(new Set(members.map(m=>m.issue).filter(Boolean))).join('; '),grouped_listings:true}});const dateKey=a=>{const y=Number(a.year)||0,d=String(a.date_start||a.source_start_date||''),m=d.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/),iso=d.match(/^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/);return y*10000+(m&&Number(m[3])===y?Number(m[1])*100+Number(m[2]):iso&&Number(iso[1])===y?Number(iso[2]||0)*100+Number(iso[3]||0):0)};const groupOrder={'One-off assemblies underway':0,'Active standing cycles':1,'Scheduled starts':0,'Scheduled start passed · awaiting confirmation':1,'Announced · dates pending':2};
rows.sort((a,b)=>((groupOrder[activityGroup(a)]||0)-(groupOrder[activityGroup(b)]||0))||
(eventTime.value==='upcoming'?upcomingSortKey(a)-upcomingSortKey(b):dateKey(b)-dateKey(a))||a.country.localeCompare(b.country)||(a.place||'').localeCompare(b.place||'')||a.name.localeCompare(b.name));const relatedCount=rows.filter(relatedRecord).length,comparisonCount=rows.filter(comparisonRecord).length,ordinaryCount=rows.length-relatedCount-comparisonCount;
 ordinaryListed=ordinaryCount;
 if(matchesQuery.isFuzzy&&rows.length&&!outsideWhen.length){
  const hint=document.createElement('p');hint.className='map-series-intro';hint.textContent='No exact matches. Showing close spelling matches.';list.append(hint);
 }
 comparisonCountLabel.textContent=comparisonCount+' matching comparison '+(comparisonCount===1?'case':'cases');
 const climateCount=pick('climate-forums-count');
 climateCount.hidden=!relatedVisible();
 climateCount.textContent=relatedCount+' matching 2015 climate '+(relatedCount===1?'forum':'forums')+' (counted separately)';
 if(comparisonCount)rows.sort((a,b)=>Number(comparisonRecord(b))-Number(comparisonRecord(a)));
 if(!selectedEvent&&!programmeFocus&&ordinaryCount>0&&/(?:^|\s)g1000(?:\s|$)/.test(q.trim())){
  const intro=document.createElement('p');intro.className='map-series-intro';
  const origin=document.createElement('a');origin.href=localMapLink('#dwp=1&event=e6ff42f89b30');origin.textContent='a Belgian citizens’ summit';origin.className='event-inline-link';origin.dataset.mapEventLink='';
  intro.append('G1000 began as ',origin,' in 2011. Its name played on the G20: organizers invited 1,000 people, and 704 took part in Brussels. Amersfoort adapted the idea in 2014.');
  list.append(intro);
 }
 const only=relatedOnlyActive();
 const historyHitIndex=historyOpenTarget?rows.findIndex(row=>row.id===historyOpenTarget):-1;
 if(historyHitIndex>=limit)limit=Math.ceil((historyHitIndex+1)/75)*75;
 const page=sidebarTimelinePage(rows,limit);
 // Keep the chosen card accessible if the new view fills the first page with newer results.
 const retained=active==='view:extent'&&!selectedEvent&&sidebarFocus
  &&!page.cards.some(a=>a.id===sidebarFocus.id)?rows.find(a=>a.id===sidebarFocus.id):null;
 if(retained)page.cards.unshift(retained);

 const firstRelated=relatedCount?rows.findIndex(relatedRecord):-1;
 if(only){
  const explainer=document.createElement('p');explainer.className='map-series-intro';
  explainer.textContent=released("value63");
  list.append(explainer);
 }
 if(relatedVisible()&&(relatedCount||only)){
  const nav=document.createElement('div');nav.className='sidebar-timeline-nav';
  const toggle=btn(only?'Show both':'Show only related deliberations',e=>{
   relatedOnly=!only;
   if(selectedEvent){selectedEvent=null;sidebarFocus=null;}
   pick('sidebar-location-note')?.remove();
   clearMapChooser();limit=75;render();draw();
   const panel=list.closest('.case-panel');if(panel)panel.scrollTop=0;
   pick('related-only-switch')?.focus({preventScroll:true});
   crumb(e,'filter');
  });
  toggle.id='related-only-switch';nav.append(toggle);list.append(nav);
 }
heading.textContent=outsideWhen.length?'Search results':only?'World Wide Views on Climate and Energy':comparisonOnlyActive()&&!selectedEvent&&!active?'Other deliberations':selectionTitle();if(!only)linkSidebarGeographicHeading();renderAreaNav();if(!rows.length){const p=document.createElement('p');p.className='empty';p.textContent=comparisonOnlyActive()?'No other deliberations match this view. Try widening the filters.':only?'No related deliberations match this view.':powerEnabled?'No checked cases match this combination yet. Try clearing one filter.':eventTime.value==='proposed'?'No proposed initiatives match this selection. Try Reset or a broader search.':'No events match these filters. Try changing a filter or widening your search.';list.append(p)}for(const a of page.cards){
 const card=document.createElement('section');card.className='case';
 if(comparisonRecord(a))card.dataset.comparison=a.comparison_selection;const explicitlySelected=selectedEvent===a.id&&sidebarFocus?.id===a.id;const site=explicitlySelected?findLocalSite(a,sidebarFocus.key):!selectedEvent?(grandDebatSiteForCity(a,active)||(!programmeFocus?searchLocalSite(a,q.trim()):null)):null;if(site){appendLocalSiteCard(card,a,site,explicitlySelected);consolidateCardSources(card);list.append(card);continue;}const kind=document.createElement('div');kind.className='kind';const related=a.level==='location'?data.find(b=>b.country_code===a.country_code&&norm(b.name)===norm(a.name)&&['national','regional','local'].includes(b.level)&&b.evidence.includes('checked')):null;const levelLabel=released("levelLabel");const countrySelected=active==='country:'+a.country_code;
const place=a.place||'',remit=recordRegionBoundary(a);
const countryCode=countryCodesFor(a).length===1?a.country_code:null;
const kindLabel=comparisonRecord(a)?comparisonLabel(a):relatedRecord(a)?'Related deliberation':a.level==='institutional'&&a.institution_type==='school'?'School / institutional event':related?levelLabel[related.level]:levelLabel[a.level]||a.level;
if(place){
 if(norm(place)===norm(a.country))appendSidebarCountry(kind,place,countryCode);
 else if(a.country_code==='USA'&&/^United States(?: of America)? —/.test(place)){
  const split=place.indexOf(' —');appendSidebarCountry(kind,place.slice(0,split),countryCode);kind.append(place.slice(split));
 }else if(remit&&sameRemitLabel(place,remit))appendSidebarRemit(kind,remit,place);
 else kind.append(place);
}
if(remit&&!sameRemitLabel(place,remit)){
 if(kind.textContent)kind.append(' · ');
 kind.append('Covers ');
 appendSidebarRemit(kind,remit);
}
if(a.country&&!countrySelected&&norm(place)!==norm(a.country)&&!(a.country_code==='USA'&&/^United States(?: of America)? —/.test(place))){
 if(place)kind.append(' · ');appendSidebarCountry(kind,a.country,countryCode);
}
if(kindLabel){if(kind.textContent)kind.append(' · ');kind.append(kindLabel);}
const dates=document.createElement('div');dates.className='event-dates';
const status=proposedRecord(a)?'Proposed':scheduledRecord(a)?activityGroup(a,'upcoming')==='Announced · dates pending'?'Dates pending':a.date_start<statusToday?'Start not yet verified':'Scheduled':currentStandingCycle(a)?'Active cycle':currentEventStatus(a)==='Ongoing'?'Underway':currentEventStatus(a)==='Upcoming'?'Upcoming':a.status==='completed'?'Completed':'';
const dateText=String(a.year_label||a.year||'Date not recorded');
const displayDate=status==='Underway'?dateText.replace(/\s*\((?:under\s*way|ongoing)\)\s*$/i,''):
 status==='Dates pending'?dateText.replace(/\s*[·–—]\s*dates pending\s*$/i,''):dateText;
dates.append(document.createTextNode(displayDate));
if(status){const statusLabel=document.createElement('strong');statusLabel.textContent=status;dates.append(document.createTextNode(' · '),statusLabel)}
const h=document.createElement('h3');const titleButton=document.createElement('button');titleButton.type='button';titleButton.className='sidebar-event-select';titleButton.dataset.eventId=a.id;if(a===rows[firstRelated])titleButton.id='sidebar-first-related-card';const displayTitle=displayCardTitle(a);const plainTitle=status?displayTitle.replace(/\s*\((ongoing|underway|upcoming|completed)\)\s*$/i,''):displayTitle;
for(const part of plainTitle.split(/(\bCOVID-19\b)/ig)){
 if(/^COVID-19$/i.test(part)){
  const token=document.createElement('span');token.className='dwp-keep-title-token';token.textContent=part;titleButton.append(token);
 }else titleButton.append(part);
}titleButton.setAttribute('aria-pressed',String(sidebarFocus?.id===a.id));titleButton.title='Show this event on the map';titleButton.onclick=e=>{selectSidebarEvent(a,undefined,{locate:true});if(!deferSidebarCenter(titleButton))centerClickedSidebarTitle(titleButton);crumb(e,'event')};h.append(titleButton);
const compactStatus=standingInstitution(a)&&recentStanding(a)?'Standing':status;
let browseTitle=removeRepeatedBrowseCountry(titleButton.textContent,a);
const browseYear=mapBrowseYear(a);
if(/^\d{4}$/.test(browseYear)&&browseTitle.endsWith(', '+browseYear))browseTitle=browseTitle.slice(0,-6);
if(/^\d{4}$/.test(browseYear)&&browseTitle.endsWith(' ('+browseYear+')'))browseTitle=browseTitle.slice(0,-7);
if(browseTitle!==titleButton.textContent)titleButton.textContent=browseTitle;
appendMapBrowseLine(h,a,compactStatus);appendCardSummary(h,a);
const highlight=highlightFor(a.id);
if(highlight){
 const badge=document.createElement('span');badge.className='dwp-editorial-badge';badge.dataset.kind=highlight.kind;
 badge.textContent=highlight.kind==='landmark'?'Landmark':'Worth watching';h.append(badge);
}
card.classList.toggle('sidebar-selected',sidebarFocus?.id===a.id);card.append(h,kind,dates);
const parts=storyParts(a),brief=parts.brief,leadLabel=proposedRecord(a)?'What is proposed':'What it’s about',useLocationTreatment=sharedLocationTreatment(a,null);
const summaryLead=cardSummaryFor(a.id)?.lead;
if(typeof summaryLead==='string')appendCaseLead(card,{lead:summaryLead},leadLabel);
else if(summaryLead!==null)appendCaseLead(card,brief||(useLocationTreatment?{lead:sharedLocationLead(a)}:null),leadLabel);
if(highlight){
 const block=document.createElement('p');block.className='dwp-editorial-reason';
 const label=document.createElement('strong');label.textContent=highlight.kind==='landmark'?'Why it mattered: ':'Why it’s worth watching: ';
 const source=document.createElement('a');source.className='event-source-link';source.textContent=highlight.label+' ↗';
 source.href=highlight.source;source.target='_blank';source.rel='noopener noreferrer';
 block.append(label,highlight.reason+' ',source);card.append(block);
}
if(a.id==="74183d655524")card.append(makeSpotlightLink("Case spotlight:","Los Angeles asked residents how to remake City Hall",publishedSitePath("spotlights/los-angeles-charter-assembly.html")));
if(a.id==="sfb-337")card.append(makeSpotlightLink("Case spotlight:","California asked 412 voters to rethink the rules",publishedSitePath("spotlights/whats-next-california-spotlight.html")));
if(a.id!=="md-3bf28954325d")appendPowerEvidence(card,a);
if(!useLocationTreatment){appendGroupedParentLink(card,a);addProgrammeButton(card,a);}
const cycle=currentStandingCycle(a);
if(cycle&&['ongoing','standing'].includes(eventTime.value)){
 const block=document.createElement('section'),title=document.createElement('h4'),body=document.createElement('p');block.className='event-development';title.textContent=cycle.label;body.textContent=cycle.summary;block.append(title,body);
 for(const [label,url] of cycle.sources){const link=document.createElement('a');link.href=url;link.target='_blank';link.rel='noopener noreferrer';link.textContent=label+' ↗';block.append(link);}
 card.append(block);
}
if(a.id==='md-a509dc219626'){const detail=document.createElement('p');detail.className='kind';detail.textContent='A separate 2022 convention: 100 residents from 49 municipalities. The Métropole council approved 241 of 246 proposals in April 2023.';card.append(detail)}appendClimateFeature(card,a);appendMeetingLocations(card,a);appendGrandDebatFeature(card,a);if(a.id!==GRAND_DEBAT&&a.id!==centreValDeLoirePanel?.id&&(localSiteCards[a.id]||[]).length>1){
 const local=document.createElement('details'),label=document.createElement('summary');local.className='more-sources';label.textContent='Participating locations ('+localSiteCards[a.id].length+')';local.append(label);
 for(const site of [...localSiteCards[a.id]].sort((x,y)=>x.place.localeCompare(y.place))){
  const button=document.createElement('button');button.type='button';button.className='share-event';button.textContent=site.place;button.onclick=e=>{choose(a.map_key,a.id);selectSidebarEvent(a,site.key);crumb(e,'place');};local.append(button);
 }
 card.append(local);
}appendStandingBadge(card,a);const pilotKey=a.id==='proposal-greater-manchester-citizens-assembly-858'?'manchester':a.id==='md-38fcc00b5e6e'?'valcea':null;if(pilotKey)appendPilotFeature(card,pilotKey);appendFeaturedCase(card,a);appendMichiganFeature(card,a);appendLexingtonFeature(card,a);appendBritishColumbiaFeature(card,a);for(const update of a.developments||[]){const block=document.createElement('section'),label=document.createElement('p'),title=document.createElement('h4'),body=document.createElement('p'),why=document.createElement('p'),status=document.createElement('p'),source=document.createElement('a');block.className='event-development';label.className='development-date';label.textContent='What changed · '+update.date_label;title.textContent=update.title;body.textContent=update.text;why.textContent=update.significance;status.className='result-status';status.textContent=update.status_note;source.href=update.source_url;source.target='_blank';source.rel='noopener noreferrer';source.textContent=update.source_label+' ↗';block.append(label,title,body,why,status,source);card.append(block)}const moreSources=document.createElement('details');moreSources.className='more-sources';const moreSummary=document.createElement('summary');moreSummary.textContent='More sources';moreSources.append(moreSummary);let shownSources=0;for(const [i,url]of [...a.sources,...(a.id==='md-b44269953e10'?nieuwegeinFollowup.map(x=>x[1]):[]),...(outcomeSources[a.id]?[outcomeSources[a.id][1]]:[])].entries()){if(!/^https?:\/\//.test(url))continue;if(relatedRecord(a)&&/^https?:\/\/(?:www\.)?geonames\.org\//i.test(url)&&/^City reference point\b/i.test(a.source_labels?.[i]||''))continue;const link=document.createElement('a');link.href=url;link.target='_blank';link.rel='noopener noreferrer';link.textContent=a.id==='md-b44269953e10'&&i>=a.sources.length?nieuwegeinFollowup[i-a.sources.length][0]+' ↗':i===a.sources.length&&outcomeSources[a.id]?outcomeSources[a.id][0]+' ↗':(a.source_labels&&a.source_labels[i])?a.source_labels[i]+' ↗':a.source_links_unverified?'Listed event source ↗':url==='https://sfb1265.github.io/mini-publics/'?'Historical directory ↗':i===0?'Read source ↗':'Supporting source ↗';link.dataset.mapSource='';link.classList.add('event-source-link');if(!useLocationTreatment&&!brief&&pilotKey!=='manchester'&&shownSources<2&&!/server error|retrieval limited|partially retrieved|unavailable/i.test(link.textContent)){shownSources++;card.append(link)}else moreSources.append(link)}const moreSourceCount=moreSources.children.length-1;
if(englishCardTitles[a.id]){
 const titleNote=document.createElement('p');titleNote.className='location-note';titleNote.textContent='Also listed as: '+(a.original_name||a.name);moreSources.append(titleNote);
}
if(moreSourceCount||englishCardTitles[a.id]){
 moreSummary.textContent=moreSourceCount?(useLocationTreatment?'Sources (':'More sources (')+moreSourceCount+')':'Title and sources';
 card.append(moreSources);
}const details=document.createElement('details'),summary=document.createElement('summary'),p=document.createElement('p');details.className='event-story';summary.textContent=useLocationTreatment||brief||parts.method.length?'Full story':pilotKey?'Record details':proposedRecord(a)?'What is proposed':'What happened';appendEventSummary(p,a);details.append(summary);
if(parts.edited?.deferredStory!==undefined)deferStory(card,details,parts,leadLabel,a.id);
else appendFullStory(details,p,parts,leadLabel,a.id);
if(a.id==="md-3bf28954325d"){
 const videoRow=document.createElement('p'),videoLink=document.createElement('a'),preview=document.createElement('span'),pic=document.createElement('img'),play=document.createElement('span'),copy=document.createElement('span'),label=document.createElement('strong'),credit=document.createElement('small');
 videoRow.className='case-video-row';videoLink.className='case-video-link';
 videoLink.href='https://www.youtube.com/watch?v=-gH9bfIeleA';videoLink.target='_blank';videoLink.rel='noopener noreferrer';
 preview.className='case-video-thumb';preview.setAttribute('aria-hidden','true');
 pic.alt='';pic.width=320;pic.height=180;pic.loading='lazy';pic.decoding='async';pic.referrerPolicy='no-referrer';
 pic.addEventListener('error',()=>{pic.hidden=true;});if(showPhotos)pic.src=publishedSitePath("assets/toritama-assembly-preview.webp");pic.className='toritama-assembly-still';
 play.className='case-video-play';play.textContent='▶';
 label.textContent='Watch the Toritama assembly ↗';credit.textContent='Delibera Brasil · Organizer’s film';
 if(showPhotos)preview.append(pic);preview.append(play);copy.append(label,credit);videoLink.append(preview,copy);videoRow.append(videoLink);
 details.querySelector(':scope > p').after(videoRow);
 details.insertBefore(makeSpotlightLink('Case spotlight:','A town built on blue jeans wanted cleaner air',publishedSitePath("spotlights/toritama-clean-air.html")),details.querySelector('.selection-detail'));
}
if(a.id==='ac5239682388')details.insertBefore(makeSpotlightLink('Case spotlight:','First, what to build. Then, how to govern.',publishedSitePath("spotlights/mongolia-constitutional-poll-spotlight.html")),details.querySelector('.selection-detail'));
if(a.id==='sfb-210')details.insertBefore(makeSpotlightLink('Case spotlight:',"Melbourne asked 43 people to make the hard choices",publishedSitePath("spotlights/melbourne-peoples-panel-spotlight.html")),details.querySelector('.selection-detail'));
if(["gr-zitsa-consultation-committee-2011","gr-naousa-consultation-committee-2013","gr-west-achaea-consultation-committee-2019"].includes(a.id))details.insertBefore(makeSpotlightLink('Country spotlight · Greece',"When Greece gave residents a seat by lottery",publishedSitePath("spotlights/greece-municipal-lotteries.html")),details.querySelector('.selection-detail'));
const guide=eventSourceGuides[a.id];
if(guide){
 const row=document.createElement('p');
 row.className='event-source-guide';
 for(const [i,label,url] of [[0,guide.label,'source-guides/'+guide.file],[1,guide.original_label,guide.original_url]]){
  if(i)row.append(' · ');
  const link=document.createElement('a');link.className='event-inline-link';link.href=url;link.textContent=label;
  link.target='_blank';link.rel='noopener noreferrer';row.append(link);
 }
 details.insertBefore(row,details.querySelector('.selection-detail'));
}

const locationCopyForCard=publicLocationCopy(a);if(locationCopyForCard){const note=document.createElement('p');note.className='location-note';note.textContent=locationCopyForCard;details.append(note)}
if(parts.legacy&&a.sortition_status==='mixed_random_and_nonrandom'){
 const selection=document.createElement('details'),label=document.createElement('summary'),copy=document.createElement('p');
 selection.className='more-sources selection-detail';label.textContent='How participants were chosen';
 copy.textContent=a.selection_method||'Some participants were chosen by lottery. Others joined through a different route.';
 selection.append(label,copy);details.append(selection);
}
if(isEuWidePanel(a)){const scope=document.createElement('p');scope.className='location-note';scope.textContent='The outline shows the EU countries covered by the panel, not where it met.';details.append(scope)}if(a.grouped_dates&&a.grouped_dates.length>1){const dates=document.createElement('p');dates.textContent='Dates recorded: '+a.grouped_dates.join('; ');details.append(dates)}const catalogue=document.createElement('div');catalogue.className='source-catalogue-notes';if(!a.editorial_review&&a.catalogue_facts&&a.catalogue_facts.length){const facts=document.createElement('dl');facts.className='event-facts';for(const f of a.catalogue_facts){if(f.label==='Subject'&&a.event_summary&&a.event_summary.includes(f.value))continue;const term=document.createElement('dt'),value=document.createElement('dd');term.textContent=f.label;value.textContent=f.value;facts.append(term,value)}if(facts.childElementCount)catalogue.append(facts)}if(a.catalogue_account&&!a.editorial_review){const label=document.createElement('p'),account=document.createElement('blockquote');label.textContent='Catalogue description:';account.textContent=a.catalogue_account;catalogue.append(label,account)}placeStoryAndSelection(card,details,[...card.children].find(el=>el.classList.contains('event-source-link')||el.classList.contains('more-sources'))||null);addFullStoryPreview(details,summary,a.id);if(useLocationTreatment){moreSources.classList.add('programme-sources');appendLocationOverview(card,a);if(moreSources.parentNode===card)card.append(moreSources);}appendBoundaryCredit(card,a);consolidateCardSources(card,catalogue);appendBallotReviewExplainer(card,a);list.append(addCasePhoto(card,a))}
 if(rows.length>page.end){
 const paging=document.createElement('div');paging.className='results-pagination';paging.setAttribute('role','group');paging.setAttribute('aria-label','More matching records');
 const note=document.createElement('p');note.textContent='Showing '+(page.offset+1)+'–'+page.end+' of '+rows.length;
 const next=document.createElement('button');next.type='button';next.textContent='Show next '+Math.min(75,rows.length-page.end);next.addEventListener('click',()=>{const panel=list.closest('.case-panel'),top=panel?.scrollTop;limit+=75;render();if(panel)panel.scrollTop=top});
 const all=document.createElement('button');all.type='button';all.textContent='Show all';all.addEventListener('click',()=>{const panel=list.closest('.case-panel'),top=panel?.scrollTop;limit=rows.length-page.offset;render();if(panel)panel.scrollTop=top});
 paging.append(note,next,all);list.append(paging);
}}const standingBodies=released("standingBodies");
const standingFront=released("standingFront");
// Standing includes recent operation or a newly reaffirmed institutional mandate, not necessarily a sitting cycle.
function recentStanding(a){const status=standingBodies[a.id]?.activity;return status==='recent'||status==='reaffirmed'||status==='recurring'}
function appendStandingBadge(card,a){
 const info=standingBodies[a.id];if(!info)return;
 const badge=document.createElement('p'),label=document.createElement('strong'),note=document.createElement('p');
 badge.className='standing-badge'+(recentStanding(a)?'':' standing-history');label.textContent=info.label;
 if(recentStanding(a)){const dot=document.createElement('span');dot.className='standing-dot';dot.setAttribute('aria-hidden','true');badge.append(dot)}
 badge.append(label);note.className='standing-note';note.textContent=info.note;card.append(badge);
 const front=standingFront[a.id];
 if(front){
  const latest=document.createElement('p'),source=document.createElement('a');latest.className='standing-note';
  source.href=front.source;source.target='_blank';source.rel='noopener noreferrer';source.textContent='Source ↗';
  latest.append(document.createTextNode(front.text+' '),source);card.append(latest);
 }
 const details=document.createElement('details'),summary=document.createElement('summary');details.className='standing-status-details';summary.textContent='Status evidence';details.append(summary,note);
 const evidence=document.createElement('a');evidence.href=info.source;evidence.target='_blank';evidence.rel='noopener noreferrer';evidence.className='standing-evidence';evidence.textContent=info.reviewed==='2026-11-22'?'Source · checked 22 Nov 2026':info.reviewed==='2026-11-21'?'Source · checked 21 Nov 2026':'Source · checked 18 Nov 2026';details.append(evidence);card.append(details);
}
const ostKey='region:BEL:East Belgium (Ostbelgien)';
const ostAssemblyQuery='Ostbelgien citizens’ assemblies';
const ostAssemblyIds=new Set(['md-784458282b64','md-a626a5e3513b','md-6262c2d0439b','md-d6cc4916a147','md-8d962d704f10','md-17b0c81564a1','md-0944702af64e','md-5d682ae10e99']);
const context=options.snapshot.context,svgNS='http://www.w3.org/2000/svg';
const world=stage.querySelector('.world-map'),detailPanel=pick('detail-panel'),detailCanvas=pick('detail-canvas'),backButton=pick('back-view');
const initialView={x:0,y:150,w:1400,h:540},main={svg:world,view:{...initialView},spoke:null,page:0},detail={svg:null,view:null,spoke:null,page:0};let history=[],drawQueued=false;
function svgEl(n,a={}){const e=document.createElementNS(svgNS,n);for(const[k,v]of Object.entries(a))e.setAttribute(k,v);return e}
function btn(label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;return b}
function nationOf(a){return context.assignment[a.id]||null}
let viewPlaceKeys=new Set();
function syncViewSelection(){const scene=detailPanel.hidden?main:detail;viewPlaceKeys=scene===main&&!programmeFocus&&atWorldScale()?null:new Set(visibleMarkers(scene).map(m=>m.dataset.mapKey))}
refreshRelatedViewport=()=>{if(active==='view:extent'){updateScopeMap();syncViewSelection();}return false;};
function matchesArea(a,k){if(k?.startsWith('region:')&&recordRegionBoundary(a)===k)return true;if(k===ostKey&&['sfb-1281','sfb-1282'].includes(a.id))return true;if(k==='view:extent')return viewPlaceKeys===null||viewPlaceKeys.has(a.map_key)||(a.map_alias_keys||[]).some(key=>viewPlaceKeys.has(key));if(!k)return true;if(k===EU_SCOPE)return isEuWidePanel(a);if(k==='uk:GBR')return a.country_code==='GBR'&&a.level==='national';if(k.startsWith('country:'))return countryCodesFor(a).includes(k.slice(8));if(k.startsWith('nation:'))return a.country_code==='GBR'&&nationOf(a)===k.slice(11);if(k.startsWith('county:'))return (context.regional[k.slice(11)]||[]).includes(a.id);return a.map_key===k||(a.map_alias_keys||[]).includes(k)}
function placeName(k){if(k.startsWith('region:'))return k.split(':').slice(2).join(':');return (data.find(a=>(a.map_alias_keys||[]).includes(k))?.map_alias_places||{})[k]||data.find(a=>a.map_key===k)?.place||k.split(':').slice(2).join(':')}
function regionalHeading(key,name){const code=key.split(':')[1],country=data.find(a=>a.country_code===code)?.country;if(!country||norm(name).includes(norm(country)))return name;return name+' · '+country;}
function selectionTitle(){if(programmeFocus&&!selectedEvent)return programmeTitle(programmeFocus.key);if(selectedEvent){const a=data.find(a=>a.id===selectedEvent),site=sidebarFocus?.id===selectedEvent?findLocalSite(a,sidebarFocus.key):null;if(site)return site.place;return a?(a.place&&a.place!==a.country?a.place+' · '+a.country:a.country):'Selected event';}if(!active)return eventTime.value==='ongoing'?'Underway':eventTime.value==='upcoming'?'Upcoming':eventTime.value==='standing'?'Standing assemblies':eventTime.value==='proposed'?'Proposed':eventTime.value==='all'?'All events':eventTime.value==='past-only'?'Past only':'Past & underway';if(active==='view:extent')return 'Events shown in this view';if(active==='region:BEL:Brabant wallon')return 'Walloon Brabant, Belgium';if(active===ostKey)return 'German-speaking Community of Belgium';if(active===EU_SCOPE)return EU_TITLE;if(active==='uk:GBR')return 'United Kingdom · UK-wide';if(active.startsWith('nation:'))return active.slice(11);if(active.startsWith('county:'))return regionalHeading(active,context.units[active.slice(11)]?.name||'Regional events');if(active.startsWith('region:'))return regionalHeading(active,placeName(active));if(active.startsWith('country:'))return countryName(active.slice(8));return placeName(active)}
let showActiveViewResults=()=>{active='view:extent';selectedEvent=null;syncViewSelection();render();draw()};
const worldReturn=pick('return-to-filter-world');
let clearCompactReading=()=>{};
const hasGeographicScope=()=>!!(active||selectedEvent||sidebarFocus||search.value.trim()||!detailPanel.hidden);
let worldCameraMoved=()=>!!main.view&&(Math.abs(main.view.w-fit(initialView,main).w)>1||Math.abs(main.view.x-fit(initialView,main).x)>1||Math.abs(main.view.y-fit(initialView,main).y)>1);
let atWorldScale=()=>main.view.w>=.90*fit(initialView,main).w;
let fitWorldForFilter=()=>setView(main,initialView),clearWorldSearch=()=>{};
const resetHintButton=pick('reset');
let resetCameraAway=()=>worldCameraMoved(), resetDetailOpen=()=>false;
function syncResetHint(){
 // Leave a clean world view alone. Back history and ordinary scrolling do not count.
 const away=!!editorialFilter||hasGeographicScope()||!!programmeFocus||eventTime.value!==defaultWhen||
  level.value!=='all'||!!topic.value||powerEnabled||showRelated||relatedOnly||comparisonKinds.size||
  limit!==75||resetCameraAway()||resetDetailOpen()||
  !!list.querySelector('.case details[open], .case-toggle[aria-expanded=true]');
 if(resetHintButton.hasAttribute('data-away')!==away)resetHintButton.toggleAttribute('data-away',away);
}
list.addEventListener('toggle',e=>{if(e.target.matches?.('.case details'))syncResetHint()},true);
function syncWorldReturn(){
 syncResetHint();
 const hasFiltersToKeep=!!editorialFilter||eventTime.value!==defaultWhen||level.value!=='all'||!!topic.value||
  powerEnabled||showRelated||relatedOnly||comparisonKinds.size>0;
 const hide=!!programmeFocus||!hasFiltersToKeep||(!hasGeographicScope()&&!worldCameraMoved());
 if(worldReturn.hidden!==hide)worldReturn.hidden=hide;
}
function returnToFilteredWorld(){
 clearCompactReading();
 topicCountryScope=null;clearMapChooser();cancelSidebarMotion(main);cancelSidebarMotion(detail);
 active=null;selectedEvent=null;sidebarFocus=null;search.value='';viewPlaceKeys=null;limit=75;
 main.spoke=null;main.spokeKeys=null;detail.spoke=null;detail.spokeKeys=null;detail.returnState=null;detailPanel.hidden=true;
 history=[];backButton.hidden=true;pick('sidebar-location-note')?.remove();clearWorldSearch();
 fitWorldForFilter();render();draw();
 const panel=list.closest('.case-panel');if(panel)panel.scrollTop=0;
 heading.setAttribute('tabindex','-1');heading.focus({preventScroll:true});
}
worldReturn.onclick=returnToFilteredWorld;
let showAllCountry=code=>choose('country:'+code);
function showOstAssemblies(){
 clearProgramme();clearMapChooser();topicCountryScope=null;
 eventTime.value='all';level.value='all';topic.value='';setPowerFilters();
 relatedOnly=false;showRelated=false;comparisonKinds.clear();comparisonOnly=false;comparisonMenu.open=false;
 choose(ostKey,null,{animateRegion:false});
 search.value=ostAssemblyQuery;render();draw();
 zoomSidebarRegion(ostKey);
}
function isOstAssembliesShortcut(params){
 return params.get('dwp')==='1' && params.get('area')===ostKey &&
  params.get('q')===ostAssemblyQuery && params.get('time')==='past' &&
  [...params.keys()].every(key=>['dwp','area','q','time'].includes(key));
}
function makeSpotlightLink(label,headline,href,headingId=''){
 const row=document.createElement('div'),kicker=document.createElement('span'),link=document.createElement('a'),arrow=document.createElement('span'),title=document.createElement('span');
 row.className='map-spotlight-link';
 kicker.className='map-spotlight-kicker spotlight-badge';kicker.textContent=label;
 link.className='map-spotlight-target'+(label==='Case spotlight:'?' case-spotlight-target':'');
 link.href=href;link.target='_blank';link.rel='noopener noreferrer';
 arrow.className='map-spotlight-arrow';arrow.setAttribute('aria-hidden','true');arrow.textContent=' ↗';
 title.className='map-spotlight-headline';title.append(headline,arrow);
 link.append(kicker,document.createTextNode(' '),title);
 if(headingId){
  const heading=document.createElement('h3');heading.id=headingId;heading.append(link);row.append(heading);
 }else row.append(link);
 return row;
}
function countrySpotlightEligible(){
 return !selectedEvent&&!search.value.trim()&&['all','past'].includes(eventTime.value)&&level.value==='all'&&!topic.value&&!powerEnabled&&!relatedOnly&&!programmeFocus;
}
function appendIrelandSpotlight(nav){
 if(active!=='country:IRL'||!countrySpotlightEligible())return;
 const card=document.createElement('section');
 card.className='country-spotlight';card.setAttribute('aria-labelledby','ireland-spotlight-heading');
 card.innerHTML=`
 <p>One referendum passed, another failed, and a narrower drug policy went ahead.</p>
 <ul><li><a data-map-event-link href="#dwp=1&amp;event=9dd49f54f3d7">The Eighth Amendment</a></li>
 <li><a data-map-event-link href="#dwp=1&amp;event=md-ba79eb9c7aaa">Gender equality</a></li>
 <li><a data-map-event-link href="#dwp=1&amp;event=md-cd27a901cf57">Drug policy</a></li></ul>`;
 if(showPhotos){
  const image=document.createElement('img');image.loading='lazy';image.width=94;image.height=94;
  image.alt='Dublin Castle, where the 2016 citizens’ assembly first met';image.src=publishedSitePath("assets/ireland-dublin-castle.jpg");
  card.prepend(image);
 }
 if(embed?.shareBase)for(const a of card.querySelectorAll('[data-map-event-link]'))a.href=localMapLink(a.hash);
 const spotlight=makeSpotlightLink('Country spotlight · Ireland','One country, three different endings',publishedSitePath("spotlights/ireland-assembly-spotlight.html"),'ireland-spotlight-heading');
 if(showPhotos)card.querySelector('img').after(spotlight);else card.prepend(spotlight);
 nav.append(card);
}
function renderAreaNav(){const nav=pick('area-nav');nav.replaceChildren();if(!active)return;appendIrelandSpotlight(nav);if(active==='country:GRC'&&countrySpotlightEligible())nav.append(makeSpotlightLink('Country spotlight · Greece',"When Greece gave residents a seat by lottery",publishedSitePath("spotlights/greece-municipal-lotteries.html")));if(active===ostKey&&(!selectedEvent||ostAssemblyIds.has(selectedEvent))){const p=document.createElement('p');p.className='standing-badge';p.textContent='● Permanent citizens’ institution · 2026 council verified';const note=document.createElement('p');note.className='standing-note';note.textContent=released("value64");const a=document.createElement('a');a.href='https://www.buergerdialog.be/buergerrat/';a.target='_blank';a.rel='noopener';a.textContent='Current council: January–December 2026 ↗';const series=document.createElement('a');
series.href=localMapLink('#'+new URLSearchParams({dwp:'1',area:ostKey,time:'past',q:ostAssemblyQuery}));
series.className='ost-assemblies-link';
series.style.cssText='display:block;margin:.4rem 0;text-decoration:underline;text-underline-offset:.15em';
series.textContent='See all eight assemblies';
series.onclick=e=>{
 if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
 e.preventDefault();
 const target=new URL(series.href);
 if(!embed?.directHistory&&!embed?.shareBase&&location.hash!==target.hash)window.history.pushState(null,'',target);
 showOstAssemblies();
 heading.tabIndex=-1;heading.focus({preventScroll:true});
};
nav.append(p,note,a,series)}}
function choose(key,eventId=null,{animateRegion=true}={}){clearCompactReading();if(!key)topicCountryScope=null;else if(!eventId&&key.startsWith('country:'))topicCountryScope=key;cancelSidebarMotion(main);cancelSidebarMotion(detail);sidebarFocus=null;active=key;selectedEvent=eventId;limit=75;search.value='';if(!eventId){main.spoke=null;detail.spoke=null}render();draw();pulseSelectedRegion({map_key:key,level:key?.startsWith('country:')||key==='uk:GBR'?'national':key?.startsWith('region:')||key?.startsWith('nation:')||key?.startsWith('county:')?'regional':'',country_code:key==='uk:GBR'?'GBR':null},animateRegion);root.querySelector('.case-panel').scrollTop=0;if(!embed?.directHistory&&window.matchMedia&&window.matchMedia('(max-width:700px)').matches){requestAnimationFrame(()=>pick('map-stage').scrollIntoView({block:'start',behavior:'smooth'}))}}
function sceneSize(scene){const r=scene.svg.getBoundingClientRect();return {w:r.width||900,h:r.height||(scene===main?420:360)}}
function fit(v,scene){const {w,h}=sceneSize(scene),ratio=w/h,cx=v.x+v.w/2,cy=v.y+v.h/2;let vw=v.w,vh=v.h;if(vw/vh<ratio)vw=vh*ratio;else vh=vw/ratio;return {x:cx-vw/2,y:cy-vh/2,w:vw,h:vh}}
function setView(scene,v){cancelSidebarMotion(scene);scene.view=fit(v,scene);scene.svg.setAttribute('viewBox',`${scene.view.x} ${scene.view.y} ${scene.view.w} ${scene.view.h}`);if(active==='view:extent'){syncViewSelection();render()}draw()}
function scale(scene){const z=sceneSize(scene);return Math.min(z.w/scene.view.w,z.h/scene.view.h)}
function atEvent(scene,e){const m=scene.svg.getScreenCTM();return new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse())}
function shiftPageWheel(event){
 if(!event.shiftKey||event.ctrlKey||event.altKey||event.metaKey)return false;
 // Some browsers put a shifted vertical wheel delta on the horizontal axis.
 const amount=event.deltaY||event.deltaX;
 if(!amount)return false;
 event.preventDefault();
 const unit=event.deltaMode===1?16:event.deltaMode===2?window.innerHeight:1;
 window.scrollBy({top:amount*unit,behavior:'instant'});
 return true;
}
function zoomScene(scene,f,anchor=null){const v=scene.view,p=anchor||{x:v.x+v.w/2,y:v.y+v.h/2},maxWidth=scene===main?fit(initialView,main).w:1600,nw=Math.max(.015,Math.min(maxWidth,v.w/f)),factor=nw/v.w;setView(scene,{x:p.x-(p.x-v.x)*factor,y:p.y-(p.y-v.y)*factor,w:nw,h:v.h*factor})}
function visibleMarkers(scene){const v=scene.view;return [...scene.svg.querySelectorAll('circle.city-marker:not(.scope-inactive)')].filter(m=>{const x=+m.getAttribute('cx'),y=+m.getAttribute('cy');return x>=v.x&&x<=v.x+v.w&&y>=v.y&&y<=v.y+v.h&&getComputedStyle(m).display!=='none'})}
function markerPoint(m){return {x:+m.getAttribute('cx'),y:+m.getAttribute('cy')}}
function candidates(scene,m){const p=markerPoint(m),sc=scale(scene),seen=new Set();return visibleMarkers(scene).filter(n=>{const q=markerPoint(n),key=n.dataset.mapKey;if(seen.has(key)||Math.hypot(q.x-p.x,q.y-p.y)*sc>24)return false;seen.add(key);return true})}
function eventRows(k){const seen=new Set();return data.filter(a=>visible(a)&&matchesArea(a,k)&&!seen.has(a.id)&&seen.add(a.id))}
function ensureDetail(){if(detail.svg)return;const clone=world.cloneNode(true);clone.setAttribute('class','detail-map');clone.removeAttribute('width');clone.removeAttribute('height');clone.querySelectorAll('.dynamic-layer').forEach(x=>x.remove());clone.querySelectorAll('[id]').forEach(x=>{const old=x.id;x.id=old+'-detail'});clone.querySelectorAll('*').forEach(x=>{for(const a of [...x.attributes])if(a.value.includes('url(#'))x.setAttribute(a.name,a.value.replace(/url\(#([^)]*)\)/g,'url(#$1-detail)'))});clone.setAttribute('aria-label','Zoomable area detail map');detailCanvas.append(clone);detail.svg=clone;bindScene(detail)}
function openDetail(scene,m,near){detail.returnState={view:{...main.view},active,selectedEvent,spoke:main.spoke,spokeKeys:main.spokeKeys};ensureDetail();detailPanel.hidden=false;const pts=near.map(markerPoint);let x0=Math.min(...pts.map(p=>p.x)),x1=Math.max(...pts.map(p=>p.x)),y0=Math.min(...pts.map(p=>p.y)),y1=Math.max(...pts.map(p=>p.y));const w=Math.max(.65,(x1-x0)*2.5),h=Math.max(.4,(y1-y0)*2.5);detail.view={x:(x0+x1-w)/2,y:(y0+y1-h)/2,w,h};detail.spoke=near.length===1?m.dataset.mapKey:null;detail.spokeKeys=near.map(n=>n.dataset.mapKey);detail.page=0;pick('detail-title').textContent=near.length===1?placeName(m.dataset.mapKey):'Area detail';active='view:extent';selectedEvent=null;setView(detail,detail.view);pick('detail-expand').focus({preventScroll:true})}
function focusPlace(scene,key){const m=scene.svg.querySelector('circle[data-map-key=\"'+CSS.escape(key)+'\"]');if(!m)return;const p=markerPoint(m),v=scene.view,sz=sceneSize(scene),sc=scale(scene),x=(p.x-v.x)*sc,y=(p.y-v.y)*sc;if(x<240||x>sz.w-240||y<80||y>sz.h-80){scene.view={...v,x:p.x-v.w/2,y:p.y-v.h/2};scene.svg.setAttribute('viewBox',`${scene.view.x} ${scene.view.y} ${scene.view.w} ${scene.view.h}`)}}
function crowdedPlaces(scene,m){const p=markerPoint(m),sc=scale(scene),ids=new Set(eventRows(m.dataset.mapKey).map(a=>a.id));const near=[m];for(const n of candidates(scene,m)){if(n===m)continue;const q=markerPoint(n),distance=Math.hypot(q.x-p.x,q.y-p.y),rows=eventRows(n.dataset.mapKey);if(distance*sc>10||distance>1.2||!rows.some(a=>!ids.has(a.id)))continue;near.push(n);rows.forEach(a=>ids.add(a.id))}return near}
const crumb=(e,key)=>options.onBreadcrumb?.(e,key),fallbackTapOrigins=new WeakMap();
function pickMarker(scene,m,e){for(const animation of scene.svg.getAnimations({subtree:true}))if(animation.id==='sidebar-dot-pulse')animation.cancel();if(scene===main)detailPanel.hidden=true;choose(m.dataset.mapKey);const crowded=scene===main?crowdedPlaces(scene,m):[];if(crowded.length>1){openDetail(scene,m,crowded);crumb(e,'cluster');return}const rows=eventRows(m.dataset.mapKey);if(rows.length)crumb(e,rows.length>1?'cluster':'place');scene.spoke=rows.length>1?m.dataset.mapKey:null;scene.spokeKeys=scene.spoke?[m.dataset.mapKey]:null;scene.page=0;if(scene.spoke)focusPlace(scene,m.dataset.mapKey);render();draw();root.querySelector('.case-panel').scrollTop=0}
function bindScene(scene){const svg=scene.svg;for(const event of ['pointerdown','touchstart','wheel'])svg.addEventListener(event,()=>cancelSidebarMotion(scene),{passive:true});let drag=null,suppress=false;
 // Touch gestures share the same view limits and coordinate conversion as wheel zoom.
 let touchLast=null,tapStart=null,lastTap=null,tapTimer=null,touchBlocked=false,twoTap=null;
 const midpoint=ts=>({clientX:(ts[0].clientX+ts[1].clientX)/2,clientY:(ts[0].clientY+ts[1].clientY)/2});
 const gap=ts=>Math.hypot(ts[0].clientX-ts[1].clientX,ts[0].clientY-ts[1].clientY);
 svg.addEventListener('touchstart',e=>{e.preventDefault();if(e.touches.length>=2){twoTap=e.touches.length===2?{time:Date.now(),point:midpoint(e.touches),fingers:Array.from(e.touches,t=>({id:t.identifier,x:t.clientX,y:t.clientY}))}:null;clearTimeout(tapTimer);lastTap=null;tapStart=null;touchBlocked=true;touchLast={point:midpoint(e.touches),gap:gap(e.touches)}}else{const t=e.touches[0];tapStart={x:t.clientX,y:t.clientY,time:Date.now(),target:e.target};touchLast={point:{clientX:t.clientX,clientY:t.clientY},gap:0};touchBlocked=false}},{passive:false});
 svg.addEventListener('touchmove',e=>{e.preventDefault();if(twoTap&&Array.from(e.touches).some((t,i)=>{const f=twoTap.fingers.find(f=>f.id===t.identifier)||twoTap.fingers[i];return !f||Math.hypot(t.clientX-f.x,t.clientY-f.y)>8}))twoTap=null;if(!touchLast)return;const point=e.touches.length>=2?midpoint(e.touches):{clientX:e.touches[0].clientX,clientY:e.touches[0].clientY};if(e.touches.length>=2){const nextGap=gap(e.touches);if(touchLast.gap>0)zoomScene(scene,nextGap/touchLast.gap,atEvent(scene,touchLast.point));touchLast.gap=nextGap;touchBlocked=true}else if(tapStart&&Math.hypot(point.clientX-tapStart.x,point.clientY-tapStart.y)>5)touchBlocked=true;if(touchBlocked){const sc=scale(scene);setView(scene,{...scene.view,x:scene.view.x-(point.clientX-touchLast.point.clientX)/sc,y:scene.view.y-(point.clientY-touchLast.point.clientY)/sc})}touchLast.point=point},{passive:false});
 svg.addEventListener('touchend',e=>{e.preventDefault();if(e.touches.length){const t=e.touches[0];touchLast={point:{clientX:t.clientX,clientY:t.clientY},gap:0};touchBlocked=true;return}if(twoTap&&Date.now()-twoTap.time<350){zoomScene(scene,.5,atEvent(scene,twoTap.point));twoTap=null;touchLast=null;tapStart=null;return}twoTap=null;if(!touchBlocked&&tapStart&&Date.now()-tapStart.time<400){const tap=tapStart;if(lastTap&&Date.now()-lastTap.time<320&&Math.hypot(tap.x-lastTap.x,tap.y-lastTap.y)<28){clearTimeout(tapTimer);lastTap=null;zoomScene(scene,2,atEvent(scene,{clientX:tap.x,clientY:tap.y}))}else{lastTap={...tap,time:Date.now()};tapTimer=setTimeout(()=>{lastTap=null;suppress=false;const click=new MouseEvent('click',{bubbles:true,clientX:tap.x,clientY:tap.y});fallbackTapOrigins.set(click,e);tap.target.dispatchEvent(click)},320)}}touchLast=null;tapStart=null},{passive:false});
 svg.addEventListener('touchcancel',()=>{twoTap=null;touchLast=null;tapStart=null;lastTap=null;touchBlocked=true;clearTimeout(tapTimer)});

 svg.addEventListener('wheel',e=>{
  if(scene===main&&shiftPageWheel(e))return;
  e.preventDefault();zoomScene(scene,Math.exp(-e.deltaY*(e.deltaMode===1?16:1)*.0017),atEvent(scene,e));
 },{passive:false});
 svg.addEventListener('pointermove',e=>{if(e.pointerType==='touch'||drag?.moved)return;const code=e.target.closest('[data-hover-country]')?.dataset.hoverCountry||null;if(scene.hoverCountry!==code){scene.hoverCountry=code;scheduleDraw()}});svg.addEventListener('pointerleave',()=>{if(scene.hoverCountry){scene.hoverCountry=null;scheduleDraw()}});
 svg.addEventListener('pointerdown',e=>{if(e.pointerType==='touch'||e.button!==0)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,v:{...scene.view},moved:false};suppress=false});
 svg.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.hypot(dx,dy)<4&&!drag.moved)return;drag.moved=true;svg.setPointerCapture(e.pointerId);const sc=scale(scene);setView(scene,{...drag.v,x:drag.v.x-dx/sc,y:drag.v.y-dy/sc});e.preventDefault()});
 function end(e){if(!drag)return;suppress=drag.moved;if(drag.moved)scene.hoverCountry=null;drag=null;if(svg.hasPointerCapture(e.pointerId))svg.releasePointerCapture(e.pointerId)}svg.addEventListener('pointerup',end);svg.addEventListener('pointercancel',end);
 svg.addEventListener('click',e=>{if(suppress){suppress=false;e.preventDefault();return}const origin=fallbackTapOrigins.get(e)||e,eventLabel=e.target.closest('[data-event-id]');if(eventLabel){crumb(origin,'event');choose(eventLabel.dataset.placeKey,eventLabel.dataset.eventId);scene.spoke=eventLabel.dataset.placeKey;focusPlace(scene,scene.spoke);draw();return}const page=e.target.closest('[data-spoke-page]');if(page){scene.page+=+page.dataset.spokePage;draw();return}const control=e.target.closest('[data-map-key]');if(control?.matches('circle.city-marker')){pickMarker(scene,control,origin);return}if(control?.dataset.mapKey==='uk:GBR'){crumb(origin,'place');choose('uk:GBR',null,{animateRegion:false});return}const p=atEvent(scene,e),sc=scale(scene);let nearest=null,distance=12;for(const m of visibleMarkers(scene)){const q=markerPoint(m),dd=Math.hypot(p.x-q.x,p.y-q.y)*sc;if(dd<distance){nearest=m;distance=dd}}if(nearest){pickMarker(scene,nearest,origin);return}if(control){if(eventRows(control.dataset.mapKey).length)crumb(origin,'place');choose(control.dataset.mapKey);return}scene.spoke=null;draw()});
 svg.addEventListener('keydown',e=>{if(e.key!=='Enter'&&e.key!==' ')return;const el=e.target.closest('[data-map-key],[data-event-id],[data-spoke-page]');if(!el)return;e.preventDefault();if(el.dataset.eventId){crumb(e,'event');choose(el.dataset.placeKey,el.dataset.eventId);scene.spoke=el.dataset.placeKey;focusPlace(scene,scene.spoke);draw()}else if(el.dataset.spokePage){scene.page+=+el.dataset.spokePage;draw()}else if(el.matches('circle.city-marker'))pickMarker(scene,el,e);else{if(eventRows(el.dataset.mapKey).length)crumb(e,'place');choose(el.dataset.mapKey,null,{animateRegion:!el.matches('.uk-callout')})}});
}
function expandDetail(){if(detailPanel.hidden)return;history.push(detail.returnState||{view:{...main.view},active,selectedEvent,spoke:main.spoke,spokeKeys:main.spokeKeys});const v={...detail.view},spoke=detail.spoke;detailPanel.hidden=true;main.spoke=spoke;main.spokeKeys=detail.spokeKeys;setView(main,v);backButton.hidden=false;render()}
pick('detail-expand').onclick=expandDetail;pick('detail-close').onclick=()=>{detailPanel.hidden=true;if(active==='view:extent'){syncViewSelection();render()}draw()};scopedListen(root,'keydown',e=>{if(e.key==='Escape'&&!detailPanel.hidden){detailPanel.hidden=true;pick('zoom-in').focus();if(active==='view:extent'){syncViewSelection();render()}draw()}});pick('detail-in').onclick=()=>zoomScene(detail,1.7);pick('detail-out').onclick=()=>zoomScene(detail,1/1.7);
backButton.onclick=()=>{if(programmeFocus){endProgramme();return}const old=history.pop();if(!old)return;active=old.active;selectedEvent=old.selectedEvent;main.spoke=old.spoke;main.spokeKeys=old.spokeKeys;detailPanel.hidden=true;setView(main,old.view);backButton.hidden=!history.length;render()};
// Index towns once so a close-up only visits nearby cells.
const grid=new Map();for(const c of context.cities){const k=Math.floor(c[1]/20)+','+Math.floor(c[2]/20);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(c)}
function towns(v,pop=0){const a=[];for(let x=Math.floor(v.x/20);x<=Math.floor((v.x+v.w)/20);x++)for(let y=Math.floor(v.y/20);y<=Math.floor((v.y+v.h)/20);y++)for(const c of grid.get(x+','+y)||[]){if(c[3]<pop)break;if(c[1]>=v.x&&c[1]<=v.x+v.w&&c[2]>=v.y&&c[2]<=v.y+v.h)a.push(c)}return a.sort((a,b)=>b[3]-a[3])}
function shortLabel(a){if(a.map_label)return a.map_label+(a.year?' · '+a.year:'');let n=standingBodies[a.id]?.short||a.name||'Event';const place=(a.place||'').split(',')[0];if(place&&n.toLowerCase().startsWith(place.toLowerCase()))n=n.slice(place.length).replace(/^[\s:—–-]+/,'');n=n.replace(/^(Citizens[’']?\s+)?(Climate Assembly|Assembly on Climate Change)$/i,'Climate').replace(/^(Citizens[’']?\s+(Assembly|Jury|Panel)\s+(on|for)\s+)/i,'');if(!n)n=a.name;return (recentStanding(a)?'● ':'')+n+(a.year&&!n.includes(String(a.year))?' · '+a.year:'')}
function boxText(layer,label,x,y,width,sc,attrs={}){const g=svgEl('g',{transform:`translate(${x} ${y}) scale(${1/sc})`,...attrs});const words=label.split(/\s+/),lines=[''];for(const word of words){let i=lines.length-1;if((lines[i]+' '+word).length>Math.floor(width/6.5)&&lines[i])lines.push(word);else lines[i]+=(lines[i]?' ':'')+word}if(lines.length>2){lines[1]=lines.slice(1).join(' ');if(lines[1].length>Math.floor(width/6.5))lines[1]=lines[1].slice(0,Math.floor(width/6.5)-1)+'…';lines.length=2}const h=lines.length*15+12;g.append(svgEl('rect',{width,height:h,rx:3,class:'event-label-box'}));lines.forEach((line,i)=>{const t=svgEl('text',{x:7,y:18+i*15,class:'event-label-text'});t.textContent=line;g.append(t)});const title=svgEl('title');title.textContent=label;g.append(title);layer.append(g);return h}
function intersects(a,b){return a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y}
function annotate(scene,layer,sc){const v=scene.view,z=1400/v.w,sz=sceneSize(scene),occupied=[];let added=0;
 function label(text,x,y,font=12,extra='geo-label'){const px=(x-v.x)*sc,py=(y-v.y)*sc,b={x:px+7,y:py-font,w:Math.min(220,text.length*font*.56),h:font+7};if(b.x<0||b.y<0||b.x+b.w>sz.w||b.y+b.h>sz.h||occupied.some(a=>intersects(a,b)))return false;occupied.push(b);const t=svgEl('text',{x:x+7/sc,y:y-3/sc,'font-size':font/sc,class:extra});t.textContent=text;layer.append(t);return true}
 if(z>=3&&z<80){for(const [n,x,y]of context.nationAnchors){if(label(n,x,y,13,'nation-label')){const t=layer.lastElementChild;t.setAttribute('data-map-key','nation:GBR:'+n);t.setAttribute('role','button');t.setAttribute('tabindex','0')}}}
 if(z>=3){for(const r of context.regions){if(r[3]<v.x||r[1]>v.x+v.w||r[4]<v.y||r[2]>v.y+v.h)continue;if(!(context.greenCountries.includes(r[8])&&context.regionalCountries.includes(r[8]))){if(scene.hoverCountry!==r[8])continue}layer.append(svgEl('path',{d:r[7],class:'reference-boundary','data-reference-country':r[8]}));if(z<45&&added<12&&(r[3]-r[1])*sc>100&&(r[4]-r[2])*sc>50&&label(r[0],r[5],r[6],11,'region-label'))added++}}
 const pop=z<2?15000000:z<4?1000000:z<10?250000:z<25?50000:z<60?10000:0;let shown=0;for(const c of towns(v,pop)){if(c[3]<pop)continue;if(label(c[0],c[1],c[2])){layer.append(svgEl('circle',{cx:c[1],cy:c[2],r:1.3/sc,class:'reference-town'}));if(++shown>=65)break}}
 if(z>=70){let n=0;for(const m of visibleMarkers(scene)){if(m.dataset.mapKey===scene.spoke)continue;const rows=eventRows(m.dataset.mapKey),p=markerPoint(m);if(rows.length===1&&label(shortLabel(rows[0]),p.x,p.y+18/sc,11,'near-event-label')){const t=layer.lastElementChild;if(recentStanding(rows[0]))t.classList.add('standing-near-label');t.setAttribute('data-event-id',rows[0].id);t.setAttribute('data-place-key',m.dataset.mapKey);t.setAttribute('tabindex','0');t.setAttribute('role','button');if(++n>=12)break}}}
}
function drawSpokes(scene,layer,sc){if(!scene.spoke)return;const m=scene.svg.querySelector('circle[data-map-key="'+CSS.escape(scene.spoke)+'"]');if(!m)return;const p=markerPoint(m),v=scene.view,sz=sceneSize(scene),cx=(p.x-v.x)*sc,cy=(p.y-v.y)*sc;if(cx<0||cy<0||cx>sz.w||cy>sz.h)return;const seen=new Set(),rows=(scene.spokeKeys||[scene.spoke]).flatMap(key=>eventRows(key).map(record=>({record,key}))).filter(item=>!seen.has(item.record.id)&&seen.add(item.record.id)),per=Math.max(2,Math.min(sz.w<450?4:8,Math.floor((sz.h-70)/55)*2)),pages=Math.ceil(rows.length/per);scene.page=Math.max(0,Math.min(scene.page,pages-1));const batch=rows.slice(scene.page*per,(scene.page+1)*per),width=Math.min(205,(sz.w-60)/2);batch.forEach((item,i)=>{const a=item.record,key=item.key,origin=scene.svg.querySelector('circle[data-map-key=\"'+CSS.escape(key)+'\"]'),point=origin?markerPoint(origin):p;const right=i%2===1,slot=Math.floor(i/2),colCount=Math.ceil(batch.length/2),ly=Math.max(pages>1?45:15,Math.min(sz.h-colCount*55-15,cy-colCount*27))+slot*55,leftX=Math.max(7,Math.min(sz.w-2*width-27,cx-42-width)),lx=right?Math.min(sz.w-width-7,Math.max(leftX+width+20,cx+42)):leftX,endX=right?lx:lx+width;layer.append(svgEl('line',{x1:point.x,y1:point.y,x2:v.x+endX/sc,y2:v.y+(ly+17)/sc,class:'event-spoke'}));boxText(layer,shortLabel(a),v.x+lx/sc,v.y+ly/sc,width,sc,{'data-event-id':a.id,'data-place-key':key,'role':'button','tabindex':'0','aria-label':a.name+(standingBodies[a.id]?' — '+standingBodies[a.id].label:''),class:recentStanding(a)?'standing-label':''})});if(pages>1){boxText(layer,'‹ Previous',v.x+8/sc,v.y+8/sc,95,sc,{'data-spoke-page':'-1',role:'button',tabindex:'0'});boxText(layer,`${scene.page+1}/${pages} · Next ›`,v.x+(sz.w-110)/sc,v.y+8/sc,100,sc,{'data-spoke-page':'1',role:'button',tabindex:'0'})}}
function drawScene(scene){if(!scene.svg||(scene===detail&&detailPanel.hidden))return;const svg=scene.svg,sc=scale(scene);svg.querySelectorAll('.dynamic-layer').forEach(x=>x.remove());let markerLayer=svg.querySelector('.event-marker-layer');if(!markerLayer){markerLayer=svgEl('g',{class:'event-marker-layer'});for(const marker of svg.querySelectorAll('circle.city-marker'))markerLayer.append(marker)}svg.append(markerLayer);svg.querySelectorAll('pattern').forEach(p=>p.setAttribute('patternTransform',`scale(${1/sc})`));const layer=svgEl('g',{class:'dynamic-layer'});svg.append(layer);svg.classList.toggle('only-national',level.value==='national');svg.classList.toggle('only-local',level.value==='local');annotate(scene,layer,sc);
 const markerRadius=4.5;
 const darkRimWidth=1;
 for(const m of svg.querySelectorAll('circle.city-marker')){const sel=m.dataset.mapKey===(sidebarFocus?.key||active),radius=sel?markerRadius+1.5:markerRadius;m.setAttribute('r',radius/sc);m.style.r=(radius/sc)+'px';m.classList.toggle('selected',sel);if(sel&&!m.classList.contains('scope-inactive'))layer.append(svgEl('circle',{cx:m.getAttribute('cx'),cy:m.getAttribute('cy'),r:(markerRadius+4)/sc,class:'marker-halo'}))}
 // Fixed one-pixel white rims separate dark markers at every zoom level.
 const rims=svgEl('g',{'class':'marker-outline-layer','pointer-events':'none','aria-hidden':'true'});
 for(const m of visibleMarkers(scene)){
  const fill=(m.getAttribute('fill')||'').toLowerCase(),light=['#fffefb','#ffffff','#fff','white'].includes(fill);
  m.style.stroke=light?'#344f43':'#ffffff';m.style.strokeWidth=(light?.85:darkRimWidth)+'px';
  rims.append(svgEl('circle',{cx:m.getAttribute('cx'),cy:m.getAttribute('cy'),r:m.getAttribute('r'),fill:'none',stroke:light?'#344f43':'#ffffff','stroke-width':light?.85:darkRimWidth,'vector-effect':'non-scaling-stroke'}));
 }
 layer.insertBefore(rims,layer.firstChild);
 for(const p of svg.querySelectorAll('path[data-map-key]'))p.classList.toggle('selected',p.dataset.mapKey===(sidebarFocus?.key||active));
 const [ux,uy]=svgPointFromLonLat(UK_CHIP_LONLAT),v=scene.view;if(1400/v.w>=5&&ux>=v.x&&ux<=v.x+v.w&&uy>=v.y&&uy<=v.y+v.h){const g=svgEl('g',{transform:`translate(${ux} ${uy}) scale(${1/sc})`,'data-map-key':'uk:GBR',role:'button',tabindex:'0','aria-label':'UK-wide activity',class:'uk-callout'});g.append(svgEl('rect',{x:-22,y:-22,width:44,height:44,class:'scope-chip-hit'}));g.append(svgEl('rect',{x:-13,y:-9,width:26,height:18,rx:4,class:'scope-chip-face'}));const t=svgEl('text',{'text-anchor':'middle',y:4});t.textContent='UK';g.append(t);layer.append(g)}if(active===ostKey&&1400/v.w>=12&&723>=v.x&&723<=v.x+v.w&&279>=v.y&&279<=v.y+v.h)boxText(layer,'● Ostbelgien · Standing citizens’ dialogue',723+10/sc,279-28/sc,205,sc,{'data-map-key':ostKey,role:'button',tabindex:'0',class:'standing-label'});drawSpokes(scene,layer,sc)
}
function draw(){root.querySelectorAll('.regional-selection-feedback').forEach(p=>{if((p.dataset.feedbackOwner||p.dataset.mapKey)!==(sidebarFocus?.key||active))p.classList.remove('regional-selection-feedback','regional-selection-pulse')});if(!sidebarFocus)pick('sidebar-location-note')?.remove();drawScene(main);if(!detailPanel.hidden)drawScene(detail);syncWorldReturn()}
function scheduleDraw(){if(drawQueued)return;drawQueued=true;requestAnimationFrame(()=>{drawQueued=false;draw()})}
for(const type of ['click','auxclick'])list.addEventListener(type,e=>{
 if(e.defaultPrevented||e.button!==(type==='auxclick'?1:0))return;
 const source=e.target.closest?.('a[data-map-source],a.event-source-link,a.event-inline-link,.more-sources a,.event-development a');
 if(source&&/^https?:$/.test(source.protocol))crumb(e,'source');
});
let clearSidebarFilterFollow=()=>{};
function resetSidebarForFilter(){
 clearSidebarFilterFollow();
 const panel=list.closest('.case-panel');
 if(panel)panel.scrollTo({top:0,behavior:'instant'});
}
 relatedButton.addEventListener('change',e=>{
 if(!relatedAvailable())return;
 showRelated=relatedButton.checked;relatedOnly=false;
 if(!showRelated&&!comparisonKinds.size)comparisonOnly=false;
 if(showRelated&&powerEnabled)setPowerFilters();
 const removedSelection=!showRelated&&data.some(a=>relatedRecord(a)&&(a.id===selectedEvent||a.id===sidebarFocus?.id||a.map_key===active));
 if(removedSelection){
  active='view:extent';selectedEvent=null;sidebarFocus=null;pick('sidebar-location-note')?.remove();
 }
 limit=75;if(!refreshRelatedViewport(removedSelection))render();draw();
 resetSidebarForFilter();
 crumb(e,'filter');
});
function refreshComparison(e,{clearSelection=false}={}){
 const removed=data.find(a=>comparisonRecord(a)&&!comparisonKinds.has(a.comparison_selection)&&(a.id===selectedEvent||a.map_key===active));
 if(removed||clearSelection){topicCountryScope=null;active=null;selectedEvent=null;sidebarFocus=null;viewPlaceKeys=null;pick('sidebar-location-note')?.remove();}
 clearMapChooser();limit=75;render();draw();resetSidebarForFilter();crumb(e,'filter');
}
for(const box of comparisonBoxes)box.addEventListener('change',e=>{
 if(box.checked)comparisonKinds.add(box.value);else comparisonKinds.delete(box.value);
 if(!comparisonKinds.size&&!showRelated)comparisonOnly=false;
 if(relatedOnly&&box.checked)relatedOnly=false;
 refreshComparison(e);
});
comparisonOnlyBox.addEventListener('change',e=>{
 comparisonOnly=comparisonOnlyBox.checked;
 if(comparisonOnly){
  if(!comparisonKinds.size&&!showRelated)comparisonKinds=new Set(comparisonBoxes.map(box=>box.value));
  relatedOnly=false;
 }
 refreshComparison(e,{clearSelection:comparisonOnly&&!!selectedEvent&&!data.some(a=>a.id===selectedEvent&&(comparisonVisible(a)||relatedVisible()&&relatedRecord(a)))});
});
comparisonSwitch.addEventListener('click',e=>{
 const removedClimate=showRelated&&data.some(a=>relatedRecord(a)&&(a.id===selectedEvent||a.id===sidebarFocus?.id||a.map_key===active));
 showRelated=false;relatedOnly=false;comparisonKinds.clear();comparisonOnly=false;comparisonMenu.open=false;
 refreshComparison(e,{clearSelection:removedClimate});comparisonMenu.querySelector('summary').focus({preventScroll:true});
});
pick('comparison-done').onclick=()=>{comparisonMenu.open=false;comparisonMenu.querySelector('summary').focus()};
bindScene(main);pick('zoom-in').onclick=()=>zoomScene(main,1.6);pick('zoom-out').onclick=()=>zoomScene(main,1/1.6);
function refreshAfterSubjectFilter(e){
 const keepCountry=topicCountryScope;
 clearProgramme();clearMapChooser();clearWorldSearch();
 if(keepCountry){showAllCountry(keepCountry.slice(8));}
 else{
  active=null;selectedEvent=null;sidebarFocus=null;search.value='';viewPlaceKeys=null;limit=75;
  main.spoke=null;main.spokeKeys=null;detail.spoke=null;detail.spokeKeys=null;detail.returnState=null;detailPanel.hidden=true;
  pick('sidebar-location-note')?.remove();
  fitWorldForFilter();render();draw();
 }
 resetSidebarForFilter();crumb(e,'filter');
}
topic.addEventListener('change',refreshAfterSubjectFilter);
const powerButton=powerMenu.querySelector('summary');
const tipTriggers=[powerButton,comparisonMenu.querySelector('summary')];
for(const trigger of tipTriggers){
 const allowTip=()=>trigger.removeAttribute('data-tip-dismissed');
 trigger.addEventListener('pointerleave',allowTip);
 trigger.addEventListener('blur',allowTip);
}
for(const menu of [powerMenu,comparisonMenu]){
 menu.addEventListener('toggle',()=>{if(!menu.open)menu.querySelector('summary').setAttribute('data-tip-dismissed','');});
}
scopedListen(root,'keydown',e=>{
 if(e.key!=='Escape')return;
 for(const trigger of tipTriggers){
  if(trigger.matches(':hover,:focus-visible'))trigger.setAttribute('data-tip-dismissed','');
 }
});

function applyPower(power,result,e,enabled){
 if(enabled){relatedOnly=false;}
 setPowerFilters(power,result,enabled);powerMenu.open=false;powerButton.focus({preventScroll:true});refreshAfterSubjectFilter(e);
}
powerForm.addEventListener('submit',e=>{e.preventDefault();applyPower(powerSelect.value,resultSelect.value,e,true)});
function clearPowerKeepingCamera(e){
 const view=realMap?.getView(),center=view?.getCenter()?.slice(),resolution=view?.getResolution();
 view?.cancelAnimations();
 setPowerFilters();powerMenu.open=false;
 clearProgramme();clearMapChooser();clearWorldSearch();
 topicCountryScope=null;active=null;selectedEvent=null;sidebarFocus=null;viewPlaceKeys=null;limit=75;
 main.spoke=null;main.spokeKeys=null;detail.spoke=null;detail.spokeKeys=null;detail.returnState=null;detailPanel.hidden=true;
 pick('sidebar-location-note')?.remove();
 if(view&&center&&Number.isFinite(resolution)){view.cancelAnimations();view.setCenter(center);view.setResolution(resolution);}
 render();draw();
 resetSidebarForFilter();
 powerButton.focus({preventScroll:true});crumb(e,'filter');
}
pick('power-clear').onclick=clearPowerKeepingCamera;
powerSwitch.addEventListener('click',clearPowerKeepingCamera);
powerMenu.addEventListener('toggle',()=>{if(powerMenu.open){powerSelect.value=powerFilter;resultSelect.value=resultFilter;}});
const toolbarMenus=[powerMenu,comparisonMenu];
for(const menu of toolbarMenus){
 menu.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||!menu.open)return;
  e.preventDefault();menu.open=false;menu.querySelector('summary').focus({preventScroll:true});
 });
}
function closeToolbarMenusOutside(e){
 for(const menu of toolbarMenus)if(menu.open&&!menu.contains(e.target))menu.open=false;
}
// Capture before the map widget can handle or stop the pointer event.
scopedListen(root.ownerDocument,'pointerdown',closeToolbarMenusOutside,true);
scopedListen(root.ownerDocument,'click',closeToolbarMenusOutside,true);
search.addEventListener('input',()=>{topicCountryScope=null;clearProgramme();pick('sidebar-location-note')?.remove();sidebarFocus=null;active=null;selectedEvent=null;main.spoke=null;detail.spoke=null;limit=75;render();draw();resetSidebarForFilter()});level.addEventListener('change',e=>{clearProgramme();sidebarFocus=null;limit=75;selectedEvent=null;render();draw();resetSidebarForFilter();crumb(e,'filter')});pick('reset').onclick=()=>{topicCountryScope=null;clearProgramme();showRelated=false;relatedOnly=false;comparisonKinds.clear();comparisonOnly=false;comparisonMenu.open=false;sidebarFocus=null;active=null;selectedEvent=null;limit=75;search.value='';level.value='all';topic.value='';setPowerFilters();powerMenu.open=false;eventTime.value=defaultWhen;history=[];backButton.hidden=true;detailPanel.hidden=true;main.spoke=null;setView(main,initialView);render();draw();root.querySelector('.case-panel').scrollTop=0};
eventTime.addEventListener('change',e=>{if(realReady)return;if(programmeFocus)clearProgramme();sidebarFocus=null;selectedEvent=null;active=null;limit=75;render();draw();resetSidebarForFilter();crumb(e,'filter')});
observe(ResizeObserver,()=>{main.view=fit(main.view,main);world.setAttribute('viewBox',`${main.view.x} ${main.view.y} ${main.view.w} ${main.view.h}`);if(detail.svg&&!detailPanel.hidden){detail.view=fit(detail.view,detail);detail.svg.setAttribute('viewBox',`${detail.view.x} ${detail.view.y} ${detail.view.w} ${detail.view.h}`)}scheduleDraw()},stage);
// One OpenLayers view and one projection at every zoom.
let realMap=null,realReady=false;
cleanup.push(()=>realMap?.dispose());
const geography={type:'FeatureCollection',features:[...options.snapshot.features.flat().filter(f=>f.properties?.key!=="city:FRA:Centre-Val de Loire, France"),...released("value65")]},projection=[3.72270786412835, 700.052656189262, -3.5931235191001876, 459.7572786487495];
const fullMapGeometry=options.snapshot.features.length===2;
delete options.snapshot;
const ll=(x,y)=>[(x-projection[1])/projection[0],(y-projection[3])/projection[2]];
const svgPointFromLonLat=([lon,lat])=>[lon*projection[0]+projection[1],lat*projection[2]+projection[3]];
const originalDraw=draw,originalSelect=selectSidebarEvent,originalChoose=choose,originalRender=render,originalAnimate=animateSidebarView;
const reduced=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let clearMapChooser=()=>{},clearMainSpokes=()=>{};
let eventLayer,selectedLayer,eventFeatures,allowedKeys=new Set(),selectableKeys=new Set(),selectionKey='',selectionPoint='',selectionCountryKeys=new Set(),pulseStart=-Infinity,pointPulseId=null,pulseEndTimer,redrawPulseDetail=()=>{};
// One membership index for dots, lists, labels and selection.
const pointFeatures=new Map(),recordPointKeys=new Map();
// Regional remit is independent of a record's venue/lookup point. These links
// use reviewed record evidence and an existing exact polygon, never a name guess.
const regionBoundaryFeatures=new Map();
const reviewedRegionRemits=Object.freeze(released("value66"));
function recordRegionBoundary(a){
 if(!a||a.level!=='regional')return null;
 const key=a.scope_boundary_key||reviewedRegionRemits[a.id]||a.map_key;
 return regionBoundaryFeatures.has(key)?key:null;
}

function appendBoundaryCredit(card,row){
 function disclose(credit){
  const details=document.createElement('details'),label=document.createElement('summary');
  details.className='more-sources map-event-credits';label.textContent='Credits';
  details.append(label,credit);card.append(details);
 }
 const boundary=recordRegionBoundary(row);
 if(boundary==='region:AUS:Australian Capital Territory'){
  const credit=document.createElement('p'),source=document.createElement('a');credit.className='location-note map-boundary-credit';
  source.href='https://geo.abs.gov.au/arcgis/rest/services/ASGS2026/STE/MapServer/1';
  source.target='_blank';source.rel='noopener noreferrer';source.textContent='Australian Bureau of Statistics · ASGS Edition 4';
  credit.append('Boundary data: ',source,'. Generalized 2026 territory outline.');disclose(credit);return;
 }
 if(boundary==='region:ESP:Gipuzkoa'){
  const credit=document.createElement('p'),source=document.createElement('a');credit.className='location-note map-boundary-credit';
  source.href='https://www.geo.euskadi.eus/limites-administrativos-del-pais-vasco/webgeo00-dataset/es/';
  source.target='_blank';source.rel='noopener noreferrer';source.textContent='Eusko Jaurlaritza / Gobierno Vasco. geoEuskadi';
  credit.append('Boundary data: ',source,'. 2025 historical-territory layer, simplified for display.');disclose(credit);return;
 }
 if(['region:ESP:Besaya','region:ESP:Debagoiena','region:ESP:Catalonia','region:ESP:Mallorca','region:ESP:Valencian Community'].includes(boundary)){
  const credit=document.createElement('p'),source=document.createElement('a');credit.className='location-note map-boundary-credit';
  const mallorca=boundary==='region:ESP:Mallorca',catalonia=['region:ESP:Catalonia','region:ESP:Valencian Community'].includes(boundary)||mallorca;
  source.href=catalonia?'https://www.geoboundaries.org/api/current/gbOpen/ESP/ADM1/':'https://centrodedescargas.cnig.es/CentroDescargas/limites-municipales-provinciales-autonomicos';
  source.target='_blank';source.rel='noopener noreferrer';
  source.textContent=catalonia?'Instituto Geográfico Nacional de España via geoBoundaries · CC BY 4.0':'© Instituto Geográfico Nacional de España (BDLJE) · CC BY 4.0';
  credit.append('Boundary data: ',source,mallorca?'. Generalized 2017 outline of Mallorca itself; nearby islands and islets are not included.':catalonia?'. Generalized 2017 regional outline.':'. Municipal outlines from the 2025 layer, combined and simplified for display; not historical reconstructions.');disclose(credit);return;
 }
 if(boundary==='region:AUT:Montafon'||boundary==='region:AUT:Mühlviertler Alm'){
  const credit=document.createElement('p'),source=document.createElement('a');credit.className='location-note map-boundary-credit';
  source.href='https://data.statistik.gv.at/web/meta.jsp?dataset=OGDEXT_GEM_1';source.target='_blank';source.rel='noopener noreferrer';
  source.textContent='Statistik Austria · CC BY 4.0';
  const year=boundary==='region:AUT:Montafon'?'2011':'2015';
  credit.append('Boundary data: ',source,'. Municipal outlines from '+year+', combined and simplified for display.');disclose(credit);return;
 }
 if(boundary==='region:CAN:Greater Toronto and Hamilton Area'||boundary==='region:CAN:Halton Region'){
  const credit=document.createElement('p'),source=document.createElement('a');credit.className='location-note map-boundary-credit';
  source.href='https://geo.statcan.gc.ca/geo_wa/rest/services/2021/Cartographic_boundary_files/MapServer/4';source.target='_blank';source.rel='noopener noreferrer';
  source.textContent='Statistics Canada, 2021 Census Cartographic Boundary Files';
  credit.append('Boundary data: ',source,'. Open Government Licence – Canada. Combined and simplified for display; not a reconstruction of the exact boundary at the time.');disclose(credit);return;
 }
 if(boundary==='region:DNK:Capital and Southern Denmark'){
  const credit=document.createElement('p'),source=document.createElement('a');credit.className='location-note map-boundary-credit';
  source.href='https://www.geoboundaries.org/api/current/gbOpen/DNK/ADM1/';source.target='_blank';source.rel='noopener noreferrer';
  source.textContent='geoBoundaries and Web Vectors Map · CC BY 4.0';
  credit.append('Boundary data: ',source,'. Two generalized 2021 regions, combined and simplified. Small boundary transfers in 2022 are not shown.');disclose(credit);return;
 }
 if(boundary==='region:GBR:West Midlands'||boundary==='region:GBR:South Yorkshire'){
  const credit=document.createElement('p'),source=document.createElement('a');credit.className='location-note map-boundary-credit';
  source.href='https://www.data.gov.uk/dataset/5a80addb-715b-4163-a850-4ffd45f1993f/combined-authorities-may-2025-boundaries-en-bgc';
  source.target='_blank';source.rel='noopener noreferrer';source.textContent='Office for National Statistics licensed under the Open Government Licence v.3.0';
  credit.append('Source: ',source,released("value67"));disclose(credit);return;
 }
 if(boundary==='region:GBR:Devon'||boundary==='region:GBR:North of Tyne'){
  const credit=document.createElement('p'),source=document.createElement('a');credit.className='location-note map-boundary-credit';
  source.href=boundary==='region:GBR:Devon'?'https://www.data.gov.uk/dataset/572b179f-6e05-4037-add6-851b314ecb64/counties-and-unitary-authorities-december-2021-boundaries-uk-bgc':'https://www.data.gov.uk/dataset/5ca638fa-79d9-4d1f-a9ce-12ac929c8753/local-authority-districts-december-2021-boundaries-uk-bgc';
  source.target='_blank';source.rel='noopener noreferrer';source.textContent='Office for National Statistics licensed under the Open Government Licence v.3.0';
  credit.append('Source: ',source,'. Contains OS data © Crown copyright and database right 2021. Boundaries combined and simplified for display.');disclose(credit);return;
 }
 if(boundary==='region:BEL:Brussels-Capital'){
  const credit=document.createElement('p'),source=document.createElement('a');credit.className='location-note map-boundary-credit';
  source.href='https://opendata.brussels.be/explore/dataset/limites-administratives-des-communes-en-region-de-bruxelles-capitale/';source.target='_blank';source.rel='noopener noreferrer';
  source.textContent='Brussels-Capital Region / UrbIS · CC0 1.0';
  credit.append('Boundary data: ',source,'. Municipal boundaries combined and simplified for display.');disclose(credit);return;
 }
 if(boundary==='region:FRA:Centre-Val de Loire'||boundary==='region:FRA:Lot-et-Garonne'||regionGeometryPatch.some(f=>f.properties.key===boundary&&f.properties.key.startsWith('region:FRA:'))){
  const credit=document.createElement('p'),source=document.createElement('a');credit.className='location-note map-boundary-credit';
  source.href="https://cartes.gouv.fr/rechercher-une-donnee/dataset/IGNF_ADMIN-EXPRESS";source.target='_blank';source.rel='noopener noreferrer';source.textContent='IGN ADMIN EXPRESS COG 2026 · Etalab Open Licence 2.0';
  credit.append('Boundary data: ',source,'. Simplified for display.');disclose(credit);return;
 }
 if(boundary!=='region:GBR:Greater Manchester')return;
 const credit=document.createElement('p'),licence=document.createElement('a');
 credit.className='location-note map-boundary-credit';
 licence.href='https://www.ons.gov.uk/methodology/geography/licences';
 licence.target='_blank';licence.rel='noopener noreferrer';
 licence.textContent='Office for National Statistics, Open Government Licence v.3.0';
 credit.append('Greater Manchester boundary data: ',licence,'. Contains OS data © Crown copyright and database right 2022.');
 disclose(credit);
}

function ownsCountryMapArea(row,key){
 return row.level==='national'&&(row.map_key===key||(key==='country:GBR'&&row.map_key==='uk:GBR'));
}
function matchesPoint(a,key){return recordPointKeys.get(a.id)?.has(key)||false}
const originalMatchesArea=matchesArea;
matchesArea=function(a,key){
 if(pointFeatures.has(key))return matchesPoint(a,key);
 if(key&&key===recordRegionBoundary(a))return true;
 if(key==='view:extent'){
  if(viewPlaceKeys===null)return true;
  const remit=recordRegionBoundary(a);
  return [...viewPlaceKeys].some(k=>{
   if(pointFeatures.has(k))return matchesPoint(a,k);
   if(k.startsWith('country:')||k==='uk:GBR')return ownsCountryMapArea(a,k);
   // Viewport matching is spatial, not a country/county browse. A visible
   // parent boundary cannot pull in a local case whose own pin is offscreen.
   return k===remit||k===a.map_key;
  });
 }
 return originalMatchesArea(a,key);
};
let localPointKeys=new Set(),standingPointKeys=new Set();
function refreshBasemap(){
 if(!realReady)return;
 localPointKeys=new Set();standingPointKeys=new Set();
 for(const a of data){
  if(!visible(a))continue;
  const effectiveLevel=a.level==='location'?(data.find(b=>b.country_code===a.country_code&&norm(b.name)===norm(a.name)&&['local','municipal','regional','national','international'].includes(b.level))?.level||a.level):a.level;
  for(const key of recordPointKeys.get(a.id)||[]){if(['local','municipal'].includes(effectiveLevel))localPointKeys.add(key);if(recentStanding(a))standingPointKeys.add(key)}
 }
 const query=norm(search.value).trim(),matchesQuery=eventSearchMatcher(query),rows=data.filter(a=>visible(a)&&matchesQuery(a));
 allowedKeys=new Set(rows.flatMap(a=>{
 const local=!programmeFocus&&searchLocalSite(a,query);
 if(local&&pointFeatures.has(local.key))return [local.key];
 return [...[a.map_key,...(a.map_alias_keys||[])].filter(k=>(!k.startsWith('country:')||a.level==='national')&&(!pointFeatures.has(k)||matchesPoint(a,k))),...(a.level==='national'&&!comparisonOnlyActive()?['country:'+a.country_code]:[])];}));
 for(const a of rows){const regionKey=recordRegionBoundary(a);if(regionKey)allowedKeys.add(regionKey);}
 // Membership makes an area selectable; only its actual remit earns coverage shading.
 for(const f of eventFeatures){const k=f.get('key');if(k.startsWith('county:')&&rows.some(a=>a.level==='regional'&&matchesArea(a,k)))allowedKeys.add(k);if(k==='uk:GBR'&&rows.some(a=>a.level==='national'&&matchesArea(a,k)))allowedKeys.add(k)}
 selectableKeys=new Set([...allowedKeys,...rows.flatMap(a=>countryCodesFor(a).map(c=>'country:'+c))]);
 for(const f of eventFeatures){const k=f.get('key');if((k.startsWith('nation:')||k.startsWith('county:')||k==='uk:GBR')&&rows.some(a=>matchesArea(a,k)))selectableKeys.add(k)}
 if(programmeFocus){allowedKeys=new Set(programmeFocus.keys);selectableKeys=new Set(programmeFocus.keys)}
 selectionPoint=sidebarFocus?.key||active||'';selectionKey=selectionPoint==='uk:GBR'?'country:GBR':selectionPoint;
 const row=data.find(a=>a.id===(sidebarFocus?.id||selectedEvent));
 if(row&&row===electionDayParent&&!findLocalSite(row,sidebarFocus?.key))selectionPoint='';
 else if(row&&!pointFeatures.has(selectionPoint))selectionPoint=[...(recordPointKeys.get(row.id)||[])][0]||'';
 if(row?.level==='national')selectionKey='country:'+row.country_code;else if(row?.level==='regional')selectionKey=recordRegionBoundary(row)||(row.map_key.startsWith('country:')?'':row.map_key);
 selectionCountryKeys=new Set();
 if(row&&row.level!=='regional'&&!eventFeatures.some(f=>f.get('key')===selectionKey)&&!selectionPoint){
  selectionCountryKeys=new Set(countryCodesFor(row).map(c=>'country:'+c));
  selectionKey=[...selectionCountryKeys][0]||'';
 }
 eventLayer.changed();selectedLayer.changed();historyLens?.refreshContext();
}
draw=function(){if(!realReady)originalDraw()};
const originalAreaNav=renderAreaNav;
renderAreaNav=function(){
 const nav=pick('area-nav');if(programmeFocus){nav.replaceChildren();renderProgrammeNav(nav);return}
 originalAreaNav();
 if(!active&&!selectedEvent)return;
 const rows=data.filter(a=>visible(a)&&matchesArea(a,active));
 const selected=data.find(a=>a.id===selectedEvent);
 const keyCode=active?.split(':')[1];
 const codes=[...new Set(rows.flatMap(countryCodesFor))];
 if(selected&&isEuWidePanel(selected))nav.append(btn('All EU-wide panels',()=>choose(EU_SCOPE)));
 if(selected&&countryCodesFor(selected).length>1){for(const c of countryCodesFor(selected))nav.append(btn('All '+countryName(c)+' events',()=>showAllCountry(c)));}
 const code=selected?.country_code||(data.some(a=>a.country_code===keyCode)?keyCode:codes.length===1?codes[0]:null);
 // Scope exits remain available even when a place has only one event, or an
 // individual card is selected. Do not erase these in the single-row branch.
 if(code&&code!=='EU'&&(active!=='country:'+code||selectedEvent))nav.append(btn(code==='GBR'?'All UK records':'All '+(countryName(code))+' events',()=>showAllCountry(code)));

 if(selectedEvent&&rows.length>1&&active&&!active.startsWith('country:')&&active!=='view:extent'){const place=placeName(active);if(place)nav.append(btn('All '+place+' events',()=>{selectedEvent=null;sidebarFocus=null;render();draw()}));}
 if(!selectedEvent&&code==='GBR'&&(active==='country:GBR'||active==='uk:GBR')){
  if(active==='country:GBR')nav.append(btn('UK-wide activity',()=>choose('uk:GBR')));
  for(const n of ['England','Scotland','Wales','Northern Ireland'])nav.append(btn(n,()=>choose('nation:GBR:'+n)));
 }
};
function activeSidebarScope(){
 if(!active||selectedEvent||programmeFocus||active==='view:extent')return '';
 let scope='';
 if(active===EU_SCOPE)scope='EU-wide';
 else if(active==='uk:GBR')scope='UK-wide';
 else if(active.startsWith('county:'))scope='county-wide';
 else if(active==='region:BEL:Brabant wallon')scope='province-wide';
 else if(active.startsWith('region:USA:'))scope='statewide';
 else if(active.startsWith('region:'))scope='region-wide';
 return scope;
}
function renderCurrentEvents(){
 const mode=eventTime.value;
 if(!['proposed','ongoing','upcoming'].includes(mode))return;
 const note=document.createElement('p');note.className='current-events-note';
 if(mode==='proposed')note.textContent='Proposals, campaigns and initiatives, not completed lottery-selected assemblies. These listings are excluded from the historical assembly counts.';
 else note.textContent=mode==='ongoing'?'Includes one-off assemblies underway and standing bodies with a verified current cycle. Coverage is not exhaustive.':'Scheduled starts and announced assemblies are tracked separately. A planned start does not mean the panel has met.';
 list.prepend(note);
}

render=function(){
 originalRender();
 if(!programmeFocus)renderCurrentEvents();
 refreshBasemap();syncFilterLabels();syncWorldReturn();
 if(eventTime.value==='upcoming'){
  list.querySelector('.current-events-note')?.remove();
  const empty=list.querySelector('.empty');
  if(empty){if(list.querySelector('.campaign-card'))empty.remove();else empty.textContent='No upcoming events listed for this selection yet.';}
 }
};
animateSidebarView=function(scene,target){if(realReady){cancelSidebarMotion(scene);scene.view=target;}else originalAnimate(scene,target)};
let fitEventView=()=>{},fitSelectedRecord=()=>{};
selectSidebarEvent=function(a,pointKey,{animatePoint=true,locate=false}={}){clearMapChooser();originalSelect(a);if(pointKey||realReady&&a.location_precision==='municipality_boundary')sidebarFocus={id:a.id,key:pointKey||a.map_key};const site=findLocalSite(a,pointKey);if(site&&selectedEvent===a.id)render();if(!realReady&&animatePoint){const dot=world.querySelector('circle.city-marker[data-map-key="'+CSS.escape(sidebarFocus.key)+'"]');if(dot&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){dot.getAnimations().filter(x=>x.id==='sidebar-dot-pulse').forEach(x=>x.cancel());dot.animate(Array.from({length:selectionPulseCount*2+1},(_,i)=>({strokeWidth:i%2?'5px':'1px'})),{duration:selectionPulseDuration,id:'sidebar-dot-pulse'});}}if(!realReady&&animatePoint&&worldwideRecord(a))pulseReal(a.id,{explicit:true});if(realReady){fitSelectedRecord(a,site?.key,{keepTinyRegionInGlobe:animatePoint&&!locate});refreshBasemap();pulseReal(animatePoint?a.id:null,{explicit:animatePoint});if(isEuWidePanel(a)){const note=pick('sidebar-location-note');if(note)note.textContent='EU-27 outline shows the panel’s geographic scope, not meeting venues.';}if(site){const note=pick('sidebar-location-note');if(note)note.textContent='Selected location: '+site.place+'.';return;}if(a.location_precision==='province'){const note=pick('sidebar-location-note');if(note)note.textContent='Selected province: '+a.place+'. The map does not show the exact meeting site.'}if(['country_context_only','approximate_locality_context','region','municipality_boundary'].includes(a.location_precision)){const note=pick('sidebar-location-note');if(note)note.textContent=publicLocationCopy(a)||'';}if(a.location_precision==='city'){
   const note=pick('sidebar-location-note'),place=(a.meeting_place||a.place||'').trim();
   const headingShowsMeetingPlace=place&&norm(heading.textContent).includes(norm(place+' (meeting place)'));
   if(note)note.textContent=place&&!headingShowsMeetingPlace?'Meeting city: '+place+'.':'';
  }}};
choose=function(key,id,options){clearMapChooser();originalChoose(key,id,options);
 const note=pick('sidebar-location-note');if(note)note.textContent=id?'Selected: '+(data.filter(a=>a.id===id).map(displayCardTitle)[0]||'event'):'Selected: '+selectionTitle();

 refreshBasemap();if(options?.animateRegion===false)stopSelectionPulse();else pulseReal()};
const selectionPulseCycle=600, selectionPulseCount=3, selectionPulseDuration=selectionPulseCycle*selectionPulseCount;
function worldwideRecord(row){
 return row?.level==='international'&&(row.location_precision==='global'||row.country==='Global');
}
let worldSelectionTimer;
function clearWorldSelectionCue(){
 clearTimeout(worldSelectionTimer);
 stage.classList.remove('world-selection-feedback');
}
function pulseWorldSelection({keepCamera=false}={}){
 if(!keepCamera&&!atWorldScale())fitWorldForFilter();
 stage.style.setProperty('--world-pulse-cycle',selectionPulseCycle+'ms');
 stage.style.setProperty('--world-pulse-count',selectionPulseCount);
 // Flush removal so selecting the same card again restarts the animation.
 stage.getBoundingClientRect();
 stage.classList.add('world-selection-feedback');
 worldSelectionTimer=setTimeout(clearWorldSelectionCue,selectionPulseDuration);
}
pick('reset').addEventListener('click',clearWorldSelectionCue);
function stopSelectionPulse(){
 clearWorldSelectionCue();
 if(!realReady)return;
 clearTimeout(pulseEndTimer);pointPulseId=null;pulseStart=-Infinity;selectedLayer.changed();redrawPulseDetail();
}
function pulseReal(pointId=null,{explicit=false,scrollCue=false}={}){
 clearWorldSelectionCue();
 const useScopeCue=explicit||scrollCue;
 if(useScopeCue&&pointId&&worldwideRecord(data.find(a=>a.id===pointId)))pulseWorldSelection({keepCamera:scrollCue});
 if(!realReady)return;
 clearTimeout(pulseEndTimer);pointPulseId=pointId;pulseStart=performance.now();selectedLayer.changed();redrawPulseDetail();
 pulseEndTimer=setTimeout(()=>{pointPulseId=null;pulseStart=-Infinity;selectedLayer.changed();redrawPulseDetail();},reduced()?850:selectionPulseDuration);
}
function pointPulseExtra(row){const elapsed=performance.now()-pulseStart;return row&&row.id===pointPulseId&&!reduced()&&elapsed>=0&&elapsed<selectionPulseDuration?5*Math.sin(elapsed/selectionPulseCycle*Math.PI)**2:0;}
function cancelPointPulse(){clearWorldSelectionCue();if(pointPulseId!==null){pointPulseId=null;selectedLayer.changed()}}
if(window.ol&&fullMapGeometry){try{
 const R=6378137,D=Math.PI/180;
 const forward=([lon,lat])=>[R*lon*D,R*1.25*Math.log(Math.tan(Math.PI/4+.4*Math.max(-90,Math.min(90,lat))*D))];
 const longitude=lon=>((((lon+180)%360)+360)%360)-180;
 const inverse=([x,y])=>[x/R/D,(Math.atan(Math.exp(y/(R*1.25)))-Math.PI/4)/(.4*D)];
 const extent=[...forward([-180,-90]),...forward([180,90])];
 const crs=new ol.proj.Projection({code:'DWP:Miller',units:'m',extent,worldExtent:[-180,-90,180,90],global:true});
 ol.proj.addProjection(crs);
 ol.proj.addCoordinateTransforms('EPSG:4326',crs,forward,inverse);
 ol.proj.addCoordinateTransforms('EPSG:3857',crs,c=>forward(ol.proj.toLonLat(c)),c=>ol.proj.fromLonLat(inverse(c)));
 const view=new ol.View({projection:crs,center:[0,0],zoom:0,minZoom:-3,maxZoom:18,enableRotation:false,multiWorld:true,constrainResolution:false,smoothResolutionConstraint:false});
 // Keep one feature per record. OpenLayers renders copies; DOM labels and
 // geographic queries need the same wrap arithmetic as the canvas.
 const worldSpan=extent[2]-extent[0];
 const worldOffset=(x,reference)=>Math.round((reference-x)/worldSpan)*worldSpan;
 const translateBounds=(b,dx)=>[b[0]+dx,b[1],b[2]+dx,b[3]];
 const nearestPoint=(p,v)=>[p[0]+worldOffset(p[0],v.getCenter()[0]),p[1]];
 const nearestBounds=(b,v)=>translateBounds(b,worldOffset((b[0]+b[2])/2,v.getCenter()[0]));
 function worldSlices(b){
  if(b[2]-b[0]>=worldSpan)return [{bounds:[extent[0],b[1],extent[2],b[3]],dx:0}];
  const first=Math.floor((b[0]-extent[0])/worldSpan),last=Math.floor((b[2]-extent[0])/worldSpan),parts=[];
  for(let n=first;n<=last;n++){
   const dx=n*worldSpan;
   parts.push({bounds:[Math.max(extent[0],b[0]-dx),b[1],Math.min(extent[2],b[2]-dx),b[3]],dx});
  }
  return parts;
 }
 const container=document.createElement('div');container.id='real-map';stage.prepend(container);
 const status=document.createElement('div');status.className='basemap-status';status.hidden=true;stage.after(status);
 // Bound canvas backing stores on compact/coarse-pointer devices.
 const compactMap=matchMedia('(max-width:700px), (pointer:coarse)').matches;
 const mapPixelRatio=compactMap?1:Math.min(devicePixelRatio||1,2);
 const tileCacheSize=compactMap?32:128;
 const styleCache=new Map();
 const style=(key,options)=>{if(!styleCache.has(key))styleCache.set(key,new ol.style.Style(options));return styleCache.get(key)};
 const stroke=(color,width)=>new ol.style.Stroke({color,width});
 const fill=color=>new ol.style.Fill({color});
  // Marker and coverage colors. A host may set these CSS variables on the map root
  // (FULL-MAP.md); an unset or invalid one keeps DWP's color. Read once, at mount.
  const paletteProbe=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
  function themeColor(name,fallback){
   const value=getComputedStyle(root).getPropertyValue(name).trim();
   if(!paletteProbe)return [...ol.color.asArray(fallback)].slice(0,3);
   paletteProbe.fillStyle=fallback;if(value)paletteProbe.fillStyle=value;
   paletteProbe.clearRect(0,0,1,1);paletteProbe.fillRect(0,0,1,1);
   return [...paletteProbe.getImageData(0,0,1,1).data.slice(0,3)];
  }
  const palette={
   local:themeColor('--dwp-map-local','#112c25'),
   venue:themeColor('--dwp-map-venue','#ffffff'),
   standing:themeColor('--dwp-map-standing','#f5d328'),
   standingEdge:themeColor('--dwp-map-standing-edge','#665600'),
   national:themeColor('--dwp-map-national','#3f8063'),
   regional:themeColor('--dwp-map-regional','#8c6e32'),
   selection:themeColor('--dwp-map-selection','#008cff'),
   land:themeColor('--dwp-map-land','#e7ece5'),
   water:themeColor('--dwp-map-water','#cbdde3'),
   lines:themeColor('--dwp-map-lines','#86958e'),
   labels:themeColor('--dwp-map-labels','#344a40'),
  };
  // Without the variables, each base map color is DWP's own, not one derived from these.
  const baseThemed=['--dwp-map-land','--dwp-map-water','--dwp-map-lines','--dwp-map-labels'].some(name=>getComputedStyle(root).getPropertyValue(name).trim());
  const baseColor=(themed,fallback)=>baseThemed?themed:fallback;
  const tone=(color,alpha=1)=>[...color,alpha];
  const withAlphaCss=(color,alpha=1)=>'rgba('+color.join(',')+','+alpha+')';
 const alpha2ByCountry=released("alpha2ByCountry");
 const countryTileAliases=released("countryTileAliases");
 const countryLabelNames=new Set(),countryLabelCodes=new Set();
 // At regional/municipal scale the overview polygons are too coarse to
 // serve as linework. Keep the country hit areas and indicate focus by label.
 const useDetailCountryLabels=res=>res<2400&&!!base.getSource();
 const coastalDetailLimit=forward([0,57])[1];
 function suppressCountryTileLabel(feature){
  const code=String(feature.get('iso_a2')||'').toUpperCase();
  if(/^[A-Z]{2}$/.test(code))return countryLabelCodes.has(code);
  return ['name:en','name_en','name:latin','name_int','name'].some(field=>countryLabelNames.has(norm(feature.get(field))));
 }
 // A small, deliberately restrained basemap style. No sprite or font downloads.
 function baseStyle(f,res){
  const layer=f.get('layer'),kind=f.get('class');
  // The base's Natural Earth coastline already separates land and sea.
  // Reprojected tile-sized ocean fills can spill over that coastline as bands.
  // Keep inland water, along with the detailed labels, roads and boundaries.
  if(layer==='water'){
   if(!kind)return;
   if(kind==='ocean'){
    if(res>=2400)return;
    const b=f.getGeometry().getExtent();
    if(b[1]<-coastalDetailLimit||b[3]>coastalDetailLimit)return;
   }
   return style('water',{fill:fill(baseColor(tone(palette.water),'#cbdde3'))});
  }
  if(layer==='waterway'&&res<1500)return style('river',{stroke:stroke(baseColor(tone(palette.water),'#9dbfca'),1)});
  if((layer==='park'||layer==='landcover'&&['wood','grass'].includes(kind))&&res<2000)return style('park',{fill:fill(baseColor(tone(palette.land),'#e1e9df'))});
  if(layer==='boundary'&&[1,'1',true,'yes'].includes(f.get('maritime')))return;
  if(layer==='transportation'&&kind==='ferry')return;
  if(layer==='boundary'&&Number(f.get('admin_level'))>2)return;
  if(layer==='boundary')return style('boundary'+(f.get('admin_level')||0),{stroke:stroke(f.get('admin_level')<=2?baseColor(tone(palette.lines),'#86958e'):baseColor(tone(palette.lines,.5),'#c1c9c3'),f.get('admin_level')<=2?1:.6)});
  if(layer==='transportation'&&res<350){
   if(res>30&&!['motorway','trunk','primary'].includes(kind))return;
   return style('road'+kind,{stroke:stroke(['motorway','trunk'].includes(kind)?'rgba(173,154,120,.45)':'rgba(255,255,255,.45)',['motorway','trunk','primary'].includes(kind)?1.1:.7)});
  }
  if(layer==='place'){
   // Country names use fixed geographic anchors, not zoom-dependent tile labels.
   if(kind==='country'&&suppressCountryTileLabel(f))return;
   // A province centroid in municipal views often repeats the city name.
   // Regional event labels and US/Canada state labels are separate layers/classes.
   if(kind==='province')return;
   if(res>25000&&!['country','continent'].includes(kind))return;
   if(res>3500&&!['country','continent','state','city'].includes(kind))return;
   if(res>400&&['village','hamlet','suburb','neighbourhood'].includes(kind))return;
   const name=f.get('name:en')||f.get('name_en')||f.get('name');
   if(!name)return;
   return new ol.style.Style({text:new ol.style.Text({text:name,font:(kind==='country'?'600 14':'12')+'px system-ui',fill:fill(baseColor(tone(palette.labels),'#344a40')),stroke:stroke(baseColor(tone(palette.land),'#f6f7f3'),2),overflow:false})});
  }
 }
 const base=new ol.layer.VectorTile({minZoom:4,renderMode:'vector',declutter:true,style:baseStyle,preload:0,cacheSize:tileCacheSize});
 const format=new ol.format.GeoJSON();
 // Natural Earth 1:50m internal reference lines only; never added to event/hit sources.
 const naAdmin1Lines=released("naAdmin1Lines");
 const admin1Source=new ol.source.Vector({wrapX:true,features:Object.values(naAdmin1Lines).map(lines=>new ol.Feature({
  geometry:new ol.geom.MultiLineString(lines.map(line=>line.map(forward)))
 }))});
 const admin1Styles=Array.from({length:10},(_,i)=>new ol.style.Style({stroke:stroke(baseThemed?tone(palette.lines,+(i*.04).toFixed(3)):'rgba(54,65,62,'+(i*.026).toFixed(3)+')',1)}));
 function northAmericaReferenceLayer(){
  return new ol.layer.Vector({properties:{dwpReferenceLayer:'north-america-admin1'},source:admin1Source,minZoom:4.25,style:(_feature,resolution)=>{
   const zoom=view.getZoomForResolution(resolution);
   return zoom<=4.25?undefined:admin1Styles[Math.max(1,Math.min(9,Math.round(3+(zoom-4.25)*5)))];
  }});
 }
 eventFeatures=format.readFeatures({type:'FeatureCollection',features:[...geography.features.filter(f=>!replacedScopePoints.has(f.properties?.key)),...regionGeometryPatch.filter(f=>!geography.features.some(x=>x.properties?.key===f.properties.key))]},{dataProjection:'EPSG:4326',featureProjection:crs});
 if(kaunasDistrictRecord)eventFeatures.push(format.readFeature(released("value68"),{dataProjection:'EPSG:4326',featureProjection:crs}));
 eventFeatures.push(format.readFeature(released("value69"),{dataProjection:'EPSG:4326',featureProjection:crs}));

 // Restore participating-city points retained by the grouped 2004 programme. City centres, not venues.
 const programmeCities=released("programmeCities");
 for(const [key,name,x,y] of programmeCities)if(!eventFeatures.some(f=>f.get('key')===key))eventFeatures.push(new ol.Feature({geometry:new ol.geom.Point(forward(ll(x,y))),key,kind:'point',name}));
 for(const [key,name,lon,lat] of [['city:USA:Charlottesville','Charlottesville',-78.4767,38.0293],['city:USA:New Haven','New Haven',-72.9279,41.3083]])if(!eventFeatures.some(f=>f.get('key')===key))eventFeatures.push(new ol.Feature({geometry:new ol.geom.Point(forward([lon,lat])),key,kind:'point',name}));

 for(const a of comparisonRows)eventFeatures.push(new ol.Feature({geometry:new ol.geom.Point(forward([a.lon,a.lat])),key:a.map_key,kind:'point',name:a.name,comparison:a.comparison_selection}));
 // Approximate school-process locality context, never exact school premises.
 for(const a of data.filter(a=>a.location_precision==='approximate_locality_context')){
  if(Number.isFinite(a.lon)&&Number.isFinite(a.lat)&&!eventFeatures.some(f=>f.get('key')===a.map_key))eventFeatures.push(new ol.Feature({geometry:new ol.geom.Point(forward([a.lon,a.lat])),key:a.map_key,kind:'point',name:a.map_key.split(':').slice(2).join(':')}));
 }
 for(const sites of verifiedMeetingSites.values())for(const s of sites)if(!eventFeatures.some(f=>f.get('key')===s.key))eventFeatures.push(new ol.Feature({geometry:new ol.geom.Point(forward([s.lon,s.lat])),key:s.key,kind:'point',name:s.place}));
 // Explicitly sourced meeting-city aliases for grouped programmes.
 for(const a of data)for(const loc of a.meeting_locations||[]){if(!loc.key||eventFeatures.some(f=>f.get('key')===loc.key))continue;eventFeatures.push(new ol.Feature({geometry:new ol.geom.Point(forward([loc.lon,loc.lat])),key:loc.key,kind:'point',name:loc.name}));}
 showMeetingLocation=(a,loc)=>{
  clearMapChooser();view.cancelAnimations();
  if(loc.view_bounds&&!loc.key){
   sidebarFocus=null;refreshBasemap();selectionPoint='';selectionKey='';selectedLayer.changed();
   const b=loc.view_bounds,extent=ol.extent.boundingExtent([forward([b[0],b[1]]),forward([b[2],b[3]])]);
   view.fit(nearestBounds(extent,view),{size:realMap.getSize(),padding:[35,35,35,35],maxZoom:10,duration:0});meetingPanTarget=view.getCenter().slice();return;
  }
  const coordinate=nearestPoint(pointFeatures.get(loc.key).getGeometry().getCoordinates(),view);
  sidebarFocus={id:a.id,key:loc.key};refreshBasemap();pulseReal();
  const bounds=view.calculateExtent(realMap.getSize());
  if(!ol.extent.containsCoordinate(bounds,coordinate)){meetingPanTarget=coordinate.slice();view.setCenter(coordinate)}
 };
 // Legacy background-only countries still need a selectable country boundary.
 const countryCodes=new Set(data.filter(discoverable).flatMap(countryCodesFor));
 const countryKeys=new Set(eventFeatures.filter(f=>f.get('kind')==='country').map(f=>f.get('key')));
 for(const f of eventFeatures){
  if(f.get('kind')!=='background')continue;
  const code=f.get('key').slice('background:'.length),key='country:'+code;
  if(countryCodes.has(code)&&!countryKeys.has(key)){f.set('key',key);f.set('kind','country');countryKeys.add(key)}
 }

 // Reuse the existing region paths; do not duplicate boundary data in the file.
 const knownKeys=new Set(eventFeatures.map(f=>f.get('key')));
 for(const r of context.regions){
  if(!r[0]||!r[8])continue;
  const key='region:'+r[8]+':'+r[0];if(knownKeys.has(key))continue;
  const polygons=[];
  for(const ring of r[7].split('M').slice(1)){
   const nums=(ring.match(/-?\d+(?:\.\d+)?/g)||[]).map(Number),points=[];
   for(let i=0;i+1<nums.length;i+=2)points.push(forward(ll(nums[i],nums[i+1])));
   if(points.length>2){if(points[0].some((v,i)=>v!==points.at(-1)[i]))points.push(points[0]);polygons.push([points])}
  }
  if(polygons.length)eventFeatures.push(new ol.Feature({geometry:new ol.geom.MultiPolygon(polygons),key,kind:'region',name:r[0],reference:true}));
 }
 for(const f of eventFeatures)if(f.get('kind')==='point')pointFeatures.set(f.get('key'),f);
 const primaryOwners=new Map();
 for(const a of data){if(!primaryOwners.has(a.map_key))primaryOwners.set(a.map_key,new Set());primaryOwners.get(a.map_key).add(a.id)}
 for(const a of data){
  const keys=new Set(pointFeatures.has(a.map_key)?[a.map_key]:[]);
  for(const key of a.map_alias_keys||[]){
   if(!pointFeatures.has(key))continue;
   const otherOwner=[...(primaryOwners.get(key)||[])].some(id=>id!==a.id);
   if(!pointFeatures.has(a.map_key)||!otherOwner)keys.add(key);
  }
  if(verifiedMeetingSites.has(a.id)){keys.clear();for(const s of verifiedMeetingSites.get(a.id))if(pointFeatures.has(s.key))keys.add(s.key);}
  if(a.id===GRAND_DEBAT)for(const loc of a.meeting_locations||[])if(Object.hasOwn(grandDebatCopy,loc.key)&&pointFeatures.has(loc.key))keys.add(loc.key);
  recordPointKeys.set(a.id,keys);
 }
 eventFeatures.push(format.readFeature(released("value70"),{dataProjection:'EPSG:4326',featureProjection:crs}));
 for(const f of eventFeatures)if(f.get('kind')==='region'&&['Polygon','MultiPolygon'].includes(f.getGeometry()?.getType()))regionBoundaryFeatures.set(f.get('key'),f);
 const eventSource=new ol.source.Vector({features:eventFeatures,wrapX:true});
 const fallbackSource=new ol.source.Vector({features:eventFeatures.filter(f=>['background','country'].includes(f.get('kind'))),wrapX:true});
 const fallback=new ol.layer.Vector({source:fallbackSource,background:baseColor(withAlphaCss(palette.water),'#cbdde3'),style:style('offline-land',{fill:fill(baseColor(tone(palette.land),'#e7ece5')),stroke:stroke(baseColor(tone(palette.lines,.6),'#a7b5ac'),.65)})});
 const cityFeatures=context.cities.map(c=>new ol.Feature({geometry:new ol.geom.Point(forward(ll(c[1],c[2]))),name:c[0],population:c[3]||0}));
 const localLabels=new ol.layer.Vector({source:new ol.source.Vector({features:cityFeatures,wrapX:true}),declutter:true,style:(f,res)=>{
  if(res>18000&&f.get('population')<15000000||res>4000&&f.get('population')<1500000||res>700&&f.get('population')<200000)return;
  return style('local-label'+f.get('name'),{text:new ol.style.Text({text:f.get('name'),font:'12px system-ui',offsetY:-9,fill:fill(baseColor(tone(palette.labels),'#344a40')),stroke:stroke(baseColor(tone(palette.land),'#f6f7f3'),2)}),image:new ol.style.Circle({radius:1.5,fill:fill(baseColor(tone(palette.labels,.7),'#6c8075'))})});
 }});
 view.on('change:resolution',()=>localLabels.setVisible(view.getZoom()<=4));
 function recordLevel(a){
  if(a.level!=='location')return a.level;
  const related=data.find(b=>b.country_code===a.country_code&&norm(b.name)===norm(a.name)&&['local','municipal','regional','national','international'].includes(b.level));
  return related?.level||a.level;
 }
 const standingKeys=new Set(data.filter(a=>recentStanding(a)).flatMap(a=>[...(recordPointKeys.get(a.id)||[])]));
 const standingAreaKeys=new Set(data.filter(a=>recentStanding(a)&&!(recordPointKeys.get(a.id)?.size)).map(a=>a.map_key));
 const standingAreaStyles=new WeakMap();
 function goldRadius(res){return res>12000?3:res>1500?4:5}
 // Area-backed gold markers are drawn as points but retain polygon features.
 // Hit only their marker anchor, never the whole represented jurisdiction.
 function goldMarkerHits(map,pixel){
  const paintedRadius=goldRadius(map.getView().getResolution());
  return eventFeatures.filter(f=>{
   const key=f.get('key'),point=f.get('kind')==='point',marker=standingAreaStyles.get(f);
   if(!allowedKeys.has(key))return false;
   if(point?!standingPointKeys.has(key):!marker||!data.some(a=>a.map_key===key&&recentStanding(a)&&visible(a)))return false;
   const p=map.getPixelFromCoordinate(nearestPoint(point?f.getGeometry().getCoordinates():marker.getGeometry().getCoordinates(),map.getView()));
   // A polygon-backed dot must not steal clicks from the land around it.
   // Keep the larger hit target for standalone point markers.
   return p&&Math.hypot(p[0]-pixel[0],p[1]-pixel[1])<=paintedRadius+(point?7:.5);
  });
 }
 function matchesMarker(a,key){return standingAreaKeys.has(key)?recentStanding(a)&&a.map_key===key:matchesPoint(a,key)}
 function featureInView(f,bounds){
  const kind=f.get('kind'),key=f.get('key'),geometry=f.getGeometry();
  if(kind==='country'&&(allowedKeys.has(key)||selectableKeys.has(key)))return geometry.intersectsExtent(bounds)&&data.some(a=>visible(a)&&ownsCountryMapArea(a,key));
  if(!allowedKeys.has(key))return false;
  const marker=standingAreaStyles.get(f);
  if(marker&&standingAreaKeys.has(f.get('key'))&&data.some(a=>a.map_key===f.get('key')&&recentStanding(a)&&visible(a))&&ol.extent.containsCoordinate(bounds,marker.getGeometry().getCoordinates()))return true;
  if(kind==='point')return ol.extent.intersects(bounds,geometry.getExtent());
  // A region-wide record belongs in the viewport when its own polygon intersects it.
  // Do not include records merely because they share a parent country or regional alias.
  if(kind!=='region'||(f.get('proposedOnly')&&eventTime.value!=='proposed'))return false;
  if(!geometry.intersectsExtent(bounds))return false;
  return data.some(a=>visible(a)&&(recordRegionBoundary(a)===key||a.map_key===key&&(a.level==='regional'||a.location_precision==='province'||a.location_precision==='municipality_boundary')));
 }
 function keysForView(bounds){
  const parts=worldSlices(bounds).map(p=>p.bounds);
  const keys=new Set(eventFeatures.filter(f=>parts.some(b=>featureInView(f,b))).map(f=>f.get('key')));
  if(eventTime.value!=='proposed')return keys;
  const worldwide=bounds[2]-bounds[0]>=worldSpan&&bounds[1]<=forward([0,-42])[1]&&bounds[3]>=forward([0,55])[1];
  for(const row of data){
   if(!visible(row)||!proposedRecord(row))continue;
   if(worldwide){keys.add(row.map_key);continue;}
   const regional=eventFeatures.find(f=>f.get('key')===row.map_key&&f.get('kind')==='region');
   if(regional){if(parts.some(b=>ol.extent.intersects(b,regional.getGeometry().getExtent())))keys.add(row.map_key);continue;}
   if(row.level!=='national')continue;
   const country=eventFeatures.find(f=>f.get('key')==='country:'+row.country_code);
   if(country&&parts.some(b=>country.getGeometry().intersectsExtent(b)))keys.add(row.map_key);
  }
  return keys;
 }
 const hatchCanvas=document.createElement('canvas');hatchCanvas.width=hatchCanvas.height=16;
 let hatch=null;try{const ctx=hatchCanvas.getContext('2d');if(ctx){ctx.strokeStyle='rgba('+palette.regional.join(',')+',.3)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(-2,2);ctx.lineTo(2,-2);ctx.moveTo(0,16);ctx.lineTo(16,0);ctx.moveTo(14,18);ctx.lineTo(18,14);ctx.stroke();hatch=ctx.createPattern(hatchCanvas,'repeat')}}catch{}
 function comparisonMarkerStyle(f,res,selected=false,row=null){
  const diamond=f.get('comparison')==='unverified',r=res>12000?3:res>1500?4:5;
  const shape={points:4,radius:r+(diamond?1.8:2.5),angle:diamond?0:Math.PI/4};
  const marker=style('trial-comparison'+diamond+r+selected,{image:new ol.style.RegularShape({...shape,fill:fill(diamond?'#dc289e':'#3675ef'),stroke:stroke('#fff',1.35)}),zIndex:selected?61:18});
  if(!selected)return marker;
  // Keep a white keyline between the original fill and the blue selection outline.
  const extra=pointPulseExtra(row);
  if(extra>0)return [new ol.style.Style({image:new ol.style.RegularShape({...shape,stroke:stroke(tone(palette.selection),5.5+extra*.6)}),zIndex:60}),marker];
  return [style('trial-comparison-outline'+diamond+r,{image:new ol.style.RegularShape({...shape,stroke:stroke(tone(palette.selection),5.5)}),zIndex:60}),marker];
 }
 function eventStyle(f,res){
  if(historyLens&&!historyLens.showsBase(f))return;
  const key=f.get('key'),kind=f.get('kind');
  if(f.get('proposedOnly')&&eventTime.value!=='proposed')return;
  if(!allowedKeys.has(key)){if(kind==='region'&&res<4000)return style('reference-region',{fill:fill('rgba(0,0,0,0)'),zIndex:1});return;}
  if(kind==='point'){
   const local=localPointKeys.has(key),r=res>12000?3:res>1500?4:5;
   if(f.get('comparison'))return comparisonMarkerStyle(f,res);
   const standing=standingPointKeys.has(key)&&data.some(a=>recentStanding(a)&&visible(a)&&matchesPoint(a,key));
   if((programmeFocus||relatedVisible())&&f.get('wwviewsContext'))return style('wwviews-context'+r,{image:new ol.style.Circle({radius:r+1,fill:fill('#fff'),stroke:new ol.style.Stroke({color:'#101714',width:1.6,lineDash:[2,2]})}),zIndex:10});
   const strongerOutline=!!programmeFocus&&!standing&&!local;
   return style('dot'+local+r+standing+strongerOutline,{image:new ol.style.Circle({radius:standing?goldRadius(res):r,fill:fill(tone(standing?palette.standing:local?palette.local:palette.venue)),stroke:markerOutlines==='white'?stroke('#fff',1):markerOutlines?stroke(standing?tone(palette.standingEdge):!local?'#000':'#fff',standing?1:strongerOutline?1.5:!local?.25:1):undefined}),zIndex:standing?30:10});
  }
  if(eventTime.value==='proposed')return style('proposed-area',{fill:fill('rgba(90,90,90,.06)'),stroke:new ol.style.Stroke({color:'#666',width:1.5,lineDash:[5,4]}),zIndex:1});
  if(f.get('municipalityBoundary'))return style('municipality-boundary',{fill:fill(tone(palette.national,.08)),stroke:stroke(tone(palette.national,.8),1.2),zIndex:2});
  const alpha=res>3000?.23:res>600?.15:res>100?.06:0;
  const shade=style('coverage'+kind+alpha,{fill:fill(kind==='country'?tone(palette.national,alpha):tone(palette.regional,alpha*.2)),stroke:kind==='region'?stroke(tone(palette.regional,res>100?.65:.45),1):undefined,zIndex:kind==='country'?0:1});
  const styles=[shade];
  if(kind==='region'&&res>600&&hatch)styles.push(style('regional-hatch',{fill:fill(hatch),zIndex:2}));
  if(standingAreaKeys.has(key)&&data.some(a=>a.map_key===key&&recentStanding(a)&&visible(a))){
   if(!standingAreaStyles.has(f)||standingAreaStyles.get(f).getImage().getRadius()!==goldRadius(res)){
    const geometry=f.getGeometry(),polygons=geometry.getType()==='MultiPolygon'?geometry.getPolygons():[geometry];
    const polygon=polygons.reduce((a,b)=>a.getArea()>b.getArea()?a:b);
    const center=polygon.getInteriorPoint().getCoordinates().slice(0,2);
    standingAreaStyles.set(f,new ol.style.Style({geometry:new ol.geom.Point(center),image:new ol.style.Circle({radius:goldRadius(res),fill:fill(tone(palette.standing)),stroke:markerOutlines==='white'?stroke('#fff',1):markerOutlines?stroke(tone(palette.standingEdge),1):undefined}),zIndex:30}));
   }
   styles.push(standingAreaStyles.get(f));
  }
  return styles.length===1?shade:styles;
 }
 eventLayer=new ol.layer.Vector({source:eventSource,style:eventStyle});
 // Keep the stroke's inner edge fixed so only the blue outline pulses.
 function goldFocusStyle(res,geometry,animate=false){
  const elapsed=performance.now()-pulseStart;
  const extra=animate&&!reduced()&&elapsed>=0&&elapsed<selectionPulseDuration?3.5*Math.sin(elapsed/selectionPulseCycle*Math.PI)**2:0;
  return new ol.style.Style({geometry,image:new ol.style.Circle({radius:goldRadius(res)+extra/2,fill:fill(tone(palette.standing)),stroke:stroke(tone(palette.selection),2.5*selectedOutline+extra)}),zIndex:60});
 }
 function ordinaryFocusStyle(res,row,geometry,zIndex){
  return new ol.style.Style({geometry,image:new ol.style.Circle({radius:goldRadius(res)+1.5+.7*pointPulseExtra(row),fill:fill(tone(palette.selection)),stroke:stroke('#fff',1.5*selectedOutline)}),zIndex});
 }
 function relatedFocusStyle(radius){return new ol.style.Style({image:new ol.style.Circle({radius,fill:fill('#fff'),stroke:new ol.style.Stroke({color:tone(palette.selection),width:2.3,lineDash:[3,2]})}),zIndex:60});}
 function cardOwnsAreaOutline(row,key,kind){
  if(kind==='country')return row.level==='national'&&key==='country:'+row.country_code;
  if(kind==='point')return false;
  return key===recordRegionBoundary(row)||key===row.map_key;
 }
 // A temporary screen-size locator for outlines that collapse at globe scale.
 // Style an existing polygon; never add a marker feature or a new hit target.
 const tinyRegionAnchors=new WeakMap();
 function compactRegion(feature,res,allowCountry=false){
  const kind=feature?.get('kind');
  if((kind!=='region'&&!(allowCountry&&kind==='country'))||!(res>0))return false;
  const shape=feature.getGeometry(),type=shape.getType();
  if(type!=='Polygon'&&type!=='MultiPolygon')return false;
  const [x0,y0,x1,y1]=shape.getExtent(),span=Math.max(x1-x0,y1-y0);
  return span>0&&span/res<18;
 }
 // Use the geometry the card owns, not its level label. A local municipality
 // can have an exact boundary; a meeting point still takes the dot path.
 function compactAreaForCard(feature,res,row){
  return !!row&&compactRegion(feature,res)&&cardOwnsAreaOutline(row,feature.get('key'),'region');
 }
 function cardHasMeetingDot(row){
  return !!row&&[...(recordPointKeys.get(row.id)||[])].some(key=>allowedKeys.has(key));
 }
 function withTinyRegionCue(outlines,feature,res,row){
  const kind=feature?.get('kind'),key=feature?.get('key');
  if(!row||!compactRegion(feature,res,true)||!cardOwnsAreaOutline(row,key,kind)||cardHasMeetingDot(row))return outlines;
  const shape=feature.getGeometry(),type=shape.getType();
  let anchor=tinyRegionAnchors.get(feature);
  if(!anchor){
   const polygon=type==='MultiPolygon'?shape.getPolygons().reduce((a,b)=>a.getArea()>=b.getArea()?a:b):shape;
   const center=polygon.getInteriorPoint().getCoordinates().slice(0,2);
   if(!center.every(Number.isFinite))return outlines;
   anchor=new ol.geom.Point(center);
   tinyRegionAnchors.set(feature,anchor);
  }
  // A visual cue only, not a meeting-place pin or a new clickable feature.
  // The basemap still shows the unaltered remit boundary beneath it.
  return ordinaryFocusStyle(res,row,anchor,65);
 }
 // Two cards can be lit, in the list and on the map: the last one clicked (sidebarFocus or
 // selectedEvent) and the one under the pointer (hoverRecord). Scroll position lights none.
 // Off the list, one stays lit: the clicked card or, without one, the last under the pointer.
 let hoverRecord=null;
 const clickedId=()=>sidebarFocus?.id||selectedEvent;
 function hoverFocusStyle(f,res,row){
  const key=f.get('key'),kind=f.get('kind');
  if(key===EU_SCOPE)return isEuWidePanel(row)&&visible(row)?euScopeStyle(row):undefined;
  const local=!programmeFocus&&searchLocalSite(row,norm(search.value).trim());
  if(!(local?key===local.key:matchesMarker(row,key)||cardOwnsAreaOutline(row,key,kind)))return;
  const geometry=kind==='point'||!allowedKeys.has(key)?undefined:standingAreaStyles.get(f)?.getGeometry();
  if((kind==='point'||geometry)&&recentStanding(row)&&visible(row)&&matchesMarker(row,key))return goldFocusStyle(res,geometry,row.id===pointPulseId);
  if(kind==='point'&&f.get('comparison'))return comparisonMarkerStyle(f,res,true,row);
  if(kind==='point'&&f.get('wwviewsContext'))return relatedFocusStyle(goldRadius(res)+1+pointPulseExtra(row));
  if(kind==='point'||geometry)return ordinaryFocusStyle(res,row,geometry,60);
  const hasDot=cardHasMeetingDot(row);
  const extra=hasDot?0:pointPulseExtra(row);
  // Detailed labels can replace passive country context, not an event's only cue.
  if(kind==='country'&&useDetailCountryLabels(res)&&hasDot)return;
  return withTinyRegionCue([new ol.style.Style({stroke:stroke('#fff',3+extra*.5),zIndex:59}),
   new ol.style.Style({stroke:stroke(tone(palette.selection),1.7+extra*.45),zIndex:60})],f,res,row);
 }
 function euScopeStyle(row){
  const extra=isEuWidePanel(row)?pointPulseExtra(row):0;
  return [new ol.style.Style({stroke:stroke('#fff',3.2+extra*.4),zIndex:54}),
   new ol.style.Style({stroke:stroke(tone(palette.selection),2+extra*.35),zIndex:55})];
 }
 selectedLayer=new ol.layer.Vector({source:eventSource,style:(f,res)=>{
  const hovered=hoverRecord&&hoverRecord.id!==clickedId()?hoverRecord:null;
  const hoverStyle=hovered&&hoverFocusStyle(f,res,hovered);
  if(hoverStyle)return hoverStyle;
  // With nothing clicked, the hovered card's marker is lit instead of the cached selection's.
  const hoverOnly=!!hovered&&!clickedId();
  if(f.get('key')===EU_SCOPE){
   const row=data.find(a=>a.id===clickedId());
   if(!(isEuWidePanel(row)&&visible(row))&&(active!==EU_SCOPE||selectedEvent))return;
   return euScopeStyle(row);
  }
  const point=f.get('kind')==='point';
  // An area's outline can still show the current result scope.
  if(hoverOnly&&point)return;
  if(!(point?allowedKeys:selectableKeys).has(f.get('key')))return;
  const selectedRow=data.find(a=>a.id===(sidebarFocus?.id||selectedEvent));
  const key=f.get('key'),marker=point||!allowedKeys.has(key)?null:standingAreaStyles.get(f);
  const selectedGold=!hoverOnly&&(selectedRow
   ?recentStanding(selectedRow)&&visible(selectedRow)&&matchesMarker(selectedRow,key)
   :key===(point?selectionPoint:selectionKey)&&(point?standingPointKeys.has(key):!!marker)&&data.some(a=>recentStanding(a)&&visible(a)&&matchesMarker(a,key)));
  if(selectedGold&&(point||marker)){
   const ring=goldFocusStyle(res,marker?.getGeometry(),!!selectedRow&&selectedRow.id===pointPulseId);
   return point||f.get('kind')==='country'&&useDetailCountryLabels(res)?ring:[new ol.style.Style({stroke:stroke(tone(palette.selection),1)}),ring];
  }
  if(f.get('key')!==(point?selectionPoint:selectionKey)&&!( !point&&selectionCountryKeys.has(f.get('key'))))return;
  if(point){if(f.get('comparison'))return comparisonMarkerStyle(f,res,true,selectedRow);if(f.get('wwviewsContext'))return relatedFocusStyle(goldRadius(res)+1+pointPulseExtra(selectedRow));return ordinaryFocusStyle(res,selectedRow,undefined,40);}
  const hasDot=cardHasMeetingDot(selectedRow);
  const areaIsCardCue=selectedRow&&cardOwnsAreaOutline(selectedRow,key,f.get('kind'))&&!hasDot;
  const elapsed=performance.now()-pulseStart;
  const explicitCountryCue=!selectedRow&&pointPulseId===null&&elapsed>=0&&elapsed<(reduced()?850:selectionPulseDuration)&&
   (active===key||key==='country:GBR'&&active==='uk:GBR');
  if(f.get('kind')==='country'&&useDetailCountryLabels(res)&&!areaIsCardCue&&!explicitCountryCue)return;
  const ukScopeOutline=key==='country:GBR'&&selectionPoint==='uk:GBR'&&!selectedEvent;
  // A filter outline stays quiet when a different card or its meeting dot is pulsing.
  const extra=hoverOnly?0:areaIsCardCue?pointPulseExtra(selectedRow):(!selectedRow&&!reduced()&&elapsed>=0&&elapsed<selectionPulseDuration?5*Math.sin(elapsed/selectionPulseCycle*Math.PI)**2:0);
  return withTinyRegionCue([new ol.style.Style({stroke:stroke('#fff',(ukScopeOutline?3.2:3)+extra*.5),zIndex:59}),new ol.style.Style({stroke:stroke(tone(palette.selection),(ukScopeOutline?2:1.7)+extra*.45),zIndex:60})],f,res,selectedRow);
 }});
 selectedLayer.on('postrender',()=>{if(!reduced()&&performance.now()-pulseStart<selectionPulseDuration)selectedLayer.changed()});
 const hoverSource=new ol.source.Vector({wrapX:true});
 const hoverOutlineStyle=[style('hover-halo',{stroke:stroke('#fffefb',3)}),style('hover-outline',{stroke:stroke('#111111',1.5)})];
 const hoverLayer=new ol.layer.Vector({source:hoverSource,style:hoverOutlineStyle});
 let hoveredRegion=null;
 function featureCountry(feature){
  const key=feature?.get('key')||'';
  if(key==='uk:GBR')return 'GBR';
  return key.split(':')[1]||null;
 }
 function setHoveredRegion(feature){
  const target=feature&&feature.get('kind')!=='point'&&(feature.get('kind')==='country'?selectableKeys:allowedKeys).has(feature.get('key'))?feature:null;
  if(target===hoveredRegion)return;
  hoveredRegion=target;hoverSource.clear();
  if(target)hoverSource.addFeature(target);
 }
 const imperialScale=new ol.control.ScaleLine({units:'imperial'});imperialScale.element.classList.add('imperial-scale');
 realMap=new ol.Map({target:container,layers:[fallback,base,northAmericaReferenceLayer(),localLabels,eventLayer,hoverLayer,selectedLayer],view,pixelRatio:mapPixelRatio,controls:ol.control.defaults.defaults({attributionOptions:{collapsible:false}}).extend([new ol.control.ScaleLine({units:'metric'}),imperialScale])});
 // Scan actual country rings inside the current viewport, including holes.
 // Return interior candidates with room for the label, not a fixed centroid.
 function polygonCountryLabelCandidates(rings,bounds,labelWidth=0){
  if(!rings.length)return [];
  const outer=rings[0],ys=outer.map(p=>p[1]);
  const bottom=Math.max(bounds[1],Math.min(...ys)),top=Math.min(bounds[3],Math.max(...ys));
  if(!(top>bottom))return [];
  const result=[];
  for(const fraction of [.5,.375,.625,.25,.75,.125,.875,.05,.95]){
   const y=bottom+(top-bottom)*fraction,xs=[];
   for(const ring of rings)for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const a=ring[j],b=ring[i];if((a[1]>y)!==(b[1]>y))xs.push(a[0]+(y-a[1])*(b[0]-a[0])/(b[1]-a[1]));
   }
   xs.sort((a,b)=>a-b);
   for(let i=0;i+1<xs.length;i+=2){
    const left=Math.max(bounds[0],xs[i]+labelWidth/2),right=Math.min(bounds[2],xs[i+1]-labelWidth/2);
    if(right<left)continue;
    for(const q of [.5,.25,.75])result.push({position:[left+(right-left)*q,y],score:(right-left+labelWidth)*(1-.25*Math.abs(fraction-.5))*(q===.5?1:.92)});
   }
  }
  return result.sort((a,b)=>b.score-a.score);
 }
 const countryLabelAnchors=eventFeatures.filter(f=>f.get('kind')==='country'&&countryCodes.has(featureCountry(f))).map(f=>{
  const g=f.getGeometry(),polygons=g.getType()==='MultiPolygon'?g.getPolygons():[g];
  const code=featureCountry(f),name=countryName(code);
  const alpha2=alpha2ByCountry[code];if(alpha2)countryLabelCodes.add(alpha2);
  for(const alias of [name,...(countryTileAliases[code]||[])])countryLabelNames.add(norm(alias));
  return {feature:f,code,name,polygons,area:g.getArea()};
 }).sort((a,b)=>b.area-a.area);
 function scopeChipButton(label,name,className){
  const button=document.createElement('button');button.type='button';button.className=className;button.hidden=true;
  const face=document.createElement('span');face.textContent=label;button.append(face);
  button.setAttribute('aria-label','Show '+name);button.title=name;
  return button;
 }
 function scopeChipPose(zoom,reduce=false){
  const ready=zoom>=3.2,fullZoom=3.85;
  if(reduce)return {opacity:ready?1:0,scale:1,ready};
  const phase=Math.max(0,Math.min(1,(zoom-2.25)/(fullZoom-2.25)));
  const opacity=phase*phase*(3-2*phase);
  const scale=zoom<fullZoom ? .38+.62*phase : 1;
  return {opacity,scale,ready};
 }
 function updateScopeChip(button,pose,inView){
  const hidden=!inView||!(pose.opacity>0),disabled=hidden||!pose.ready;
  if(button.hidden!==hidden)button.hidden=hidden;
  if(button.disabled!==disabled)button.disabled=disabled;
  if(hidden)return;
  const opacity=pose.opacity.toFixed(3),scale=pose.scale.toFixed(3);
  if(button.style.getPropertyValue('--scope-chip-opacity')!==opacity)button.style.setProperty('--scope-chip-opacity',opacity);
  if(button.style.getPropertyValue('--scope-chip-scale')!==scale)button.style.setProperty('--scope-chip-scale',scale);
 }
 function installUKCallout(targetMap,isDetail){
  const button=scopeChipButton('UK','UK-wide activity','uk-map-callout');
  const position=forward(UK_CHIP_LONLAT);
  const overlay=new ol.Overlay({element:button,position,positioning:'center-center',stopEvent:true,className:'ol-overlay-container ol-selectable scope-chip-overlay'});
  targetMap.addOverlay(overlay);
  const update=()=>{
   const v=targetMap.getView(),size=targetMap.getSize();
   const pose=scopeChipPose(v.getZoom(),reduced());
   const at=nearestPoint(position,v);
   if(overlay.getPosition()[0]!==at[0])overlay.setPosition(at);
   updateScopeChip(button,pose,!!size&&pose.opacity>0&&ol.extent.containsCoordinate(v.calculateExtent(size),at)&&data.some(a=>discoverable(a)&&timeMatches(a)&&a.country_code==='GBR'&&a.level==='national'));
  };
  button.onclick=e=>{
   crumb(e,'place');
   level.value='all';search.value='';
   if(isDetail)selectDetailArea(new ol.Feature({key:'uk:GBR',kind:'country',name:'UK-wide activity'}));
   else choose('uk:GBR');
   fitScopeChip(targetMap,'uk:GBR');
  };
  targetMap.on('postrender',update);eventTime.addEventListener('change',update);level.addEventListener('change',update);
  return {button,position};
 }
 function fixedChipBox(size,pixel,touch){
  if(!pixel||pixel.some((n,i)=>!Number.isFinite(n)||n<0||n>size[i]))return null;
  // Reserve the entire target (plus a small margin) for country label placement.
  const [x,y]=pixel,rx=touch?24:18,ry=touch?24:13;
  return [x-rx,y-ry,x+rx,y+ry];
 }
 function installScopePreview(targetMap,selectionLayer){
  const previewSource=new ol.source.Vector({wrapX:true});
  const previewLayer=new ol.layer.Vector({source:previewSource});
  const layers=targetMap.getLayers(),selectionIndex=layers.getArray().indexOf(selectionLayer);
  layers.insertAt(selectionIndex,previewLayer);
  const options={
   EU:{key:EU_SCOPE,styles:[new ol.style.Style({stroke:stroke('#fff',1.6)}),new ol.style.Style({stroke:stroke(tone(palette.selection),1)})]},
   UK:{key:'country:GBR',styles:[new ol.style.Style({stroke:stroke('#fff',1.6875)}),new ol.style.Style({stroke:stroke(tone(palette.selection),.9375)})]}
  };
  let hovered=null,focused=null,shown=null;
  function sync(){
   if(hovered&&(hovered.button.hidden||hovered.button.disabled))hovered=null;
   if(focused&&(focused.button.hidden||focused.button.disabled))focused=null;
   const chip=hovered||focused;
   const alreadySelected=chip?.label==='EU'?active===EU_SCOPE:chip?.label==='UK'&&(active==='uk:GBR'||active==='country:GBR');
   const next=alreadySelected?null:chip;
   if(next===shown)return;
   shown=next;previewSource.clear();
   if(!shown)return;
   const option=options[shown.label],feature=shown.feature||eventFeatures.find(f=>f.get('key')===option?.key);
   if(feature){previewLayer.setStyle(option?.styles||hoverOutlineStyle);previewSource.addFeature(feature);}
  }
  function bind(button,label,feature=null){
   const chip={button,label,feature};
   button.addEventListener('pointerenter',e=>{if(e.pointerType!=='touch'){hovered=chip;sync();}});
   const leave=()=>{if(hovered===chip){hovered=null;sync();}};
   button.addEventListener('pointerleave',leave);
   button.addEventListener('pointercancel',leave);
   button.addEventListener('focus',()=>{if(button.matches(':focus-visible')){focused=chip;sync();}});
   button.addEventListener('blur',()=>{if(focused===chip){focused=null;sync();}});
  }
  return {bind,sync};
 }
 // Sidebar country buttons change the camera only. Unlike a drag, this action does
 // not request a new set of viewport results.
 const countryCameraMoves=new WeakMap();
 function consumeCountryCameraMove(map){
  return countryCameraMoves.delete(map);
 }
 function countryLabelExtent(anchor){
  const {code,feature,polygons}=anchor;
  const bounds=feature.getGeometry().getExtent();
  if(code==='FRA'){
   // Use the actual European polygons so the fit includes Corsica.
   const metro=[...forward([-7,40]),...forward([11,52])],fit=ol.extent.createEmpty();
   for(const p of polygons)if(ol.extent.intersects(metro,p.getExtent()))ol.extent.extend(fit,p.getExtent());
   if(fit.every(Number.isFinite))return fit;
  }
  if(bounds[2]-bounds[0]<.95*(extent[2]-extent[0]))return bounds;
  // A small island across the date line should not make this a world fit.
  // The basemap does not wrap; keep the primary side in its native frame.
  const primary=polygons.reduce((a,b)=>b.getArea()>a.getArea()?b:a);
  const side=Math.sign(ol.extent.getCenter(primary.getExtent())[0]);
  const near=ol.extent.createEmpty();
  for(const p of polygons)if(Math.sign(ol.extent.getCenter(p.getExtent())[0])===side)ol.extent.extend(near,p.getExtent());
  return near;
 }
 function fitCountryLabel(map,anchor){
  return fitSidebarGeometry(map,countryLabelExtent(anchor));
 }
 function fitSidebarGeometry(map,bounds){
  if(!bounds.every(Number.isFinite))return false;
  map.updateSize();
  const size=map.getSize();
  if(!size||size.some(n=>n<12))return false;
  const v=map.getView(),pad=Math.min(compactMap?26:42,Math.floor(Math.min(...size)/5));
  v.cancelAnimations();
  const move={};countryCameraMoves.set(map,move);
  v.fit(nearestBounds(bounds,v),{size,padding:[pad,pad,pad,pad],maxZoom:13,duration:reduced()?0:350,
   callback:ok=>{if(!ok&&countryCameraMoves.get(map)===move)countryCameraMoves.delete(map)}});
  return true;
 }
 const euDisplayBounds=[...forward([-32,27]),...forward([35,72])];
 // Keep the EU chip's initial frame on Europe, including Cyprus.
 const euChipBounds=[...forward([-11.5,34.25]),...forward([35.4,70.65])];
 function fitScopeChip(map,key){
  const uk=key==='uk:GBR'?countryLabelAnchors.find(a=>a.code==='GBR'):null;
  const bounds=key===EU_SCOPE?euChipBounds:uk?countryLabelExtent(uk):null;
  if(bounds&&fitSidebarGeometry(map,bounds)){
   const note=pick('sidebar-location-note');
   if(note)note.textContent=key===EU_SCOPE?'Showing EU-wide panels.':'Showing UK-wide activity.';
  }
 }
 function installCountryLabels(targetMap,selectionLayer,isDetail=false){
  // Release a pending camera-only move when the person takes over the map.
  for(const type of ['pointerdown','wheel','keydown'])
   targetMap.getTargetElement().addEventListener(type,()=>consumeCountryCameraMove(targetMap),{passive:true,capture:true});
  const uk=installUKCallout(targetMap,isDetail);
  const euButton=scopeChipButton('EU','EU-wide citizens’ panels','eu-map-callout');
  const euAnchor=forward(EU_CHIP_LONLAT),euRows=data.filter(a=>isEuWidePanel(a)&&discoverable(a));
  const euOverlay=new ol.Overlay({element:euButton,position:euAnchor,positioning:'center-center',stopEvent:true,className:'ol-overlay-container ol-selectable scope-chip-overlay'});
  targetMap.addOverlay(euOverlay);
  const preview=installScopePreview(targetMap,selectionLayer);
  preview.bind(uk.button,'UK');preview.bind(euButton,'EU');
  euButton.onclick=e=>{
   crumb(e,'place');level.value='all';search.value='';
   if(isDetail){
    selectDetailArea(new ol.Feature({key:EU_SCOPE,kind:'scope',name:EU_TITLE}));
    list.closest('.case-panel').scrollTop=0;
   }else choose(EU_SCOPE);
   fitScopeChip(targetMap,EU_SCOPE);
  };
  const labels=countryLabelAnchors.map(anchor=>{
   const button=document.createElement('button');button.type='button';button.className='country-map-label';button.textContent=anchor.name;
   button.setAttribute('aria-label','Show all '+anchor.name+' events');
   preview.bind(button,anchor.code,anchor.feature);
   button.onclick=e=>{
    crumb(e,'place');
    level.value='all';search.value='';selectedEvent=null;sidebarFocus=null;viewPlaceKeys=null;
    if(isDetail){selectDetailArea(anchor.feature);pulseReal();}
    else{clearMapChooser();const center=view.getCenter().slice(),resolution=view.getResolution();choose('country:'+anchor.code);view.cancelAnimations();view.setCenter(center);view.setResolution(resolution);}
   };
   const overlay=new ol.Overlay({element:button,positioning:'center-center',stopEvent:true});
   targetMap.addOverlay(overlay);return {anchor,button,overlay};
  });
  let placementSignature='',candidateCache=new Map();
  const layout=()=>{
   const size=targetMap.getSize();if(!size)return;
   const zoom=targetMap.getView().getZoom(),pose=scopeChipPose(zoom,reduced());
   const showCountries=zoom>=4;
   const showEU=pose.opacity>0&&!programmeFocus&&euRows.some(timeMatches);
   euButton.setAttribute('aria-pressed',String(active===EU_SCOPE&&!selectedEvent));
   const touch=window.matchMedia('(pointer:coarse)').matches;
   const euAt=nearestPoint(euAnchor,targetMap.getView());
   if(euOverlay.getPosition()[0]!==euAt[0])euOverlay.setPosition(euAt);
   const euBox=showEU&&fixedChipBox(size,targetMap.getPixelFromCoordinate(euAt),touch);
   updateScopeChip(euButton,pose,!!euBox);preview.sync();
   if(!showCountries){for(const {button} of labels)button.hidden=true;preview.sync();return;}
   const bounds=targetMap.getView().calculateExtent(size),resolution=targetMap.getView().getResolution();
   const parts=worldSlices(bounds);
   const signature=bounds.join(',')+'|'+size.join(',');
   if(signature!==placementSignature){placementSignature=signature;candidateCache=new Map();}
   const boxes=[];
   // Labels must never intercept event dots (including national gold markers).
   const markerPixels=eventFeatures.filter(f=>allowedKeys.has(f.get('key'))&&(f.get('kind')==='point'||standingAreaStyles.has(f))).map(f=>targetMap.getPixelFromCoordinate(nearestPoint(f.get('kind')==='point'?f.getGeometry().getCoordinates():standingAreaStyles.get(f).getGeometry().getCoordinates(),targetMap.getView()))).filter(p=>p&&p[0]>=-10&&p[1]>=-10&&p[0]<=size[0]+10&&p[1]<=size[1]+10);
   const ukBox=!uk.button.hidden&&!uk.button.disabled&&fixedChipBox(size,targetMap.getPixelFromCoordinate(nearestPoint(uk.position,targetMap.getView())),touch);
   if(ukBox)boxes.push(ukBox);
   if(euBox&&pose.ready)boxes.push(euBox);
   for(const {anchor,button,overlay} of labels){
    const key='country:'+anchor.code,closeup=useDetailCountryLabels(resolution);
    button.classList.toggle('country-map-label-current',closeup&&(active===key||selectionCountryKeys.has(key)||selectionKey===key));
    button.classList.toggle('country-map-label-hover',closeup&&!isDetail&&hoveredRegion?.get('key')===key);
    const w=anchor.name.length*9+14,h=compactMap?44:30,worldWidth=w*resolution;let chosen=null;
    const safeRect=position=>{
     const p=targetMap.getPixelFromCoordinate(position);if(!p)return null;
     const rect=[p[0]-w/2,p[1]-h/2,p[0]+w/2,p[1]+h/2];
     return rect[0]>=0&&rect[1]>=0&&rect[2]<=size[0]&&rect[3]<=size[1]&&!markerPixels.some(m=>m[0]+9>rect[0]&&m[0]-9<rect[2]&&m[1]+9>rect[1]&&m[1]-9<rect[3])&&!boxes.some(b=>rect[0]<b[2]&&rect[2]>b[0]&&rect[1]<b[3]&&rect[3]>b[1])?rect:null;
    };
    // Pan cheaply while an existing placement remains valid. Re-scan rings
    // only when relocation is needed, not for every country on every frame.
    const previous=overlay.getPosition(),previousRect=previous&&safeRect(previous);
    if(previousRect&&(worldWidth<=overlay.countryLabelWidth||[previous,[previous[0]-worldWidth/2,previous[1]],[previous[0]+worldWidth/2,previous[1]]].every(p=>anchor.feature.getGeometry().intersectsCoordinate([p[0]+worldOffset(p[0],0),p[1]]))))chosen={rect:previousRect,position:previous};
    if(!chosen){
     if(!candidateCache.has(anchor.code)){
      const inset=[bounds[0]+worldWidth/2,bounds[1]+h/2*resolution,bounds[2]-worldWidth/2,bounds[3]-h/2*resolution];
      const candidates=inset[0]<inset[2]&&inset[1]<inset[3]?parts.flatMap(({bounds:part,dx})=>{
       const scan=ol.extent.getIntersection(part,translateBounds(inset,-dx));
       if(ol.extent.isEmpty(scan))return [];
       return anchor.polygons.filter(p=>ol.extent.intersects(scan,p.getExtent())).flatMap(p=>polygonCountryLabelCandidates(p.getCoordinates(),scan,worldWidth))
        .map(c=>({...c,position:[c.position[0]+dx,c.position[1]]}));
      }).sort((a,b)=>b.score-a.score):[];
      candidateCache.set(anchor.code,candidates.slice(0,54));
     }
     for(const candidate of candidateCache.get(anchor.code)||[]){
      const rect=safeRect(candidate.position);
      if(rect&&anchor.feature.getGeometry().intersectsCoordinate([candidate.position[0]+worldOffset(candidate.position[0],0),candidate.position[1]])){chosen={rect,position:candidate.position};break;}
     }
    }
    button.hidden=!chosen;
    if(chosen){boxes.push(chosen.rect);overlay.countryLabelWidth=worldWidth;const old=overlay.getPosition();if(!old||old[0]!==chosen.position[0]||old[1]!==chosen.position[1])overlay.setPosition(chosen.position);}
   }
  };
  targetMap.on('postrender',layout);layout();
 }
 installCountryLabels(realMap,selectedLayer);
 root.classList.add('basemap-ready');realMap.updateSize();
 const worldFitExtent=[...forward([-180,-58]),...forward([180,80])];
 let worldPose=null,worldFloor=null;
 function updateWorldFloor(){
  const size=realMap.getSize();
  if(!size||size.some(n=>n<=24))return;
  const limit=view.getResolutionForExtent(worldFitExtent,size.map(n=>n-24));
  if(worldFloor!==null&&Math.abs(limit/worldFloor-1)<1e-8)return;
  const wasAtFloor=worldFloor!==null&&view.getResolution()>=worldFloor*.999;
  worldFloor=limit;
  view.setMinZoom(view.getZoomForResolution(limit));
  if(wasAtFloor)view.setResolution(limit);
  syncResetHint();
 }
 realMap.getViewport().addEventListener('wheel',e=>{
  if(shiftPageWheel(e))e.stopPropagation();
 },{capture:true,passive:false});
 realMap.on('change:size',updateWorldFloor);
 updateWorldFloor();
 function world(){
  consumeCountryCameraMove(realMap);
  view.cancelAnimations();view.fit(worldFitExtent,{size:realMap.getSize(),padding:[12,12,12,12],duration:0});
  worldPose={center:view.getCenter().slice(),resolution:view.getResolution()};
  syncResetHint();
 }
 fitWorldForFilter=world;
 resetCameraAway=()=>{
  if(!worldPose)return false;
  const center=view.getCenter(),resolution=view.getResolution(),home=worldFloor??worldPose.resolution;
  return !!center&&Number.isFinite(resolution)&&(
   Math.abs(resolution/home-1)>.005||center.some((n,i)=>Math.abs(n-worldPose.center[i])>2*resolution));
 };
 worldCameraMoved=()=>!!worldPose&&(Math.abs(view.getResolution()/worldPose.resolution-1)>.015||view.getCenter().some((n,i)=>Math.abs(n-worldPose.center[i])>worldPose.resolution*4));
 // Globe-scale results are catalogue-wide, even after an off-centre zoom-out.
 // Use the current canvas size, not a remembered camera pose or centre.
 atWorldScale=()=>{
  const size=realMap.getSize();
  if(!size||size.some(n=>n<=24))return false;
  const target=view.getResolutionForExtent(worldFitExtent,size.map(n=>n-24));
  return view.getResolution()>=.90*target;
 };
 function mainViewKeys(){return !programmeFocus&&atWorldScale()?null:keysForView(view.calculateExtent(realMap.getSize()));}
 realMap.on('moveend',syncWorldReturn);
 fitEventView=()=>{const v=main.view,a=forward(ll(v.x,v.y+v.h)),b=forward(ll(v.x+v.w,v.y));view.cancelAnimations();view.fit(nearestBounds([...a,...b],view),{padding:[45,45,45,45],maxZoom:12,duration:reduced()?0:450})};
 let surpriseCameraSample=false;
 fitSelectedRecord=(a,siteKey,{keepTinyRegionInGlobe=false}={})=>{
  if(!siteKey&&worldwideRecord(a))return; // Explicit selection supplies a globe frame, not a venue.
  const duration=surpriseCameraSample?{}:{duration:reduced()?0:350};
  if(a===electionDayParent&&!siteKey){
   const keys=programmePointsFor(a);
   if(keys.length>1){fitProgrammeMap(keys);return;}
  }
  if(isEuWidePanel(a)&&!siteKey){
   view.cancelAnimations();view.fit(nearestBounds(euDisplayBounds,view),{size:realMap.getSize(),padding:[25,25,25,25],...duration});
   return;
  }
  if(programmeFocus){siteKey=siteKey||programmePointsFor(a)[0];if(!siteKey)return;}

  const key=siteKey||a.map_key,point=eventFeatures.find(f=>f.get('key')===key&&f.get('kind')==='point');
  const remit=!siteKey&&regionBoundaryFeatures.get(recordRegionBoundary(a));
  const region=eventFeatures.find(f=>f.get('key')===key&&f.get('kind')!=='point');
  const boundary=remit||region;
  if(keepTinyRegionInGlobe&&!siteKey&&atWorldScale()&&compactAreaForCard(boundary,view.getResolution(),a)){
   const bounds=nearestBounds(boundary.getGeometry().getExtent(),view),size=realMap.getSize();
   const center=ol.extent.getCenter(bounds),[x,y]=realMap.getPixelFromCoordinate(center)||[];
   // Passive cues can keep the ring at globe scale. Explicit locate bypasses this.
   if(size&&x>=18&&y>=18&&x<=size[0]-18&&y<=size[1]-18){view.cancelAnimations();return;}
  }
  const home=context.sidebarContext?.[key==='uk:GBR'?'country:GBR':key]?.bounds;
  view.cancelAnimations();
  if(remit&&remit.get('key')!==key){view.fit(nearestBounds(remit.getGeometry().getExtent(),view),{padding:[35,35,35,35],...duration,maxZoom:10});return;}
  if(home){const [x,y,w,h]=home;view.fit(nearestBounds([...forward(ll(x,y+h)),...forward(ll(x+w,y))],view),{padding:[35,35,35,35],...duration,maxZoom:10});return}
  if(point){const center=nearestPoint(point.getGeometry().getCoordinates(),view), zoom=Math.max(6,Math.min(view.getZoom(),10));if(surpriseCameraSample){view.setCenter(center);view.setZoom(zoom)}else view.animate({center,zoom,...duration});return}
  if(region){view.fit(nearestBounds(region.getGeometry().getExtent(),view),{padding:[35,35,35,35],...duration,maxZoom:10});return}
  // A catalogue entry for a local or regional case isn't a country selection.
  // Only an actual point or reviewed remit (handled above) can move this camera.
  if(!siteKey&&key?.startsWith('inventory:')&&['local','regional'].includes(a.level)){
   const note=pick('sidebar-location-note');
   if(note)note.textContent=(a.place?a.place+' · ':'')+'No meeting location is mapped.';
   return;
  }
  const codes=countryCodesFor(a),countries=eventFeatures.filter(f=>codes.some(c=>f.get('key')==='country:'+c));
  if(countries.length){const bounds=ol.extent.createEmpty();for(const f of countries)ol.extent.extend(bounds,f.getGeometry().getExtent());view.fit(nearestBounds(bounds,view),{padding:[35,35,35,35],...duration,maxZoom:8});
   const note=pick('sidebar-location-note');if(note)note.textContent='Country context: '+codes.map(countryName).join(' and ')+'. No precise event location is mapped.';
  }
 };
 realReady=true;refreshBasemap();world();
 let basemapRequested=false;
 function loadDetailedBasemap(){
 if(basemapRequested)return;basemapRequested=true;
 fetch('https://tiles.openfreemap.org/planet/latest',{signal:AbortSignal.timeout(10000)}).then(r=>{if(!r.ok)throw Error(r.status);return r.json()}).then(info=>{
  const tileSource=new ol.source.VectorTile({format:new ol.format.MVT({featureClass:ol.Feature,layers:['water','waterway','park','landcover','boundary','transportation','place']}),urls:info.tiles,maxZoom:14,wrapX:true,attributions:released("value71")});
  base.setSource(tileSource);hoverLayer.changed();selectedLayer.changed();
 }).catch(()=>{basemapRequested=false;status.hidden=false;status.textContent='Detailed basemap unavailable. Event records remain available.'});
 }
 view.on('change:resolution',()=>{if(view.getZoom()>4)loadDetailedBasemap()});
 if(view.getZoom()>4)loadDetailedBasemap();

 const hitAt=pixel=>realMap.getFeaturesAtPixel(pixel,{layerFilter:l=>l===eventLayer||l===fallback,hitTolerance:5});
 function mapName(f){if(f.get('kind')==='region')return regionalHeading(f.get('key'),f.get('name')||placeName(f.get('key')));if(f.get('name'))return f.get('name');const key=f.get('key');return key.startsWith('country:')?(data.find(a=>a.country_code===key.slice(8))?.country||key.slice(8)):key==='uk:GBR'?'United Kingdom':key.startsWith('county:')?(context.units[key.slice(11)]?.name||placeName(key)):placeName(key)}
 const chooser=document.createElement('section');chooser.className='zoom-detail';chooser.hidden=true;chooser.setAttribute('aria-label','Zoomable area detail map');container.append(chooser);
 resetDetailOpen=()=>!chooser.hidden;
 observe(MutationObserver,syncResetHint,chooser,{attributes:true,attributeFilter:['hidden']});
 const bar=document.createElement('div');bar.className='zoom-detail-bar';
 const title=document.createElement('strong');title.textContent='Area detail';bar.append(title);
 const explore=document.createElement('button');explore.textContent='Open in main map ↗';bar.append(explore);
 const close=document.createElement('button');close.textContent='Close ×';bar.append(close);chooser.append(bar);
 const detailTarget=document.createElement('div');detailTarget.className='zoom-detail-canvas';chooser.append(detailTarget);
 const footer=document.createElement('div');footer.className='zoom-detail-bar';chooser.append(footer);
 const hint=document.createElement('span');hint.textContent='Click a dot for events. Drag or zoom to explore.';footer.append(hint);
 const prev=document.createElement('button');prev.textContent='Previous';footer.append(prev);
 const next=document.createElement('button');next.textContent='Next';footer.append(next);
 let detailMap=null,detailView=null,detailRows=[],detailKeys=[],detailPage=0,detailOverlays=[];
 cleanup.push(()=>detailMap?.dispose());
 let detailAreaBounds=null;
 const sidebarCountryShapes=new Map(eventFeatures.filter(f=>f.get('kind')==='country').map(f=>[featureCountry(f),f]));
 canZoomSidebarRegion=key=>regionBoundaryFeatures.has(key);
 zoomSidebarRegion=key=>{
  const feature=regionBoundaryFeatures.get(key);
  return !!feature&&fitSidebarGeometry(detailMap&&!chooser.hidden?detailMap:realMap,feature.getGeometry().getExtent());
 };
 canZoomSidebarCountry=code=>sidebarCountryShapes.has(code);
 zoomSidebarCountry=code=>{
  if(!sidebarCountryShapes.has(code))return false;
  showAllCountry(code);
  return true;
 };
 const spokeSource=new ol.source.Vector({wrapX:false});
 const detailEvents=new ol.layer.Vector({source:eventSource,style:eventStyle});
 const detailSelection=new ol.layer.Vector({source:eventSource,style:selectedLayer.getStyle()});
 redrawPulseDetail=()=>detailSelection.changed();
 detailSelection.on('postrender',()=>{if(!reduced()&&performance.now()-pulseStart<selectionPulseDuration)detailSelection.changed()});
 const detailFallback=new ol.layer.Vector({source:fallbackSource,background:baseColor(withAlphaCss(palette.water),'#cbdde3'),style:style('offline-land',{fill:fill(baseColor(tone(palette.land),'#e7ece5')),stroke:stroke(baseColor(tone(palette.lines,.6),'#a7b5ac'),.65)})});
 const detailBase=new ol.layer.VectorTile({source:base.getSource(),renderMode:'vector',declutter:true,style:baseStyle,preload:0,cacheSize:tileCacheSize});
 base.on('change:source',()=>detailBase.setSource(base.getSource()));
 function sameLocalCluster(bounds){
  // City-centre reference points can differ by a metre or two. Treat a
  // tight cluster as one clickable locality, without inventing venue precision.
  return !!bounds&&Math.hypot(bounds[2]-bounds[0],bounds[3]-bounds[1])<=localClusterDistance;
 }
 function showClickedDetailPoints(keys,rows){
  detailKeys=keys.slice();detailRows=rows;detailPage=0;
  active=keys.length===1?keys[0]:'view:extent';viewPlaceKeys=new Set(keys);
  selectedEvent=null;sidebarFocus=null;
  render();refreshBasemap();if(keys.length===1&&detailRows.some(recentStanding))pulseReal();detailSelection.changed();
  setDetailContext(keys.length===1?detailLocationName(keys[0]):'Events at these locations');
  renderDetailLabels();
 }
 function ensureZoomDetail(){
  loadDetailedBasemap();
  if(detailMap){if(!detailMap.getTarget())detailMap.setTarget(detailTarget);return;}
  detailView=new ol.View({projection:crs,center:view.getCenter(),zoom:8,minZoom:0,maxZoom:18,enableRotation:false,multiWorld:true});
  detailMap=new ol.Map({target:detailTarget,view:detailView,pixelRatio:mapPixelRatio,layers:[
   detailFallback,
   detailBase,northAmericaReferenceLayer(),detailEvents,detailSelection,
   new ol.layer.Vector({source:spokeSource,style:style('detail-spoke',{stroke:stroke('#344f43',1.2)})})
  ],controls:ol.control.defaults.defaults({attributionOptions:{collapsible:false}})});
  installCountryLabels(detailMap,detailSelection,true);
  detailMap.on('postrender',layoutDetailLabels);
  detailMap.on('moveend',trailQueue);
  // Refresh once a pan/zoom settles. Ignore redundant moveend events so
  // opening or selecting an event does not immediately erase its details.
  detailMap.on('moveend',()=>{
   if(chooser.hidden)return;
   const bounds=detailView.calculateExtent(detailMap.getSize());
   if(consumeCountryCameraMove(detailMap)||settledSpokeRoomPan(detailMap)){detailAreaBounds=bounds.join(',');return;}
   if(bounds.join(',')!==detailAreaBounds)showDetailAreaResults();
  });
  const detailDotCues=installCityDotCues(detailMap,detailTarget,detailEvents,()=>!chooser.hidden,activateDetailPixel);
  detailMap.on('singleclick',e=>{detailDotCues.dismiss();activateDetailPixel(e)});
  function activateDetailPixel(e){
   cancelPointPulse();
   const hits=detailMap.getFeaturesAtPixel(e.pixel,{layerFilter:l=>l===detailEvents||l===detailFallback,hitTolerance:6});
   const keys=e.keyboardCity?[e.keyboardCity]:[...new Set([...hits.filter(f=>f.get('kind')==='point'),...goldMarkerHits(detailMap,e.pixel)].map(f=>f.get('key')))];
   if(!keys.length){level.value='all';const area=areaAt(hits);if(area){selectDetailArea(area);crumb(e.originalEvent,'place')}else showDetailGlobalResults();return;}
   // Only overlapping hit locations require drill-down. A neighbouring
   // but independently clickable dot must open at the current zoom.
   const points=keys.map(k=>pointFeatures.get(k)).filter(Boolean).map(f=>nearestPoint(f.getGeometry().getCoordinates(),detailView));
   const bounds=points.length?ol.extent.boundingExtent(points):null;
   const separable=bounds&&!sameLocalCluster(bounds);
   if(separable&&detailView.getZoom()<detailView.getMaxZoom()){
    clearDetailLabels();prev.hidden=next.hidden=true;
    detailView.cancelAnimations();detailView.setCenter(ol.extent.getCenter(bounds));
    detailView.setZoom(Math.min(detailView.getMaxZoom(),detailView.getZoom()+2));
    showDetailAreaResults();crumb(e.originalEvent,'cluster');return;
   }
   const rows=data.filter(a=>visible(a)&&keys.some(k=>matchesMarker(a,k)));
   if(rows.length===1){detailKeys=keys.slice();detailRows=rows;detailPage=0;clearDetailLabels();prev.hidden=next.hidden=true;selectDetailEvent(rows[0],keys.find(k=>matchesMarker(rows[0],k))||rows[0].map_key);crumb(e.originalEvent,'event');return;}
   showClickedDetailPoints(keys,rows);if(rows.length>1)crumb(e.originalEvent,'cluster');
  }
  observe(ResizeObserver,()=>{detailMap.updateSize();layoutDetailLabels()},detailTarget);
 }
 function clearDetailLabels(){stopSpokeRoomPan(detailMap);for(const overlay of detailOverlays)detailMap.removeOverlay(overlay);detailOverlays=[];spokeSource.layoutSignature=null;spokeSource.clear()}
 clearMapChooser=()=>{chooser.hidden=true;clearMainSpokes();mainDotCues.dismiss();setHoveredRegion(null);if(detailMap){clearDetailLabels();detailView.cancelAnimations();detailMap.setTarget(null)}};
 close.onclick=clearMapChooser;
 refreshRelatedViewport=(removedSelection=false)=>{
  refreshBasemap();
  if(!chooser.hidden&&detailView&&detailMap){
   // Overlay labels are DOM elements, so hiding the underlying markers
   // cannot remove them. Revert an affected point cluster to its area view.
   if(!showRelated&&(removedSelection||(detailOverlays.length&&detailRows.some(relatedRecord)))){
    detailRows=[];detailKeys=[];detailPage=0;
    showDetailAreaResults();
    return true;
   }
   if(active==='view:extent'){
    const bounds=detailView.calculateExtent(detailMap.getSize());
    detailAreaBounds=bounds.join(',');viewPlaceKeys=keysForView(bounds);
   }
   return false;
  }
  if(!showRelated&&mainSpokesState&&data.some(a=>relatedRecord(a)&&mainSpokesState.keys.some(k=>matchesMarker(a,k)))){
   clearMainSpokes();active='view:extent';selectedEvent=null;sidebarFocus=null;
   pick('sidebar-location-note')?.remove();
  }
  if(active==='view:extent')viewPlaceKeys=mainViewKeys();
  return false;
 };
 function detailLocationName(key){
  const area=eventFeatures.find(f=>f.get('key')===key&&f.get('kind')!=='point');
  return area?mapName(area):placeName(key);
 }
 function showDetailGlobalResults(){
  clearDetailLabels();prev.hidden=next.hidden=true;detailRows=[];detailKeys=[];
  active=null;selectedEvent=null;sidebarFocus=null;viewPlaceKeys=null;limit=75;
  render();refreshBasemap();detailSelection.changed();setDetailContext('Global events');
  const note=pick('sidebar-location-note');if(note)note.textContent='Worldwide results under the current filters. Map position unchanged.';
  detailAreaBounds=detailView.calculateExtent(detailMap.getSize()).join(',');
 }
 function setDetailContext(label){title.textContent=label;heading.textContent=label}
 function selectDetailArea(area){
  clearCompactReading();
  clearDetailLabels();prev.hidden=next.hidden=true;detailRows=[];detailKeys=[];
  active=area.get('key');selectedEvent=null;sidebarFocus=null;limit=75;
  render();refreshBasemap();detailSelection.changed();setDetailContext(mapName(area));if(area.get('kind')==='country')setSidebarCountryHeading(mapName(area),featureCountry(area),mapName(area));
  const note=pick('sidebar-location-note');if(note)note.textContent='Events for this area; map position unchanged.';
  detailAreaBounds=detailView.calculateExtent(detailMap.getSize()).join(',');
 }
 function showDetailAreaResults(){
  if(!detailView||!detailMap)return;
  const bounds=detailView.calculateExtent(detailMap.getSize());
  detailAreaBounds=bounds.join(',');
  viewPlaceKeys=keysForView(bounds);
  clearDetailLabels();prev.hidden=next.hidden=true;
  active='view:extent';selectedEvent=null;sidebarFocus=null;
  render();refreshBasemap();setDetailContext('Events shown in this view');
  const note=pick('sidebar-location-note');if(note)note.textContent='';
  detailSelection.changed();
 }
 explore.onclick=()=>{
  if(!detailView||!detailMap)return;
  showDetailAreaResults();
  const center=detailView.getCenter().slice(),resolution=detailView.getResolution();
  clearMapChooser();view.cancelAnimations();view.setCenter(center);view.setResolution(resolution);
  viewPlaceKeys=mainViewKeys();
  render();heading.textContent='Events shown in this view';
 };
 // Shared placement for both maps: match the record to its marker, then
 // place western markers' labels west and eastern markers' labels east.
 function markerForRecord(a,keys){
  const points=[...(recordPointKeys.get(a.id)||[])].filter(k=>!keys||keys.includes(k)).map(k=>pointFeatures.get(k));
  const point=points.find(f=>f.get('key')===a.map_key)||points.find(f=>(a.map_alias_keys||[]).includes(f.get('key')));
  if(point)return point;
  if(recentStanding(a)&&(!keys||keys.includes(a.map_key))){const area=eventFeatures.find(f=>f.get('key')===a.map_key&&standingAreaStyles.has(f));if(area)return new ol.Feature({key:a.map_key,kind:'point',geometry:standingAreaStyles.get(area).getGeometry()})}
  return undefined;
 }
 // Use event IDs so labels for different events at one dot do not light together.
 function syncSpokeFocus(overlays){
  const lit=new Set([clickedId(),hoverRecord?.id].filter(Boolean));
  for(const overlay of overlays){
   const button=overlay.getElement(),current=lit.has(overlay.eventId);
   button.classList.toggle('is-sidebar-current',current);
   if(current)button.setAttribute('aria-current','true');else button.removeAttribute('aria-current');
  }
 }
 const spokeRoomPans=new WeakMap();
 function stopSpokeRoomPan(map){
  if(!map||!spokeRoomPans.has(map))return;
  spokeRoomPans.delete(map);map.getView().cancelAnimations();
 }
 function settledSpokeRoomPan(map){
  const move=spokeRoomPans.get(map);if(!move)return false;
  const v=map.getView(),res=v.getResolution(),center=v.getCenter();
  spokeRoomPans.delete(map);
  return !!center&&res===move.res&&center.every((n,i)=>Math.abs(n-move.center[i])<=res*.5);
 }
 function orderedSpokeItems(map,overlays){
  return overlays.map(o=>({o,p:map.getPixelFromCoordinate(nearestPoint(o.eventCoordinate||o.getPosition(),map.getView()))})).filter(({p})=>p)
   .sort((a,b)=>a.p[0]-b.p[0]||a.p[1]-b.p[1]||String(a.o.eventId).localeCompare(String(b.o.eventId)));
 }
 function makeSpokeRoom(map,overlays){
  const size=map.getSize();if(!size||!overlays.length)return;
  const items=orderedSpokeItems(map,overlays);if(!items.length)return;
  const pointGap=36,edge=8,leftCount=Math.ceil(items.length/2);
  // Preserve the original callout positions around their markers. Move the
  // camera only as far as needed to make the full boxes fit.
  let min=-Infinity,max=Infinity,height=0;
  const points=items.map(({o,p},i)=>{
   const el=o.getElement(),w=el.getBoundingClientRect().width||210,left=i<leftCount;
   const available=items.length>1?Math.floor(size[0]/2-pointGap-edge):size[0]-edge*2-pointGap;
   if(w>available&&available>64)el.style.maxWidth=available+'px';
   const rect=el.getBoundingClientRect(),width=rect.width||w;
   height=Math.max(height,rect.height||60);
   min=Math.max(min,edge-p[0]+(left?pointGap+width:0));
   max=Math.min(max,size[0]-edge-p[0]-(left?0:pointGap+width));
   return p;
  });
  const shift=spokePanShift(size,points,0,height,points.length);
  shift[0]=min<=max?Math.min(max,Math.max(min,0)):(min+max)/2;
  if(!shift.some(v=>Math.abs(v)>1))return;
  const center=map.getCoordinateFromPixel([size[0]/2-shift[0],size[1]/2-shift[1]]);
  if(center){
   const v=map.getView();v.cancelAnimations();
   const move={center,res:v.getResolution()};spokeRoomPans.set(map,move);
   if(reduced())v.setCenter(center);
   else v.animate({center,duration:300,easing:t=>t*t*(3-2*t)},finished=>{
    if(!finished&&spokeRoomPans.get(map)===move)spokeRoomPans.delete(map);
   });
  }
 }
 function layoutSpokes(map,overlays,source){
  syncSpokeFocus(overlays);
  const size=map.getSize();if(!size)return;
  const items=orderedSpokeItems(map,overlays).filter(({o,p})=>{
   const visible=p[0]>=0&&p[1]>=0&&p[0]<=size[0]&&p[1]<=size[1];o.getElement().hidden=!visible;return visible;
  });
  const lines=[];
  for(const side of [0,1]){
   const group=items.filter((_,i)=>i<Math.ceil(items.length/2)?side===0:side===1).sort((a,b)=>a.p[1]-b.p[1]);
   const heights=group.map(({o})=>o.getElement().getBoundingClientRect().height||60);
   const total=heights.reduce((a,b)=>a+b,0)+Math.max(0,group.length-1)*8;
   let bottom=Math.max(8,Math.min(size[1]-total-8,(group.reduce((n,item)=>n+item.p[1],0)/(group.length||1))-total/2));
   for(const {o,p} of group){
    const el=o.getElement(),rect=el.getBoundingClientRect(),w=rect.width||Math.min(210,size[0]*.4),h=rect.height||60;
    const x=side?Math.min(size[0]-w-8,p[0]+36):Math.max(w+8,p[0]-36);
    const y=bottom+h/2;bottom=y+h/2+8;
    const coordinate=nearestPoint(o.eventCoordinate||o.getPosition(),map.getView());o.setPosition(coordinate);o.setPositioning(side?'center-left':'center-right');o.setOffset([x-p[0],y-p[1]]);
    const end=map.getCoordinateFromPixel([x,y]);if(end)lines.push(new ol.Feature({geometry:new ol.geom.LineString([coordinate,end]),eventId:o.eventId}));
   }
  }
  const signature=lines.map(f=>f.get('eventId')+':'+f.getGeometry().getCoordinates().flat().join(',')).join(';');
  if(signature!==source.layoutSignature){source.layoutSignature=signature;source.clear();source.addFeatures(lines)}
 }
 function layoutDetailLabels(){if(!chooser.hidden&&detailMap)layoutSpokes(detailMap,detailOverlays,spokeSource)}
 function selectDetailEvent(a,pointKey){
  // Update selection and sidebar without calling either camera-navigation path.
  active=a.map_key;selectedEvent=a.id;sidebarFocus={id:a.id,key:pointKey||markerForRecord(a)?.get('key')||a.map_key};limit=75;
  render();refreshBasemap();if(recentStanding(a))pulseReal();detailSelection.changed();
  if(!chooser.hidden){title.textContent=detailLocationName(pointKey||a.map_key)||a.country||a.name;heading.textContent=a.name;detailAreaBounds=detailView.calculateExtent(detailMap.getSize()).join(',');}
  const note=pick('sidebar-location-note');if(note)note.textContent='Selected: '+displayCardTitle(a)+(standingAreaKeys.has(pointKey||a.map_key)?' · Gold marker represents the area, not an exact meeting venue.':'');
  root.querySelector('.case-panel').scrollTop=0;
 }
 function spokePanShift(size,points,width,height,count){
  const margins=[Math.min(width+52,size[0]/2-12),Math.min(Math.ceil(count/2)*(height+8)/2+18,size[1]/2-12)];
  return [0,1].map(axis=>{
   const low=Math.min(...points.map(p=>p[axis])),high=Math.max(...points.map(p=>p[axis])),min=margins[axis],max=size[axis]-min;
   if(high-low>max-min)return size[axis]/2-(low+high)/2;
   if(low<min)return min-low;
   if(high>max)return max-high;
   return 0;
  });
 }
 function renderDetailLabels(pan=true){
  clearDetailLabels();spokeSource.layoutSignature=null;
  const rows=detailRows.slice(detailPage*6,detailPage*6+6);
  for(const a of rows){
   const marker=markerForRecord(a,detailKeys);
   if(!marker)continue;
   const button=document.createElement('button');button.className='detail-event-label'+(recentStanding(a)?' standing-event-choice':'');button.textContent=findLocalSite(a,marker.get('key'))?.heading||shortLabel(a);
   button.onclick=e=>{selectDetailEvent(a,marker.get('key'));crumb(e,'event')};
   const overlay=new ol.Overlay({element:button,stopEvent:true,className:'ol-overlay-container ol-selectable map-event-callout-overlay'});overlay.eventId=a.id;overlay.eventCoordinate=marker.getGeometry().getCoordinates();detailMap.addOverlay(overlay);detailOverlays.push(overlay);
  }
  prev.hidden=detailPage===0;next.hidden=(detailPage+1)*6>=detailRows.length;
  if(pan)makeSpokeRoom(detailMap,detailOverlays);layoutDetailLabels();
  // Room-making is an internal pan, not a request to replace the spokes.
  detailAreaBounds=detailView.calculateExtent(detailMap.getSize()).join(',');
 }
 prev.onclick=()=>{detailPage--;renderDetailLabels()};next.onclick=()=>{detailPage++;renderDetailLabels()};
 function showEvents(keys,coordinate){
  clearCompactReading();
  clearMapChooser();ensureZoomDetail();
  detailKeys=keys.slice();detailRows=data.filter(a=>visible(a)&&keys.some(k=>matchesMarker(a,k)));detailPage=0;
  chooser.hidden=false;detailMap.updateSize();
  const points=eventFeatures.filter(f=>f.get('kind')==='point'&&keys.includes(f.get('key'))).map(f=>nearestPoint(f.getGeometry().getCoordinates(),view));
  detailView.cancelAnimations();
  const bounds=points.length?ol.extent.boundingExtent(points):null;
  if(sameLocalCluster(bounds)&&detailRows.length>1){
   detailView.setCenter(ol.extent.getCenter(bounds));
   detailView.setZoom(Math.max(9,Math.min(14,view.getZoom())));
   showClickedDetailPoints(keys,detailRows);
   return;
  }
  if(points.length>1)detailView.fit(bounds,{padding:[70,110,70,110],maxZoom:12,duration:0});
  else{detailView.setCenter(points[0]||coordinate||view.getCenter());detailView.setZoom(Math.max(9,view.getZoom()+2))}
  showDetailAreaResults();
 }
 const mainSpokeSource=new ol.source.Vector({wrapX:false});
 const mainSpokeLayer=new ol.layer.Vector({source:mainSpokeSource,style:style('main-spoke',{stroke:stroke('#344f43',1.2)})});realMap.addLayer(mainSpokeLayer);
 const mainPager=document.createElement('div');mainPager.className='main-spoke-pager';mainPager.hidden=true;container.append(mainPager);
 let mainSpokeOverlays=[],mainSpokesState=null;
 clearMainSpokes=()=>{stopSpokeRoomPan(realMap);mainSpokesState=null;mainPager.hidden=true;mainPager.replaceChildren();for(const o of mainSpokeOverlays)realMap.removeOverlay(o);mainSpokeOverlays=[];mainSpokeSource.layoutSignature=null;mainSpokeSource.clear()};
 function showMainSpokes(keys,page=0,pan=true){
  clearMapChooser();mainSpokesState={keys:keys.slice(),page};
  const rows=data.filter(a=>visible(a)&&keys.some(k=>matchesMarker(a,k)));
  for(const [i,a] of rows.slice(page*6,page*6+6).entries()){
   const marker=markerForRecord(a,keys);if(!marker)continue;
   const button=document.createElement('button');button.className='detail-event-label'+(recentStanding(a)?' standing-event-choice':'');button.textContent=findLocalSite(a,marker.get('key'))?.heading||shortLabel(a);button.onclick=e=>{selectDetailEvent(a,marker.get('key'));crumb(e,'event')};
   const overlay=new ol.Overlay({element:button,position:marker.getGeometry().getCoordinates(),className:'ol-overlay-container ol-selectable map-event-callout-overlay',positioning:i%2?'center-left':'center-right',offset:[i%2?36:-36,(Math.floor(i/2)-(Math.ceil(rows.length/2)-1)/2)*70],stopEvent:true});
   overlay.eventId=a.id;overlay.eventCoordinate=marker.getGeometry().getCoordinates();realMap.addOverlay(overlay);mainSpokeOverlays.push(overlay);
  }
  if(rows.length>6){mainPager.hidden=false;for(const [label,target] of [['Previous',page-1],['Next',page+1]]){if(target<0||target*6>=rows.length)continue;const b=document.createElement('button');b.textContent=label;b.onclick=()=>showMainSpokes(keys,target);mainPager.append(b)}}
  if(pan)makeSpokeRoom(realMap,mainSpokeOverlays);layoutMainSpokes();
 }
 captureProgrammeMap=()=>({
  center:view.getCenter().slice(),resolution:view.getResolution(),
  detail:detailMap&&!chooser.hidden?{center:detailView.getCenter().slice(),resolution:detailView.getResolution(),rows:detailRows.slice(),keys:detailKeys.slice(),page:detailPage,title:title.textContent,heading:heading.textContent,spokes:detailOverlays.length>0}:null,
  spokes:mainSpokesState&&{keys:mainSpokesState.keys.slice(),page:mainSpokesState.page}
 });
 restoreProgrammeMap=snapshot=>{
  if(!snapshot)return;
  view.cancelAnimations();view.setCenter(snapshot.center);view.setResolution(snapshot.resolution);
  if(snapshot.detail){
   ensureZoomDetail();chooser.hidden=false;detailMap.updateSize();
   const d=snapshot.detail;detailRows=d.rows;detailKeys=d.keys;detailPage=d.page;
   if(d.spokes)renderDetailLabels(false);else{prev.hidden=next.hidden=true;clearDetailLabels()}
   detailView.cancelAnimations();detailView.setCenter(d.center);detailView.setResolution(d.resolution);
   detailAreaBounds=detailView.calculateExtent(detailMap.getSize()).join(',');title.textContent=d.title;heading.textContent=d.heading;
  }else if(snapshot.spokes)showMainSpokes(snapshot.spokes.keys,snapshot.spokes.page,false);
  refreshBasemap();
 };
 fitProgrammeMap=keys=>{
  const xy=keys.map(k=>pointFeatures.get(k)?.getGeometry().getCoordinates()).filter(Boolean);
  if(!xy.length)return;
  hoverRecord=null;clearTimeout(searchFocusTimer);view.cancelAnimations();realMap.updateSize();
  const size=realMap.getSize(),pad=Math.max(15,Math.min(50,Math.floor(Math.min(...(size||[100,100]))/6)));
  view.fit(nearestBounds(ol.extent.boundingExtent(xy),view),{size,padding:[pad,pad,pad,pad],maxZoom:10,duration:0});
 };
 function layoutMainSpokes(){layoutSpokes(realMap,mainSpokeOverlays,mainSpokeSource)}
 realMap.on('postrender',layoutMainSpokes);

 // Only named city markers get this cue, not basemap labels, boundaries,
 // comparison shapes, or temporary locators for compact regions.
 function cityDotName(feature){
  const key=feature.get('key');
  if(feature.get('kind')!=='point'||feature.get('comparison')||!key.startsWith('city:'))return '';
  const city=key.split(':').slice(2).join(':').split(',')[0].trim();
  return city;
 }
 function installCityDotCues(map,target,layer,isActive,activate){
  const tip=document.createElement('div');
  tip.className='map-hover-label';tip.hidden=true;tip.setAttribute('aria-hidden','true');
  const ring=document.createElement('button');
  ring.type='button';ring.className='map-city-keyboard';ring.tabIndex=-1;
  ring.setAttribute('aria-label','Explore city markers');
  ring.setAttribute('aria-description','Use arrow keys to move between visible cities. Press Enter to open events.');
  target.append(tip,ring);
  let hovered=null,focused=null,showTimer=0,frame=0,dismissed=false;
  const hasFocus=()=>root.ownerDocument.activeElement===ring;
  function info(feature,pointerPixel){
   if(!isActive()||!map.getTarget()||!feature||!allowedKeys.has(feature.get('key')))return null;
   const name=cityDotName(feature);
   if(!name||(feature.get('proposedOnly')&&eventTime.value!=='proposed'))return null;
   const coordinate=nearestPoint(feature.getGeometry().getCoordinates(),map.getView()),size=map.getSize();
   let pixel=map.getPixelFromCoordinate(coordinate);
   // If the map is showing two copies of a city, label the hovered copy.
   if(pixel&&pointerPixel){
    const shift=Math.round((pointerPixel[0]-pixel[0])*map.getView().getResolution()/worldSpan);
    if(shift){coordinate[0]+=shift*worldSpan;pixel=map.getPixelFromCoordinate(coordinate)}
   }
   if(!size||!pixel||pixel[0]<0||pixel[1]<0||pixel[0]>size[0]||pixel[1]>size[1])return null;
   return {feature,name,pixel,coordinate};
  }
  function show(point){
   if(!point)return;
   tip.textContent=point.name;tip.hidden=false;
   const w=tip.offsetWidth,h=tip.offsetHeight,[x,y]=point.pixel;
   tip.style.left=Math.max(4,Math.min(target.clientWidth-w-4,x-w/2))+'px';
   tip.style.top=(y>=h+13?y-h-9:y+9)+'px';
  }
  function pointerClear(){
   clearTimeout(showTimer);showTimer=0;hovered=null;
  }
  function dismiss(){
   pointerClear();tip.hidden=true;dismissed=true;ring.classList.toggle('city-ring-visible',hasFocus());
  }
  function readings(){
   return isActive()?[...pointFeatures.values()].map(f=>info(f)).filter(Boolean):[];
  }
  function setFocused(point,reveal){
   focused=point;
   ring.hidden=!point;
   if(!point){ring.tabIndex=-1;ring.classList.remove('city-ring-visible');tip.hidden=true;return;}
   ring.tabIndex=0;ring.setAttribute('aria-label',point.name);
   ring.style.left=point.pixel[0]+'px';ring.style.top=point.pixel[1]+'px';
   ring.classList.toggle('city-ring-visible',reveal);
   if(reveal)show(point);
  }
  function refresh(){
   frame=0;
   if(!isActive()||!map.getSize()){setFocused(null,false);return;}
   if(hovered&&!info(hovered.feature,hovered.pixel))dismiss();
   let point=info(focused?.feature);
   if(!point){
    const [w,h]=map.getSize();
    point=readings().sort((a,b)=>Math.hypot(a.pixel[0]-w/2,a.pixel[1]-h/2)-Math.hypot(b.pixel[0]-w/2,b.pixel[1]-h/2))[0];
   }
   setFocused(point,hasFocus());
   if(hasFocus()&&dismissed)tip.hidden=true;
  }
  function queue(){if(!frame)frame=requestAnimationFrame(refresh);}
  eventLayer.on('change',queue);
  // Main map is behind the detail view while the detail view is open.
  observe(MutationObserver,()=>{if(!isActive())dismiss();queue()},chooser,{attributes:true,attributeFilter:['hidden']});
  map.on(['change:size','moveend'],queue);
  map.on('movestart',()=>{dismiss();dismissed=false});
  ring.addEventListener('focus',()=>{pointerClear();dismissed=false;refresh()});
  ring.addEventListener('blur',()=>{dismiss();dismissed=false});
  ring.addEventListener('click',e=>{
   const point=info(focused?.feature);
   if(!point)return;
   dismiss();activate({pixel:point.pixel,coordinate:point.coordinate,originalEvent:e,keyboardCity:point.feature.get('key')});
  });
  ring.addEventListener('keydown',e=>{
   const direction={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
   if(!direction)return;
   e.preventDefault();e.stopPropagation();
   if(!focused){refresh();return;}
   const options=readings().filter(p=>p.feature!==focused.feature);
   let best=null,score=Infinity;
   for(const p of options){
    const x=p.pixel[0]-focused.pixel[0],y=p.pixel[1]-focused.pixel[1];
    const along=x*direction[0]+y*direction[1],cross=Math.abs(x*direction[1]-y*direction[0]);
    if(along>.1&&along+cross*2<score){best=p;score=along+cross*2;}
   }
   pointerClear();dismissed=false;setFocused(best||focused,true);
  });
  function leaveDot(){pointerClear();tip.hidden=true;}
  map.on('pointermove',e=>{
   if(!isActive()||e.dragging||e.originalEvent?.pointerType==='touch'){dismiss();return;}
   if(hasFocus()){ring.blur();dismissed=false;}
   const options=map.getFeaturesAtPixel(e.pixel,{layerFilter:l=>l===layer,hitTolerance:3})
    .map(f=>info(f,e.pixel)).filter(Boolean)
    .sort((a,b)=>Math.hypot(a.pixel[0]-e.pixel[0],a.pixel[1]-e.pixel[1])-Math.hypot(b.pixel[0]-e.pixel[0],b.pixel[1]-e.pixel[1]));
   const point=options[0];
   if(!point){if(hovered)leaveDot();return;}
   if(point.feature===hovered?.feature&&point.coordinate[0]===hovered.coordinate[0]&&(!tip.hidden||showTimer||dismissed))return;
   pointerClear();tip.hidden=true;hovered=point;dismissed=false;
   showTimer=setTimeout(()=>{showTimer=0;if(hovered===point)show(info(point.feature,point.pixel));},240);
  });
  target.addEventListener('pointerleave',()=>{if(!hasFocus())leaveDot()});
  // Escape dismisses the tooltip without opening/closing anything else.
  scopedListen(root,'keydown',e=>{
   if(e.key==='Escape'&&!tip.hidden&&(hasFocus()||hovered)){tip.hidden=true;clearTimeout(showTimer);dismissed=true;e.preventDefault();}
  },true);
  queue();
  return {dismiss};
 }
 function areaAt(hits){
  const eligible=hits.filter(f=>f.get('kind')!=='point'&&selectableKeys.has(f.get('key')));
  const regions=eligible.filter(f=>f.get('kind')==='region').sort((a,b)=>ol.extent.getArea(a.getGeometry().getExtent())-ol.extent.getArea(b.getGeometry().getExtent()));
  return regions[0]||eligible.find(f=>f.get('kind')==='country');
 }
 const mainDotCues=installCityDotCues(realMap,container,eventLayer,()=>chooser.hidden,activateMainPixel);
 realMap.on('singleclick',e=>{mainDotCues.dismiss();activateMainPixel(e)});
 function openHistoryMapCard(rows,key){
  if(!historyLens?.browsing()||rows.length!==1)return false;
  const row=rows[0];
  clearCompactReading();clearMapChooser();cancelSidebarMotion(main);
  if(programmeFocus)clearProgramme();
  topicCountryScope=null;active=null;selectedEvent=null;viewPlaceKeys=null;
  sidebarFocus={id:row.id,key};pick('sidebar-location-note')?.remove();
  historyOpenTarget=row.id;
  try{render();}finally{historyOpenTarget=null;}
  const title=list.querySelector('.sidebar-event-select[data-event-id="'+CSS.escape(row.id)+'"]');
  if(!title)return false;
  if(title.getAttribute('aria-expanded')!=='true')title.closest('.case')?.querySelector('.case-toggle')?.click();
  else centerClickedSidebarTitle(title);
  // In the stacked layout, the sidebar can be below the map's viewport.
  if(!matchMedia('(min-width: 900px)').matches)
   title.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  refreshBasemap();
  return true;
 }
 function activateMainPixel(e){
  cancelPointPulse();
  const hits=hitAt(e.pixel);
  const hitComparison=hits.filter(f=>f.get('comparison')).map(f=>({f,p:realMap.getPixelFromCoordinate(nearestPoint(f.getGeometry().getCoordinates(),view))})).map(({f,p})=>({f,d:Math.hypot(p[0]-e.pixel[0],p[1]-e.pixel[1])})).filter(x=>x.d<=6).sort((a,b)=>a.d-b.d)[0];
  if(hitComparison&&!e.keyboardCity){
   const key=hitComparison.f.get('key'),row=comparisonRows.find(a=>a.map_key===key&&visible(a));
   if(row){const center=view.getCenter().slice(),resolution=view.getResolution();choose(key,row.id);selectSidebarEvent(row,key,{animatePoint:false});view.cancelAnimations();view.setCenter(center);view.setResolution(resolution);crumb(e.originalEvent,'event');return;}
  }
  const points=[...hits.filter(f=>f.get('kind')==='point'),...goldMarkerHits(realMap,e.pixel)],keys=e.keyboardCity?[e.keyboardCity]:[...new Set(points.map(f=>f.get('key')))];
  if(keys.length){
   const rows=data.filter(a=>visible(a)&&keys.some(k=>matchesMarker(a,k)));
   if(openHistoryMapCard(rows,keys[0])){crumb(e.originalEvent,'event');return;}
   if(rows.length===1){crumb(e.originalEvent,'event');const center=view.getCenter().slice(),resolution=view.getResolution();choose(rows[0].map_key,rows[0].id);selectSidebarEvent(rows[0],keys[0],{animatePoint:false});view.cancelAnimations();view.setCenter(center);view.setResolution(resolution);return}
   if(keys.length===1){const center=view.getCenter().slice(),resolution=view.getResolution();choose(keys[0]);view.cancelAnimations();view.setCenter(center);view.setResolution(resolution);}
   else{clearMapChooser();sidebarFocus=null;selectedEvent=null;active='view:extent';main.spoke=null;detail.spoke=null;detailPanel.hidden=true;viewPlaceKeys=new Set(keys);render();heading.textContent='Events at this location';const note=pick('sidebar-location-note');if(note)note.textContent='Select an event at this location.'}
   if(keys.length>1)showEvents(keys,e.coordinate);else showMainSpokes(keys);if(rows.length>1)crumb(e.originalEvent,'cluster');return;
  }
  const area=areaAt(hits);
  if(area&&historyLens?.browsing()){const key=area.get('key');if(openHistoryMapCard(data.filter(row=>visible(row)&&eventSearchMatcher(norm(search.value).trim())(row)&&matchesArea(row,key)),key)){crumb(e.originalEvent,'place');return;}}
  if(!area&&currentSidebarCard()){dismissSidebarCard();return;}
  clearMapChooser();level.value='all';if(area){choose(area.get('key'));crumb(e.originalEvent,'place')}else{choose(null);const note=pick('sidebar-location-note');if(note)note.textContent='';}
 }
 realMap.on('pointermove',e=>{
  if(!chooser.hidden||e.originalEvent?.pointerType==='touch'){setHoveredRegion(null);return}
  if(e.dragging){setHoveredRegion(null);return}
  const hits=hitAt(e.pixel),feature=hits.find(f=>f.get('kind')==='point')||areaAt(hits);
  setHoveredRegion(feature||null);
  container.style.cursor=feature&&(feature.get('kind')==='point'?allowedKeys:selectableKeys).has(feature.get('key'))?'pointer':'';
 });
 container.addEventListener('pointerleave',()=>setHoveredRegion(null));
 container.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.defaultPrevented)clearMapChooser()});
 let twoTap=null;
 container.addEventListener('touchstart',e=>{if(e.touches.length===2)twoTap={time:performance.now(),points:[...e.touches].map(t=>[t.clientX,t.clientY]),moved:false};else twoTap=null},{passive:true});
 container.addEventListener('touchmove',e=>{if(twoTap&&e.touches.length===2)twoTap.moved ||= [...e.touches].some((t,i)=>Math.hypot(t.clientX-twoTap.points[i][0],t.clientY-twoTap.points[i][1])>10)},{passive:true});
 container.addEventListener('touchend',e=>{if(twoTap&&e.touches.length===0){if(!twoTap.moved&&performance.now()-twoTap.time<280)view.animate({zoom:view.getZoom()-1,duration:reduced()?0:180});twoTap=null}},{passive:true});
 let viewportCardAnchor=null;
 deferSidebarCenter=title=>viewportCardAnchor?.title===title;
 function finishSidebarLocation(anchor){
  if(!anchor||sidebarFocus?.id!==anchor.title.dataset.eventId||active!=='view:extent')return;
  const title=[...list.querySelectorAll('.sidebar-event-select')].find(b=>b.dataset.eventId===anchor.title.dataset.eventId&&b.dataset.siteId===anchor.title.dataset.siteId);
  if(!title)return;
  const panel=root.querySelector('.case-panel');
  // Rebuilding the list can change every preceding row. Keep the chosen
  // heading at its prior on-screen position before doing one smooth scroll.
  const offset=title.getBoundingClientRect().top-panel.getBoundingClientRect().top;
  if(Math.abs(offset-anchor.top)>1)panel.scrollTo({top:panel.scrollTop+offset-anchor.top,behavior:'instant'});
  centerClickedSidebarTitle(title);
 }
 realMap.on('movestart',()=>setHoveredRegion(null));
 realMap.on('moveend',()=>{
  if(consumeCountryCameraMove(realMap)||settledSpokeRoomPan(realMap))return;
  if(meetingPanTarget){const target=meetingPanTarget;meetingPanTarget=null;if(view.getCenter().every((v,i)=>Math.abs(v-target[i])<.001))return;}
  if(active!=='view:extent'||!chooser.hidden)return;
  viewPlaceKeys=mainViewKeys();
  const anchor=viewportCardAnchor;
  viewportCardAnchor=null;
  render();
  // The camera changes which cards are above the one just opened.
  // Restore the clicked card by identity after rebuilding the viewport list.
  finishSidebarLocation(anchor);
 });
 showActiveViewResults=()=>{
  clearCompactReading();
  if(detailMap&&!chooser.hidden){limit=75;showDetailAreaResults();root.querySelector('.case-panel').scrollTop=0;return;}
  clearMapChooser();view.cancelAnimations();
  active='view:extent';selectedEvent=null;sidebarFocus=null;limit=75;
  viewPlaceKeys=mainViewKeys();
  render();heading.textContent='Events shown in this view';
  const note=pick('sidebar-location-note');if(note)note.textContent='';
  root.querySelector('.case-panel').scrollTop=0;
 };
 {
  // Two pills replace the "Show events in this view" buttons: every event the filters match,
  // and those in the current view. Each lists its events, and shows pressed while it does.
  root.classList.add('dwp-count-pills');
  const pills=document.createElement('div');pills.className='count-pills';
  pills.setAttribute('role','group');pills.setAttribute('aria-label','Matching map listings');
  const pill=label=>{const button=document.createElement('button'),number=document.createElement('span');button.type='button';button.className='count-pill';number.className='count-pill-number';button.append(label+' ',number);return [button,number]};
  const [allPill,allNumber]=pill('Total'),[viewPill,viewNumber]=pill('In view');
  const scopeCount=document.createElement('p');scopeCount.className='dwp-scope-count';
  scopeCount.hidden=true;scopeCount.setAttribute('aria-live','polite');
  pills.append(allPill,viewPill);heading.after(scopeCount,pills);
  allPill.onclick=()=>{
   clearCompactReading();
   clearMapChooser();cancelSidebarMotion(main);view.cancelAnimations();
   active=null;selectedEvent=null;sidebarFocus=null;viewPlaceKeys=null;limit=75;
   main.spoke=null;main.spokeKeys=null;detailPanel.hidden=true;pick('sidebar-location-note')?.remove();
   render();draw();refreshBasemap();root.querySelector('.case-panel').scrollTop=0;
  };
  viewPill.onclick=()=>showActiveViewResults();
  const updateCountPills=()=>{
   const matchesQuery=eventSearchMatcher(norm(search.value).trim());
   const rows=data.filter(a=>visible(a)&&matchesQuery(a));
   const saved=viewPlaceKeys;viewPlaceKeys=detailMap&&!chooser.hidden?keysForView(detailView.calculateExtent(detailMap.getSize())):mainViewKeys();
   const inView=viewPlaceKeys===null?rows.length:rows.filter(a=>matchesArea(a,'view:extent')).length;
   viewPlaceKeys=saved;
   allNumber.textContent=rows.length;viewNumber.textContent=inView;
   allPill.setAttribute('aria-pressed',String(!active&&!selectedEvent&&!programmeFocus));
   viewPill.setAttribute('aria-pressed',String(active==='view:extent'&&!selectedEvent&&!programmeFocus));
  };
  const renderBeforePills=render;render=function(){
   renderBeforePills();
   const scope=activeSidebarScope(),n=ordinaryListed;
   const area=!selectedEvent&&!programmeFocus?active:null;
   const country=area?.startsWith('country:')?countryName(area.slice(8)):'';
   const grouping=area==='uk:GBR'||area===EU_SCOPE;
   const place=n>1&&/^(city|region|county|nation):/.test(area||'')?placeName(area):'';
   const noun=n===1?'listing':'listings';
   const text=country?n+' '+noun+' in '+country:
    scope&&(grouping||n>1)?n+' '+scope+' '+noun:place?n+' '+noun+' in '+place:'';
   if(scopeCount.textContent!==text)scopeCount.textContent=text;
   scopeCount.hidden=!text;
   updateCountPills();
  };
  realMap.on('moveend',updateCountPills);updateCountPills();
 }
 let settleCompactReading=()=>{},dismissCompactReading=()=>{},keepCompactReading=()=>{};
 {
  let readingKey=null;
  // The card the arrow opened, and where the map went for the last title clicked. The title of
  // a card opened by its arrow shows the event on the map first, and only then closes the card.
  let arrowOpenedKey=null,lastLocated=null;
  const cameraDestination=()=>{
   const now=view.getState(),moving=view.getAnimating();
   return {center:(moving&&now.nextCenter?.every(Number.isFinite)?now.nextCenter:now.center).slice(),
    resolution:moving&&Number.isFinite(now.nextResolution)?now.nextResolution:now.resolution};
  };
  const stillLocated=key=>{
   if(lastLocated?.key!==key)return false;
   const {center,resolution}=cameraDestination();
   return resolution<=lastLocated.resolution*1.005&&
    Math.hypot(center[0]-lastLocated.center[0],center[1]-lastLocated.center[1])<=Math.max(resolution,lastLocated.resolution)*3;
  };
  const titleLocates=key=>arrowOpenedKey===key&&!stillLocated(key);
  // An explicit close must survive a rerender even when the list has only one case.
  let closedKey=null;
  const cardsNow=()=>[...list.querySelectorAll(':scope > section.case')].filter(card=>card.querySelector(':scope > h3 .sidebar-event-select'));
  const titleFor=card=>card.querySelector(':scope > h3 .sidebar-event-select');
  const keyFor=title=>title.dataset.eventId+'|'+(title.dataset.siteId||'');
  const setters=new WeakMap();
  const openCard=()=>cardsNow().find(c=>!c.classList.contains('case-collapsed'));
  const setReading=(card,open)=>{
   const key=keyFor(titleFor(card));
   if(open){readingKey=key;closedKey=null;}
   else{if(readingKey===key)readingKey=null;if(arrowOpenedKey===key)arrowOpenedKey=null;closedKey=key;}
   setters.get(card)?.(open);
  };
  clearCompactReading=()=>{readingKey=null;closedKey=null;arrowOpenedKey=null;lastLocated=null;};
  dismissCompactReading=()=>{
   const card=openCard();
   if(card)setReading(card,false);
  };
  // Keeps the open card open through a rerender, even one opened only because it was selected.
  keepCompactReading=()=>{
   const card=openCard();
   if(card)setReading(card,true);
  };
  const updateWithoutShift=(anchor,apply)=>{
   const pane=list.closest('.case-panel'),before=anchor?.getBoundingClientRect().top;
   apply();
   if(anchor?.isConnected&&Number.isFinite(before)){
    const difference=anchor.getBoundingClientRect().top-before;
    if(Math.abs(difference)>.5)pane.scrollTo({top:pane.scrollTop+difference,behavior:'instant'});
   }
  };
  settleCompactReading=()=>{
   const card=openCard();
   const pane=list.closest('.case-panel'),b=pane.getBoundingClientRect();
   const top=Math.max(b.top,0),bottom=Math.min(b.bottom,innerHeight);
   if(!card||bottom<=top||card.contains(document.activeElement)&&document.activeElement?.matches(':focus-visible'))return;
   const box=card.getBoundingClientRect();
   if(box.bottom>top&&box.top<bottom)return;
   const anchor=cardsNow().find(c=>{const x=c.getBoundingClientRect();return x.bottom>top&&x.top<bottom;});
   updateWithoutShift(anchor,()=>setReading(card,false));
   syncResetHint();
  };
  const collapseCards=()=>{
   const cards=cardsNow();
   const current=cards.find(card=>keyFor(titleFor(card))===readingKey);
   const automatic=(!current&&(selectedEvent||cards.length===1))
    ? cards.find(card=>(cards.length===1||titleFor(card).dataset.eventId===selectedEvent)&&keyFor(titleFor(card))!==closedKey):null;
   const chosen=current||automatic;
   for(const card of cards){
    const h=card.querySelector(':scope > h3'),title=titleFor(card);
    if(setters.has(card)){setters.get(card)(card===chosen);continue;}
    const toggle=document.createElement('button');toggle.type='button';toggle.className='case-toggle';
    const set=open=>{
     card.classList.toggle('case-collapsed',!open);
     toggle.setAttribute('aria-expanded',String(open));
     title.setAttribute('aria-expanded',String(open));
     title.title=open?titleLocates(keyFor(title))?'Show this case on the map':'Close this case':'Open this case and show it on the map';
     toggle.setAttribute('aria-label',(open?'Hide details: ':'Show details: ')+title.textContent);
    };
    setters.set(card,set);
    // Eases the card's height from what it was, so the cards below slide rather than jump. A
    // closing card keeps its contents until it has shrunk.
    const ease=from=>{
     card.getAnimations().forEach(a=>a.cancel());
     const to=card.getBoundingClientRect().height,open=!card.classList.contains('case-collapsed');
     if(Math.abs(to-from)<1||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
     if(!open)card.classList.remove('case-collapsed');
     card.style.overflow='hidden';
     const motion=card.animate([{height:from+'px'},{height:to+'px'}],{duration:220,easing:'cubic-bezier(.2,.7,.3,1)'});
     motion.onfinish=motion.oncancel=()=>{card.style.overflow='';if(toggle.getAttribute('aria-expanded')==='false')card.classList.add('case-collapsed')};
    };
    const toggleReading=(centerOnOpen)=>{
     sidebarFollowEnabled=false;clearScrollTravel();sidebarIntentUntil=-Infinity;
     const open=card.classList.contains('case-collapsed'),prior=openCard(),from=card.getBoundingClientRect().height;
     if(open){
      updateWithoutShift(title,()=>{if(prior&&prior!==card)setReading(prior,false);arrowOpenedKey=centerOnOpen?keyFor(title):null;setReading(card,true);});
      disclosureScrollUntil=performance.now()+650;
      if(centerOnOpen)centerClickedSidebarTitle(title);
     }else{
      disclosureScrollUntil=0;updateWithoutShift(title,()=>setReading(card,false));
     }
     ease(from);
     syncResetHint();
     return open;
    };
    toggle.addEventListener('click',e=>{
     e.stopPropagation();
     const id=title.dataset.eventId;
     if(card.classList.contains('case-collapsed')&&!selectedEvent&&sidebarFocus&&sidebarFocus.id!==id){
      sidebarFocus=null;clearSidebarFilterFollow();stopSelectionPulse();
      list.querySelectorAll('.sidebar-selected').forEach(c=>c.classList.remove('sidebar-selected'));
      list.querySelectorAll('.sidebar-event-select[aria-pressed="true"]').forEach(b=>b.setAttribute('aria-pressed','false'));
      pick('sidebar-location-note')?.remove();refreshBasemap();
     }
     toggleReading(true);
    });
    const locate=title.onclick;
    title.onclick=e=>{
     viewportCardAnchor=null;
     if(!card.classList.contains('case-collapsed')&&titleLocates(keyFor(title))){
      clearSidebarFilterFollow();arrowOpenedKey=null;setReading(card,true);
     }else if(!toggleReading(false))return;
     const anchor=active==='view:extent'?{title,top:title.getBoundingClientRect().top-list.closest('.case-panel').getBoundingClientRect().top}:null;
     viewportCardAnchor=anchor;
     disclosureScrollUntil=performance.now()+650;
     locate?.call(title,e);
     lastLocated={key:keyFor(title),...cameraDestination()};
     if(anchor)setTimeout(()=>{
      if(viewportCardAnchor!==anchor)return;
      viewportCardAnchor=null;finishSidebarLocation(anchor);
     },view.getAnimating()?650:64);
    };
    h.prepend(toggle);set(card===chosen);
   }
  };
  const renderBeforeCollapse=render;render=function(){renderBeforeCollapse();collapseCards()};
  collapseCards();
 }
 {
  // The note under the map that only repeats the selected event's name ("Selected: …") is for
  // screen readers; notes that add something, such as a place with no pin, still show.
  const shell=root.querySelector('.map-shell');
  const quietNote=()=>{const note=pick('sidebar-location-note');if(note)note.classList.toggle('map-visually-hidden',/^Selected: /.test(note.textContent))};
  if(shell){observe(MutationObserver,quietNote,shell,{childList:true,characterData:true,subtree:true});quietNote();}
 }
 {
  // One heading for the list, whatever it's showing; the place or event chosen shows in the list itself.
  // Watched rather than set in render, as some views name the list themselves.
  const keepHeading=()=>{const label=historyLens?.listTitle()||'Events';if(heading.textContent!==label)heading.textContent=label};
  observe(MutationObserver,keepHeading,heading,{childList:true,characterData:true,subtree:true});keepHeading();
 }
 {
  // A removable chip for each filter set away from its default: under the count pills, or the toolbar.
  const chips=document.createElement('div');chips.className='filter-chips';chips.setAttribute('aria-label','Filters on');
  const pills=root.querySelector('.count-pills');
  if(pills)pills.after(chips);else root.querySelector('.toolbar').after(chips);
  const reset=(control,value,type='change')=>{control.value=value;control.dispatchEvent(new Event(type,{bubbles:true}))};
  const optionText=select=>select.options[select.selectedIndex]?.textContent||'';
  const updateChips=()=>{
   const on=[];
   if(editorialFilter)on.push([highlightNames[editorialFilter],()=>setEditorialFilter('')]);
   if(eventTime.value!=='all')on.push([optionText(eventTime),()=>reset(eventTime,'all')]);
   if(level.value!=='all')on.push([optionText(level),()=>reset(level,'all')]);
   if(topic.value)on.push([optionText(topic),()=>reset(topic,'')]);
   if(search.value.trim())on.push(['“'+search.value.trim()+'”',()=>reset(search,'','input')]);
   if(powerEnabled||powerFilter||resultFilter)on.push(['Impact',()=>pick('power-clear').click()]);
   if(relatedVisible()||comparisonKinds.size)on.push(['Other',()=>comparisonSwitch.click()]);
   chips.replaceChildren(...on.map(([label,remove])=>{const chip=document.createElement('button');chip.type='button';chip.className='filter-chip';chip.setAttribute('aria-label','Remove filter: '+label);const x=document.createElement('span');x.setAttribute('aria-hidden','true');x.textContent='×';chip.append(label+' ',x);chip.onclick=e=>{
    const keyboard=e.detail===0&&document.activeElement===chip;
    const index=Array.from(chips.children).indexOf(chip);
    remove();
    if(keyboard){
     const next=chips.children[Math.min(index,chips.children.length-1)];
     if(next)next.focus({preventScroll:true});
     else{heading.tabIndex=-1;heading.focus({preventScroll:true})}
    }
   };return chip}));
   chips.hidden=!on.length;
  };
  const renderBeforeChips=render;render=function(){renderBeforeChips();updateChips()};
  updateChips();
 }
 showAllCountry=code=>{
  clearProgramme();clearMapChooser();clearWorldSearch();view.cancelAnimations();
  const key='country:'+code;
  choose(key);view.cancelAnimations();
  root.querySelector('.case-panel').scrollTop=0;
  // Use the shared geographic fit to avoid a world-scale view for date-line islands.
  // For France the geographic fit uses Europe, while the list covers the country.
  const home=context.sidebarContext?.[key]?.bounds;
  const feature=sidebarCountryShapes.get(code),g=feature?.getGeometry();
  const homeBounds=home?[...forward(ll(home[0],home[1]+home[3])),...forward(ll(home[0]+home[2],home[1]))]:null;
  const bounds=g?countryLabelExtent({code,feature,polygons:g.getType()==='MultiPolygon'?g.getPolygons():[g]}):homeBounds;
  if(bounds&&bounds.every(Number.isFinite)){realMap.updateSize();view.fit(nearestBounds(bounds,view),{size:realMap.getSize(),padding:compactMap?[28,24,28,24]:[45,45,45,45],duration:reduced()?0:350});pulseReal();}
 };

 const searchChoices=document.createElement('div');searchChoices.id='country-search-choices';searchChoices.hidden=true;searchChoices.setAttribute('role','status');
 root.querySelector('.toolbar').after(searchChoices);
 clearWorldSearch=()=>{clearTimeout(searchFocusTimer);searchChoices.hidden=true;searchChoices.replaceChildren();hoverRecord=null;cancelPointPulse();};
 const countryAliases=released("countryAliases");
 const searchCountries=[...new Map(data.filter(discoverable).flatMap(a=>countryCodesFor(a).map(c=>[c,{code:c,name:countryName(c)}]))).values()];
 function selectSearchCountry(country){
  searchChoices.hidden=true;searchChoices.replaceChildren();
  const key='country:'+country.code,savedLevel=level.value;
  choose(key);search.value=country.name;level.value=savedLevel;render();
  const home=context.sidebarContext?.[key]?.bounds;
  const feature=eventFeatures.find(f=>f.get('key')===key);
  const bounds=home?[...forward(ll(home[0],home[1]+home[3])),...forward(ll(home[0]+home[2],home[1]))]:feature?.getGeometry().getExtent();
  if(bounds){view.cancelAnimations();view.fit(nearestBounds(bounds,view),{size:realMap.getSize(),padding:[65,65,65,65],maxZoom:7,duration:reduced()?0:450});pulseReal()}

 }
 function submitCountrySearch(e){
  const query=norm(search.value).trim();if(!query)return;
  crumb(e,'search');
  searchChoices.replaceChildren();searchChoices.hidden=true;
  const exact=searchCountries.filter(c=>norm(c.name)===query||norm(c.code)===query||c.code===countryAliases[query]);
  const matches=exact.length?exact:searchCountries.filter(c=>norm(c.name).includes(query));
  if(matches.length===1){selectSearchCountry(matches[0]);return;}
  searchChoices.hidden=false;
  if(!matches.length&&(focusSearchResults()||list.querySelector('.sidebar-event-select'))){searchChoices.hidden=true;return;}
  const text=document.createElement('span');text.textContent=matches.length?'Choose a country: ':'No matching country. Event search results remain below.';searchChoices.append(text);
  for(const country of matches){const button=document.createElement('button');button.type='button';button.textContent=country.name;button.onclick=()=>selectSearchCountry(country);searchChoices.append(button)}
 }

 // Search changes the camera once; sidebar scrolling changes emphasis only.
 function searchFeaturesForRecord(row,query){
  const site=searchLocalSite(row,query),sitePoint=site&&pointFeatures.get(site.key);
  if(sitePoint)return [sitePoint];
  if(row===electionDayParent){
   const points=programmePointsFor(row).map(key=>pointFeatures.get(key)).filter(Boolean);
   if(points.length>1)return points;
  }
  const point=markerForRecord(row);
  return point?[point]:eventFeatures.filter(f=>f.get('key')===row.map_key);
 }
 function focusSearchResults(){
  const query=norm(search.value).trim();if(query.length<2)return false;
  const buttons=[...list.querySelectorAll('.sidebar-event-select')];
  const rows=buttons.map(b=>data.find(a=>a.id===b.dataset.eventId)).filter(Boolean);
  if(!rows.length)return false;
  const matchesQuery=eventSearchMatcher(query),allRows=data.filter(a=>visible(a)&&matchesArea(a,active)&&matchesQuery(a));
  const features=(allRows.length?allRows:rows).flatMap(a=>searchFeaturesForRecord(a,query));
  if(!features.length)return false;
  const box=ol.extent.createEmpty();features.forEach(f=>ol.extent.extend(box,f.getGeometry().getExtent()));
  if(!box.every(Number.isFinite))return false;
  const cx=(box[0]+box[2])/2,cy=(box[1]+box[3])/2;
  // A single city retains roughly 750 km of surrounding geography.
  const w=Math.max(750000,box[2]-box[0]),h=Math.max(550000,box[3]-box[1]);
  clearMapChooser();hoverRecord=null;sidebarFocus=null;selectedEvent=null;refreshBasemap();
  view.cancelAnimations();view.fit(nearestBounds([cx-w/2,cy-h/2,cx+w/2,cy+h/2],view),{size:realMap.getSize(),padding:[55,55,55,55],maxZoom:7,duration:reduced()?0:450});pulseReal();return true;
 }
 let searchFocusTimer=null;
 search.addEventListener('input',()=>{
  clearTimeout(searchFocusTimer);hoverRecord=null;
  searchFocusTimer=setTimeout(()=>{
   const q=norm(search.value).trim();if(q.length<3)return;
   const country=searchCountries.find(c=>norm(c.name)===q||norm(c.code)===q||c.code===countryAliases[q]);
   if(country)selectSearchCountry(country);else focusSearchResults();
  },450);
 });
 const panel=root.querySelector('.case-panel');let scrollFrame=0,resetScrollFrame=0,sidebarIntentUntil=-Infinity,sidebarFollowEnabled=false;
 let scrollTravel=null,seenScrollTop=panel.scrollTop,scrollCamera=false,pointerAt=null,wheelAt=-Infinity,disclosureScrollUntil=0,scrollbarPointer=false,lastOtherScroll=-Infinity,thumbPressed=false;
 // A pane scroll event supplies the travel; input alone does not move the map.
 function addSidebarTravel(){
  const position=panel.scrollTop,delta=position-seenScrollTop,now=performance.now();
  seenScrollTop=position;
  if(!delta||!sidebarFollowEnabled||now>=sidebarIntentUntil)return;
  const direction=Math.sign(delta);
  if(!scrollTravel||now-scrollTravel.last>700||scrollTravel.direction!==direction){
   const used=scrollTravel?.used&&now-scrollTravel.last<=700;
   scrollTravel={first:now,last:now,px:0,direction,frames:0,used};
  }
  scrollTravel.last=now;scrollTravel.px+=Math.abs(delta);scrollTravel.frames++;
 }
 function clearScrollTravel(){scrollTravel=null;seenScrollTop=panel.scrollTop;}
 function caseCueIsVisible(row,extent){
  if(worldwideRecord(row))return true;
  const remit=regionBoundaryFeatures.get(recordRegionBoundary(row));
  const features=remit?[remit]:searchFeaturesForRecord(row,norm(search.value).trim());
  if(!features.length)return null; // Do not move the map for an unmapped card.
  return features.some(f=>ol.extent.intersects(nearestBounds(f.getGeometry().getExtent(),view),extent));
 }
 function sidebarScopeExtent(){
  if(programmeFocus||active==='view:extent')return null;
  const key=topicCountryScope||active;
  if(!key)return worldFitExtent;
  const feature=eventFeatures.find(f=>f.get('key')===key&&f.get('kind')!=='point');
  const g=feature?.getGeometry();
  const home=context.sidebarContext?.[key==='uk:GBR'?'country:GBR':key]?.bounds;
  if(key.startsWith('country:')&&g){
   return countryLabelExtent({code:key.slice(8),feature,polygons:g.getType()==='MultiPolygon'?g.getPolygons():[g]});
  }
  return g?.getExtent()||(home?[...forward(ll(home[0],home[1]+home[3])),...forward(ll(home[0]+home[2],home[1]))]:null);
 }
 // Scoping the sidebar to a country/area is explicit. In an unscoped list,
 // preserve a recognizable frame containing both the current view and next cue.
 const sidebarRegionalFrames=[
  [-130,21,-60,54],[-172,13,-48,76],[-119,5,-56,33],
  [-83,-57,-31,15],[-30,34,45,72],[-22,18,59,41],[-24,-38,57,38],
  [23,10,69,47],[52,4,100,38],[77,-12,145,30],[89,17,154,57],
  [104,-52,184,1],[24,38,155,76],
 ].map(([w,s,e,n])=>[...forward([w,s]),...forward([e,n])]);
 function sidebarRegionalExtent(row,size){
  const from=view.getCenter(),fromRes=view.getResolution(),targetList=regionBoundaryFeatures.get(recordRegionBoundary(row));
  const features=targetList?[targetList]:searchFeaturesForRecord(row,norm(search.value).trim());
  if(!features.length)return worldFitExtent;
  const target=features.map(f=>nearestBounds(f.getGeometry().getExtent(),view)).sort((a,b)=>
   Math.hypot(...ol.extent.getCenter(a).map((x,i)=>x-from[i]))-Math.hypot(...ol.extent.getCenter(b).map((x,i)=>x-from[i])))[0];
  const destination=ol.extent.getCenter(target),fromMargin=fromRes*32;
  const centerBounds=[from[0]-fromMargin,from[1]-fromMargin,from[0]+fromMargin,from[1]+fromMargin];
  const pickRes=box=>view.getResolutionForExtent(box,size.map(n=>n-70));
  const sameCountry=countryCodesFor(row).map(code=>{
   const f=sidebarCountryShapes.get(code),g=f?.getGeometry();
   if(!g||!g.intersectsCoordinate([from[0]-worldOffset(from[0],0),from[1]]))return null;
   const polygons=g.getType()==='MultiPolygon'?g.getPolygons():[g];
   // Use only neighboring parts that contain one of the two locales; e.g.,
   // a move from Paris should not pull in overseas territories.
   const relevant=polygons.map(p=>nearestBounds(p.getExtent(),view)).filter(b=>ol.extent.containsCoordinate(b,from)||ol.extent.containsCoordinate(b,destination));
   return relevant.length?relevant.reduce((a,b)=>ol.extent.extend(a,b),centerBounds.slice()):null;
  }).filter(Boolean);
  const candidates=[...sameCountry,...sidebarRegionalFrames.map(b=>nearestBounds(b,view))].filter(b=>
   ol.extent.containsCoordinate(b,from)&&ol.extent.containsCoordinate(b,destination)&&
   pickRes(b)>fromRes*1.10&&pickRes(b)<worldFloor*.80).sort((a,b)=>pickRes(a)-pickRes(b));
  if(candidates.length)return candidates[0];
  const joined=ol.extent.extend(centerBounds.slice(),target);
  // Adjacent places can straddle two frame definitions. Use a local fit if
  // they're close; avoid a thin off-center map when crossing oceans.
  if(Math.hypot(destination[0]-from[0],destination[1]-from[1])<3000000)return joined;
  return worldFitExtent;
 }
 function maybeReframeForSidebar(row){
  const g=scrollTravel,now=performance.now();
  if(!row||!g||g.used||now-g.last>100||scrollCamera||view.getAnimating()||view.getInteracting()||!chooser.hidden)return;
  const size=realMap.getSize();
  if(!size||size.some(n=>n<80)||g.px<72)return;
  const scopedBounds=sidebarScopeExtent();
  let bounds=scopedBounds;
  const visible=caseCueIsVisible(row,view.calculateExtent(size));
  // France's European footprint provides a useful intermediate frame when
  // resuming sidebar travel from a nearby view. Do not include overseas pins,
  // change an explicitly scoped list, or zoom in from the globe.
  let metroReframe=false;
  if(bounds===worldFitExtent&&visible!==null&&!atWorldScale()&&countryCodesFor(row).length===1&&countryCodesFor(row)[0]==='FRA'){
   const feature=sidebarCountryShapes.get('FRA'),geometry=feature?.getGeometry();
   const nearby=[...forward([-14,36]),...forward([25,58])];
   if(geometry&&ol.extent.containsCoordinate(nearestBounds(nearby,view),view.getCenter())){
    const metro=countryLabelExtent({code:'FRA',feature,polygons:geometry.getType()==='MultiPolygon'?geometry.getPolygons():[geometry]});
    const target=nearestBounds(metro,view),metroResolution=view.getResolutionForExtent(target,size.map(n=>n-70));
    if(caseCueIsVisible(row,target)===true&&(!visible||view.getResolution()>metroResolution*1.35)){
     bounds=metro;metroReframe=true;
    }
   }
  }
  if(!metroReframe&&visible!==false)return;
  if(bounds===worldFitExtent)bounds=sidebarRegionalExtent(row,size);
  if(!bounds||!bounds.every(Number.isFinite))return;
  const target=nearestBounds(bounds,view),worldwide=bounds===worldFitExtent,pad=worldwide?12:35;
  if(!worldwide&&caseCueIsVisible(row,target)!==true)return;
  const resolution=view.getResolutionForExtent(target,size.map(n=>n-pad*2));
  const currentRes=view.getResolution();
  if(!worldwide&&resolution>=worldFloor*.9)return;
  const sameScale=metroReframe?Math.abs(resolution/currentRes-1)<.08:resolution<=currentRes*1.08;
  let panCenter=null;
  if(sameScale){
   // A scoped view may already be wide enough but framed off-center. Wheel
   // travel can bring the cue into view without zooming or changing the list.
   if(visible!==false||worldwide||now-wheelAt>700||bounds!==scopedBounds)return;
   panCenter=view.getConstrainedCenter(ol.extent.getCenter(target),currentRes);
   if(caseCueIsVisible(row,view.calculateExtentInternal(size).map((value,i)=>value+panCenter[i%2]-view.getCenter()[i%2]))!==true)return;
  }
  g.used=true;scrollCamera=true;
  const duration=reduced()?0:850,easing=t=>t*t*(3-2*t),finished=done=>{
   scrollCamera=false;
   if(done&&hoverRecord&&!clickedId()&&caseCueIsVisible(hoverRecord,view.calculateExtent(realMap.getSize()))===true){
    pulseReal(hoverRecord.id,{scrollCue:true});
   }
  };
  if(panCenter)view.animate({center:panCenter,duration,easing},finished);
  else view.fit(target,{size,padding:[pad,pad,pad,pad],duration,easing,callback:finished});
 }
 clearSidebarFilterFollow=()=>{
  cancelAnimationFrame(scrollFrame);scrollFrame=0;
  cancelAnimationFrame(resetScrollFrame);resetScrollFrame=0;
  sidebarFollowEnabled=false;sidebarIntentUntil=-Infinity;hoverRecord=null;clearScrollTravel();
  list.querySelectorAll('.scroll-map-focus').forEach(card=>card.classList.remove('scroll-map-focus'));
  cancelPointPulse();redrawScrollFocus();
 };
 // A story opening or closing scrolls the list itself; the highlight waits for the reader.
 holdStorySidebarFocus=()=>{sidebarFollowEnabled=false;};
 function redrawScrollFocus(){syncSpokeFocus(mainSpokeOverlays);syncSpokeFocus(detailOverlays);selectedLayer.changed();detailSelection.changed()}
 function setHoverCard(card,row){
  if(row?.id===hoverRecord?.id&&(!card||card.classList.contains('scroll-map-focus')))return;
  hoverRecord=row||null;
  list.querySelectorAll('.scroll-map-focus').forEach(c=>c.classList.remove('scroll-map-focus'));
  if(row)card.classList.add('scroll-map-focus');
  // The clicked card keeps the pulse; a card hovered beside it is only outlined.
  if(!clickedId()){if(row)pulseReal(row.id,{scrollCue:true});else cancelPointPulse();}
  redrawScrollFocus();
 }
 function leaveCards(){if(clickedId())setHoverCard(null,null);}
 // Lights the card at a point in the list. The gap between two cards keeps the last one lit.
 function hoverAt(target){
  if(target===list)return;
  const card=target?.closest?.('.case');
  const button=card&&list.contains(card)&&card.querySelector(':scope > h3 .sidebar-event-select');
  const row=button&&data.find(a=>a.id===button.dataset.eventId);
  if(row)setHoverCard(card,row);else leaveCards();
 }
 panel.addEventListener('pointermove',e=>{
  if(e.pointerType!=='mouse'||e.buttons)return;
  // Browsers also send a move when the list scrolls under a still pointer.
  if(pointerAt&&pointerAt.x===e.clientX&&pointerAt.y===e.clientY)return;
  pointerAt={x:e.clientX,y:e.clientY};
  if(programmeFocus?.awaitingSidebarIntent)return;
  const before=hoverRecord;
  hoverAt(e.target);
  if(hoverRecord!==before)clearScrollTravel();
 },{passive:true});
 panel.addEventListener('pointerleave',()=>{pointerAt=null;leaveCards();},{passive:true});
 // While the reader scrolls, the highlight stays with the pointer. Without one (touch) nothing
 // is lit until a card is tapped.
 function followSidebar(){
  scrollFrame=0;
  if(!sidebarFollowEnabled||thumbPressed||!pointerAt||programmeFocus?.awaitingSidebarIntent)return;
  hoverAt(document.elementFromPoint(pointerAt.x,pointerAt.y));
  // A clicked card keeps the map where it is.
  if(!clickedId())maybeReframeForSidebar(hoverRecord);
 }
 // A closed card, and an open one's heading, work as its title does. The arrow and any other
 // control keep their own click, and the date and status line has none.
 function isCardHeading(card,e){
  const title=card?.querySelector(':scope > h3 .sidebar-event-select');
  if(!title||e.target.closest('a,button,summary,input,select,textarea,label,[contenteditable],[role="button"],[role="link"],.compact-status-line,.event-dates,.featured-case'))return false;
  return card.classList.contains('case-collapsed')||e.clientY<=title.closest('h3').getBoundingClientRect().bottom;
 }
 list.addEventListener('click',e=>{
  if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.altKey||e.shiftKey)return;
  const card=e.target.closest('.case');
  if(!isCardHeading(card,e))return;
  const selection=window.getSelection();
  if(selection&&!selection.isCollapsed&&selection.containsNode(card,true))return;
  const title=card.querySelector(':scope > h3 .sidebar-event-select');
  title.onclick.call(title,e);
 });
 function inSidebarScrollbar(x,y){
  const b=panel.getBoundingClientRect(),strip=Math.max(14,panel.offsetWidth-panel.clientWidth);
  return panel.scrollHeight>panel.clientHeight+2&&x>=b.right-strip&&x<=b.right+1&&y>=b.top+panel.clientTop&&y<=b.bottom;
 }
 function beginPassiveScrollbarScroll(){
  // A native thumb/track gesture scrolls the pane without choosing a card.
  sidebarFollowEnabled=false;sidebarIntentUntil=-Infinity;
  clearScrollTravel();
  cancelAnimationFrame(scrollFrame);scrollFrame=0;
  clearTimeout(readingScrollTimer);readingScrollTimer=0;
  if(scrollCamera){view.cancelAnimations();scrollCamera=false;}
 }
 // Some native scrollbars swallow pointerdown. The last pointer position
 // still distinguishes their scroll events from a wheel gesture.
 scopedListen(window,'pointermove',e=>{
  if(e.pointerType==='mouse'){
   const on=inSidebarScrollbar(e.clientX,e.clientY);
   if(!e.buttons)thumbPressed=false;
   else if(on&&!thumbPressed){thumbPressed=true;beginPassiveScrollbarScroll();}
   scrollbarPointer=on||thumbPressed;
  }
 },{capture:true,passive:true});
 panel.addEventListener('pointerleave',e=>{
  if(e.pointerType==='mouse')scrollbarPointer=inSidebarScrollbar(e.clientX,e.clientY);
 },{passive:true});

 scopedListen(window,'pointerdown',e=>{
  if(!e.isTrusted||e.pointerType!=='mouse'||!inSidebarScrollbar(e.clientX,e.clientY))return;
  thumbPressed=true;scrollbarPointer=true;viewportCardAnchor=null;
  if(performance.now()<disclosureScrollUntil){
   panel.scrollTo({top:panel.scrollTop,behavior:'instant'});disclosureScrollUntil=0;
  }
  beginPassiveScrollbarScroll();
 },{capture:true,passive:true});
 for(const type of ['pointerup','pointercancel'])scopedListen(window,type,()=>{thumbPressed=false;},{capture:true,passive:true});
 function markSidebarScrollIntent(e){
  if(e.isTrusted){
   const now=performance.now(),scrollbarDown=e.type==='pointerdown'&&inSidebarScrollbar(e.clientX,e.clientY);
   if(!scrollbarDown){if(e.type==='wheel'||e.type==='touchstart'||e.type==='keydown')lastOtherScroll=now;thumbPressed=false;}
   viewportCardAnchor=null;
   if(now<disclosureScrollUntil){
    panel.scrollTo({top:panel.scrollTop,behavior:'instant'});disclosureScrollUntil=0;
   }
   if(scrollbarDown){if(!thumbPressed){thumbPressed=true;scrollbarPointer=true;beginPassiveScrollbarScroll();}return;}
   if(e.type==='wheel'){pointerAt={x:e.clientX,y:e.clientY};wheelAt=now;}
   sidebarFollowEnabled=true;
   sidebarIntentUntil=now+5000;
   if(programmeFocus)programmeFocus.awaitingSidebarIntent=false;
  }
 }
 for(const type of ['wheel','touchstart','pointerdown'])panel.addEventListener(type,markSidebarScrollIntent,{passive:true});
 panel.addEventListener('keydown',e=>{if(['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(e.key))markSidebarScrollIntent(e)});
 let readingScrollTimer=0,readingTouch=false;
 panel.addEventListener('touchstart',()=>{readingTouch=true;},{passive:true});
 const releaseReadingTouch=()=>{readingTouch=false;};
 panel.addEventListener('touchend',releaseReadingTouch,{passive:true});
 panel.addEventListener('touchcancel',releaseReadingTouch,{passive:true});
 function scheduleReadingSettle(){
  clearTimeout(readingScrollTimer);
  readingScrollTimer=setTimeout(()=>{
   if(thumbPressed){readingScrollTimer=0;return;}
   if(readingTouch){scheduleReadingSettle();return;}
   readingScrollTimer=0;
   if(!resetScrollFrame&&sidebarFollowEnabled&&performance.now()>=disclosureScrollUntil)settleCompactReading();
  },190);
 }
 function currentSidebarCard(){
  return panel.querySelector('.case-toggle[aria-expanded=true]')?.closest('.case')||
    panel.querySelector('.case.sidebar-selected')||panel.querySelector('.case.scroll-map-focus');
 }
 function dismissSidebarCard({keepOpen=false}={}){
  // Drop reading/selection state, not the active place, filters or camera.
  if(keepOpen)keepCompactReading();else dismissCompactReading();
  const showList=!!selectedEvent;
  selectedEvent=null;sidebarFocus=null;
  clearTimeout(readingScrollTimer);readingScrollTimer=0;
  clearSidebarFilterFollow();stopSelectionPulse();
  list.querySelectorAll('.sidebar-selected').forEach(c=>c.classList.remove('sidebar-selected'));
  list.querySelectorAll('.sidebar-event-select[aria-pressed="true"]').forEach(b=>b.setAttribute('aria-pressed','false'));
  pick('sidebar-location-note')?.remove();
  if(showList)render();
  refreshBasemap();syncResetHint();
 }
 // Page or list background: not a card, the map, or anything with a click of its own.
 const isBlankSpace=el=>!!el?.closest&&!el.closest('.case,#map-stage,#detail-panel,.page-scroll-gutter,button,a,input,select,textarea,summary,label,[role="button"],[role="link"],[role="slider"],[contenteditable="true"]');
 scopedListen(document,'click',e=>{
  if(e.defaultPrevented||e.button!==0||e.target.closest?.('dialog, [role="dialog"], .map-trail, .map-surprise-control'))return;
  if(e.detail&&inSidebarScrollbar(e.clientX,e.clientY))return;
  const current=currentSidebarCard();
  if(!current||e.composedPath().includes(current))return;
  // The map resolves features and empty surfaces after this capture handler.
  if(e.target.closest?.('#map-stage .ol-viewport')&&!e.target.closest?.('button,a,input,select,textarea,[role="button"],[role="link"]'))return;
  const another=e.target.closest?.('.case');
  if(another&&panel.contains(another)&&(e.target.closest('.case-toggle,.sidebar-event-select')||isCardHeading(another,e)))return;
  // A blank space clears the highlight and leaves the open card open.
  if(isBlankSpace(e.target)){dismissSidebarCard({keepOpen:true});return;}
  // Let toolbar/sidebar controls complete their own action before any rerender.
  if(panel.contains(e.target)&&e.target.closest?.('button,a,summary,input,select,label')){
   setTimeout(()=>{if(currentSidebarCard()===current)dismissSidebarCard();},0);
  }else dismissSidebarCard();
 },{capture:true,passive:true});
 scopedListen(window,'pagehide',()=>clearTimeout(readingScrollTimer));
 function queueSidebarFollow(){if(!sidebarFollowEnabled||resetScrollFrame)return;if(!scrollFrame)scrollFrame=requestAnimationFrame(followSidebar)}
 panel.addEventListener('scroll',()=>{
  const now=performance.now();
  if(!resetScrollFrame&&(thumbPressed||scrollbarPointer&&now-lastOtherScroll>700)&&now>=disclosureScrollUntil){
   beginPassiveScrollbarScroll();
   return;
  }
  if(!resetScrollFrame&&sidebarFollowEnabled&&now>=disclosureScrollUntil&&
    (readingTouch||now-lastOtherScroll<900))scheduleReadingSettle();
  addSidebarTravel();queueSidebarFollow();
 },{passive:true});
 scopedListen(window,'scroll',queueSidebarFollow,{passive:true});
 observe(MutationObserver,()=>{hoverRecord=null;clearScrollTravel();redrawScrollFocus()},list,{childList:true});
 search.addEventListener('keydown',e=>{if(e.key==='Enter')clearTimeout(searchFocusTimer)});
 pick('reset').addEventListener('click',()=>{clearTimeout(searchFocusTimer);hoverRecord=null});
 search.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();submitCountrySearch(e)}});
 search.addEventListener('input',()=>{searchChoices.hidden=true;searchChoices.replaceChildren()});
 pick('reset').addEventListener('click',()=>{searchChoices.hidden=true;searchChoices.replaceChildren()});
 eventTime.addEventListener('change',e=>{topicCountryScope=null;clearProgramme();clearMapChooser();sidebarFocus=null;selectedEvent=null;active=null;limit=75;render();draw();resetSidebarForFilter();crumb(e,'filter')});
 search.addEventListener('input',clearMapChooser);level.addEventListener('change',clearMapChooser);
 pick('zoom-in').onclick=()=>{consumeCountryCameraMove(realMap);view.animate({zoom:view.getZoom()+1,duration:reduced()?0:200})};
 pick('zoom-out').onclick=()=>{consumeCountryCameraMove(realMap);view.animate({zoom:Math.max(view.getMinZoom(),view.getZoom()-1),duration:reduced()?0:200})};
 const reset=pick('reset').onclick;pick('reset').onclick=()=>{
  clearTimeout(searchFocusTimer);cancelAnimationFrame(scrollFrame);scrollFrame=0;
  cancelAnimationFrame(resetScrollFrame);resetScrollFrame=0;hoverRecord=null;sidebarFollowEnabled=false;clearScrollTravel();
  scrollbarPointer=false;thumbPressed=false;disclosureScrollUntil=0;lastOtherScroll=-Infinity;clearCompactReading();
  clearMapChooser();reset();const note=pick('sidebar-location-note');if(note)note.textContent='';refreshBasemap();world();
  // Both desktop and mobile use this independently scrolling results panel.
  // Reset its heading into view without jumping the surrounding document.
  panel.scrollTop=0;
  resetScrollFrame=requestAnimationFrame(()=>{
   resetScrollFrame=0;
   if(active===null&&!selectedEvent&&search.value===''&&level.value==='all'&&eventTime.value===defaultWhen){
    panel.scrollTop=0;cancelAnimationFrame(scrollFrame);scrollFrame=0;hoverRecord=null;selectedLayer.changed();
   }
  });
 };
 observe(ResizeObserver,()=>realMap.updateSize(),stage);

 // Share URLs use stable record IDs and geographic coordinates, never list positions.
 function buildShareURL(eventId=null,siteId=null,{hostState=false}={}){
  const url=new URL(embed?.shareBase||options.standaloneShareBase||location.href,location.href),params=new URLSearchParams();params.set('dwp','1');
  if(!eventId&&programmeFocus){params.set('programme',programmeFocus.key);if(programmeFocus.overview&&!active&&!selectedEvent)params.set('overview','1');url.hash=params.toString();return url.href;}
  const focusId=selectedEvent||(hostState?sidebarFocus?.id:null);
  if(eventId)params.set('event',eventId);
  else{if(focusId)params.set('event',focusId);if(active)params.set('area',active);if(search.value.trim())params.set('q',search.value.trim());}
  if(!eventId&&relatedVisible())params.set('related',relatedOnlyActive()?'only':'1');
  const compared=comparisonRows.find(a=>a.id===(eventId||focusId));
  if(compared)params.set('compare',compared.comparison_selection);
  else if(!eventId&&comparisonKinds.size)params.set('compare',[...comparisonKinds].join(','));
  if(!eventId&&comparisonOnlyActive())params.set('compareOnly','1');
  const site=findLocalSite(data.find(a=>a.id===(eventId||focusId)),siteId||(!eventId?sidebarFocus?.key:null));
  if(site)params.set('site',site.id);
  params.set('time',eventTime.value);params.set('level',eventId?'all':level.value);if(!eventId&&topic.value)params.set('topic',topic.value);if(!eventId&&powerEnabled)params.set('checked','1');if(!eventId&&powerFilter)params.set('power',powerFilter);if(!eventId&&resultFilter)params.set('result',resultFilter);
  if(!eventId&&editorialFilter)params.set('featured',editorialFilter);
  if(!eventId){const timeline=historyLens?.state();if(timeline){params.set('year',String(timeline.year));if(timeline.only)params.set('yearOnly','1');}}
  const point=site&&pointFeatures.get(site.key);
  {const center=inverse(point?point.getGeometry().getCoordinates():view.getCenter()),zoom=point?Math.max(7,Math.min(view.getZoom(),11)):view.getZoom();params.set('lon',longitude(center[0]).toFixed(6));params.set('lat',center[1].toFixed(6));params.set('zoom',zoom.toFixed(3));}
  url.hash=params.toString();return url.href;
 }
 const shareStatus=document.createElement('span');shareStatus.className='share-status';shareStatus.setAttribute('role','status');shareStatus.setAttribute('aria-live','polite');shareStatus.setAttribute('aria-atomic','true');root.append(shareStatus);
 function manualShareLink(url){
  const dialog=document.createElement('dialog');dialog.className='share-link-dialog';
  const label=document.createElement('label');label.textContent='Copy this link';
  const input=document.createElement('input');input.type='text';input.readOnly=true;input.value=url;label.append(input);
  const close=document.createElement('button');close.type='button';close.textContent='Close';close.onclick=()=>dialog.close();dialog.append(label,close);dialog.addEventListener('close',()=>dialog.remove(),{once:true});root.append(dialog);dialog.showModal();input.focus();input.select();
 }
 async function copyShareLink(button,eventId=null,siteId=null){
  const url=buildShareURL(eventId,siteId);let copied=false;
  try{await navigator.clipboard.writeText(url);copied=true}catch{
   const input=document.createElement('textarea');input.value=url;input.setAttribute('aria-label','Share link');input.style.cssText='position:fixed;left:-9999px';root.append(input);input.select();try{copied=document.execCommand('copy')}catch{}input.remove();button.focus();
  }
  if(!copied){manualShareLink(url);return;}
  if(button.classList.contains('map-icon-button')){
   button.dataset.copied='';shareStatus.textContent='Link copied';
   setTimeout(()=>{delete button.dataset.copied;shareStatus.textContent='';},1800);return;
  }
  const label=button.textContent;button.textContent='Link copied ✓';shareStatus.textContent='Link copied';setTimeout(()=>{if(button.isConnected)button.textContent=label;shareStatus.textContent='';},1800);
 }
 const shareView=document.createElement('button');shareView.type='button';shareView.className='share-view';iconOnly(shareView,'M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6','Share view','Copy a link to this view');shareView.append(mapIcon('M5 12.5l4.5 4.5L19 7','map-icon-done'));shareView.onclick=()=>copyShareLink(shareView);root.querySelector('.results-view-actions').before(shareView);
 function syncShareView(){shareView.hidden=!!selectedEvent;}
 observe(MutationObserver,syncShareView,list,{childList:true});syncShareView();
 function addEventShareLinks(){
  for(const title of list.querySelectorAll('.sidebar-event-select')){
   const card=title.closest('.case');if(!card||data.some(r=>r.id===title.dataset.eventId&&r.programme_context_only)||card.querySelector(':scope > .share-event:not(.site-overview)'))continue;
   const button=document.createElement('button');button.type='button';button.className='share-event';button.textContent=title.dataset.siteId?'Share this location ↗':'Share this event ↗';button.setAttribute('aria-label',button.textContent.replace(' ↗','')+': '+title.textContent);button.onclick=()=>copyShareLink(button,title.dataset.eventId,title.dataset.siteId);card.append(button);
  }
 }
 observe(MutationObserver,addEventShareLinks,list,{childList:true});addEventShareLinks();
 function restoreSharedView(explicitParams,{surprise=true}={}){
  const explicit=explicitParams instanceof URLSearchParams;
  const params=explicit?explicitParams:new URLSearchParams(location.hash.slice(1));
  if(!explicit||!surprise)surpriseCardId=null;if(params.get('dwp')!=='1'){if(programmeFocus)endProgramme({focus:false});return;}
  if(isOstAssembliesShortcut(params)){showOstAssemblies();return;}
  const eventId=currentCardId(params.get('event')),program=params.get('programme');
  if(!eventId&&program&&startProgramme(program,null,{fromShare:true,overview:params.get('overview')==='1'}))return;
  if(programmeFocus)endProgramme({focus:false,scroll:false});
  const record=eventId?data.find(a=>a.id===eventId&&(discoverable(a)||comparisonRecord(a))):null;
  if(eventId&&!record){shareStatus.textContent='This event is no longer available.';return;}
  clearTimeout(searchFocusTimer);hoverRecord=null;clearMapChooser();relatedOnly=params.get('related')==='only';showRelated=relatedOnly||params.get('related')==='1';
  comparisonKinds=new Set((params.get('compare')||'').split(',').filter(k=>['none','unverified'].includes(k)));
  if(record&&comparisonRecord(record))comparisonKinds.add(record.comparison_selection);
  comparisonOnly=params.get('compareOnly')==='1'&&(comparisonKinds.size>0||showRelated);
  const featured=params.get('featured');
  editorialFilter=options.editorialFilters&&!eventId&&Object.hasOwn(highlightNames,featured)?featured:'';
  editorialTimeSaved=editorialTimeSet=null;
  const time=params.get('time'),lev=params.get('level');
  eventTime.value=[...eventTime.options].some(o=>o.value===time)?time:defaultWhen;
  level.value=[...level.options].some(o=>o.value===lev)?lev:'all';
  topicCountryScope=null;
  setPowerFilters(record?'':params.get('power'),record?'':params.get('result'),!record&&params.get('checked')==='1');
  const sharedTopic=params.get('topic');topic.value=!record&&[...topic.options].some(o=>o.value===sharedTopic)?sharedTopic:'';
  historyLens?.restore(!eventId&&/^\d{4}$/.test(params.get('year')||'')?{year:Number(params.get('year')),only:params.get('yearOnly')==='1'}:null);
  search.value=params.get('q')||'';selectedEvent=null;sidebarFocus=null;active=null;limit=75;
  if(record){search.value='';level.value='all';if(!timeMatches(record)){eventTime.value=proposedRecord(record)?'proposed':scheduledRecord(record)||currentEventStatus(record)==='Upcoming'?'upcoming':recentStanding(record)?'standing':'past';}if(explicit&&surprise)surpriseCardId=record.id;choose(record.map_key,record.id);selectSidebarEvent(record,findLocalSite(record,params.get('site'))?.key,{animatePoint:false});
   const lon=Number(params.get('lon')),lat=Number(params.get('lat')),z=Number(params.get('zoom'));
   if(params.has('lon')&&params.has('lat')&&params.has('zoom')&&Number.isFinite(lon)&&Math.abs(lon)<=180&&Number.isFinite(lat)&&Math.abs(lat)<=85&&Number.isFinite(z)&&z>=-3&&z<=18){view.cancelAnimations();view.setCenter(forward([lon,lat]));view.setZoom(z);}
  }
  else{
   const requestedArea=params.get('area'),area=replacedScopePoints.get(requestedArea)||requestedArea;if(area&&(area==='view:extent'||area==='uk:GBR'||eventFeatures.some(f=>f.get('key')===area)))active=area;
   const lon=Number(params.get('lon')),lat=Number(params.get('lat')),zoomValue=Number(params.get('zoom'));
   if(params.has('lon')&&params.has('lat')&&params.has('zoom')&&Number.isFinite(lon)&&Math.abs(lon)<=180&&Number.isFinite(lat)&&Math.abs(lat)<=85&&Number.isFinite(zoomValue)&&zoomValue>=-3&&zoomValue<=18){view.cancelAnimations();view.setCenter(forward([lon,lat]));view.setZoom(zoomValue);}
   if(active==='view:extent')viewPlaceKeys=mainViewKeys();
   topicCountryScope=active?.startsWith('country:')?active:null;render();refreshBasemap();pulseReal();
  }
  root.querySelector('.case-panel').scrollTop=0;
 }
 if(!embed?.directHistory){
  scopedListen(window,'hashchange',restoreSharedView);requestAnimationFrame(restoreSharedView);
 }
 if(embed?.shareBase||embed?.directHistory)scopedListen(root,'click',e=>{
  if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  const link=e.target.closest('a[data-map-event-link]');
  if(!link||(link.target&&link.target!=='_self')||!embed.mapHash(link.hash))return;
  e.preventDefault();restoreSharedView(new URLSearchParams(link.hash.slice(1)),{surprise:false});
 });
 let hostVersion=null, hostBaseline=null, directHref=null;
 function notifyHost(type,extra={}){
  window.parent.postMessage({channel:embed.channel,type,...extra},embed.parentOrigin);
 }
 function syncHost(){
  if(hostVersion===null&&!embed?.directHistory)return;
  const hash=new URL(buildShareURL(null,null,{hostState:true})).hash;
  if(hash===hostBaseline)return;
  hostBaseline=hash;
  if(embed.directHistory){writeMapHash(hash);directHref=location.href;}
  else notifyHost('state',{version:hostVersion,hash});
 }
 if(embed?.directHistory){
  function restoreDirect(){
   if(directHref===location.href)return;
   directHref=location.href;
   const hash=embed.mapHash(location.hash);
   if(hash)restoreSharedView(new URLSearchParams(hash.slice(1)),{surprise:false});
   else if(!location.hash)pick('reset').onclick();
   hostBaseline=new URL(buildShareURL(null,null,{hostState:true})).hash;
  }
  scopedListen(window,'hashchange',restoreDirect);
  scopedListen(window,'popstate',restoreDirect);
  requestAnimationFrame(restoreDirect);
 }
 if(embed?.parentOrigin){
  scopedListen(window,'message',e=>{
   if(e.origin!==embed.parentOrigin||e.source!==window.parent)return;
   const msg=e.data;
   if(!msg||msg.channel!==embed.channel||msg.type!=='restore'||
      !Number.isSafeInteger(msg.version)||msg.version<1||
      (msg.hash!==''&&!embed.mapHash(msg.hash)))return;
   if(hostVersion!==null&&msg.version<=hostVersion)return;
   // The wrapper owns browser history. Restoring its state must not create a new stop.
   if(msg.hash)restoreSharedView(new URLSearchParams(msg.hash.slice(1)),{surprise:false});
   else pick('reset').onclick();
   hostVersion=msg.version;
   hostBaseline=new URL(buildShareURL(null,null,{hostState:true})).hash;
  });
  notifyHost('ready');
 }
 // Independent, in-page history. It never writes the URL or browser history.
 const trail=[], trailMax=60;
 let trailIndex=-1, trailTimer=0, trailMute=false, trailReady=false, surpriseTravelPending=false, surpriseTrip=0;
 const trailControls=document.createElement('div');
 trailControls.className='ol-unselectable ol-control map-trail';
 trailControls.setAttribute('role','group');
 trailControls.setAttribute('aria-label','Map view controls');
 // A stroked 24px icon, for the map's icon buttons.
 function mapIcon(d,className=''){
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');
  if(className)svg.setAttribute('class',className);path.setAttribute('d',d);svg.append(path);return svg;
 }
 // An icon in place of a button's words, which become its name and its hover text.
 function iconOnly(button,d,label,hint=label){
  button.replaceChildren(mapIcon(d));button.classList.add('map-icon-button');
  button.setAttribute('aria-label',label);button.title=hint;
 }
 function trailButton(dir,label){
  const b=document.createElement('button');b.type='button';
  const ns='http://www.w3.org/2000/svg', svg=document.createElementNS(ns,'svg'), hook=document.createElementNS(ns,'path');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');
  hook.setAttribute('d','M4 10h10a5 5 0 0 1 0 10h-1M4 10l5-5M4 10l5 5');
  if(dir>0) hook.setAttribute('transform','translate(24 0) scale(-1 1)');
  svg.append(hook);b.append(svg);
  b.title=label;b.setAttribute('aria-label',label);b.disabled=true;
  b.onclick=()=>goTrail(dir);trailControls.append(b);return b;
 }
 const trailBack=trailButton(-1,'Previous map view');
 const trailForward=trailButton(1,'Next map view');
 const resetGroup=document.createElement('span');
 resetGroup.className='map-trail-reset-group';
 iconOnly(resetHintButton,'M4 12a8 8 0 1 0 2.4-5.7M4 4v5h5','Reset map','Reset map: back to the starting view');
 resetGroup.append(resetHintButton);trailControls.append(resetGroup);
 const trailStatus=document.createElement('span');
 trailStatus.setAttribute('role','status');
 trailStatus.style.cssText='position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap';
 trailControls.append(trailStatus);
 realMap.addControl(new ol.control.Control({element:trailControls}));
 function trailRead(){
  const open=[...list.querySelectorAll('.case')].flatMap(card=>{
   const key=card.querySelector('.sidebar-event-select');
   const parts=[...card.querySelectorAll('details')].flatMap((el,i)=>el.open?[i]:[]);
   return key&&parts.length?[[key.dataset.eventId,key.dataset.siteId,parts]]:[];
  });
  return {active,event:selectedEvent,focus:sidebarFocus&&{...sidebarFocus},surprise:surpriseCardId,featured:editorialFilter,timeline:historyLens?.state(),
   q:search.value,level:level.value,topic:topic.value,power:powerFilter,result:resultFilter,powerEnabled,topicCountry:topicCountryScope,time:eventTime.value,limit,
   related:showRelated,relatedOnly,comparison:[...comparisonKinds],comparisonOnly,
   keys:viewPlaceKeys===null?null:[...viewPlaceKeys],programme:programmeFocus&&{...programmeFocus},
   main:copyProgrammeScene(main),detail:copyProgrammeScene(detail),detailHidden:detailPanel.hidden,
   oldHistory:history.slice(),backHidden:backButton.hidden,
   camera:captureProgrammeMap(),panelTop:panel.scrollTop,open};
 }
 function trailSame(a,b){
  if(!a||!b)return false;
  const app=s=>JSON.stringify([s.active,s.event,s.focus,s.surprise,s.featured,s.timeline,s.q,s.level,s.topic,s.power,s.result,s.powerEnabled,s.topicCountry,s.time,s.country,s.limit,s.related,s.relatedOnly,s.comparison,s.comparisonOnly,s.keys,s.programme?.key,s.programme?.overview,s.detailHidden,s.camera.spokes,s.camera.detail?.keys,s.camera.detail?.page]);
  if(app(a)!==app(b))return false;
  const sameCam=(x,y)=>!x&&!y||!!x&&!!y&&Math.abs(Math.log(x.resolution/y.resolution))<.005&&x.center.every((n,i)=>Math.abs(n-y.center[i])<=2*y.resolution);
  return sameCam(a.camera,b.camera)&&sameCam(a.camera.detail,b.camera.detail);
 }
 function trailSync(){
  trailBack.disabled=trailIndex<=0&&!surpriseTravelPending;trailForward.disabled=surpriseTravelPending||trailIndex>=trail.length-1;
 }
 function trailCommit(){
  clearTimeout(trailTimer);trailTimer=0;
  if(trailMute||!trailReady||surpriseTravelPending)return;
  syncHost();
  const s=trailRead();
  if(trailSame(trail[trailIndex],s)){trail[trailIndex]=s;return;}
  trail.splice(trailIndex+1);trail.push(s);
  if(trail.length>trailMax)trail.shift();
  trailIndex=trail.length-1;trailSync();
 }
 function trailQueue(){
  if(trailMute||!trailReady||surpriseTravelPending)return;
  clearTimeout(trailTimer);
  trailTimer=setTimeout(()=>{
   if(view.getAnimating()||view.getInteracting()||(!chooser.hidden&&(detailView?.getAnimating()||detailView?.getInteracting())))trailQueue();
   else trailCommit();
  },550);
 }
 function goTrail(step){
  if(trailMute||(surpriseTravelPending&&step>0))return;
  const interrupted=surpriseTravelPending;
  if(interrupted){
   ++surpriseTrip;surpriseTravelPending=false;
   surpriseButton.removeAttribute('aria-busy');view.cancelAnimations();
  }else if(trailTimer)trailCommit();
  const nextIndex=interrupted?trailIndex:trailIndex+step,s=trail[nextIndex];
  if(!s)return;
  trailMute=true;trailIndex=nextIndex;
  try{
   clearTimeout(searchFocusTimer);cancelAnimationFrame(scrollFrame);scrollFrame=0;
   cancelAnimationFrame(resetScrollFrame);resetScrollFrame=0;sidebarFollowEnabled=false;hoverRecord=null;
   cancelSidebarMotion(main);cancelSidebarMotion(detail);clearMapChooser();clearWorldSearch();
   programmeGeneration++;
   programmeFocus=s.programme&&{...s.programme};
   active=s.active;selectedEvent=s.event;sidebarFocus=s.focus&&{...s.focus};surpriseCardId=s.surprise||null;surpriseStatus.textContent='';
   editorialFilter=s.featured||'';editorialTimeSaved=editorialTimeSet=null;
   historyLens?.restore(s.timeline);
   search.value=s.q;level.value=s.level;topic.value=s.topic;setPowerFilters(s.power,s.result,s.powerEnabled);topicCountryScope=s.topicCountry;eventTime.value=s.time;limit=s.limit;
   showRelated=s.related;relatedOnly=s.relatedOnly;comparisonKinds=new Set(s.comparison||[]);comparisonOnly=!!s.comparisonOnly;
   viewPlaceKeys=s.keys===null?null:new Set(s.keys);
   Object.assign(main,s.main);Object.assign(detail,s.detail);detailPanel.hidden=s.detailHidden;
   history=s.oldHistory.slice();backButton.hidden=s.backHidden;
   view.cancelAnimations();view.setCenter(s.camera.center);view.setResolution(s.camera.resolution);
   render();draw();restoreProgrammeMap(s.camera);
   for(const card of list.querySelectorAll('.case')){
    const key=card.querySelector('.sidebar-event-select');
    const open=key&&s.open.find(x=>x[0]===key.dataset.eventId&&x[1]===key.dataset.siteId);
    if(open){const parts=card.querySelectorAll('details');for(const i of open[2])if(parts[i])parts[i].open=true;}
   }
   panel.scrollTop=s.panelTop;
   trailStatus.textContent='Map view '+(trailIndex+1)+' of '+trail.length;
  }finally{
   trailSync();
   // Let the restore-triggered map render and observer events finish.
   requestAnimationFrame(()=>requestAnimationFrame(()=>{trailMute=false;trailQueue()}));
  }
 }
 function trailRememberReading(){
  // Reading and scrolling do not add stops; keep them on the current stop.
  if(trailMute||trailTimer||trailIndex<0)return;
  const s=trailRead(),old=trail[trailIndex];
  if(trailSame(old,s)){old.panelTop=s.panelTop;old.open=s.open;}
 }
 scopedListen(root,'pointerdown',e=>{
  if(e.target.closest('.toolbar,.map-stage,.case-panel'))trailRememberReading();
 },true);
 realMap.on('moveend',trailQueue);
 observe(MutationObserver,trailQueue,list,{childList:true});
 scopedListen(root,'click',e=>{
  // A clicked title may center the sidebar. That programmatic scroll is not a new scroll gesture.
  if(e.target.closest('.sidebar-event-select'))sidebarIntentUntil=-Infinity;
  if(!trailControls.contains(e.target)&&e.target.closest('.toolbar,.map-stage,.case-panel'))trailQueue();
 });


 const surpriseControl=document.createElement('div');
 surpriseControl.className='ol-control ol-unselectable map-surprise-control';
 const surpriseButton=document.createElement('button');
 surpriseButton.id='map-surprise';surpriseButton.type='button';surpriseButton.hidden=true;
 iconOnly(surpriseButton,'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM8 8h.01M16 8h.01M12 12h.01M8 16h.01M16 16h.01','Surprise me','Surprise me: choose a random event');
 const surpriseStatus=document.createElement('span');
 surpriseStatus.className='surprise-status';surpriseStatus.setAttribute('role','status');
 surpriseControl.append(surpriseStatus);resetGroup.prepend(surpriseButton);
 realMap.addControl(new ol.control.Control({element:surpriseControl}));

 const surprisePicks=Object.freeze(["md-3bf28954325d", "93ec79569ae6", "a0596c6cb9b0", "9dd49f54f3d7", "sfb-210", "ac5239682388", "new51-bf8f4a10017f", "sfb-737"]);
 let surpriseOrder=null,surpriseIndex=0;
 function nextSurprise(){
  if(!surpriseOrder){
   const order=surprisePicks.filter(id=>data.some(row=>row.id===id&&discoverable(row)&&!comparisonRecord(row)&&timeMatches(row,'past')));
   for(let i=order.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));[order[i],order[j]]=[order[j],order[i]];
   }
   if(order.length>1&&order[0]===selectedEvent)[order[0],order[1]]=[order[1],order[0]];
   surpriseOrder=order;
  }
  if(!surpriseOrder.length)return;
  const id=surpriseOrder[surpriseIndex];
  surpriseIndex=(surpriseIndex+1)%surpriseOrder.length;
  return id;
 }
 // Opening views use recognizable geography around the curated destinations.
 const surpriseOpeningBounds=Object.freeze({
  USA:[-128,23,-64,52], CAN:[-156,20,-48,74],
  AUS:[110,-46,157,-9], BRA:[-84,-57,-29,15],
  FRA:[-28,34,34,66], IRL:[-28,34,34,66],
  MNG:[48,13,153,67]
 });
 function surpriseOpening(record,size){
  const box=surpriseOpeningBounds[record?.country_code];
  if(!box||!size||size.some(n=>n<=36))return null;
  const [west,south,east,north]=box;
  const extent=[...forward([west,south]),...forward([east,north])];
  const padding=Math.min(32,Math.round(Math.min(...size)*.06));
  const resolution=view.getResolutionForExtent(extent,size.map(n=>n-2*padding));
  const center=ol.extent.getCenter(extent);
  if(!Number.isFinite(resolution)||resolution<=0)return null;
  return {center,resolution:Math.min(resolution,worldFloor??resolution)};
 }
 function surpriseCity(record,origin,size){
  if(!size||size.some(n=>n<=24)||!['local','municipal'].includes(recordLevel(record)))return null;
  const pin=pointFeatures.get(record.map_key);
  const coords=pin?.getGeometry().getCoordinates()??(Number.isFinite(record.lon)&&Number.isFinite(record.lat)?forward([record.lon,record.lat]):null);
  if(!coords)return null;
  const center=coords.slice();
  center[0]+=worldOffset(center[0],origin.center[0]);
  return {center,resolution:view.getResolutionForZoom(10.4)};
 }
 surpriseButton.addEventListener('click',()=>{
  if(trailMute||surpriseTravelPending)return;
  const id=nextSurprise();
  if(!id)return;
  const trip=++surpriseTrip;
  trailRememberReading();trailCommit();
  clearWorldSearch();cancelSidebarMotion(main);cancelSidebarMotion(detail);
  viewPlaceKeys=null;detailPanel.hidden=true;main.spoke=null;main.spokeKeys=null;detail.spoke=null;detail.spokeKeys=null;detail.returnState=null;
  comparisonMenu.open=false;powerMenu.open=false;
  // Reuse the normal deep-link case flow without changing the URL.
  const record=data.find(row=>row.id===id);
  const opening=surpriseOpening(record,realMap.getSize());
  const origin=opening??{center:view.getCenter().slice(),resolution:view.getResolution()};
  const params=new URLSearchParams({dwp:'1',event:id,time:'past',level:'all'});
  surpriseCameraSample=true;
  try{restoreSharedView(params);surpriseCasePanel.scrollTop=0;}finally{surpriseCameraSample=false;}
  const center=view.getCenter().slice();center[0]+=worldOffset(center[0],origin.center[0]);
  const name=displayCardTitle(record);
  const arrival=surpriseCity(record,origin,realMap.getSize())??{center,resolution:view.getResolution()};
  function finishSurprise(){
   if(trip!==surpriseTrip)return;
   surpriseTravelPending=false;
   surpriseButton.removeAttribute('aria-busy');
   if(selectedEvent===id){
    syncSurprisePane();surpriseCasePanel.scrollTop=0;pulseReal(id);
    surpriseStatus.textContent='Showing '+name;
   }
   trailCommit();trailQueue();
  }
  if(reduced()||document.hidden||!opening||opening.resolution<=arrival.resolution*1.08||view.getInteracting()){
   view.cancelAnimations();view.setCenter(arrival.center);view.setResolution(arrival.resolution);
   finishSurprise();
  }else{
   surpriseTravelPending=true;trailSync();
   surpriseButton.setAttribute('aria-busy','true');
   // Draw the opening area before a single inward move. No fly-out, raster or midpoint.
   const hold={center:origin.center.slice(),resolution:origin.resolution};
   view.cancelAnimations();view.setCenter(hold.center);view.setResolution(hold.resolution);
   realMap.renderSync();
   requestAnimationFrame(()=>requestAnimationFrame(()=>setTimeout(()=>{
    if(trip!==surpriseTrip)return;
    const current=view.getCenter();
    const unchanged=selectedEvent===id&&!view.getAnimating()&&!view.getInteracting()&&
      Math.abs(view.getResolution()/hold.resolution-1)<.005&&
      current.every((value,index)=>Math.abs(value-hold.center[index])<hold.resolution);
    if(!unchanged){finishSurprise();return;}
    if(document.hidden||reduced()){
     view.setCenter(arrival.center);view.setResolution(arrival.resolution);
     finishSurprise();return;
    }
    // Zero slope and acceleration at either end; no intermediate camera stop.
    const ease=t=>t*t*t*(10+t*(-15+t*6));
    view.animate({center:arrival.center,resolution:arrival.resolution,duration:1200,easing:ease},finishSurprise);
   },380)));
  }
 });
 requestAnimationFrame(()=>requestAnimationFrame(()=>{trailReady=true;trailCommit();if(surpriseButton)surpriseButton.hidden=false}));
 if(options.historyTools)historyLens=installHistory({autoIntro:options.historyAutoIntro,
  root, stage, map:realMap, events:eventLayer,features:eventFeatures,rows:data,
  pointKeys:recordPointKeys,remit:recordRegionBoundary,eligible:a=>scopeVisible(a)&&!relatedRecord(a),
  plannedKind:a=>proposedRecord(a)?'proposal':scheduledRecord(a)?'scheduled':null,whenMode:()=>eventTime.value,
  countries:countryCodesFor, ownsCountry:ownsCountryMapArea, signal,index:historyIndex,reset:pick('reset'),
  isNarrowed:()=>!!(active||selectedEvent||programmeFocus),
  restoreYearList:()=>{
   if(programmeFocus)clearProgramme();
   topicCountryScope=null;clearCompactReading();clearMapChooser();
   cancelSidebarMotion(main);view.cancelAnimations();
   active=null;selectedEvent=null;sidebarFocus=null;viewPlaceKeys=null;limit=75;
   main.spoke=null;main.spokeKeys=null;detailPanel.hidden=true;pick('sidebar-location-note')?.remove();
   render();draw();refreshBasemap();root.querySelector('.case-panel').scrollTop=0;
  },
  matchQuery:row=>visible(row)&&eventSearchMatcher(norm(search.value).trim())(row),
  mapsSelection:match=>{
   const focussed=data.find(a=>a.id===(sidebarFocus?.id||selectedEvent));
   if(focussed&&!match(focussed)){clearCompactReading();sidebarFocus=null;selectedEvent=null;cancelPointPulse();}
   if(programmeFocus)clearProgramme();
   limit=75;
  },
  redraw:()=>{render();draw();refreshBasemap();},
 });
 const editorialGroup=root.querySelector('.dwp-editorial-filter');
 if(editorialGroup)editorialGroup.hidden=!options.editorialFilters;
 const editorialOptions=options.editorialFilters?[...root.querySelectorAll('input[name="dwp-editorial-filter"]')]:[];
 const renderEditorialBefore=render;
 render=function(){renderEditorialBefore();for(const box of editorialOptions)box.checked=box.value===editorialFilter;};
 function setEditorialFilter(next){
  if(next===editorialFilter)return;
  if(editorialTimeSet!==null&&eventTime.value===editorialTimeSet)eventTime.value=editorialTimeSaved;
  editorialTimeSaved=editorialTimeSet=null;
  editorialFilter=next;
  if(next&&!data.some(row=>highlightFor(row.id)?.kind===next&&timeMatches(row))){
   editorialTimeSaved=eventTime.value;
   editorialTimeSet=next==='watch'?'proposed':'past';
   eventTime.value=editorialTimeSet;
  }
  clearCompactReading();if(programmeFocus)clearProgramme();clearMapChooser();
  topicCountryScope=null;active=null;selectedEvent=null;sidebarFocus=null;viewPlaceKeys=null;limit=75;
  main.spoke=null;main.spokeKeys=null;detailPanel.hidden=true;pick('sidebar-location-note')?.remove();
  comparisonMenu.open=false;
  render();draw();refreshBasemap();resetSidebarForFilter();
  root.querySelector('#comparison-menu > summary')?.focus({preventScroll:true});
 }
 for(const box of editorialOptions)scopedListen(box,'change',()=>{if(box.checked)setEditorialFilter(box.value)});
 scopedListen(eventTime,'change',()=>{editorialTimeSaved=editorialTimeSet=null;},{capture:true});
 scopedListen(pick('reset'),'click',()=>{editorialFilter='';editorialTimeSaved=editorialTimeSet=null;},{capture:true});
 if(options.debug)window.dwpProjectionTest={data,visible,timeMatches,scopeVisible,proposedRecord,countryCodesFor,matchesArea,selectSidebarEvent,refreshBasemap,followSidebar,getSelection:()=>({selectionKey,selectionPoint,countryKeys:[...selectionCountryKeys],sidebarFocus,selectedEvent,scrollId:hoverRecord?.id}),map:realMap,view,forward,inverse,extent,base,baseStyle,eventStyle,standingKeys,showEvents,clearMapChooser,eventFeatures,fitSelectedRecord,recordLevel,hoverSource,hoverLayer,getDetailMap:()=>detailMap,getDetailView:()=>detailView,spokeSource,selectDetailEvent,layoutDetailLabels,getDetailOverlays:()=>detailOverlays,getMainSpokes:()=>mainSpokeOverlays,layoutSpokes,markerForRecord,showMainSpokes,mainSpokeSource,areaAt,spokePanShift,featureCountry,matchesPoint,recordPointKeys,pointFeatures};
}catch(e){console.error('Miller map unavailable',e);root.classList.remove('basemap-ready');root.classList.add('basemap-failed')}}else{root.classList.add('basemap-failed')}

if(!realReady){
 const fallbackChoose=choose;
 choose=function(key,id,options){
  if(!id&&findLocalSite(grandDebatParent,key)&&data.filter(row=>visible(row)&&matchesArea(row,key)).length===1){
   fallbackChoose(grandDebatParent.map_key,GRAND_DEBAT,options);
   selectSidebarEvent(grandDebatParent,key,{animatePoint:false});
   return;
  }
  fallbackChoose(key,id,options);
 };
 const restoreFallbackProgramme=()=>{
  const params=new URLSearchParams(location.hash.slice(1));
  if(isOstAssembliesShortcut(params)){showOstAssemblies();return;}
  if(params.get('dwp')==='1'){
   const id=currentCardId(params.get('event')),row=id&&data.find(a=>a.id===id&&(discoverable(a)||comparisonRecord(a)));
   if(row){
    if(comparisonRecord(row))comparisonKinds.add(row.comparison_selection);
    if(!timeMatches(row))eventTime.value=proposedRecord(row)?'proposed':scheduledRecord(row)||currentEventStatus(row)==='Upcoming'?'upcoming':recentStanding(row)?'standing':'past';
    level.value='all';
    choose(row.map_key,row.id,{animateRegion:false});
    selectSidebarEvent(row,findLocalSite(row,params.get('site'))?.key,{animatePoint:false});
    return;
   }
   if(!id&&startProgramme(params.get('programme'),null,{fromShare:true}))return;
  }
  if(programmeFocus)endProgramme({focus:false});
 };
 scopedListen(window,'hashchange',restoreFallbackProgramme);requestAnimationFrame(restoreFallbackProgramme);
}
render();main.view=fit(initialView,main);world.setAttribute('viewBox',`${main.view.x} ${main.view.y} ${main.view.w} ${main.view.h}`);draw();

}
