'use strict';
const seed=require('./journal-seed.json');
const origin='https://land-updown.vercel.app';
const url=date=>'/insights/'+date;
const dayOK=s=>typeof s==='string'&&/^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(s)&&new Date(s).toISOString().slice(0,10)===s;
const money=n=>(n>=10000?Math.floor(n/10000)+'억':'')+(n%10000?(n>=10000?' ':'')+(n%10000).toLocaleString('ko-KR')+'만':'')+'원';
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const subDate=n=>String(n).replace(/(....)(..)(..)/,'$1.$2.$3');
const signed=n=>(n>0?'+':'')+n.toFixed(1)+'%';
const pct=(price,base)=>100*(price/base-1);
function title({cases:[a,b]}){
 const change=Math.abs(pct(a.price,a.mid))-Math.abs(pct(a.price,a.near));
 if(Math.abs(change)>=4)return a.name+' '+a.area+'㎡ '+money(a.price)+', 비슷한 층과 비교하면?';
 if(a.price>a.max)return a.name+' '+a.area+'㎡, 직전 90일 최고가보다 '+money(a.price-a.max)+' 높았어요';
 if(a.price<a.min)return a.name+' '+a.area+'㎡, 직전 90일 최저가보다 '+money(a.min-a.price)+' 낮았어요';
 return a.name+' · '+b.name+', 층을 맞춰 본 거래가 차이';
}
const link=(x,label)=>'<a class="ix-row" data-nav-event="open_market_report" href="'+url(x.date)+'"><small>'+esc(label)+' · <time datetime="'+x.date+'">'+x.date+'</time></small><strong>'+esc(title(x))+'</strong><span>'+esc(x.cases[0].city)+' · '+esc(x.cases[1].city)+' 중개거래 분석 →</span></a>';
function valid(x){
 return x&&dayOK(x.date)&&dayOK(x.previous)&&x.previous<=x.date&&/^[a-f0-9]{64}$/.test(x.signature)&&Array.isArray(x.counts)&&x.counts.length===3&&x.counts.every(n=>Number.isSafeInteger(n)&&n>=0)&&Number.isFinite(x.lag)&&Number.isInteger(x.week)&&Array.isArray(x.cases)&&x.cases.length===2&&x.cases.every(c=>c&&[c.city,c.town,c.name].every(v=>typeof v==='string'&&v.length>0&&v.length<=300)&&[c.area,c.contract,c.price,c.floor,c.start,c.n,c.mid,c.min,c.max,c.near,c.similar].every(v=>Number.isFinite(v)&&v>0)&&c.n>=5&&c.similar>=3&&c.similar<=c.n&&c.min<=c.mid&&c.mid<=c.max);
}
function validArchive(a){return Array.isArray(a)&&a.length>0&&a.every((x,i)=>valid(x)&&(!i||x.date<a[i-1].date))&&a.at(-1).signature===seed[0].signature}
let last=seed,until=0,pending;
async function archive(){
 if(Date.now()<until)return last;
 if(pending)return pending;
 pending=(async()=>{
  try{
   const r=await fetch('https://raw.githubusercontent.com/jungjeong0614/land_updown/molit-data/data/journal.json?minute='+Math.floor(Date.now()/60000),{redirect:'error',signal:AbortSignal.timeout(2500)});
   if(!r.ok)throw Error('HTTP '+r.status);
   const buf=await r.arrayBuffer();
   if(buf.byteLength>12000000)throw Error('invalid size');
   const value=JSON.parse(Buffer.from(buf));
   if(!validArchive(value)||value.length<last.length)throw Error('invalid archive');
   last=value;until=Date.now()+45000;
  }catch(e){console.warn('JOURNAL_FALLBACK',e.message);until=Date.now()+15000;}
  return last;
 })();
 try{return await pending}finally{pending=null}
}
function list(all=seed){
 const older=all.slice(7);
 return '<section><h2>날짜별 분석</h2>'+all.slice(0,7).map(x=>link(x,'단지 분석')).join('')+(older.length?'<details><summary>이전 글 '+older.length+'편 보기</summary>'+older.map(x=>link(x,'단지 분석')).join('')+'</details>':'')+'</section>';
}
function caseStudy(c){
 const main=pct(c.price,c.mid),near=pct(c.price,c.near);
 const delta=Math.abs(main)-Math.abs(near);
 const context=c.price<c.min?'앞선 거래 중 가장 낮은 가격보다 '+money(c.min-c.price)+' 낮습니다.':c.price>c.max?'앞선 거래 중 가장 높은 가격보다 '+money(c.price-c.max)+' 높습니다.':'앞선 거래의 가격 범위 안에 있습니다.';
 const note=main*near<0?'비교할 층을 좁히면 중앙값보다 높은지 낮은지가 바뀝니다.':Math.abs(delta)<.05?'비슷한 층으로 좁혀도 격차는 거의 같습니다.':'비슷한 층으로 좁히면 격차가 '+Math.abs(delta).toFixed(1)+'%포인트 '+(delta>0?'줄어듭니다.':'커집니다.');
 return '<h2>'+esc(c.city)+' '+esc(c.name)+' '+c.area+'㎡</h2><p>'+subDate(c.contract)+' '+esc(c.town)+' '+c.floor+'층의 계약가는 <b>'+money(c.price)+'</b>입니다. 직전 90일('+subDate(c.start)+'부터 계약 전날까지) 거래 범위는 '+money(c.min)+'~'+money(c.max)+'입니다. '+context+'</p>'+
 '<table><caption>계약가와 과거 거래 중앙값 비교</caption><thead><tr><th>비교 대상</th><th>건수</th><th>중앙값</th><th>차이</th></tr></thead><tbody><tr><th>전체 층</th><td>'+c.n+'</td><td>'+money(c.mid)+'</td><td>'+signed(main)+'</td></tr><tr><th>'+Math.max(1,c.floor-3)+'~'+(c.floor+3)+'층</th><td>'+c.similar+'</td><td>'+money(c.near)+'</td><td>'+signed(near)+'</td></tr></tbody></table><p>'+note+' 전체 '+c.n+'건 가운데 '+c.similar+'건을 다시 비교한 결과입니다.</p>';
}
function article(all,i){
 const x=all[i],[a,b]=x.cases,n=x.counts.reduce((a,b)=>a+b,0);
 const lead='서울 '+x.counts[0]+'건, 경기 '+x.counts[1]+'건, 인천 '+x.counts[2]+'건 중 두 단지('+a.name+' · '+b.name+')의 계약가를 직전 90일 거래와 비교했습니다.';
 const data={'@context':'https://schema.org','@type':'BlogPosting',headline:title(x),description:lead,datePublished:x.date,mainEntityOfPage:origin+url(x.date),author:{'@type':'Organization',name:'수도권 아파트 상승률 판독기',url:origin+'/guide.html'}};
 const difference=(a.price-a.mid)*(b.price-b.mid)<0?esc(a.name)+' 거래는 직전 90일 중앙값보다 '+money(Math.abs(a.price-a.mid))+(a.price<a.mid?' 낮고, ':' 높고, ')+esc(b.name)+' 거래는 '+money(Math.abs(b.price-b.mid))+(b.price<b.mid?' 낮습니다.':' 높습니다.'):'두 거래 모두 각 단지의 중앙값보다 '+(a.price>a.mid?'높았습니다.':'낮았습니다.');
 const body='<p class="ix-note">'+difference+' '+esc(a.name)+'의 가격 차이는 전체 층 기준 '+signed(pct(a.price,a.mid))+', 비슷한 층 기준 '+signed(pct(a.price,a.near))+'입니다.</p>'+caseStudy(a)+caseStudy(b)+
 '<h2>공개일과 계약일이 다른 이유</h2><p>'+x.previous+' 수집본과 비교해 '+x.date+'에 추가로 확인한 중개거래는 '+n.toLocaleString('ko-KR')+'건입니다. 이 중 '+x.week+'건('+ (100*x.week/n).toFixed(1)+'%)은 계약일로부터 7일 이상 지났고, 계약일부터 수집일까지의 일수 중앙값은 '+x.lag+'일입니다. 신고 시차와 정정이 있어 이 숫자를 하루 거래량으로 해석할 수 없습니다.</p>'+
 '<h2>내 아파트와 비교할 때</h2><p>같은 면적이라도 거래 층에 따라 비교 결과가 달라질 수 있습니다. 먼저 내 집과 가까운 층의 거래 건수를 확인하세요. 특히 '+esc((a.similar<=b.similar?a:b).name)+'처럼 비교 표본이 '+Math.min(a.similar,b.similar)+'건이면 한 건의 영향이 클 수 있습니다. 방향과 수리 상태, 동별 차이는 반영하지 않았습니다.</p>'+
 '<aside>실거래 분석 편집 기준 · '+x.date+' 수집본 기준 자동 분석입니다. 같은 단지·지번과 전용면적 정수부로 묶고 직거래와 지하층을 제외했습니다. 직전 90일 중 3일 이상에 걸쳐 5건 이상 거래되고 해당 층 ±3층에 3건 이상 있는 사례에서 가격 차이가 두드러진 두 건을 골랐습니다. 지역 전체를 대표하지 않습니다. 차이는 (계약가 ÷ 중앙값 − 1) × 100이며 이후 해제·정정될 수 있습니다.</aside>'+
 (all[i+1]?link(all[i+1],'이전 글'):'')+(i?link(all[i-1],'다음 글'):'');
 return {title:esc(title(x)),sub:esc(lead),body,path:url(x.date),meta:'<script type="application/ld+json">'+JSON.stringify(data).replaceAll('<','\\u003c')+'</script>',date:x.date};
}
function sitemap(xml,dates){
 const days=Array.isArray(dates)&&dates.length&&dates.every(dayOK)?dates:[seed[0].date];
 return xml.replace('</urlset>',()=>[...new Set(days)].map(date=>'<url><loc>'+origin+url(date)+'</loc><lastmod>'+date+'</lastmod></url>').join('')+'</urlset>');
}
module.exports={seed,valid,validArchive,archive,link,list,article,sitemap,dayOK};
