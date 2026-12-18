/* Local-only personalized home. No saved apartment identity is sent to analytics. */
import {apartmentKey,fromRaw} from './personal-data.js?v=ui-2';

export function comparisonMonth(now=new Date()){
 const [y,m]=now.toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'}).split('-').map(Number);
 return {year:y-1,month:m,start:(y-1)*10000+m*100+1,end:m===12?y*10000+101:(y-1)*10000+(m+1)*100+1};
}
const broker=t=>t[3]===1&&Number.isFinite(t[1])&&t[1]>0;
export function monthlyBase(tx,bounds,lo=0,hi=Infinity){
 return tx.filter(t=>broker(t)&&t[0]>=bounds.start&&t[0]<bounds.end&&t[1]>=lo&&t[1]<hi).reduce((best,t)=>!best||t[1]<best[1]||t[1]===best[1]&&t[0]<best[0]?t:best,null);
}
export function recentDays(tx,bounds){
 const days=new Map();
 for(const t of tx)if(broker(t)&&t[0]>=bounds.start){if(!days.has(t[0]))days.set(t[0],[]);days.get(t[0]).push(t[1]);}
 return [...days].sort((a,b)=>b[0]-a[0]).slice(0,2).map(([d,prices])=>{prices.sort((a,b)=>a-b);const i=Math.floor(prices.length/2);return [d,prices.length%2?prices[i]:(prices[i-1]+prices[i])/2];});
}
const complex=a=>JSON.stringify([a.pr,a.g.trim(),a.d.trim(),a.n.trim(),a.j.trim()]);
const rowIdentity=(r,approx)=>({pr:r[0],g:r[1],d:r[2],n:r[3],a:r[4],j:r[5],p:approx(r[4])});
const count=rows=>rows.reduce((n,r)=>n+r[10],0);
export function matchDailyPeers(rows,index,anchor,base,bounds,approx,scope='all',range=5){
 const found=[];
 if(!base)return found;
 const lo=base[1]*(1-range/100),hi=base[1]*(1+range/100);
 for(const row of rows){
  if(row[9]!==1||row[6]<bounds.end)continue;
  const a=rowIdentity(row,approx);
  if(complex(a)===complex(anchor)||a.p!==approx(anchor.a))continue;
  if(scope!=='all'&&a.pr!==scope)continue;
  const old=monthlyBase(index.get(apartmentKey(a))||[],bounds,lo,hi);
  if(!old||old[1]<lo||old[1]>=hi)continue;
  found.push({a,row,base:old,rate:(row[7]/old[1]-1)*100});
 }
 return found.sort((x,y)=>y.row[6]-x.row[6]||y.row[7]-x.row[7]);
}

