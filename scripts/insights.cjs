'use strict';
const {monthlyComparison}=require('./monthly-comparison.cjs');
const journal=require('./journal.cjs');
const names=['서울','경기','인천','수도권'];
const paths={insights:'/insights',volume:'/insights/volume',districts:'/insights/mapo-yeongdeungpo',complex:'/gwanak-prugio-59.html'};
const fmt=n=>n.toLocaleString('ko-KR'), month=n=>Math.floor(n/100)+'년 '+n%100+'월';
const date=n=>String(n).replace(/^(....)(..)(..)$/,'$1.$2.$3');
const anchor=(url,label,cls='')=>'<a class="'+cls+'" data-nav-event="open_market_report" href="'+url+'">'+label+'</a>';
const change=d=>d===0?'변동 없음':fmt(Math.abs(d))+'건 '+(d>0?'증가':'감소');
const pct=n=>(n>0?'+':'')+n.toFixed(1)+'%';
function compare(s){
 const series=new Map(s.months.map(x=>[x.ym,x]));
 const old=s.yearAgo;
 if(old && Number.isInteger(old.ym)&&old.ym<s.month-99)series.set(old.ym,old);
 // Prior published snapshots predate the yearAgo field. Use the frozen November baseline only.
 if(!series.has(202511)&&s.month===202612)series.set(202511,{ym:202511,seoul:3352,gyeonggi:11770,incheon:2528});
 return monthlyComparison(new Map([...series].map(([ym,x])=>[ym,new Map(['seoul','gyeonggi','incheon'].map(p=>[p,{length:x[p]}]))])),s.latest_contract);
}
function chart(labels,values,unit='건'){
 const max=Math.max(...values);
 return '<div class="ix-bars">'+labels.map((l,i)=>'<div><span>'+l+'</span><i style="width:'+100*values[i]/max+'%"></i><b>'+fmt(values[i])+unit+'</b></div>').join('')+'</div>';
}
function volume(s){
 const c=compare(s);
 if(!c)return {title:'서울 아파트 거래량, 어느 달과 비교할까?',sub:'전월과 전년 동월을 비교하는 방법',graph:'',body:'<p>전월과 비교하면 최근 흐름을, 전년 동월과 비교하면 같은 계절의 거래 규모를 볼 수 있습니다. 아직 세 기간의 자료가 모두 갖춰지지 않아 증감률은 생략했습니다.</p>'+anchor('/apartment-rankings.html','월별 자료 확인 →')};
 const [y,p,m]=c.periods,[a,b,d,total]=c.comparisons;
 const title='서울 '+month(m)+' 거래량, '+(a.opposite?(a.mom.delta<0?'전월보다 줄고 작년보다 늘었어요':'전월보다 늘고 작년보다 줄었어요'):'작년 같은 달과 비교하면?');
 const sub='전월 대비 '+pct(a.mom.percent)+' · 전년 동월 대비 '+pct(a.yoy.percent);
 const graph=chart(c.periods.map(n=>String(n).slice(2,4)+'년 '+n%100+'월'),[a.yearAgo,a.prior,a.current]);
 const body='<p>'+month(m)+' 서울 아파트 매매는 '+fmt(a.current)+'건입니다. '+month(p)+'과 비교하면 '+change(a.mom.delta)+', '+month(y)+'과 비교하면 '+change(a.yoy.delta)+'입니다.</p><h2>서울 아파트 매매 건수</h2>'+graph+'<p class="ix-note">'+sub+'</p><h2>비교하는 달에 따라 무엇이 달라질까요?</h2><p>최근 한 달 사이의 변화가 궁금하다면 '+fmt(a.prior)+'건이 기준입니다. 이사철 등 계절의 영향을 줄여 보려면 지난해 같은 달의 '+fmt(a.yearAgo)+'건과 비교하세요. 두 기준의 차이는 '+fmt(Math.abs(a.prior-a.yearAgo))+'건입니다. 거래 건수만으로 집값의 방향을 판단하기는 어렵습니다.</p><h2>경기와 인천까지 합치면</h2><p>수도권 전체는 지난해 같은 달 '+fmt(total.yearAgo)+'건에서 '+fmt(total.current)+'건으로 집계됐습니다. 전년 동월 대비 '+change(total.yoy.delta)+'입니다.</p>'+
 '<table><thead><tr><th>지역</th><th>'+month(y)+'</th><th>'+month(m)+'</th><th>증감률</th></tr></thead><tbody>'+c.comparisons.map((r,i)=>'<tr><th>'+names[i]+'</th><td>'+fmt(r.yearAgo)+'</td><td>'+fmt(r.current)+'</td><td>'+pct(r.yoy.percent)+'</td></tr>').join('')+'</tbody></table>'+
 '<h2>집을 알아볼 때는</h2><p>관심 지역의 거래량이 줄었다면 같은 단지에서 같은 면적이 몇 건 거래됐는지 확인하세요. 한두 건의 저층 거래만 있는 달은 중간 가격도 그 거래에 좌우됩니다.</p><aside>계약월 기준 · 직거래 포함 · 단위는 건입니다. 증감 건수를 비교 기준월 건수로 나눴습니다. 최근 계약월은 제외했으며 신고 지연과 해제로 집계가 달라질 수 있습니다. 자료의 최신 계약일은 '+date(s.latest_contract)+'입니다.<br>'+c.sources.map((url,i)=>anchor(url,month(c.periods[i])+' 거래표 ↗')).join(' · ')+'</aside>';
 return {title,sub,graph,body};
}
function daily(s){
 const day=s.contract_days?.[0];
 if(!day)return '';
 const total=day.regions.reduce((n,r)=>n+r.count,0);
 if(!total)return '';
 const summary=day.regions.slice().sort((a,b)=>b.count-a.count).map(r=>names[['seoul','gyeonggi','incheon'].indexOf(r.p)]+' '+fmt(r.count)+'건').join(' · ');
 const count=day.regions.reduce((n,r)=>n+r.high,0);
 return '<div class="ix-note"><b>'+date(day.day)+' 계약분 · 수도권 중개거래 '+fmt(total)+'건</b><p>'+summary+'</p>같은 단지·면적의 이전 최고가를 넘은 거래는 '+fmt(count)+'건입니다. 이전 거래가 없는 경우는 최고가 경신에 포함하지 않습니다. 최근 계약은 신고가 덜 들어와 평소 거래량과 바로 비교하기 어렵습니다.<br><a href="/today?today_region=all&amp;contract_day='+day.day+'">해당 날짜의 거래 확인 →</a></div>';
}
const district={title:'마포구와 영등포구, 1위와 중간값의 순서가 다른 이유',sub:'2025년 9월 계약 기준 · 마포 199개, 영등포 195개 조합',
 body:'<p>두 구에서 상승률이 가장 높은 사례만 보면 마포구 성산시영(대우) 전용 50㎡가 126.6%, 영등포구 영등포푸르지오 전용 73㎡가 72.3%입니다. 그렇다면 보통의 거래도 마포구가 더 많이 올랐을까요?</p><h2>최고가 상승률의 중앙값</h2>'+chart(['마포구','영등포구'],[18.6,25.5],'%')+
 '<p>각 단지와 면적별 상승률을 낮은 순서로 정렬했습니다. 마포구의 100번째 값은 18.6%, 영등포구의 98번째 값은 25.5%입니다. 중간에서는 영등포구가 6.9%포인트 앞섭니다.</p><h2>왜 1위만 보면 다를까요?</h2><p>마포구 1위의 기준가는 6억 7,900만 원, 이후 최고가는 15억 3,800만 원입니다. 한 조합의 두 극단값을 비교한 결과라서 이 비율을 다른 단지에 그대로 적용할 수 없습니다. 특히 평형과 거래 층이 다르면 가격 차이가 커질 수 있습니다.</p><h2>최근 거래로 바꾸면</h2><p>기준가 대비 최근가 상승률 중앙값은 마포구 15.2%, 영등포구 23.0%였습니다. 최고가 기준보다 각각 3.4%포인트, 2.5%포인트 낮습니다. 두 중앙값의 차이는 개별 아파트의 하락률과 다릅니다.</p><aside>2026.12.28 계약분까지 집계한 고정 분석입니다. 2025년 9월 중개거래 최저가와 다음 달부터의 최고가 및 최근가를 비교했습니다. 단지와 전용면적 정수부를 묶고 후속 거래가 있는 조합만 포함했습니다. 지역별 주택 구성이 달라 지역 가격지수로 해석할 수 없습니다. 아래 표는 이후 신고분까지 갱신됩니다.<br>'+anchor('/ranking-seoul-b9c8-d3ec-ad6c.html','마포구 거래표 ↗')+' · '+anchor('/ranking-seoul-c601-b4f1-d3ec-ad6c.html','영등포구 거래표 ↗')+'</aside>'};
