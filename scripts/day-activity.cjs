'use strict';
const {createHash}=require('node:crypto');
const P=['seoul','gyeonggi','incheon'], labels={seoul:'서울',gyeonggi:'경기',incheon:'인천',all:'수도권'};
const date=n=>String(n).replace(/^(\d{4})(\d{2})(\d{2})$/,'$1.$2.$3');
const money=n=>(n/10000).toLocaleString('ko-KR',{maximumFractionDigits:4})+'억';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const byCount=(a,b)=>b.count-a.count||a.name.localeCompare(b.name,'ko');
function contractDays(rows,latest){
 const days=new Map(), cutoff=new Date(Date.UTC(Math.floor(latest/10000),Math.floor(latest/100)%100-1,latest%100)-13*86400000);
 const min=+cutoff.toISOString().slice(0,10).replace(/-/g,'');
 for(const [city,dong,name,area,j,tx,p] of rows){
  if(!P.includes(p))continue;
  const old=tx.filter(t=>t[3]===1).slice().sort((a,b)=>a[0]-b[0]);let hi=-Infinity,lo=Infinity,i=0;
  for(const t of old){
   if(t[0]<min) {hi=Math.max(hi,t[1]);lo=Math.min(lo,t[1]);continue;}
   while(i<old.length&&old[i][0]<t[0]){hi=Math.max(hi,old[i][1]);lo=Math.min(lo,old[i][1]);i++;}
   if(t[0]>latest)continue;
   if(!days.has(t[0]))days.set(t[0],Object.fromEntries(P.map(p=>[p,[]])));
   const kind=Number.isFinite(hi)?t[1]>hi?'high':t[1]<lo?'low':'':'';
   days.get(t[0])[p].push({p,city,dong,name,area,price:t[1],floor:t[2],kind});
  }
 }
 return [...days].sort((a,b)=>b[0]-a[0]).map(([day,groups])=>({day,regions:P.map(p=>{
   const r=groups[p],c=new Map(),a=new Map();
   for(const t of r){const ck=t.city,ak=JSON.stringify([t.city,t.dong,t.name]);if(!c.has(ck))c.set(ck,{name:t.city,count:0,p});if(!a.has(ak))a.set(ak,{name:t.name,city:t.city,dong:t.dong,count:0,p});c.get(ck).count++;a.get(ak).count++;}
   const sorted=r.slice().sort((x,y)=>y.price-x.price||x.name.localeCompare(y.name,'ko'));
   const high=sorted.filter(t=>t.kind==='high'),low=sorted.filter(t=>t.kind==='low');
   return {p,count:r.length,high:high.length,low:low.length,cities:[...c.values()].sort(byCount).slice(0,10),apartments:[...a.values()].sort(byCount).slice(0,10),trades:sorted.slice(0,12),highTrades:high.slice(0,10),lowTrades:low.slice(0,10)};
 })}));
}
function validDays(ds,latest){
 const positive=n=>Number.isSafeInteger(n)&&n>=0, str=x=>typeof x==='string'&&x.length<=300;
 const trade=t=>t&&P.includes(t.p)&&str(t.city)&&str(t.dong)&&str(t.name)&&Number.isFinite(t.area)&&t.area>0&&Number.isFinite(t.price)&&t.price>0&&(t.floor===null||Number.isFinite(t.floor))&&['','high','low'].includes(t.kind);
 const rank=t=>t&&P.includes(t.p)&&str(t.name)&&positive(t.count)&&t.count>0;
 return Array.isArray(ds)&&ds.length<=14&&ds.every(d=>d&&Number.isInteger(d.day)&&d.day<=latest&&d.day>=20200101&&Array.isArray(d.regions)&&d.regions.length===3&&new Set(d.regions.map(g=>g.p)).size===3&&d.regions.every(g=>P.includes(g.p)&&positive(g.count)&&positive(g.high)&&positive(g.low)&&g.high+g.low<=g.count&&['cities','apartments'].every(k=>Array.isArray(g[k])&&g[k].length<=10&&g[k].every(rank))&&['trades','highTrades','lowTrades'].every(k=>Array.isArray(g[k])&&g[k].length<=12&&g[k].every(trade))));
}
function renderActivity(s,province,requested){
 const ds=s.contract_days||[], wanted=String(requested||''), selected=ds.find(d=>String(d.day)===wanted)||(!wanted?ds[0]:null);
 const scope=province==='all'?P:[province], label=labels[province];
 const tabs='<nav class="daily-province-tabs" aria-label="지역">'+[...P,'all'].map(p=>'<a href="/today?today_region='+p+(selected?'&amp;contract_day='+selected.day:'')+'"'+(p===province?' aria-current="page"':'')+'>'+labels[p]+'</a>').join('')+'</nav>';
 const url=(day,id='')=>'/today?today_region='+province+'&contract_day='+day+(id?'#'+id:'');
 const button=(payload)=>'<button type="button" class="land-element-share" aria-label="공유하기" data-land-share="'+esc(JSON.stringify(payload))+'">공유</button>';
 const collected=s.collected_at?new Date(s.collected_at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}):'이전 보유 자료';
 let html='<div data-today-static="1" data-today-province="'+province+'" data-daily-layout="2"><div class="daily-heading"><h2>오늘의 부동산</h2><a href="/today?today_region='+province+'">새로 확인</a></div>'+tabs+'<p class="daily-note">최근 수집 '+esc(collected)+' · 최신 계약일 '+date(s.latest_contract)+'</p><div data-daily-insert></div>';
 if(!selected)return html+'<p class="daily-note">'+(wanted?'공유된 계약일 자료는 현재 제공되지 않아요.':'일별 공개 기록을 확인 중이에요.')+'</p><p><a href="/today?today_region='+province+'">최신 계약일 보기</a> · <a href="/market.html">월별 시장 동향</a></p></div>';
 const groups=selected.regions.filter(g=>scope.includes(g.p)),total=groups.reduce((n,g)=>n+g.count,0), high=groups.reduce((n,g)=>n+g.high,0),low=groups.reduce((n,g)=>n+g.low,0);
 const index=ds.indexOf(selected);
 const subtitle=date(selected.day)+' 계약 · '+label+' · 중개거래';
 const foot='국토부 실거래 · 수집 '+collected+' · 신고 지연 반영 가능';
 const share=(title,lines,id,type)=>button({title,subtitle,lines,foot,url:'https://land-updown.vercel.app'+url(selected.day,id),type});
 const head=(title,lines,id,type)=>'<div class="daily-heading"><h3>'+esc(title)+'</h3>'+share(title,lines,id,type)+'</div>';
 html+='<section class="daily-market" id="contract-summary"><div class="daily-heading"><h3>계약일별 실거래</h3>'+share('계약일별 실거래',[label+' '+total+'건',...selected.regions.map(g=>labels[g.p]+' '+g.count+'건')],'contract-summary','daily_summary')+'</div><div class="daily-date-nav">'+(ds[index+1]?'<a href="'+url(ds[index+1].day)+'" aria-label="이전 계약일">‹</a>':'<span>‹</span>')+'<strong>'+date(selected.day)+'</strong>'+(ds[index-1]?'<a href="'+url(ds[index-1].day)+'" aria-label="다음 계약일">›</a>':'<span>›</span>')+'</div><div class="daily-market-hero"><span>'+label+' 현재 확인된 중개거래</span><strong>'+total.toLocaleString('ko-KR')+'건</strong><small>신고 지연으로 추가·변경될 수 있어요.</small></div><div class="daily-market-totals">'+selected.regions.map(g=>'<div><small>'+labels[g.p]+'</small><strong>'+g.count+'건</strong></div>').join('')+'</div><div class="daily-metrics"><div><strong>'+high+'건</strong><small>이전 최고 초과</small></div><div><strong>'+low+'건</strong><small>이전 최저 미만</small></div></div><p class="daily-note">이전 확인된 동일 단지·면적 중개거래 비교 · 역대 최고가 보장 아님</p></section>';
 const ranks=(title,key,id)=>{const items=groups.flatMap(g=>g[key]).sort(byCount).slice(0,10);return '<section class="daily-market" id="'+id+'">'+head(title,items.slice(0,8).map(r=>r.name+' · '+r.count+'건'),id,'daily_rank')+(items.length?items.map((r,i)=>'<div class="daily-rank-row"><span class="daily-rank-number">'+(items.findIndex(v=>v.count===r.count)+1)+'</span><span>'+esc(labels[r.p]+' '+r.name)+(r.city?' <small>'+esc(r.city)+'</small>':'')+'</span><strong>'+r.count+'건</strong></div>').join(''):'<p>확인된 거래 없음</p>')+'</section>';};
 const deals=(title,key,id)=>{const items=groups.flatMap(g=>g[key]).sort((a,b)=>b.price-a.price).slice(0,12);return '<section class="daily-market" id="'+id+'">'+head(title,items.slice(0,6).map(r=>r.name+' · '+r.area+'㎡ · '+money(r.price)),id,'daily_trades')+(items.length?items.map((r,i)=>{const tid=id+'-'+createHash('sha256').update(JSON.stringify([selected.day,r.p,r.city,r.dong,r.name,r.area,r.price,r.floor])).digest('hex').slice(0,16)+'-'+items.slice(0,i).filter(x=>JSON.stringify(x)===JSON.stringify(r)).length;return '<article class="daily-trade" id="'+tid+'"><div><strong>'+esc(r.name)+'</strong><small>'+esc(labels[r.p]+' '+r.city+' '+r.dong)+'</small></div><div><strong>'+money(r.price)+'</strong><small>'+r.area+'㎡ · '+esc(r.floor??'미상')+'층</small></div>'+share(r.name+' 실거래',[money(r.price)+' · '+r.area+'㎡ · '+(r.floor??'미상')+'층',labels[r.p]+' '+r.city+' '+r.dong],tid,'daily_trade')+'</article>';}).join(''):'<p>확인된 해당 거래 없음</p>')+'</section>';};
 return html+require('./insights.cjs').feature(s)+ranks('거래량 많은 지역 TOP 10','cities','daily-regions')+ranks('거래량 많은 아파트 TOP 10','apartments','daily-apartments')+deals('최고가 거래 TOP 12','trades','daily-prices')+deals('이전 최고 초과 거래','highTrades','daily-high')+deals('이전 최저 미만 거래','lowTrades','daily-low')+'<p><a href="/market.html">월별 시장 동향 보기 →</a> · <a href="/apartment-rankings.html">가격대별 상승률 보기 →</a></p></div>';
}
module.exports={contractDays,validDays,renderActivity};
