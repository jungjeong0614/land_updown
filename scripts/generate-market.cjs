'use strict';
// Build-time static report generator. No network, API keys, or extra packages.
function generate(read,paths){
  const loader=read('data-loader.js'), index=read('search-web.js');
  const ld=new Function(loader+'\nreturn LandData;')();
  const approxSource=index.match(/const approx=[^\n]+/);
  if(!approxSource)throw Error('Missing area bands');
  const approx=new Function(approxSource[0]+'\nreturn approx;')();
  const monthly=new Map(), combos=new Map();let latest=0;
  for(const path of paths){
    const raw=read(path), rows=JSON.parse(raw.slice(raw.indexOf('['),raw.lastIndexOf(']')+1));
    for(const [g,d,n,a,j,tx] of rows){
      const area=Math.floor(Number(a)), key=JSON.stringify([g.trim(),d.trim(),n.trim(),area,j.trim()]);
      if(!combos.has(key))combos.set(key,{g,n,a:area,tx:[]});
      for(const t of tx){
        if(!Number.isInteger(t[0])||!Number.isFinite(t[1])||t[1]<=0)throw Error('Invalid trade '+path);
        if(t[0]<20250101)continue;
        latest=Math.max(latest,t[0]);
        const ym=Math.floor(t[0]/100);monthly.set(ym,(monthly.get(ym)||0)+1);
        if(t[0]>=20250901)combos.get(key).tx.push(t);
      }
    }
  }
  if(!latest||!monthly.has(202501))throw Error('Incomplete Seoul dataset');
  const lastYM=Math.floor(latest/100),year=Math.floor(lastYM/100),month=lastYM%100;
  const cutoff=month===1?(year-1)*100+12:year*100+month-1;
  const compareYear=Math.floor(cutoff/100),compareMonth=cutoff%100;
  const prevYear=compareYear-1;
  const fmt=n=>Number(n).toLocaleString('ko-KR'),pct=n=>(n>0?'+':'')+n.toFixed(1)+'%',money=n=>(n/10000).toFixed(2)+'억';
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const med=xs=>{const a=xs.slice().sort((x,y)=>x-y),i=Math.floor(a.length/2);return a.length%2?a[i]:(a[i-1]+a[i])/2};
  const sum=(y,m=12)=>Array.from({length:m},(_,i)=>monthly.get(y*100+i+1)||0).reduce((n,v)=>n+v,0);
  const previous=sum(prevYear,compareMonth),current=sum(compareYear,compareMonth);
  if(!previous||!current)throw Error('Incomplete comparative period');
  const term=compareMonth===12?'연간':'1~'+compareMonth+'월';
  const delta=pct((current/previous-1)*100),date=String(latest).replace(/(\d{4})(\d{2})(\d{2})/,'$1.$2.$3');
  const monthRows=[...monthly].filter(([k])=>k<=cutoff).sort((a,b)=>a[0]-b[0]);
  const inv=ld.inventory().filter(x=>x.province!=='seoul');
  const years=[...new Set(inv.flatMap(x=>x.years.map(y=>y.year)))].sort((a,b)=>a-b);
  const latestYear=years.at(-1);
  const gy=inv.find(x=>x.province==='gyeonggi').years.find(x=>x.year===prevYear);
  if(!gy)throw Error('Missing Gyeonggi inventory');
  const matches=[];
  for(const x of combos.values()){
    x.tx.sort((a,b)=>a[0]-b[0]);const hit=ld.matchTrades(x.tx,20250901,20251001,90000,100000,true);
    if(hit){const [b,p,r]=hit;matches.push({...x,base:b[1],peak:p[1],recent:r[1],rise:(p[1]/b[1]-1)*100,rr:(r[1]/b[1]-1)*100})}
  }
  if(matches.length<10)throw Error('Insufficient reference trades');
  matches.sort((a,b)=>b.rise-a.rise||a.a-b.a||a.base-b.base);
  const group=fn=>{const m=new Map();for(const x of matches){const k=fn(x);if(!m.has(k))m.set(k,[]);m.get(k).push(x)}return [...m].map(([k,v])=>({k,n:v.length,p:med(v.map(x=>x.rise)),r:med(v.map(x=>x.rr))})).sort((a,b)=>b.p-a.p).map(x=>[x.k,fmt(x.n),pct(x.p),pct(x.r)])};
  const table=(h,rs)=>'<div class="report-table"><table><thead><tr>'+h.map(x=>'<th scope="col">'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rs.map(r=>'<tr>'+r.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
  const note='<p class="report-note">';
  const card=(label,n)=>'<div class="market-card"><small>'+esc(label)+'</small><strong>'+fmt(n)+'건</strong></div>';
  const summary='<section class="market-summary"><h2>수도권 실거래 데이터 한눈에 보기</h2><p>계약일 기준 · 서울 최신 계약일 '+date+' · 신고 지연에 따른 변동 가능</p><div class="market-cards">'+card('서울 '+prevYear+'년 거래',sum(prevYear))+card('서울 '+compareYear+'년 '+term,current)+card('경기 '+prevYear+'년 거래',gy.trades)+'</div><p>서울 '+term+' 보유 거래는 전년 동기 대비 '+delta+' 변화했습니다. 최근 계약은 신고 지연으로 적게 집계될 수 있습니다.</p></section>';
  const max=Math.max(...monthRows.map(x=>x[1]));
  const chart='<div class="month-chart" aria-label="서울 월별 거래 건수">'+monthRows.map(([k,v])=>'<div class="bar-row"><span>'+String(k).slice(0,4)+'.'+String(k).slice(4)+'</span><span class="bar-track"><span style="width:'+(v/max*100).toFixed(2)+'%"></span></span><b>'+fmt(v)+'</b></div>').join('')+'</div>';
  const monthlyHTML='<section class="report-section"><h2>서울 월별 아파트 거래량</h2><p>'+prevYear+'년 '+term+' '+fmt(previous)+'건, '+compareYear+'년 '+term+' '+fmt(current)+'건으로 '+delta+' 변화했습니다. 최신 계약월('+year+'년 '+month+'월) 보유 '+fmt(monthly.get(lastYM))+'건은 부분월일 가능성이 있어 비교에서 제외했습니다.</p>'+chart+note+'2025년 1월 이후 계약일 기준 보유 거래. 신고 지연·정정에 따라 달라질 수 있으며 확정 공식 거래량은 아닙니다.</p></section>';
  const annual='<section class="report-section"><h2>경기·인천 연도별 거래 데이터</h2>'+table(['지역',...years.map(y=>y+'년'+(y===latestYear?' 보유분':''))],inv.map(x=>[x.label,...years.map(y=>{const t=x.years.find(v=>v.year===y);return t?fmt(t.trades):'미등록'})]))+'<p>서비스에 등록된 거래 건수입니다. 최신 연도는 확정 연간 통계로 보지 않습니다. 거래량 증가만으로 가격 상승을 판단할 수 없고 지역별 주택 수와 입주 물량도 고려해야 합니다.</p></section>';
  const peak=med(matches.map(x=>x.rise)),recent=med(matches.map(x=>x.rr));
  const groupHeaders=['조합 수','최고가 상승률 중앙값','최근가 상승률 중앙값'];
  const price='<section class="report-section" id="price-analysis"><h2>서울 2025년 9월 9~10억 아파트 가격 변화</h2><p>2025년 9월 서울에서 9억원 이상 10억원 미만으로 중개 거래된 단지·정수 전용면적 조합 중 이후 중개 거래가 있는 '+fmt(matches.length)+'개 비교 대상의 이후 최고가 상승률 중앙값은 '+pct(peak)+', 최근가 상승률 중앙값은 '+pct(recent)+'입니다.</p><h3>상승률 상위 10개</h3>'+table(['순위','지역','단지','전용㎡','기준가','이후 최고가','최근가','상승률'],matches.slice(0,10).map((x,i)=>[i+1,x.g,x.n,x.a,money(x.base),money(x.peak),money(x.recent),pct(x.rise)]))+note+'기준가는 해당 월 조건 내 최저가, 이후 최고가는 2025년 10월부터의 최고 중개 거래입니다. 동일 호수의 투자 수익률이나 시장 전체 가격지수가 아닙니다. 서울 자료 기준 '+date+'.</p><h3>자치구별 비교</h3>'+table(['자치구',...groupHeaders],group(x=>x.g))+note+'표본이 적은 구는 특정 단지의 영향을 크게 받을 수 있습니다. 자치구 전체 가격지수가 아닙니다.</p><h3>평형별 비교</h3>'+table(['추정 평형',...groupHeaders],group(x=>{const p=approx(x.a);return p<=20?'20평 이하':p<=26?'21~26평':p<=34?'27~34평':'35평 이상'}))+'<p>같은 가격대라도 입지·연식 구성이 달라 면적만의 효과로 해석할 수 없습니다. 중개 거래만 포함하며 기준월 이후 거래가 있는 조합을 비교합니다. 전용면적 정수화, 계약일 기준, 세금·거래 비용 미반영.</p><a href="/search" data-nav-event="report_to_search">다른 조건으로 검색하기 →</a></section>';
  const old=read('market.html'), start=old.indexOf('<section class="market-summary">'),end=old.indexOf('<footer>',start);
  if(start<0||end<0||!old.slice(start,end).includes('id="price-analysis"'))throw Error('Report template not found');
  return {html:old.slice(0,start).replace(/<p class="report-note">아래는 [^<]*<a [^>]*>전월·전년 비교<\/a>에서 확인하세요.<\/p>$/,'')+'<p class="report-note">아래는 '+date+' 기준의 과거 분석입니다. 최신 거래량은 <a data-nav-event="open_market_report" href="/insights/volume">전월·전년 비교</a>에서 확인하세요.</p>'+summary+monthlyHTML+annual+price+old.slice(end),metrics:{latest,previous,current,matches:matches.length,peak,recent,annualPrevious:sum(prevYear)}};
}
module.exports=generate;
if(require.main===module){
  const fs=require('node:fs'),path=require('node:path'),root=path.resolve(__dirname,'..');
  const read=p=>fs.readFileSync(path.join(root,p),'utf8');
  const paths=fs.readdirSync(path.join(root,'data')).filter(p=>/^part-\d+\.js$/.test(p)).sort().map(p=>'data/'+p);
  if(!paths.length)throw Error('No Seoul source files');
  const result=generate(read,paths);
  fs.writeFileSync(path.join(root,'market.html'),result.html);
  console.log('Market report generated',JSON.stringify(result.metrics));
}