const complex={title:'관악푸르지오 59.58㎡, 같은 달 상승률이 왜 다를까요?',sub:'7억 원 거래는 15건 중 단 한 건'};
function entries(s,skip='',filter=false){
 return [volume(s),district,complex].map((r,i)=>{
  const key=['volume','districts','complex'][i],tag=['거래량','지역 비교','단지 분석'][i];
  if(key===skip)return '';
  return '<div '+(filter?'data-ix="'+i+'"':'')+'>'+anchor(paths[key],'<small>'+tag+'</small><strong>'+r.title+'</strong><span>'+r.sub+'</span>','ix-row')+'</div>';
 }).join('');
}
function feature(s){
 const v=volume(s);
 return '<section class="ix"><div class="ix-head"><b>실거래 분석</b>'+anchor(paths.insights,'전체 보기 ›')+'</div>'+anchor(paths.volume,'<strong>'+v.title+'</strong><span>'+v.sub+'</span>'+v.graph+'<span>직거래 포함 · 비교 근거 보기 →</span>','ix-card')+journal.link(journal.valid(s.journalHead)?s.journalHead:journal.seed[0],'날짜별 분석')+entries(s,'volume')+'</section>';
}
function page(s,key,template,issues=journal.seed,edition=null){
 const listing=key==='insights',r=edition|| (listing?{title:'실거래 분석',sub:'수도권 아파트 거래량과 가격 변화를 거래표와 함께 확인하세요.'}:key==='volume'?volume(s):district);
 const url='https://land-updown.vercel.app'+(r.path||paths[key]);
 const head=template.slice(0,template.indexOf('<title>'))+'<title>'+r.title+' | 수도권 아파트 상승률 판독기</title><meta name="description" content="'+r.sub+'"><link rel="canonical" href="'+url+'"><meta property="og:title" content="'+r.title+'"><meta property="og:url" content="'+url+'"><meta property="og:description" content="'+r.sub+'">'+template.slice(template.indexOf('<style>'),template.indexOf('<main>')).replace('</head>','<link rel="stylesheet" href="/insights.css"></head>');
 const list=listing?daily(s)+journal.list(issues)+'<h2>주제별 분석</h2>'+'<div class="ix-filter" hidden>'+['전체','거래량','지역 비교','단지 분석'].map((v,i)=>'<button type="button" aria-pressed="'+(i===0)+'">'+v+'</button>').join('')+'</div>'+entries(s,'',true)+'<script src="/insights.js" defer></script>':'';
 const article='<article>'+r.body+'<p>출처 · <a href="https://rt.molit.go.kr/">국토교통부 실거래가 공개시스템 ↗</a></p><a class="ix-action" href="/search" data-nav-event="report_to_search">내 조건으로 상승률 비교하기 →</a></article><h2>함께 읽기</h2>'+entries(s,key);
 return (edition?head.replace('</head>',()=>r.meta+'</head>'):head)+'<main class="ix ix-page"><a href="/">‹ 오늘</a>　'+(listing?'':anchor(paths.insights,'실거래 분석 목록'))+(edition?'<p><time datetime="'+r.date+'">'+r.date+' 발행</time> · 수도권 아파트 상승률 판독기</p>':'')+'<h1>'+r.title+'</h1><small>'+r.sub+'</small>'+(listing?list:article)+template.slice(template.indexOf('<footer>'));
}
module.exports={feature,page,compare};
