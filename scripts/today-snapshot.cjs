'use strict';
// Build a small data-only snapshot from the same validated dataset as the SEO reports.
const {rank}=require('./generate-seo-reports.cjs');
const crypto=require('node:crypto');
const P=['seoul','gyeonggi','incheon'], labels={seoul:'서울',gyeonggi:'경기',incheon:'인천'};
const THEMES=[['seoul',6,7],['seoul',8,9],['seoul',9,10],['gyeonggi',5,6],['gyeonggi',7,8],['incheon',4,5]];
const date=n=>String(n).replace(/^(\d{4})(\d{2})(\d{2})$/,'$1.$2.$3');
const money=n=>(n/10000).toLocaleString('ko-KR',{maximumFractionDigits:4})+'억';
const pct=n=>(n>0?'+':'')+n.toFixed(1)+'%';
const num=n=>n.toLocaleString('ko-KR');
const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dateOK=n=>Number.isInteger(n)&&n>=20230101&&n<=20991231&&Math.floor(n/100)%100>=1&&Math.floor(n/100)%100<=12&&n%100>=1&&n%100<=31;
const str=x=>typeof x==='string'&&x.length>0&&x.length<=300;
const countOK=n=>Number.isSafeInteger(n)&&n>=0;
const amt=n=>Number.isFinite(n)&&n>0;
const regionOK=p=>P.includes(p);
const compact=x=>({p:x.pr,city:x.g,dong:x.d,name:x.n,area:x.a,base:x.b[1],peak:x.p[1],base_date:x.b[0],peak_date:x.p[0],rise:x.rise});
const cmp=(a,b)=>b.count-a.count||a.name.localeCompare(b.name,'ko');
function buildSnapshot(rows,ld,manifest=null,daily=null){
 const latest=rows.reduce((n,r)=>r[5].reduce((m,t)=>Math.max(m,t[0]),n),0);
 if(!dateOK(latest))throw Error('Today: no valid data');
 const month=Math.floor(latest/100), months=new Map(), cities=new Map(), complexes=new Map(), recent=[];
 const grouped=Object.fromEntries(P.map(p=>[p,rows.filter(r=>r[6]===p)]));
 for(const [g,d,n,a,j,tx,p] of rows){
  if(!regionOK(p))throw Error('Today: invalid province');
  const city=ld.cityKey(p,g).slice(p.length+1);
  for(const t of tx){
   const ym=Math.floor(t[0]/100);
   if(!months.has(ym))months.set(ym,{seoul:0,gyeonggi:0,incheon:0});
   months.get(ym)[p]++;
   if(ym!==month)continue;
   const c=JSON.stringify([p,city]),k=JSON.stringify([p,g,d,n,j]);
   if(!cities.has(c))cities.set(c,{p,name:city,count:0});
   if(!complexes.has(k))complexes.set(k,{p,city:g,dong:d,name:n,count:0});
   cities.get(c).count++;complexes.get(k).count++;
   if(t[3]===1)recent.push({p,city:g,city_key:city,dong:d,name:n,area:a,date:t[0],price:t[1]});
  }
 }
 const cityRank=[...cities.values()].sort(cmp),aptRank=[...complexes.values()].sort(cmp);
 const allRank=rank(rows,ld,202509);
 const cityTop=cityRank.filter(x=>x.count===cityRank[0]?.count),aptTop=aptRank.filter(x=>x.count===aptRank[0]?.count);
 const riseTop=allRank.length?allRank.filter(x=>x.rise===allRank[0].rise).map(compact):[];
 const regionRanks=P.map(p=>{const local=aptRank.filter(x=>x.p===p);return {p,city:cityRank.filter(x=>x.p===p).slice(0,5),aptTop:local.filter(x=>x.count===local[0]?.count),rise:rank(grouped[p],ld,202509).slice(0,5).map(compact)}});
 recent.sort((a,b)=>b.date-a.date||b.price-a.price||a.name.localeCompare(b.name,'ko'));
 const latestTrades=P.flatMap(p=>{const city=cityRank.find(x=>x.p===p);return recent.filter(x=>x.p===p&&x.city_key===city?.name).slice(0,3)});
 const snapshot={schema:1,source:manifest?'MOLIT':'bundled',collected_at:manifest?.collected_at||null,latest_contract:latest,month,months:[...months].sort((a,b)=>a[0]-b[0]).slice(-6).map(([ym,counts])=>({ym,...counts})),cityTop,aptTop,riseTop,regionRanks,latestTrades,topics:THEMES.map(([p,lo,hi])=>({p,lo,hi,rank:rank(grouped[p],ld,202509,lo*10000,hi*10000).slice(0,5).map(compact)})),daily};
 if(!validSnapshot(snapshot))throw Error('Today: invalid generated snapshot');
 return snapshot;
}
function validSnapshot(s){
 const city=x=>x&&regionOK(x.p)&&str(x.name)&&countOK(x.count)&&x.count>0;
 const apt=x=>city(x)&&str(x.city)&&str(x.dong);
 const rise=x=>x&&regionOK(x.p)&&str(x.city)&&str(x.dong)&&str(x.name)&&amt(x.area)&&amt(x.base)&&amt(x.peak)&&Number.isFinite(x.rise)&&Math.abs(x.rise-(x.peak/x.base-1)*100)<1e-8&&dateOK(x.base_date)&&Math.floor(x.base_date/100)===202509&&dateOK(x.peak_date)&&Math.floor(x.peak_date/100)>202509;
 const trade=x=>x&&regionOK(x.p)&&str(x.city)&&str(x.dong)&&str(x.name)&&amt(x.area)&&amt(x.price)&&dateOK(x.date);
 const array=(x,max,fn)=>Array.isArray(x)&&x.length<=max&&x.every(fn);
 return !!s&&s.schema===1&&['MOLIT','bundled'].includes(s.source)&&(s.source==='bundled'?s.collected_at===null:typeof s.collected_at==='string'&&Number.isFinite(Date.parse(s.collected_at)))&&dateOK(s.latest_contract)&&s.month===Math.floor(s.latest_contract/100)&&array(s.months,6,x=>x&&Number.isInteger(x.ym)&&x.ym>=202301&&x.ym<=s.month&&x.ym%100>=1&&x.ym%100<=12&&P.every(p=>countOK(x[p])))&&s.months.length>0&&s.months.at(-1).ym===s.month&&array(s.cityTop,100,city)&&s.cityTop.length>0&&array(s.aptTop,1000,apt)&&s.aptTop.length>0&&array(s.riseTop,1000,rise)&&array(s.regionRanks,3,x=>x&&regionOK(x.p)&&array(x.city,5,y=>city(y)&&y.p===x.p)&&(x.aptTop===undefined||array(x.aptTop,1000,y=>apt(y)&&y.p===x.p))&&array(x.rise,5,y=>rise(y)&&y.p===x.p))&&s.regionRanks.length===3&&new Set(s.regionRanks.map(x=>x.p)).size===3&&array(s.latestTrades,9,x=>trade(x)&&Math.floor(x.date/100)===s.month)&&array(s.topics,6,x=>x&&THEMES.some(([p,l,h])=>x.p===p&&x.lo===l&&x.hi===h)&&array(x.rank,5,y=>rise(y)&&y.p===x.p&&y.base>=x.lo*10000&&y.base<x.hi*10000))&&s.topics.length===6&&new Set(s.topics.map(x=>[x.p,x.lo,x.hi].join(':'))).size===6&&(s.daily===null||s.daily&&/^\d{4}-\d{2}-\d{2}$/.test(s.daily.date)&&array(s.daily.trades,5,trade));
}
async function readDaily(manifest,read){
 try{
 const ref=manifest?.daily_reports?.[0];
 if(!ref||!/^[a-f0-9]{64}$/.test(ref.sha256)||ref.path!=='data/live/daily-'+ref.sha256.slice(0,24)+'.json')return null;
 const raw=await read(ref.path);
 if(crypto.createHash('sha256').update(raw).digest('hex')!==ref.sha256)throw Error('Daily checksum');
 const report=JSON.parse(raw);
 if(report.schema!==1||report.source!=='MOLIT'||report.date!==ref.date||report.collected_at!==ref.collected_at||!report.compared_partitions||!Array.isArray(report.rows))return null;
 return {date:report.date,trades:report.rows.filter(r=>r[9]===1).sort((a,b)=>b[6]-a[6]||b[7]-a[7]).slice(0,5).map(r=>({p:r[0],city:r[1],dong:r[2],name:r[3],area:r[4],date:r[6],price:r[7]}))};
 }catch{return null;}
}
function link(p,lo=0,hi='',city=''){
 const f={province:p,year:2025,month:9,lo:String(lo),hi:String(hi),q:'',direct:false,sizes:['le20','21to26','27to34','ge35'],regions:city?[p+':'+city]:[],householdMin:'all',buildingAgeBand:'all'};
 return '/search?'+new URLSearchParams({filters:JSON.stringify(f)});
}
function a(href,label,p,type,id=type,cls=''){return '<a class="'+esc(cls)+'" href="'+esc(href)+'" data-today-topic="'+esc(type)+'" data-province="'+esc(p)+'" data-content-id="'+esc(id)+'">'+esc(label)+'</a>'}
function riseRows(rows){return rows.length?'<ol class="daily-static-list">'+rows.map(r=>'<li><span><strong>'+esc(r.name)+'</strong><small>'+esc(r.city+' · '+r.area+'㎡')+'</small><small>'+esc(money(r.base)+' → '+money(r.peak))+'</small></span><strong class="daily-static-rise">'+pct(r.rise)+'</strong></li>').join('')+'</ol>':'<p class="daily-note">비교 가능한 거래 없음</p>'}
function tradesRows(rows){return rows.length?rows.map(r=>'<div class="daily-recent-row"><div><strong>'+esc(r.name)+'</strong><small>'+esc(r.dong+' · '+r.area+'㎡')+'</small></div><div><strong>'+money(r.price)+'</strong><small>'+date(r.date)+'</small></div></div>').join(''):'<p class="daily-note">공개 중개거래 없음</p>'}
function renderToday(s,province='seoul'){
 if(!validSnapshot(s))throw Error('Invalid Today snapshot');
 province=province==='all'||P.includes(province)?province:'seoul';
 const scope=province==='all'?P:[province],scopeLabel=province==='all'?'수도권':labels[province],rr=s.regionRanks.filter(x=>scope.includes(x.p)), local=rr[0];
 const tied=(rows,key)=>rows.filter(x=>x[key]===rows[0]?.[key]);
 const cityTop=province==='all'?s.cityTop:tied(local.city,'count'),aptTop=province==='all'?s.aptTop:local.aptTop??s.aptTop.filter(x=>x.p===province),riseTop=province==='all'?s.riseTop:tied(local.rise,'rise');
 const month=s.month%100,year=Math.floor(s.month/100),curr=s.months.at(-1),total=scope.reduce((n,p)=>n+curr[p],0);
 const tabs='<nav class="daily-province-tabs" aria-label="오늘의 부동산 지역">'+[...P,'all'].map(p=>'<a href="/today?today_region='+p+'" data-today-topic="region_select" data-province="'+p+'" data-content-id="region_select"'+(province===p?' aria-current="page"':'')+'>'+ (p==='all'?'수도권':labels[p])+'</a>').join('')+'</nav>';
 const formatTime=s.collected_at?new Date(s.collected_at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}):'빌드 보유 자료';
 const win=(rows,label,value,detail,cls)=>'<div class="daily-leader '+cls+'"><span class="daily-leader-label">'+esc(label+(rows.length>1?' (공동)':''))+'</span>'+(rows.length?'<strong class="daily-leader-number">'+esc(value(rows[0]))+'</strong>'+rows.slice(0,5).map(detail).join('')+(rows.length>5?'<small>동률 '+rows.length+'개</small>':''):'<small>비교 가능한 자료 없음</small>')+'</div>';
 const leaders='<div class="daily-leaders daily-leaders-three">'+win(cityTop,month+'월 거래량 1위 지역',x=>num(x.count)+'건',r=>a(link(r.p,0,'',r.name),labels[r.p]+' '+r.name,r.p,'city_volume','volume_leader','daily-leader-name')+'<small>'+scopeLabel+' 시·군·구 · 직거래 포함</small>','daily-leader-volume')+win(aptTop,month+'월 거래량 1위 아파트',x=>num(x.count)+'건',r=>'<strong class="daily-leader-name">'+esc(r.name)+'</strong><small>'+esc(labels[r.p]+' '+r.city+' '+r.dong)+'</small><small>전체 면적 · 직거래 포함</small>','daily-leader-volume')+win(riseTop,scopeLabel+' 상승률 1위',x=>pct(x.rise),r=>a('/ranking-'+r.p+'.html',r.name+' · '+r.area+'㎡',r.p,'rise_leader','rise_leader','daily-leader-name')+'<small>'+esc(labels[r.p]+' '+r.city+' · '+money(r.base)+' → '+money(r.peak))+'</small><small>2025년 9월 계약 기준 · 이후 최고가 · 직거래 제외</small>','daily-leader-rise')+'</div>';
 const monthly='<div class="daily-market-hero"><span>'+year+'년 '+month+'월 '+scopeLabel+' 신고 거래</span><strong>'+num(total)+'건</strong><small>취소 제외 · 직거래 포함 · 계약월 기준</small></div><div class="daily-market-totals">'+scope.map(p=>'<div><small>'+labels[p]+'</small><strong>'+num(curr[p])+'건</strong></div>').join('')+'</div><h3>'+scopeLabel+' 월별 실거래량</h3><div class="daily-static-months">'+s.months.map(x=>{let n=scope.reduce((sum,p)=>sum+x[p],0),max=Math.max(...s.months.map(y=>scope.reduce((sum,p)=>sum+y[p],0)),1);return '<div><span>'+Math.floor(x.ym/100)+'.'+String(x.ym%100).padStart(2,'0')+'</span><span class="daily-month-bar"><span style="width:'+Math.round(100*n/max)+'%"></span></span><strong>'+num(n)+'건</strong></div>'}).join('')+'</div>';
 const topics='<section class="daily-topics"><h3>가격대별 상승률 TOP 5</h3><p class="daily-note">2025년 9월 계약 기준 · 이후 최고가 · 직거래 제외 · 하한 이상, 상한 미만</p><div class="daily-topic-grid">'+s.topics.filter(x=>scope.includes(x.p)).map(x=>'<div class="daily-rank-card"><h4>'+esc(labels[x.p]+' '+x.lo+'~'+x.hi+'억')+'</h4>'+riseRows(x.rank)+a(link(x.p,x.lo,x.hi),'전체 상승률 보기 →',x.p,'price_band',x.p+'_'+x.lo+'_'+x.hi)+'</div>').join('')+'</div></section>';
 const regions='<h3>'+month+'월 거래량 많은 지역</h3><div class="daily-rank-grid">'+rr.map(x=>'<div class="daily-rank-card"><h4>'+labels[x.p]+'</h4>'+x.city.map((r,i)=>'<div class="daily-rank-row"><span class="daily-rank-number">'+(i+1)+'</span>'+a(link(x.p,0,'',r.name),r.name,x.p,'city_volume')+'<span class="daily-rank-count">'+num(r.count)+'건</span></div>').join('')+'</div>').join('')+'</div><h3>지역별 상승률 TOP 5</h3><div class="daily-rank-grid">'+rr.map(x=>'<div class="daily-rank-card"><h4>'+labels[x.p]+'</h4>'+riseRows(x.rise)+a('/ranking-'+x.p+'.html','전체 순위 보기 →',x.p,'region_rank')+'</div>').join('')+'</div>';
 const recent='<h3>거래량 1위 지역 최근 실거래</h3><p class="daily-note">각 시·도 이번 달 거래량 1위 지역 · 중개거래 최신 계약일순</p><div class="daily-rank-grid">'+scope.map(p=>'<div class="daily-rank-card"><h4>'+esc(labels[p]+' '+(s.regionRanks.find(x=>x.p===p)?.city[0]?.name||''))+'</h4>'+tradesRows(s.latestTrades.filter(r=>r.p===p))+'</div>').join('')+'</div>';
 const daily=s.daily&&s.daily.trades.some(r=>scope.includes(r.p))?'<section class="daily-static-brief"><h3>새로 공개된 거래</h3><p class="daily-note">'+esc(s.daily.date)+' 검증 수집본 비교 · 정정 포함 가능 · 중개거래 사례</p>'+tradesRows(s.daily.trades.filter(r=>scope.includes(r.p)))+'</section>':'';
 return '<div data-today-static="1" data-today-province="'+province+'"><div class="daily-heading"><h2>오늘의 부동산</h2><a href="/today?today_region='+province+'" data-today-refresh>새로 확인</a></div>'+tabs+'<p class="daily-note">최근 수집 '+esc(formatTime)+' · 최신 계약일 '+date(s.latest_contract)+(s.source==='bundled'?' · 이전 보유 자료':'')+'</p>'+leaders+'<section class="daily-market">'+monthly+'</section>'+topics+'<section class="daily-market">'+regions+recent+'</section>'+daily+'<p>'+a('/apartment-rankings.html','전체 지역·가격대별 분석 보기 →','all','report_hub')+'</p></div>';
}
function renderHome(template,s,province='seoul',view='today'){
 const old='<section class="panel" id="today-panel" aria-label="오늘의 부동산" hidden></section>';
 if(!template.includes(old))throw Error('Today template marker missing');
 const updated=s.collected_at?new Date(Date.parse(s.collected_at)+9*3600000).toISOString().slice(0,10).replace(/-/g,'/'):date(s.latest_contract).replace(/\./g,'/')+' (이전 보유 자료)';
 const html=template.replace(old,'<section class="panel" id="today-panel" aria-label="오늘의 부동산">'+renderToday(s,province)+'</section>').replace('<section class="panel" id="search">','<section class="panel" id="search" hidden>').replace(/(<span id="data-updated-date"[^>]*>)[^<]*(<\/span>)/,(_,a,b)=>a+esc(updated)+b);
 if(view==='today')return html;
 const path={search:'/search',buy:'/buy',home:'/my-home',favorites:'/favorites'}[view];if(!path)return html;
 let page=html.replace('id="today-panel" aria-label="오늘의 부동산">','id="today-panel" aria-label="오늘의 부동산" hidden>').replace('data-personal-tab="today" aria-current="page"','data-personal-tab="today"').replace('data-personal-tab="'+view+'"','data-personal-tab="'+view+'" aria-current="page"').replace('rel="canonical" href="https://land-updown.vercel.app/"','rel="canonical" href="https://land-updown.vercel.app'+path+'"');
 if(view==='search')page=page.replace('id="search" hidden','id="search"');
 return page;
}
module.exports={buildSnapshot,validSnapshot,readDaily,renderToday,renderHome};
