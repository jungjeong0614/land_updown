'use strict';
// Build a small data-only snapshot from the same validated dataset as the SEO reports.
const {rank}=require('./generate-seo-reports.cjs');
const crypto=require('node:crypto');
const {contractDays,validDays,renderActivity}=require('./day-activity.cjs');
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
 const prior=month%100===1?month-89:month-1;
 const baseline=months.get(prior-100);
 const snapshot={yearAgo:baseline?{ym:prior-100,...baseline}:null,schema:1,source:manifest?'MOLIT':'bundled',collected_at:manifest?.collected_at||null,latest_contract:latest,month,months:[...months].sort((a,b)=>a[0]-b[0]).slice(-6).map(([ym,counts])=>({ym,...counts})),cityTop,aptTop,riseTop,regionRanks,latestTrades,contract_days:contractDays(rows,latest),topics:THEMES.map(([p,lo,hi])=>({p,lo,hi,rank:rank(grouped[p],ld,202509,lo*10000,hi*10000).slice(0,5).map(compact)})),daily};
 if(!validSnapshot(snapshot))throw Error('Today: invalid generated snapshot');
 return snapshot;
}
function validSnapshot(s){
 const city=x=>x&&regionOK(x.p)&&str(x.name)&&countOK(x.count)&&x.count>0;
 const apt=x=>city(x)&&str(x.city)&&str(x.dong);
 const rise=x=>x&&regionOK(x.p)&&str(x.city)&&str(x.dong)&&str(x.name)&&amt(x.area)&&amt(x.base)&&amt(x.peak)&&Number.isFinite(x.rise)&&Math.abs(x.rise-(x.peak/x.base-1)*100)<1e-8&&dateOK(x.base_date)&&Math.floor(x.base_date/100)===202509&&dateOK(x.peak_date)&&Math.floor(x.peak_date/100)>202509;
 const trade=x=>x&&regionOK(x.p)&&str(x.city)&&str(x.dong)&&str(x.name)&&amt(x.area)&&amt(x.price)&&dateOK(x.date);
 const array=(x,max,fn)=>Array.isArray(x)&&x.length<=max&&x.every(fn);
 return !!s&&(s.contract_days===undefined||validDays(s.contract_days,s.latest_contract))&&s.schema===1&&['MOLIT','bundled'].includes(s.source)&&(s.source==='bundled'?s.collected_at===null:typeof s.collected_at==='string'&&Number.isFinite(Date.parse(s.collected_at)))&&dateOK(s.latest_contract)&&s.month===Math.floor(s.latest_contract/100)&&array(s.months,6,x=>x&&Number.isInteger(x.ym)&&x.ym>=202301&&x.ym<=s.month&&x.ym%100>=1&&x.ym%100<=12&&P.every(p=>countOK(x[p])))&&s.months.length>0&&s.months.at(-1).ym===s.month&&array(s.cityTop,100,city)&&s.cityTop.length>0&&array(s.aptTop,1000,apt)&&s.aptTop.length>0&&array(s.riseTop,1000,rise)&&array(s.regionRanks,3,x=>x&&regionOK(x.p)&&array(x.city,5,y=>city(y)&&y.p===x.p)&&(x.aptTop===undefined||array(x.aptTop,1000,y=>apt(y)&&y.p===x.p))&&array(x.rise,5,y=>rise(y)&&y.p===x.p))&&s.regionRanks.length===3&&new Set(s.regionRanks.map(x=>x.p)).size===3&&array(s.latestTrades,9,x=>trade(x)&&Math.floor(x.date/100)===s.month)&&array(s.topics,6,x=>x&&THEMES.some(([p,l,h])=>x.p===p&&x.lo===l&&x.hi===h)&&array(x.rank,5,y=>rise(y)&&y.p===x.p&&y.base>=x.lo*10000&&y.base<x.hi*10000))&&s.topics.length===6&&new Set(s.topics.map(x=>[x.p,x.lo,x.hi].join(':'))).size===6&&(s.daily===null||s.daily&&/^\d{4}-\d{2}-\d{2}$/.test(s.daily.date)&&array(s.daily.trades,5,trade));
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
function renderToday(s,province='seoul',day=''){
 if(!validSnapshot(s))throw Error('Invalid Today snapshot');
 province=province==='all'||P.includes(province)?province:'seoul';
 return renderActivity(s,province,day);
}
function renderHome(template,s,province='seoul',view='today',day=''){
 const old='<section class="panel" id="today-panel" aria-label="오늘의 부동산" hidden></section>';
 if(!template.includes(old))throw Error('Today template marker missing');
 const updated=s.collected_at?new Date(Date.parse(s.collected_at)+9*3600000).toISOString().slice(0,10).replace(/-/g,'/'):date(s.latest_contract).replace(/\./g,'/')+' (이전 보유 자료)';
 const html=template.replace(old,'<section class="panel" id="today-panel" aria-label="오늘의 부동산">'+renderToday(s,province,day)+'</section>').replace('<section class="panel" id="search">','<section class="panel" id="search" hidden>').replace(/(<span id="data-updated-date"[^>]*>)[^<]*(<\/span>)/,(_,a,b)=>a+esc(updated)+b);
 if(view==='today')return html;
 const path={search:'/search',buy:'/buy',home:'/my-home',favorites:'/favorites'}[view];if(!path)return html;
 let page=html.replace('id="today-panel" aria-label="오늘의 부동산">','id="today-panel" aria-label="오늘의 부동산" hidden>').replace('data-personal-tab="today" aria-current="page"','data-personal-tab="today"').replace('data-personal-tab="'+view+'"','data-personal-tab="'+view+'" aria-current="page"').replace('rel="canonical" href="https://land-updown.vercel.app/"','rel="canonical" href="https://land-updown.vercel.app'+path+'"');
 const meta={search:['수도권 아파트 실거래가 상승률 비교 | 상승률 판독기','서울·경기·인천 아파트를 계약월, 매매가, 평형, 지역별로 검색하고 기준 거래 이후 최고 실거래가와 상승률을 비교하세요.'],buy:['예산별 아파트 찾기·매수 적정가 비교 | 상승률 판독기','서울·경기·인천 아파트를 예산별로 비교하고 국토교통부 실거래가를 바탕으로 매수 희망 가격과 거래 가격을 비교하세요.']}[view];
 if(meta){
  const url='https://land-updown.vercel.app'+path;
  page=page.replace(/<title>[^<]*<\/title>/,()=>'<title>'+esc(meta[0])+'</title>').replace(/(<meta name="description" content=")[^"]*(">)/,(_,a,b)=>a+esc(meta[1])+b);
  for(const [key,value] of [['og:title',meta[0]],['og:description',meta[1]],['og:url',url],['twitter:title',meta[0]],['twitter:description',meta[1]]]){
   const pattern=new RegExp('(<meta (?:property|name)="'+key+'" content=")[^"]*(">)');page=page.replace(pattern,(_,a,b)=>a+esc(value)+b);
  }
 }
 if(view==='search')page=page.replace('id="search" hidden','id="search"');
 return page;
}
module.exports={buildSnapshot,validSnapshot,readDaily,renderToday,renderHome};
