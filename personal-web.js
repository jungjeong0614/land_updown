import {apartmentKey,apartmentIdentity,fromRaw,parseSaved,purchaseAmount,tradeStats,gain,peerDefaults,purchaseMonthBounds,comparePeers} from './personal-data.js?v=peak-1';
const $=id=>document.getElementById(id), root=$('personal-web'), search=$('search'), bridge=window.landWebBridge;
const STORE='land_updown_web_personal_v1', cap=30, ld=LandData, approx=bridge.approx;
let data={favorites:[],home:[]},storageError='',tab='search',generation=0,editing=null,picking=false,peerOptions=new Map(),peerLimits=new Map(),peerCache=new Map(),statsCache=new Map(),peerSeen=new Set(),snapshotVersion='';
try{data=parseSaved(localStorage.getItem(STORE));}catch{storageError='저장 정보를 읽지 못했어요. 브라우저 저장 설정을 확인해 주세요.';}
const track=n=>window.landEvent?.(n);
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
const has=(kind,a)=>data[kind].some(x=>key(x)===key(a));
function save(next,event){try{localStorage.setItem(STORE,JSON.stringify(next));data=next;storageError='';track(event);return true;}catch{storageError='저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요.';return false;}}
function updateStars(){document.querySelectorAll('[data-favorite-index]').forEach(b=>{const r=bridge.getResult(+b.dataset.favoriteIndex);if(!r)return;const a=fromResult(r),saved=has('favorites',a);b.textContent=saved?'★':'☆';b.setAttribute('aria-pressed',String(saved));b.setAttribute('aria-label',saved?'관심 아파트 삭제':'관심 아파트 등록');});}
const fromResult=r=>apartmentIdentity({pr:r.province,g:r.gu,d:r.dong,n:r.name,j:r.j,a:r.area,p:approx(r.area)});
function toggle(a){const exists=has('favorites',a);if(!exists&&data.favorites.length>=cap){alert('관심 아파트는 최대 30개까지 등록할 수 있어요.');return false;}const next={...data,favorites:exists?data.favorites.filter(x=>key(x)!==key(a)):[...data.favorites,apartmentIdentity(a)]};const ok=save(next,exists?'favorite_remove':'favorite_add');if(!ok)alert(storageError);updateStars();return ok;}
window.landPersonal={toggleResult:r=>toggle(fromResult(r))};window.addEventListener('land-results-rendered',updateStars);updateStars();
function metric(label,value,sub){const d=el('div',undefined,'pw-metric');d.append(para(label),el('strong',value));if(sub)d.append(para(sub));return d;}
function select(options,value){const s=el('select');for(const [v,t] of options){const o=el('option',t);o.value=v;s.append(o);}s.value=value;return s;}
function field(label,input){const l=el('label');l.append(el('span',label),input);return l;}
function loadDistrict(a,active){return ld.load(ld.plan(a.pr,Math.min(...ld.years[a.pr]),1,new Set([ld.cityKey(a.pr,a.g)])),()=>{},active);}
function clearCaches(){statsCache.clear();peerCache.clear();}
function syncTab(){
 const hash=location.hash,next=hash==='#my-home'?'home':hash==='#favorites'?'favorites':'search';
 if(next===tab&&next==='search')return;
 if(next===tab)return;
 tab=next;generation++;picking=false;editing=null;peerSeen.clear();peerOptions.clear();peerLimits.clear();clearCaches();
 search.hidden=tab!=='search';root.hidden=tab==='search';
 for(const a of document.querySelectorAll('[data-personal-tab]')){if(a.dataset.personalTab===tab)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');}
 if(tab!=='search'){track(tab==='home'?'my_home_view':'favorite_view');render();}else updateStars();
}
window.addEventListener('hashchange',syncTab);
document.querySelectorAll('[data-personal-tab]').forEach(a=>a.addEventListener('click',e=>{if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;const h=new URL(a.href).hash;if(location.hash===h)return;e.preventDefault();location.hash=h;}));
function picker(container){
 const box=el('div',undefined,'pw-box'),heading=el('div',undefined,'pw-heading');heading.append(title('아파트 찾기'),button('닫기',()=>{picking=false;render();}));box.append(heading);
 const province=select([['seoul','서울'],['gyeonggi','경기'],['incheon','인천']],'seoul'),region=select([['','시·군·구 선택']],'');const query=el('input');query.placeholder='단지명 또는 법정동';query.type='search';
 function districts(){region.replaceChildren(...[['','시·군·구 선택'],...ld.districtsFor(province.value).map(x=>[x.key,x.label])].map(([v,t])=>{const o=el('option',t);o.value=v;return o;}));}
 districts();const results=el('div'),status=para('');let token=0;
 const go=button('단지 검색',async()=>{if(!region.value||!query.value.trim()){status.textContent='지역과 단지명을 입력해 주세요.';return;}const id=++token,session=generation;go.disabled=true;results.replaceChildren();status.textContent='검색 중…';try{await ld.refreshLive();const raw=await ld.load(ld.plan(province.value,Math.min(...ld.years[province.value]),1,new Set([region.value])),()=>{},()=>id===token&&session===generation);if(!raw||id!==token||session!==generation)return;const term=query.value.replace(/\s/g,'').toLowerCase();const found=raw.map(r=>fromRaw(r,approx)).filter(a=>(a.g+a.d+a.n).replace(/\s/g,'').toLowerCase().includes(term)).sort((a,b)=>a.n.localeCompare(b.n,'ko')||a.a-b.a);status.textContent=found.length+'개 면적';let limit=40;function show(){results.replaceChildren();for(const a of found.slice(0,limit)){const row=button('',()=>{if(tab==='home'){editing=a;picking=false;render();}else if(toggle(a)){picking=false;render();}},'pw-pick');row.append(el('strong',a.n),para(place(a)));row.disabled=has(tab,a);if(row.disabled)row.append(para('등록됨'));results.append(row);}if(found.length>limit)results.append(button('더 보기',()=>{limit+=40;show();}));}show();}catch{if(id===token)status.textContent='조회 실패. 다시 시도해 주세요.';}finally{if(id===token)go.disabled=false;}});
 const reset=()=>{token++;go.disabled=false;results.replaceChildren();status.textContent='';};province.onchange=()=>{reset();districts()};region.onchange=reset;query.oninput=reset;query.onkeydown=e=>{if(e.key==='Enter')go.click()};
 const form=el('div',undefined,'pw-controls');form.append(field('시·도',province),field('시·군·구',region),field('단지 검색',query),go);box.append(form,status,results);container.append(box);
}
function homeForm(container,a){
 const box=el('div',undefined,'pw-box'),h=el('div',undefined,'pw-heading');h.append(title(a.purchase?'내 아파트 수정':'내 아파트 등록'),button('취소',()=>{editing=null;render();}));box.append(h,title(a.n,'h4'),para(place(a)));
 const price=el('input');price.type='number';price.min='.0001';price.step='.0001';price.value=a.purchase?String(a.purchase/10000):'';price.placeholder='예: 9.4';
 const bought=el('input');bought.type='date';bought.value=a.bought||'';bought.max=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'});const msg=para('');
 const go=button('저장하기',()=>{const p=purchaseAmount(price.value);if(p===null||!purchaseMonthBounds(bought.value)||bought.value>bought.max){msg.textContent='매수가와 올바른 계약일을 입력해 주세요.';return;}const exists=has('home',a);if(!exists&&data.home.length>=cap){msg.textContent='최대 30개까지 등록할 수 있어요.';return;}if(save({...data,home:[...data.home.filter(x=>key(x)!==key(a)),{...apartmentIdentity(a),purchase:p,bought:bought.value}]},exists?'my_home_edit':'my_home_add')){editing=null;clearCaches();render();}else msg.textContent=storageError;});
 const form=el('div',undefined,'pw-controls');form.append(field('내 매수가 (억 원)',price),field('매수 계약일',bought),go);box.append(form,msg,para('매수 계약월은 유사 가격대 비교에 필요해요.'));container.append(box);
}
function trend(series){
 const box=el('figure',undefined,'pw-trend');box.append(el('figcaption','최근 12개월 월별 실거래 중위가 · 거래 없는 달 제외'));const vals=series.filter(x=>x.price!==null).map(x=>x.price);if(!vals.length)return box;
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 340 110');svg.setAttribute('role','img');svg.setAttribute('aria-label','월별 거래 중위가');const min=Math.min(...vals),max=Math.max(...vals),y=p=>85-(max===min?35:65*(p-min)/(max-min)),x=i=>22+27*i;
 const add=(tag,attrs,text)=>{const n=document.createElementNS(ns,tag);Object.entries(attrs).forEach(([k,v])=>n.setAttribute(k,v));if(text)n.textContent=text;svg.append(n);return n;};
 [20,50,85].forEach(v=>add('line',{x1:22,x2:319,y1:v,y2:v,stroke:'#dce3eb'}));series.forEach((v,i)=>{if(v.price===null)return;if(i&&series[i-1].price!==null)add('line',{x1:x(i-1),x2:x(i),y1:y(series[i-1].price),y2:y(v.price),stroke:'#3182f6','stroke-width':2});add('circle',{cx:x(i),cy:y(v.price),r:3,fill:'#3182f6'});});[0,5,11].forEach(i=>add('text',{x:x(i),y:105,'font-size':10,'text-anchor':'middle'},String(series[i].month).slice(2,4)+'.'+String(series[i].month).slice(4)));box.append(svg,para('최저 '+fmt(min)+' · 최고 '+fmt(max)));return box;
}
function peerPanel(a,v,container,session){
 const id=key(a),bounds=purchaseMonthBounds(a.bought),opts=peerOptions.get(id)||peerDefaults,box=el('div',undefined,'pw-peer');box.append(title('비슷한 가격에 더 많이 오른 아파트'));
 container.append(box);if(!bounds||!v||v.recent[0]<bounds.end||bounds.year<Math.min(...ld.years[a.pr])){box.append(para('매수 계약월과 다음 달 이후 중개 거래가 확인되면 비교할 수 있어요.'));return;}
 const region=select([['province','동일 시·도'],['district','동일 시·군·구'],['all','수도권 전체']],opts.region),area=select([['band','동일 평형대'],['exact','동일 전용면적'],['all','전체 평형']],opts.area),range=select([['1000','±1,000만 원'],['2000','±2,000만 원'],['5000','±5,000만 원'],['10000','±1억 원']],String(opts.range));
 const controls=el('div',undefined,'pw-controls');controls.append(field('지역',region),field('면적',area),field('매수가 범위',range),button('조건 적용',()=>{const next={region:region.value,area:area.value,range:+range.value};if(JSON.stringify(next)===JSON.stringify(opts))return;peerOptions.set(id,next);peerLimits.set(id,3);track('peer_filter_change');render();}));box.append(para(bounds.year+'년 '+bounds.month+'월 · '+fmt(Math.max(0,a.purchase-opts.range))+'~'+fmt(a.purchase+opts.range)+' (하한 이상, 상한 미만) · 직거래 제외'),controls);
 const output=el('div');box.append(output);const sig=JSON.stringify([id,a.purchase,a.bought,v.recent,opts,asOf(),snapshotVersion]);
 function show(r){if(session!==generation)return;output.replaceChildren();if(!r){output.append(para('매수월 다음 달 이후 내 아파트의 중개 거래를 확인하지 못했어요.'));return;}if(!peerSeen.has(sig)){peerSeen.add(sig);track('peer_comparison_view');}if(r.total>1){const rank=el('div',undefined,'pw-rank');rank.append(para('비교 대상 내 최고가 기준 상승률 순위'),el('strong',r.rank+'위 / '+r.total+'개 · 상위 '+r.percent.toFixed(1)+'%'),para('내 아파트 '+pct(r.ownRate)+' · 매수월 다음 달 이후 최고가 '+fmt(r.ownPeak[1])+' ('+date(r.ownPeak[0])+')'));output.append(rank);}else output.append(para('조건에 맞는 다른 비교 대상이 없어요.'));
 if(r.total>1&&!r.higher.length)output.append(para('내 아파트보다 상승률이 높은 비교 대상이 없어요.'));
 const limit=peerLimits.get(id)||3;for(const p of r.higher.slice(0,limit)){const row=el('div',undefined,'pw-peer-row'),h=el('div',undefined,'pw-heading'),n=el('div');const nameRow=el('div',undefined,'pw-peer-name');const naver=button('↗',()=>{const href=bridge.naverLink({province:p.pr,gu:p.g,dong:p.d,name:p.n,area:p.a,j:p.j});track('peer_naver_click');window.open(href,'_blank','noopener,noreferrer');},'pw-naver-link');naver.setAttribute('aria-label',p.n+' 네이버부동산 열기 (새 창)');naver.title='네이버부동산 열기';nameRow.append(title(p.n,'h4'),naver);n.append(nameRow,para(place(p)));const b=button(has('favorites',p)?'★':'☆',()=>{if(toggle(p)){b.textContent=has('favorites',p)?'★':'☆';b.setAttribute('aria-pressed',String(has('favorites',p)));b.setAttribute('aria-label',has('favorites',p)?'관심 아파트 삭제':'관심 아파트 등록');}},'web-star');b.setAttribute('aria-pressed',String(has('favorites',p)));b.setAttribute('aria-label',has('favorites',p)?'관심 아파트 삭제':'관심 아파트 등록');h.append(n,el('strong',pct(p.rate),'pw-up'),b);const metrics=el('div',undefined,'pw-metrics');metrics.append(metric('당시 거래가',fmt(p.base[1]),date(p.base[0])),metric('이후 최고가',fmt(p.peak[1]),date(p.peak[0])),metric('내 집 대비','+'+p.diff.toFixed(1)+'%p'));row.append(h,metrics);output.append(row);}
 if(r.higher.length>limit)output.append(button('더 보기 ('+(r.higher.length-limit)+'개 남음)',()=>{peerLimits.set(id,limit+30);track('peer_more_view');show(r);}));
 output.append(para('상승률 검색과 동일하게 매수월 가격 범위 내 최저 중개 거래가와 다음 달 이후 최고가를 비교해요. 내 아파트는 실제 매수가 기준이며, 내 단지의 다른 면적은 제외해요.'));
 }
 if(peerCache.has(sig)){show(peerCache.get(sig));return;}
 const progress=para('비교 데이터를 조회 중이에요…');progress.setAttribute('role','status');output.append(progress);
 (async()=>{try{const plan=ld.plan(opts.region==='all'?'all':a.pr,bounds.year,bounds.month,new Set(opts.region==='district'?[ld.cityKey(a.pr,a.g)]:[]));const raw=await ld.load(plan,(n,total)=>{if(session===generation)progress.textContent='비교 데이터 조회 중 · '+n+' / '+total;},()=>session===generation);if(!raw||session!==generation)return;const r=comparePeers(raw,a,opts,approx,ld.matchTrades);peerCache.set(sig,r);show(r);}catch{if(session===generation){output.replaceChildren(para('일부 실거래 자료를 불러오지 못해 비교 결과를 계산하지 못했어요. 비교 대상이 없다는 뜻은 아니에요.'),button('다시 시도',()=>{peerCache.clear();render();}));}}})();
}
function card(a,v,box,session){
 if(!v){box.append(para('해당 기간의 비교 가능한 중개 거래가 없어요.'));return;}
 if(tab==='home'){const g=gain(v.recent[1],a.purchase);box.append(para('최근 실거래 기준 예상 가격 차이'),el('strong',signed(g.amount)+' ('+pct(g.rate)+')',g.amount>=0?'pw-gain pw-up':'pw-gain pw-down'));const metrics=el('div',undefined,'pw-metrics');metrics.append(metric('내 매수가',fmt(a.purchase)),metric('최근 거래가',fmt(v.recent[1]),date(v.recent[0])),metric('매수 후 최고가',fmt(v.peak[1]),date(v.peak[0])));box.append(metrics);peerPanel(a,v,box,session);}
 else{const metrics=el('div',undefined,'pw-metrics');metrics.append(metric('최근 거래가',fmt(v.recent[1]),date(v.recent[0])),metric('기준월 거래',v.monthCount+'건'),metric('전월 중위가 대비',v.change===null?'비교 불가':signed(v.change)));box.append(metrics,trend(v.series));}
}
async function render(){
 if(tab==='search')return;const session=++generation,kind=tab;root.replaceChildren();const heading=el('div',undefined,'pw-heading');heading.append(title((kind==='home'?'내 아파트':'관심 아파트')+' · '+data[kind].length+'개','h2'),button('+ 아파트 추가',()=>{editing=null;picking=!picking;render();}));root.append(heading,para(kind==='home'?'매수가 대비 최근 실거래가와 유사 가격대 상승률을 비교해요.':'관심 단지의 최근 거래와 가격 변화를 모아 보세요.'));
 const status=para('자료 확인 중…');root.append(status);if(storageError)root.append(para(storageError));if(picking)picker(root);if(editing)homeForm(root,editing);
 if(!data[kind].length&&!picking&&!editing)root.append(para('등록한 아파트가 없어요. 아파트 추가 버튼으로 등록해 주세요.'));
 if(data[kind].length)root.append(button('거래 다시 확인',()=>{clearCaches();ld.refreshLive(true).then(render);}));
 const pending=[];for(const a of data[kind]){const box=el('article',undefined,'pw-box'),h=el('div',undefined,'pw-heading');h.append(title(a.n));const actions=el('div',undefined,'pw-actions');if(kind==='home')actions.append(button('수정',()=>{picking=false;editing=a;render();root.scrollIntoView({block:'start'});}));actions.append(button('삭제',()=>{if(!confirm('등록 정보를 삭제할까요?'))return;if(save({...data,[kind]:data[kind].filter(x=>key(x)!==key(a))},kind==='home'?'my_home_remove':'favorite_remove')){clearCaches();updateStars();render();}else alert(storageError);}));h.append(actions);box.append(h,para(place(a)));if(kind==='home')box.append(para('매수 계약일 '+(a.bought||'미입력')));const body=el('div');body.append(para('거래 조회 중…'));box.append(body);root.append(box);pending.push([a,body]);}
 root.append(para('직거래 제외 · 동일 일자 복수 거래는 중위가 · 등록 정보는 이 브라우저에만 저장됩니다. 표시 가격은 실제 매물가나 순수익률이 아닙니다.'));
 await ld.refreshLive();if(session!==generation)return;const nextVersion=ld.liveInfo().manifest?.collected_at||'bundled';if(nextVersion!==snapshotVersion){clearCaches();snapshotVersion=nextVersion;}status.textContent='실거래 자료 기준 · '+ld.dataDateLabel('2026.12.02');const groups=new Map();for(const [a,b] of pending){const k=ld.cityKey(a.pr,a.g);if(!groups.has(k))groups.set(k,[]);groups.get(k).push([a,b]);}
 for(const group of groups.values()){if(session!==generation)return;try{const k=ld.cityKey(group[0][0].pr,group[0][0].g);let rows=statsCache.get(k);if(!rows){const raw=await loadDistrict(group[0][0],()=>session===generation);if(!raw||session!==generation)return;rows=new Map(raw.map(r=>[key(fromRaw(r,approx)),r[5]]));statsCache.set(k,rows);}for(const [a,b] of group){const tx=rows.get(key(a));b.replaceChildren();card(a,tx?tradeStats(tx,asOf(),kind==='home'?a.bought:''):null,b,session);}}catch{if(session===generation)for(const [,b] of group)b.replaceChildren(para('거래 조회에 실패했어요.'),button('다시 시도',render));}}
}
syncTab();
