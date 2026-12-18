import {mountDashboard} from './personal-dashboard.js?v=20261218-07';
import {mountBuy} from './buy-ui-web.js?v=20261218-06';
import {loadHouseholds,complexMetadataLabel} from './household-data.js?v=20261215-07';
import {apartmentKey,apartmentIdentity,fromRaw,parseSaved,purchaseAmount,tradeStats,gain,peerDefaults,purchaseMonthBounds,comparePeers,upsertHome,sortFavorites} from './personal-data.js?v=ui-2';
const $=id=>document.getElementById(id), root=$('personal-web'), search=$('search'), bridge=window.landWebBridge;
const STORE='land_updown_web_personal_v1', cap=30, ld=LandData, approx=bridge.approx;
let data={favorites:[],home:[]},storageError='',tab=null,generation=0,editing=null,picking=false,peerOptions=new Map(),peerLimits=new Map(),peerCache=new Map(),statsCache=new Map(),peerSeen=new Set(),snapshotVersion='';
let disposeDaily=null,disposeBuy=null,buyEntry=null;const allOpen=new Set();let favoriteSort='added';try{const s=localStorage.getItem('land_updown_favorite_sort_v1');if(['added','name','recent','price'].includes(s))favoriteSort=s;}catch{}
let savedRaw=null,storageReadable=false;try{savedRaw=localStorage.getItem(STORE);data=parseSaved(savedRaw);storageReadable=true;}catch{storageError='저장 정보를 읽지 못했어요. 브라우저 저장 설정을 확인해 주세요.';}
const track=(n,params)=>window.landEvent?.(n,params);
const fmt=n=>(n/10000).toLocaleString('ko-KR',{maximumFractionDigits:4})+'억';
const signed=n=>(n>0?'+':n<0?'−':'')+fmt(Math.abs(n));
const pct=n=>(n>0?'+':'')+n.toFixed(1)+'%';
const date=n=>String(n).replace(/^(\d{4})(\d{2})(\d{2})$/,'$1.$2.$3');
const asOf=()=>Number(ld.latestDate('2026.12.02').replace(/\./g,''))||0;
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
const button=(text,fn,cls='pw-button')=>{const n=el('button',text,cls);n.type='button';n.onclick=fn;return n;};
const para=(text,cls='pw-muted')=>el('p',text,cls);
const title=(text,tag='h3')=>el(tag,text);
const key=apartmentKey;
const place=a=>ld.labels[a.pr]+' '+a.g+' '+a.d+(a.j?' · 지번 '+a.j:'')+' · 전용 '+a.a+'㎡ · 약 '+a.p+'평';
// Enrich only the visible caption, never the saved apartment identity.
function personalComplexCaption(a,session){
 const node=para(place(a)),meta=el('span');meta.title='출처: 한국부동산원 공동주택 단지 식별정보 · 사용승인일 기준';node.append(meta);
 loadHouseholds().then(index=>{if(session!==generation||!node.isConnected)return;const label=complexMetadataLabel(index,a);meta.textContent=label?' · '+label:'';}).catch(()=>{});
 return node;
}
const has=(kind,a)=>data[kind].some(x=>key(x)===key(a));
function save(next,event){if(!storageReadable)return false;try{if(localStorage.getItem(STORE)!==savedRaw){storageError='다른 화면에서 등록 정보가 변경됐어요. 새로고침 후 다시 시도해 주세요.';return false;}const serialized=JSON.stringify(next);localStorage.setItem(STORE,serialized);savedRaw=serialized;data=next;storageError='';track(event);return true;}catch{storageError='저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요.';return false;}}
function updateStars(){document.querySelectorAll('[data-favorite-index]').forEach(b=>{const r=bridge.getResult(+b.dataset.favoriteIndex);if(!r)return;const a=fromResult(r),saved=has('favorites',a);b.textContent=saved?'★':'☆';b.setAttribute('aria-pressed',String(saved));b.setAttribute('aria-label',saved?'관심 아파트 삭제':'관심 아파트 등록');b.title=b.getAttribute('aria-label');b.disabled=!storageReadable;});document.querySelectorAll('[data-home-index]').forEach(b=>{const r=bridge.getResult(+b.dataset.homeIndex);if(!r)return;const saved=has('home',fromResult(r));b.setAttribute('aria-pressed',String(saved));b.setAttribute('aria-label',saved?'내 아파트 수정':'내 아파트 등록');b.title=b.getAttribute('aria-label');b.disabled=!storageReadable;});}
const fromResult=r=>apartmentIdentity({pr:r.province,g:r.gu,d:r.dong,n:r.name,j:r.j,a:r.area,p:approx(r.area)});
function toggle(a){const exists=has('favorites',a);if(!exists&&data.favorites.length>=cap){alert('관심 아파트는 최대 30개까지 등록할 수 있어요.');return false;}const next={...data,favorites:exists?data.favorites.filter(x=>key(x)!==key(a)):[...data.favorites,apartmentIdentity(a)]};const ok=save(next,exists?'favorite_remove':'favorite_add');if(!ok)alert(storageError);updateStars();return ok;}
function registerResult(r){
 if(!storageReadable){alert(storageError);return;}
 const a=fromResult(r),existing=data.home.find(x=>key(x)===key(a));
 if(!existing&&data.home.length>=cap){alert('내 아파트는 최대 30개까지 등록할 수 있어요.');return;}
 if(document.querySelector('.pw-home-dialog'))return;
 track('search_my_home_click');
 const dialog=el('dialog',undefined,'personal-web pw-home-dialog');
 dialog.setAttribute('aria-label',existing?'내 아파트 수정':'내 아파트 등록');
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 document.body.append(dialog);
 homeForm(dialog,existing||a,()=>dialog.close(),()=>{clearCaches();updateStars();dialog.close();});
 dialog.showModal();
}
window.landPersonal={toggleResult:r=>toggle(fromResult(r)),registerResult};window.addEventListener('land-results-rendered',updateStars);updateStars();
function metric(label,value,sub){const d=el('div',undefined,'pw-metric');d.append(para(label),el('strong',value));if(sub)d.append(para(sub));return d;}
function select(options,value){const s=el('select');for(const [v,t] of options){const o=el('option',t);o.value=v;s.append(o);}s.value=value;return s;}
function field(label,input){const l=el('label');l.append(el('span',label),input);return l;}
function loadDistrict(a,active){return ld.load(ld.plan(a.pr,Math.min(...ld.years[a.pr]),1,new Set([ld.cityKey(a.pr,a.g)])),()=>{},active);}
function clearCaches(){statsCache.clear();peerCache.clear();}
function defaultPicker(kind){return storageReadable&&(kind==='home'||kind==='favorites')&&data[kind].length===0;}
function syncTab(){
 const next=LandRoute.tab(new URL(location.href));
 if(next===tab&&next==='search')return;
 if(next===tab)return;
 if(disposeBuy){disposeBuy();disposeBuy=null;}if(disposeDaily){disposeDaily();disposeDaily=null;}tab=next;generation++;picking=defaultPicker(tab);editing=null;peerSeen.clear();peerOptions.clear();peerLimits.clear();clearCaches();
 search.hidden=tab!=='search';root.hidden=tab==='search'||tab==='today';$('today-panel').hidden=tab!=='today';
 for(const a of document.querySelectorAll('[data-personal-tab]')){if(a.dataset.personalTab===tab)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');}
 if(tab==='today'){const parent=$('today-panel');const disposeMarket=window.LandDaily.mount(parent,ld,{favorites:()=>data.favorites});const disposeDashboard=mountDashboard(parent,{ld,approx,getSaved:()=>data,toggleFavorite:toggle,track,readable:storageReadable,storageError});disposeDaily=()=>{disposeDashboard();disposeMarket();};}else if(tab==='buy'){track('buy_analysis_view');const entry=buyEntry;buyEntry=null;disposeBuy=mountBuy(root,{ld,approx,fallback:'2026.12.02',naver:a=>bridge.naverLink({province:a.pr,gu:a.g,dong:a.d,name:a.n,area:a.a,j:a.j}),getFavorites:()=>data.favorites,toggleFavorite:toggle,track,initialMode:entry?.mode,initialApartment:entry?.a});}else if(tab!=='search'){root.classList.remove('buy-ui');track(tab==='home'?'my_home_view':'favorite_view');render();}else{updateStars();bridge.ensureSearch();}
}
window.addEventListener('popstate',syncTab);
function picker(container){
 const box=el('div',undefined,'pw-box'),heading=el('div',undefined,'pw-heading');box.id='pw-apartment-picker';heading.append(title('아파트 찾기'),button('닫기',()=>{picking=false;render();}));box.append(heading);
 const province=select([['seoul','서울'],['gyeonggi','경기'],['incheon','인천']],'seoul'),region=select([['','시·군·구 선택']],'');const query=el('input');query.placeholder='단지명 또는 법정동';query.type='search';
 function districts(){region.replaceChildren(...[['','시·군·구 선택'],...ld.districtsFor(province.value).map(x=>[x.key,x.label])].map(([v,t])=>{const o=el('option',t);o.value=v;return o;}));}
 districts();const results=el('div'),status=para('');let token=0;
 const go=button('단지 검색',async()=>{if(!region.value||!query.value.trim()){status.textContent='지역과 단지명을 입력해 주세요.';return;}const id=++token,session=generation;go.disabled=true;results.replaceChildren();status.textContent='검색 중…';try{await ld.refreshLive();const raw=await ld.load(ld.plan(province.value,Math.min(...ld.years[province.value]),1,new Set([region.value])),()=>{},()=>id===token&&session===generation);if(!raw||id!==token||session!==generation)return;const term=query.value.replace(/\s/g,'').toLowerCase();const found=raw.map(r=>fromRaw(r,approx)).filter(a=>(a.g+a.d+a.n).replace(/\s/g,'').toLowerCase().includes(term)).sort((a,b)=>a.n.localeCompare(b.n,'ko')||a.a-b.a);status.textContent=found.length+'개 면적';let limit=40;function show(){results.replaceChildren();for(const a of found.slice(0,limit)){const row=button('',()=>{if(tab==='home'){editing=a;picking=false;render();}else if(toggle(a)){picking=false;render();}},'pw-pick');row.append(el('strong',a.n),para(place(a)));row.disabled=has(tab,a);if(row.disabled)row.append(para('등록됨'));results.append(row);}if(found.length>limit)results.append(button('더 보기',()=>{limit+=40;show();}));}show();}catch{if(id===token)status.textContent='조회 실패. 다시 시도해 주세요.';}finally{if(id===token)go.disabled=false;}});
 const reset=()=>{token++;go.disabled=false;results.replaceChildren();status.textContent='';};province.onchange=()=>{reset();districts()};region.onchange=reset;query.oninput=reset;query.onkeydown=e=>{if(e.key==='Enter')go.click()};
 const form=el('div',undefined,'pw-controls');form.append(field('시·도',province),field('시·군·구',region),field('단지 검색',query),go);box.append(form,status,results);container.append(box);
}
function homeForm(container,a,onCancel=()=>{editing=null;picking=defaultPicker(tab);render();},onSaved=()=>{editing=null;clearCaches();updateStars();render();}){
 const box=el('div',undefined,'pw-box'),h=el('div',undefined,'pw-heading');h.append(title(a.purchase?'내 아파트 수정':'내 아파트 등록'),button('취소',onCancel));box.append(h,title(a.n,'h4'),para(place(a)));
 const price=el('input');price.type='number';price.min='.0001';price.step='.0001';price.value=a.purchase?String(a.purchase/10000):'';price.placeholder='예: 9.4';
 const bought=el('input');bought.type='date';bought.value=a.bought||'';bought.max=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'});const msg=para('');
 const go=button('저장하기',()=>{const p=purchaseAmount(price.value);if(p===null||!purchaseMonthBounds(bought.value)||bought.value>bought.max){msg.textContent='매수가와 올바른 계약일을 입력해 주세요.';return;}const exists=has('home',a);if(!exists&&data.home.length>=cap){msg.textContent='최대 30개까지 등록할 수 있어요.';return;}if(save(upsertHome(data,a,p,bought.value),exists?'my_home_edit':'my_home_add')){onSaved();}else msg.textContent=storageError;});
 const form=el('div',undefined,'pw-controls');form.append(field('내 매수가 (억 원)',price),field('매수 계약일',bought),go);box.append(form,msg);container.append(box);
}
function peerPanel(a,v,container,session){const section=el('section',undefined,'pw-compare');section.setAttribute('aria-label','비슷한 가격대 비교');container.append(section);peerContent(a,v,section,session);}
function peerContent(a,v,container,session){
 const id=key(a),bounds=purchaseMonthBounds(a.bought),opts=peerOptions.get(id)||peerDefaults,box=el('div',undefined,'pw-peer');box.append(title('비슷한 가격대 비교'));
 container.append(box);if(!bounds||!v||v.recent[0]<bounds.end||bounds.year<Math.min(...ld.years[a.pr])){box.append(para('매수 계약월과 다음 달 이후 중개 거래가 확인되면 비교할 수 있어요.'));return;}
 const region=select([['province','동일 시·도'],['district','동일 시·군·구'],['all','수도권 전체']],opts.region),area=select([['band','동일 평형대'],['exact','동일 전용면적'],['all','전체 평형']],opts.area),range=select([['1000','±1,000만 원'],['2000','±2,000만 원'],['5000','±5,000만 원'],['10000','±1억 원']],String(opts.range));
 const controls=el('div',undefined,'pw-controls');controls.append(field('지역',region),field('면적',area),field('매수가 범위',range),button('조건 적용',()=>{const next={region:region.value,area:area.value,range:+range.value};if(JSON.stringify(next)===JSON.stringify(opts))return;peerOptions.set(id,next);peerLimits.set(id,3);track('peer_filter_change');render();}));controls.hidden=true;const change=button('조건 변경',()=>{controls.hidden=!controls.hidden;change.setAttribute('aria-expanded',String(!controls.hidden));});change.setAttribute('aria-expanded','false');box.append(para(bounds.year+'년 '+bounds.month+'월 · '+fmt(Math.max(0,a.purchase-opts.range))+'~'+fmt(a.purchase+opts.range)+' (하한 이상, 상한 미만) · '+region.selectedOptions[0].textContent+' · '+area.selectedOptions[0].textContent+' · 직거래 제외'),change,controls);
 const output=el('div');box.append(output);const sig=JSON.stringify([id,a.purchase,a.bought,v.recent,opts,asOf(),snapshotVersion]);
 function show(r){if(session!==generation)return;output.replaceChildren();if(!r){output.append(para('매수월 다음 달 이후 내 아파트의 중개 거래를 확인하지 못했어요.'));return;}if(!peerSeen.has(sig)){peerSeen.add(sig);track('peer_comparison_view');}if(r.total>1){const rank=el('div',undefined,'pw-rank');rank.append(para('비교 대상 내 최고가 기준 상승률 순위'),el('strong',r.rank+'위 / '+r.total+'개 · 상위 '+r.percent.toFixed(1)+'%'),para('내 아파트 '+pct(r.ownRate)+' · 매수월 다음 달 이후 최고가 '+fmt(r.ownPeak[1])+' ('+date(r.ownPeak[0])+')'));output.append(rank);}else output.append(para('조건에 맞는 다른 비교 대상이 없어요.'));
 const higher=el('section',undefined,'pw-higher pw-higher-fixed');higher.append(title('나보다 많이 오른 아파트 '+r.higher.length+'개','h4'));if(r.total>1&&!r.higher.length)higher.append(para('내 아파트보다 상승률이 높은 비교 대상이 없어요.'));output.append(higher);const limit=peerLimits.get(id)||3;for(const p of r.higher.slice(0,limit)){const row=el('div',undefined,'pw-peer-row'),h=el('div',undefined,'pw-heading'),n=el('div');const nameRow=el('div',undefined,'pw-peer-name');const naver=button('↗',()=>{const href=bridge.naverLink({province:p.pr,gu:p.g,dong:p.d,name:p.n,area:p.a,j:p.j});track('peer_naver_click');window.open(href,'_blank','noopener,noreferrer');},'pw-naver-link');naver.setAttribute('aria-label',p.n+' 네이버부동산 열기 (새 창)');naver.title='네이버부동산 열기';nameRow.append(title(p.n,'h4'),naver);n.append(nameRow,personalComplexCaption(p,session));const b=button(has('favorites',p)?'★':'☆',()=>{if(toggle(p)){b.textContent=has('favorites',p)?'★':'☆';b.setAttribute('aria-pressed',String(has('favorites',p)));b.setAttribute('aria-label',has('favorites',p)?'관심 아파트 삭제':'관심 아파트 등록');}},'web-star');b.setAttribute('aria-pressed',String(has('favorites',p)));b.setAttribute('aria-label',has('favorites',p)?'관심 아파트 삭제':'관심 아파트 등록');h.append(n,el('strong',pct(p.rate),'pw-up'),b);const metrics=el('div',undefined,'pw-metrics');metrics.append(metric('당시 거래가',fmt(p.base[1]),date(p.base[0])),metric('이후 최고가',fmt(p.peak[1]),date(p.peak[0])),metric('내 집 대비','+'+p.diff.toFixed(1)+'%p'));row.append(h,metrics);higher.append(row);}
 if(r.higher.length>limit)higher.append(button('더 보기 ('+(r.higher.length-limit)+'개 남음)',()=>{peerLimits.set(id,limit+30);track('peer_more_view');show(r);}));
 const all=el('details',undefined,'pw-higher');all.append(el('summary','전체 비교 순위 '+r.total+'개 보기'));all.open=allOpen.has(id);const list=el('div');all.append(list);let allLimit=30;const paint=()=>{list.replaceChildren();for(const [i,p] of r.all.slice(0,allLimit).entries()){const line=el('div',undefined,'pw-heading pw-all-row');line.append(el('span',(i+1)+'위 · '+(p.isOwn?'내 아파트 · ':'')+p.n+' · 전용 '+p.a+'㎡'),el('strong',pct(p.rate),p.rate>=0?'pw-up':'pw-down'));list.append(line);}if(r.all.length>allLimit)list.append(button('더 보기',()=>{allLimit+=30;track('peer_more_view');paint();}));};if(all.open)paint();all.addEventListener('toggle',()=>{if(all.open){if(!allOpen.has(id))track('peer_all_view');allOpen.add(id);paint();}else allOpen.delete(id);});output.append(all);

 }
 if(peerCache.has(sig)){show(peerCache.get(sig));return;}
 const progress=para('비교 데이터를 조회 중이에요…');progress.setAttribute('role','status');output.append(progress);
 (async()=>{try{const plan=ld.plan(opts.region==='all'?'all':a.pr,bounds.year,bounds.month,new Set(opts.region==='district'?[ld.cityKey(a.pr,a.g)]:[]));const raw=await ld.load(plan,(n,total)=>{if(session===generation)progress.textContent='비교 데이터 조회 중 · '+n+' / '+total;},()=>session===generation);if(!raw||session!==generation)return;const r=comparePeers(raw,a,opts,approx,ld.matchTrades,true);peerCache.set(sig,r);show(r);}catch{if(session===generation){output.replaceChildren(para('일부 실거래 자료를 불러오지 못해 비교 결과를 계산하지 못했어요. 비교 대상이 없다는 뜻은 아니에요.'),button('다시 시도',()=>{peerCache.clear();render();}));}}})();
}
function card(a,v,box,session){
 if(!v){box.append(para('해당 기간의 비교 가능한 중개 거래가 없어요.'));return;}
 box.append(button('공개 실거래 공유',()=>LandShare.show({title:a.n+' 실거래',subtitle:place(a),lines:['최근 거래가 '+fmt(v.recent[1])+' · '+date(v.recent[0])],foot:'국토부 실거래 · 개인 매수가 및 보유 정보 제외',url:LandShare.buyApartment(a),type:'public_apartment'}),'land-element-share'));
 if(tab==='home'){const g=gain(v.recent[1],a.purchase);box.append(para('최근 실거래 기준 예상 가격 차이'),el('strong',signed(g.amount)+' ('+pct(g.rate)+')',g.amount>=0?'pw-gain pw-up':'pw-gain pw-down'));const metrics=el('div',undefined,'pw-metrics');metrics.append(metric('매수가',fmt(a.purchase)),metric('최근 거래가',fmt(v.recent[1]),date(v.recent[0])),metric('매수 후 최고가',fmt(v.peak[1]),date(v.peak[0])));box.append(metrics);peerPanel(a,v,box,session);}
 else{const metrics=el('div',undefined,'pw-metrics');metrics.append(metric('최근 거래가',fmt(v.recent[1]),date(v.recent[0])),metric('1년 최고가',v.yearHigh?fmt(v.yearHigh[1]):'거래 없음',v.yearHigh?date(v.yearHigh[0]):''),metric('1년 최저가',v.yearLow?fmt(v.yearLow[1]):'거래 없음',v.yearLow?date(v.yearLow[0]):''));box.append(metrics);}
}
async function render(){
 if(tab==='search'||tab==='buy')return;const session=++generation,kind=tab;root.replaceChildren();const heading=el('div',undefined,'pw-heading');const add=button('+ 아파트 추가',()=>{editing=null;picking=!picking;render();});add.setAttribute('aria-expanded',String(picking));if(picking)add.setAttribute('aria-controls','pw-apartment-picker');heading.append(title((kind==='home'?'내 아파트':'관심 아파트')+' · '+data[kind].length+'개','h2'),add);root.append(heading);const toolbar=el('div',undefined,'pw-list-toolbar');if(kind==='favorites'&&data[kind].length)toolbar.append(button('예산별 비교',()=>{buyEntry={mode:'compare'};LandRoute.navigate('buy');}));
 let sortControl;if(kind==='favorites'&&data[kind].length>1){sortControl=select([['added','등록순'],['name','단지명순'],['recent','최근 거래순'],['price','최근 가격 높은 순']],favoriteSort);sortControl.className='pw-favorite-sort';sortControl.setAttribute('aria-label','관심 아파트 정렬');sortControl.onchange=()=>{favoriteSort=sortControl.value;try{localStorage.setItem('land_updown_favorite_sort_v1',favoriteSort);}catch{}track('favorite_sort');render();};toolbar.append(sortControl);}
 if(data[kind].length){toolbar.append(button('거래 다시 확인',()=>{clearCaches();ld.refreshLive(true).then(render);}));root.append(toolbar);}const status=para('');status.hidden=true;status.setAttribute('role','status');root.append(status);if(storageError)root.append(para(storageError));if(picking)picker(root);if(editing)homeForm(root,editing);

 
 const pending=[],sortStats={};for(const a of data[kind]){const box=el('article',undefined,'pw-box pw-saved-card'),h=el('div',undefined,'pw-heading pw-saved-head');const nameRow=el('div',undefined,'pw-peer-name pw-saved-name');nameRow.append(title(a.n));if(kind==='favorites'||kind==='home'){const naver=button('↗',()=>{const href=bridge.naverLink({province:a.pr,gu:a.g,dong:a.d,name:a.n,area:a.a,j:a.j});if(kind==='home')track('my_home_naver_click');else track('favorite_naver_click');window.open(href,'_blank','noopener,noreferrer');},'pw-naver-link');naver.setAttribute('aria-label',a.n+' 네이버부동산 열기 (새 창)');naver.title='네이버부동산 열기';nameRow.append(naver);}h.append(nameRow);const actions=el('div',undefined,'pw-actions');if(kind==='favorites')actions.append(button('매수 적정가 비교',()=>{buyEntry={mode:'price',a};LandRoute.navigate('buy');}));if(kind==='home')actions.append(button('수정',()=>{picking=false;editing=a;render();root.scrollIntoView({block:'start'});}));actions.append(button('삭제',()=>{if(!confirm('등록 정보를 삭제할까요?'))return;if(save({...data,[kind]:data[kind].filter(x=>key(x)!==key(a))},kind==='home'?'my_home_remove':'favorite_remove')){if(defaultPicker(kind)){editing=null;picking=true;}clearCaches();updateStars();render();}else alert(storageError);}));h.append(actions);box.append(h,personalComplexCaption(a,session));if(kind==='home')box.append(para('매수 계약일 '+(a.bought||'미입력')));const body=el('div');body.append(para('거래 조회 중…'));box.append(body);root.append(box);pending.push([a,body,box]);}

 await ld.refreshLive();if(session!==generation)return;const nextVersion=ld.liveInfo().manifest?.collected_at||'bundled';if(nextVersion!==snapshotVersion){clearCaches();snapshotVersion=nextVersion;}if(data[kind].length&&ld.liveInfo().state!=='published'){status.hidden=false;status.textContent='최신 자료 확인 실패 · '+ld.dataDateLabel('2026.12.02');}const groups=new Map();for(const [a,b] of pending){const k=ld.cityKey(a.pr,a.g);if(!groups.has(k))groups.set(k,[]);groups.get(k).push([a,b]);}
 for(const group of groups.values()){if(session!==generation)return;try{const k=ld.cityKey(group[0][0].pr,group[0][0].g);let rows=statsCache.get(k);if(!rows){const raw=await loadDistrict(group[0][0],()=>session===generation);if(!raw||session!==generation)return;rows=new Map(raw.map(r=>[key(fromRaw(r,approx)),r[5]]));statsCache.set(k,rows);}for(const [a,b] of group){const tx=rows.get(key(a)),value=tx?tradeStats(tx,asOf(),kind==='home'?a.bought:''):null;sortStats[key(a)]={value};b.replaceChildren();card(a,value,b,session);}}catch{if(session===generation)for(const [,b] of group)b.replaceChildren(para('거래 조회에 실패했어요.'),button('다시 시도',render));}}
 if(session===generation&&kind==='favorites'&&favoriteSort!=='added'){const boxes=new Map(pending.map(([a,b,box])=>[key(a),box]));for(const a of sortFavorites(data[kind],sortStats,favoriteSort))root.append(boxes.get(key(a)));}
}
syncTab();