export function compareFullPeers(raw,anchor,base,bounds,approx,range=5){
 const lo=base[1]*(1-range/100),hi=base[1]*(1+range/100),out=[];
 for(const r of raw){
  const a=fromRaw(r,approx);
  if(complex(a)===complex(anchor)||a.p!==approx(anchor.a))continue;
  const prior=monthlyBase(r[5],bounds,lo,hi),latest=recentDays(r[5],bounds)[0];
  if(!prior||!latest||latest[0]<bounds.end)continue;
  out.push({a,base:prior,recent:latest,rate:(latest[1]/prior[1]-1)*100});
 }
 return out.sort((a,b)=>b.recent[0]-a.recent[0]||b.rate-a.rate);
}
const fmt=n=>Number.isFinite(n)?(n/10000).toLocaleString('ko-KR',{maximumFractionDigits:4})+'억':'—';
const pct=n=>(n>0?'+':'')+n.toFixed(1)+'%';
const date=n=>String(n).replace(/^(\d{4})(\d{2})(\d{2})$/,'$1.$2.$3');
const el=(tag,t,cls)=>{const n=document.createElement(tag);if(t!==undefined)n.textContent=t;if(cls)n.className=cls;return n;};
const note=t=>el('p',t,'pd-note');
function link(t,href,event,track){const a=el('a',t,'pd-link');a.href=href;if(event)a.addEventListener('click',()=>track(event));return a;}
function button(t,fn){const b=el('button',t,'pd-button');b.type='button';b.onclick=fn;return b;}
function section(label,action){const s=el('section',undefined,'pd-section'),h=el('div',undefined,'pd-heading');h.append(el('h2',label));if(action)h.append(action);s.append(h);const body=el('div',undefined,'pd-body');s.append(body);return [s,body];}
function stat(label,value,cls){const d=el('div',undefined,'pd-stat');d.append(el('span',label),el('strong',value,cls));return d;}
const tone=n=>n>0?'pd-up':n<0?'pd-down':'';
function areaLabel(a){return a.g+' '+a.d+' · '+a.a+'㎡ (약 '+a.p+'평)';}
export function mountDashboard(root,{ld,approx,getSaved,toggleFavorite,track=()=>{},readable=true,storageError=''}){
 const saved=getSaved(),homes=saved.home,favorites=saved.favorites,bounds=comparisonMonth(),monthLabel=bounds.year+'년 '+bounds.month+'월';
 const host=el('section',undefined,'personal-dashboard');host.setAttribute('aria-label','나의 아파트 대시보드');root.prepend(host);
 let active=true,run=0,report=null,reportState='loading',peerState='pending',scope='all',range=5,anchor=homes[0]||favorites[0],peerSeq=0,groups=new Map(),peers=[],seenHome=false,seenPeers=false;
 const registered=()=>[...getSaved().home,...getSaved().favorites];
 const cache=new Map(),loading=new Map();
 const loadCity=async(a)=>{
  const k=ld.cityKey(a.pr,a.g);if(cache.has(k))return cache.get(k);if(loading.has(k))return loading.get(k);
  const task=ld.load(ld.plan(a.pr,bounds.year,bounds.month,new Set([k])),()=>{},()=>active).then(raw=>{if(!raw)throw Error('cancelled');const index=new Map(raw.map(r=>[apartmentKey(fromRaw(r,approx)),r[5]]));if(registered().some(x=>ld.cityKey(x.pr,x.g)===k))cache.set(k,index);return index;}).finally(()=>loading.delete(k));
  loading.set(k,task);return task;
 };
 const hero=el('div',undefined,'pd-hero'),heroText=el('strong','오늘의 아파트 소식','pd-hero-title'),heroSub=note('새로 공개된 거래 확인 중…'),heroMetrics=el('div',undefined,'pd-hero-metrics');hero.append(el('span','나의 아파트 소식','pd-kicker'),heroText,heroSub,heroMetrics);host.append(hero);
 const [homeSection,homeBody]=section('내 아파트',link('상세보기 ›','/my-home','dashboard_my_home_click',track));
 const [peerSection,peerBody]=section('주변 아파트');
 const [favSection,favBody]=section('관심 아파트',link('전체보기 ›','/favorites','dashboard_favorites_click',track));
 host.append(homeSection,peerSection,favSection);
 if(!readable){heroSub.textContent=storageError||'등록 정보를 읽을 수 없어요.';homeBody.append(note('브라우저 저장 설정을 확인해 주세요.'));peerBody.append(note('내 아파트 또는 관심 아파트 등록 후 확인할 수 있어요.'));favBody.append(note('저장 내용을 변경하지 않았어요.'));return ()=>host.remove();}
 const dailyRows=()=>report?.rows?.filter(r=>r[9]===1)||[];
 const matches=items=>{const keys=new Set(items.map(apartmentKey));return dailyRows().filter(r=>keys.has(apartmentKey(rowIdentity(r,approx))));};
 function paintHero(peerStatus=peerState){
  peerState=peerStatus;
  const available=reportState==='ready',h=matches(homes),f=matches(getSaved().favorites),distinct=new Map();
  for(const r of [...h,...f,...peers.map(p=>p.row)])distinct.set(JSON.stringify(r),r);
  const peerReady=peerStatus==='ready',empty=!homes.length&&!favorites.length;
  heroText.textContent=empty?'내 아파트부터 등록해 보세요':available?(peerReady?'새로 공개된 실거래 '+count([...distinct.values()]).toLocaleString()+'건':'등록 단지 신규 실거래 '+count([...new Map([...h,...f].map(r=>[JSON.stringify(r),r])).values()]).toLocaleString()+'건'):'오늘의 아파트 소식';
  heroSub.textContent=empty?'내 집, 주변 아파트, 관심 단지를 매일 한눈에':available?report.date+' 수집본 · 직전 수집 대비 · 중개거래'+(!peerReady&&anchor?' · 주변 집계 '+(peerStatus==='error'?'미완료':'중'):''):reportState==='loading'?'신규 공개 거래 확인 중…':'신규 공개 거래를 확인할 수 없어요.';
  heroMetrics.replaceChildren(stat('내 아파트',available?count(h)+'건':'—'),stat('주변 아파트',available&&peerReady?count(peers.map(p=>p.row))+'건':'—'),stat('관심 아파트',available?count(f)+'건':'—'));
 }
 function paintSaved(body,items,isHome){
  body.replaceChildren();
  if(!items.length){body.append(note(isHome?'등록한 내 아파트가 없어요.':'관심 아파트를 추가하면 새로운 실거래를 바로 확인할 수 있어요.'),link(isHome?'+ 내 아파트 등록':'+ 관심 아파트 등록',isHome?'/my-home':'/favorites',isHome?'dashboard_my_home_click':'dashboard_favorites_click',track));return;}
  const hitKeys=new Set(matches(items).map(r=>apartmentKey(rowIdentity(r,approx))));
  const ordered=[...items].sort((a,b)=>Number(hitKeys.has(apartmentKey(b)))-Number(hitKeys.has(apartmentKey(a))));
  for(const a of ordered.slice(0,isHome?2:4)){
   const item=el('article',undefined,isHome?'pd-home-card':'pd-favorite-card');
   const top=el('div',undefined,'pd-item-head'),names=el('div',undefined,'pd-name');
   names.append(el('strong',a.n),note(areaLabel(a)));top.append(names);
   if(hitKeys.has(apartmentKey(a)))top.append(el('span','신규','pd-new'));
   item.append(top);const k=ld.cityKey(a.pr,a.g),tx=cache.get(k)?.get(apartmentKey(a)),days=tx?recentDays(tx,bounds):[],latest=days[0],previous=days[1];
   if(latest){const price=el('div',undefined,'pd-price');price.append(el('strong',fmt(latest[1])));if(previous){const diff=(latest[1]/previous[1]-1)*100;price.append(el('span',pct(diff),tone(diff)));}item.append(price,note(date(latest[0])+' 계약 · 최신 계약일 중위가'+(previous?' · 직전 거래일 대비':'')));
    if(isHome&&(!a.bought||latest[0]>=Number(a.bought.replace(/-/g,'')))){const diff=(latest[1]/a.purchase-1)*100;const summary=el('div',undefined,'pd-home-metrics');summary.append(stat('내 매수가',fmt(a.purchase)),stat('매수가 대비',pct(diff),tone(diff)));item.append(summary);}
   }else item.append(note(groups.get(k)==='error'?'거래 조회 실패':cache.has(k)?monthLabel+' 이후 중개거래 없음':'최근 거래가 조회 중…'));
   body.append(item);
  }
  if(items.length>(isHome?2:4))body.append(link('등록한 '+items.length+'개 단지 전체보기 ›',isHome?'/my-home':'/favorites',isHome?'dashboard_my_home_click':'dashboard_favorites_click',track));
 }
 function afterFavoriteToggle(a){
  paintSaved(favBody,getSaved().favorites,false);paintHero();
  if(getSaved().favorites.some(x=>apartmentKey(x)===apartmentKey(a))){
   loadCity(a).catch(()=>groups.set(ld.cityKey(a.pr,a.g),'error')).finally(()=>{if(active)paintSaved(favBody,getSaved().favorites,false);});
  }
 }
 function paintPeers(){
  peerBody.replaceChildren();
  if(!anchor){peerBody.append(note('거리와 관계없이 같은 가격대·평형의 단지를 비교해요.'),link('내 아파트 등록 ›','/my-home','dashboard_my_home_click',track));return;}
  const controls=el('div',undefined,'pd-peer-controls');const unique=[...new Map(registered().map(a=>[apartmentKey(a),a])).values()];
  if(unique.length>1){const select=el('select');select.setAttribute('aria-label','비교 기준 아파트');unique.forEach(a=>{const o=el('option',a.n+' '+a.a+'㎡');o.value=apartmentKey(a);select.append(o);});select.value=apartmentKey(anchor);select.onchange=()=>{anchor=unique.find(a=>apartmentKey(a)===select.value);track('dashboard_peer_filter');refreshPeers();};controls.append(select);}
  else controls.append(el('strong',anchor.n+' '+anchor.a+'㎡'));
  const select=el('select');select.setAttribute('aria-label','비교 지역');for(const [v,t] of [['all','수도권 전체'],['seoul','서울'],['gyeonggi','경기'],['incheon','인천']]){const o=el('option',t);o.value=v;select.append(o);}select.value=scope;select.onchange=()=>{scope=select.value;track('dashboard_peer_filter');refreshPeers();};controls.append(select);
  const priceRange=el('select');priceRange.setAttribute('aria-label','비교 가격 범위');for(const n of [5,10,20]){const o=el('option','±'+n+'%');o.value=String(n);priceRange.append(o);}priceRange.value=String(range);priceRange.onchange=()=>{range=Number(priceRange.value);track('dashboard_peer_filter');refreshPeers();};controls.append(priceRange);
  peerBody.append(controls,note(monthLabel+' 거래 기준 · 동일 평형 · 직거래 제외'));
 }
 async function refreshPeers(){
  const seq=++peerSeq;peers=[];paintPeers();paintHero(anchor?'pending':'ready');
  if(!anchor)return;
  const a=anchor,output=el('div',undefined,'pd-peer-results');output.append(note('비교 기준가 확인 중…'));peerBody.append(output);
  const current=()=>active&&seq===peerSeq;
  try{
   const ix=await loadCity(a);if(!current())return;
   const base=monthlyBase(ix.get(apartmentKey(a))||[],bounds);
   if(!base){output.replaceChildren(note(monthLabel+' 동일 면적 중개거래가 없어 가격대 비교를 할 수 없어요.'));paintHero('error');return;}
   const lo=base[1]*(1-range/100),hi=base[1]*(1+range/100);
   output.replaceChildren(note('기준가 '+fmt(base[1])+' · '+fmt(lo)+' 이상 ~ '+fmt(hi)+' 미만'));
   const area=approx(a.a),size=area<=20?'le20':area<=26?'21to26':area<=34?'27to34':'ge35';
   const filters={province:scope,year:bounds.year,month:bounds.month,lo:String(lo/10000),hi:String(hi/10000),q:'',direct:false,sizes:[size],regions:[],householdMin:'all',buildingAgeBand:'all'};
   const full=link('평형대 전체 상승률 검색 ›',window.LandShare.shareSearch(filters),'dashboard_peer_search',track);
   const all=el('div',undefined,'pd-full-results');
   const showAll=button('주변 아파트 전체 비교',async()=>{
    showAll.disabled=true;all.replaceChildren(note('전체 비교 조회 중…'));track('dashboard_peer_search');
    try{
     const raw=await ld.load(ld.plan(scope,bounds.year,bounds.month,new Set()),(done,total)=>{if(current()&&all.firstChild)all.firstChild.textContent='전체 비교 조회 중… '+done+' / '+total;},current);
     if(!raw||!current())return;const results=compareFullPeers(raw,a,base,bounds,approx,range);let limit=10;
     function paint(){all.replaceChildren(note('전체 비교 '+results.length+'개 · 최신 계약일순'));for(const p of results.slice(0,limit)){const row=el('article',undefined,'pd-peer-item'),head=el('div',undefined,'pd-item-head'),name=el('div',undefined,'pd-name');name.append(el('strong',p.a.n),note(areaLabel(p.a)+' · '+date(p.recent[0])+' 계약'));const star=button('',()=>{if(toggleFavorite(p.a)){setStar();afterFavoriteToggle(p.a);}});function setStar(){const saved=getSaved().favorites.some(x=>apartmentKey(x)===apartmentKey(p.a));star.textContent=saved?'★':'☆';star.setAttribute('aria-pressed',String(saved));star.setAttribute('aria-label',saved?'관심 아파트 삭제':'관심 아파트 등록');}setStar();head.append(name,star);const metrics=el('div',undefined,'pd-peer-metrics');metrics.append(stat('작년 '+bounds.month+'월 최저가',fmt(p.base[1])),stat('최근 거래가',fmt(p.recent[1])),stat('가격 차이',pct(p.rate),tone(p.rate)));row.append(head,metrics);all.append(row);}if(results.length>limit)all.append(button('더 보기',()=>{limit+=20;paint();track('dashboard_peer_more');}));if(!results.length)all.append(note('조건에 맞는 비교 대상이 없어요.'));}
     paint();
    }catch{if(current())all.replaceChildren(note('전체 비교 자료 조회 실패 · 다시 시도해 주세요.'));}finally{if(current())showAll.disabled=false;}
   });output.append(showAll,full,all);
   if(reportState!=='ready'){output.append(note(reportState==='loading'?'신규 공개 거래 확인 중…':'새로 공개된 거래를 확인할 수 없어요.'));paintHero(reportState==='loading'?'pending':'error');return;}
   const candidates=dailyRows().filter(r=>r[6]>=bounds.end&&approx(r[4])===area&&(scope==='all'||r[0]===scope)&&complex(rowIdentity(r,approx))!==complex(a));
   const districts=[...new Map(candidates.map(r=>[ld.cityKey(r[0],r[1]),rowIdentity(r,approx)])).values()];
   const msg=note('신규 거래의 전년도 가격 확인 중…');output.append(msg);
   const idx=new Map(),wanted=new Set(candidates.map(r=>apartmentKey(rowIdentity(r,approx))));let done=0,failed=0,pos=0;
   async function worker(){while(current()&&pos<districts.length){const item=districts[pos++];try{const rows=await loadCity(item);for(const [k,v] of rows)if(wanted.has(k))idx.set(k,v);}catch{failed++;}done++;if(current())msg.textContent='전년도 가격 확인 중… '+done+' / '+districts.length;}}
   await Promise.all(Array.from({length:Math.min(3,districts.length)},worker));if(!current())return;
   peers=matchDailyPeers(dailyRows(),idx,a,base,bounds,approx,scope,range);
   msg.textContent=failed?'일부 지역 자료 조회 실패 · 확인된 '+count(peers.map(p=>p.row))+'건만 표시':'신규 공개 거래 '+count(peers.map(p=>p.row))+'건';
   const list=el('div',undefined,'pd-peer-list');
   let limit=4;
   function paintList(){list.replaceChildren();for(const p of peers.slice(0,limit)){const row=el('article',undefined,'pd-peer-item'),head=el('div',undefined,'pd-item-head'),name=el('div',undefined,'pd-name');name.append(el('strong',p.a.n),note(areaLabel(p.a)+' · '+date(p.row[6])+' 계약'));const star=button('',()=>{if(toggleFavorite(p.a)){setStar();afterFavoriteToggle(p.a);}});function setStar(){const saved=getSaved().favorites.some(x=>apartmentKey(x)===apartmentKey(p.a));star.textContent=saved?'★':'☆';star.setAttribute('aria-pressed',String(saved));star.setAttribute('aria-label',saved?'관심 아파트 삭제':'관심 아파트 등록');}setStar();head.append(name,star);const metrics=el('div',undefined,'pd-peer-metrics');metrics.append(stat('작년 '+bounds.month+'월 최저가',fmt(p.base[1])),stat('이번 공개 거래가',fmt(p.row[7])),stat('가격 차이',pct(p.rate),tone(p.rate)));row.append(head,metrics);list.append(row);}if(peers.length>limit)list.append(button('더 보기',()=>{limit+=10;paintList();track('dashboard_peer_more');}));}
   paintList();output.append(list);
   if(!peers.length&&!failed)output.append(note('조건에 맞는 새로 공개된 거래가 없어요.'));
   paintHero(failed?'error':'ready');
   if(!failed&&!seenPeers){seenPeers=true;track('dashboard_peer_view');}
  }catch{if(current()){output.replaceChildren(note('비교 자료 조회 실패'),button('다시 확인',refreshPeers));paintHero('error');}}
 }
 async function load(){
  const token=++run;await ld.refreshLive();if(!active||token!==run)return;
  // Recent published report, independent of public market filters.
  const info=ld.liveInfo(),ref=(info.manifest?.daily_reports||[]).filter(window.LandDaily.validRef).sort((a,b)=>b.collected_at.localeCompare(a.collected_at))[0];
  const items=[...homes,...favorites];paintSaved(homeBody,homes,true);paintSaved(favBody,favorites,false);
  if(info.state!=='published')heroSub.textContent='최신 자료 확인 실패 · 이전 공개 자료일 수 있어요.';
  const jobs=[...new Map(items.map(a=>[ld.cityKey(a.pr,a.g),a])).values()];
  (async()=>{for(const a of jobs){if(!active)return;try{await loadCity(a);}catch{groups.set(ld.cityKey(a.pr,a.g),'error');}if(active){paintSaved(homeBody,homes,true);paintSaved(favBody,getSaved().favorites,false);}}})();
  // Show comparison immediately while daily report is fetched.
  if(anchor)refreshPeers();
  try{if(!ref)throw Error('no report');const next=await window.LandDaily.getReport(ref,location.origin);if(!active||token!==run)return;if(!next.compared_partitions)throw Error('no compared partitions');report=next;reportState='ready';}catch{if(!active||token!==run)return;reportState='error';}
  paintSaved(homeBody,homes,true);paintSaved(favBody,getSaved().favorites,false);refreshPeers();
  if(!seenHome){seenHome=true;track('personal_dashboard_view');}
 }
 paintHero();paintSaved(homeBody,homes,true);paintSaved(favBody,favorites,false);paintPeers();if(!homes.length&&!favorites.length){heroMetrics.replaceChildren(stat('내 아파트','미등록'),stat('주변 아파트','미등록'),stat('관심 아파트','미등록'));track('personal_dashboard_view');return ()=>host.remove();}load().catch(()=>{if(active){reportState='error';paintHero('error');}});
 return ()=>{active=false;run++;peerSeq++;host.remove();};
}
