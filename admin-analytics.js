(()=>{
'use strict';
const $=id=>document.getElementById(id);
const nf=new Intl.NumberFormat('ko-KR');
const pretty=n=>Number.isFinite(n)?nf.format(n):'—';
const pct=(n,d)=>Number.isFinite(n)&&Number.isFinite(d)&&d>0?(100*n/d).toFixed(1)+'%':'—';
const labels={insight_filter:"실거래 분석 주제 선택",personal_dashboard_view:"개인화 홈 방문",dashboard_my_home_click:"홈 내 아파트 이동",dashboard_favorites_click:"홈 관심 아파트 이동",dashboard_peer_filter:"주변 아파트 조건 변경",dashboard_peer_view:"주변 신규 거래 조회 완료",dashboard_peer_search:"주변 전체 비교·검색",dashboard_peer_more:"주변 결과 더 보기",favorite_view:"관심 아파트 조회",favorite_add:"관심 아파트 등록",favorite_remove:"관심 아파트 삭제",my_home_view:"내 아파트 조회",my_home_add:"내 아파트 등록",my_home_edit:"내 아파트 수정",my_home_remove:"내 아파트 삭제",peer_comparison_view:"유사 매수가 비교 조회",peer_filter_change:"비교 조건 변경",peer_more_view:"비교 결과 더 보기",peer_naver_click:"비교 아파트 네이버부동산 클릭",favorite_naver_click:"관심 아파트 네이버부동산 클릭",my_home_naver_click:"내 아파트 네이버부동산 클릭",search_my_home_click:"검색 결과 내 아파트 등록·수정 클릭",search_filter_expand:"검색 조건 펼치기",peer_expand:"비슷한 가격대 비교 펼치기",peer_higher_expand:"상위 아파트 목록 펼치기",peer_all_view:"전체 비교 순위 조회",favorite_sort:"관심 아파트 정렬",buy_analysis_view:"매수 분석 방문",buy_compare_search:"비슷한 가격대 검색 완료",buy_compare_view:"선택 아파트 비교 조회",buy_price_analysis:"매수 희망가 분석 조회",buy_naver_click:"매수 분석 네이버부동산 클릭",seoul:'서울',gyeonggi:'경기',incheon:'인천',all:'전체',multiple:'복수 지역',area:'전체보기',complex:'단지별보기',mobile:'모바일',desktop:'PC',tablet:'태블릿',page_view:'페이지 조회',search:'조건 검색 완료',search_price_range:'가격 조건 적용',click_naver_land:'네이버부동산 클릭',download_csv:'CSV 다운로드',select_province:'시도 선택',select_region:'지역 선택',select_result_view:'보기 방식 선택',toggle_complex_detail:'단지 상세 펼치기/접기',reset_filters:'조건 초기화',open_market_report:'시장 리포트 이동',view_market_report:'시장 리포트 조회',open_usage_guide:'이용 가이드 이동',view_usage_guide:'이용 가이드 조회',open_privacy_policy:'개인정보처리방침 이동',view_privacy_policy:'개인정보처리방침 조회',report_to_search:'리포트에서 검색 이동'};
const label=v=>labels[v]|| (v==='(not set)'?'미설정':v)||'미설정';
const eventLabel=v=>label(v);
const node=(tag,t,cls)=>{const n=document.createElement(tag);if(t!==undefined)n.textContent=String(t);if(cls)n.className=cls;return n};
let seq=0,loaded=false,tab='analytics';
const tabA=$('tab-analytics'),tabF=$('tab-feedback'),tabU=$('tab-utm'),tabD=$('tab-data'),panel=$('analytics-panel'),feedback=$('feedback-panel'),utm=$('utm-panel'),dataPanel=$('data-panel'),dash=$('dashboard');
function setTab(t){
  tab=t;
  tabA.setAttribute('aria-pressed',String(t==='analytics'));
  tabF.setAttribute('aria-pressed',String(t==='feedback'));
  tabU.setAttribute('aria-pressed',String(t==='utm'));tabD.setAttribute('aria-pressed',String(t==='data'));dataPanel.hidden=t!=='data';
  panel.hidden=t!=='analytics';feedback.hidden=t!=='feedback';utm.hidden=t!=='utm';
  if(t==='analytics'&&!loaded&&!dash.hidden)load();
}
function status(t){$('analytics-status').textContent=t}
function card(title,value,desc){
  const el=node('div',undefined,'a-kpi');
  el.append(node('small',title),node('strong',value),node('small',desc||''));
  return el;
}
function table(target,headers,data,empty){
  const root=$(target);root.replaceChildren();
  if(empty){root.append(node('p',empty,'a-empty'));return}
  if(!data.length){root.append(node('p','선택 기간에 집계된 데이터가 없습니다.','a-empty'));return}
  const wrap=node('div',undefined,'a-table-wrap'),t=node('table'),thead=node('thead'),h=node('tr'),tbody=node('tbody');
  headers.forEach(x=>h.append(node('th',x)));thead.append(h);t.append(thead);
  data.forEach(row=>{const tr=node('tr');row.forEach((x,i)=>{const c=node('td',x,i?'a-number':'');tr.append(c)});tbody.append(tr)});
  t.append(tbody);wrap.append(t);root.append(wrap);
}
function chart(data,error,searchRows){
  const root=$('a-chart');root.replaceChildren();
  if(error||!data.length){root.append(node('p',error||'선택 기간에 집계된 데이터가 없습니다.','a-empty'));return}
  const sMap=new Map(searchRows.map(r=>[r.date,r.totalUsers]));
  const max=Math.max(1,...data.map(r=>r.activeUsers),...searchRows.map(r=>r.totalUsers));
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 700 225');svg.setAttribute('role','img');svg.setAttribute('aria-label','일별 활성 사용자와 검색 이용자');
  const add=(tag,attrs,t)=>{const el=document.createElementNS(svg.namespaceURI,tag);Object.entries(attrs).forEach(([k,v])=>el.setAttribute(k,v));if(t!==undefined)el.textContent=t;svg.append(el);return el};
  const x=i=>data.length===1?368:48+i*632/(data.length-1),y=v=>187-157*v/max;
  for(let i=0;i<=4;i++){const v=max*i/4,yy=y(v);add('line',{x1:48,x2:680,y1:yy,y2:yy,stroke:'#e3ebf3'});add('text',{x:40,y:yy+4,'text-anchor':'end','font-size':11,fill:'#60748a'},pretty(Math.round(v)))}
  const series=[{c:'#2868b2',v:r=>r.activeUsers},{c:'#159785',v:r=>sMap.get(r.date)||0}];
  for(const se of series.slice(0,searchRows.length?2:1)){add('polyline',{points:data.map((r,i)=>x(i)+','+y(se.v(r))).join(' '),fill:'none',stroke:se.c,'stroke-width':2.5,'stroke-linejoin':'round'});if(data.length===1)add('circle',{cx:x(0),cy:y(se.v(data[0])),r:4,fill:se.c})}
  const step=Math.max(1,Math.ceil((data.length-1)/6));
  data.forEach((r,i)=>{if(i===0||i===data.length-1||(i%step===0&&data.length-1-i>=step/2))add('text',{x:x(i),y:207,'text-anchor':'middle','font-size':11,fill:'#60748a'},r.date.slice(4,6)+'/'+r.date.slice(6,8))});
  root.append(svg,node('small',searchRows.length?'파랑: 활성 사용자 · 초록: 검색 이용자':'파랑: 활성 사용자'));
}
function render(j){
  const r=j.reports||{}, e=j.errors||{};
  const list=k=>Array.isArray(r[k])?r[k]:[];
  const metric=(k,m)=>Object.hasOwn(r,k)?(list(k)[0]?.[m]??0):NaN;
  const total=metric('overview','totalUsers'), search=metric('searches','totalUsers'), click=metric('naverClicks','totalUsers'), active=metric('overview','activeUsers');
  const secs=metric('overview','userEngagementDuration'), avg=active>0?secs/active:NaN;
  $('a-kpis').replaceChildren(
    card('실시간 활성 사용자',pretty(metric('realtime','activeUsers')),'최근 30분'),
    card('오늘 방문자',pretty(metric('today','totalUsers')),'GA4 속성 시간대 기준'),
    card('기간 전체 방문자',pretty(total),'중복 제거 사용자'),
    card('신규 방문자',pretty(metric('overview','newUsers')),'선택 기간'),
    card('검색 이용률',pct(search,total),pretty(search)+'명 · 수동 검색'),
    card('부동산 클릭률',pct(click,total),pretty(click)+'명 · 전체 방문자 기준'),
    card('세션 수',pretty(metric('overview','sessions')),'선택 기간'),
    card('평균 참여 시간',Number.isFinite(avg)?Math.floor(avg/60)+'분 '+Math.round(avg%60)+'초':'—','활성 사용자 기준')
  );
  chart(list('daily'),e.daily,list('dailySearch'));
  const searches=new Map(list('channelSearch').map(x=>[x.sessionSourceMedium,x.totalUsers])),clicks=new Map(list('channelClicks').map(x=>[x.sessionSourceMedium,x.totalUsers]));
  table('a-channels',['유입 출처 / 매체','방문자','세션','검색 이용률','부동산 클릭률'],list('channels').map(x=>[label(x.sessionSourceMedium),pretty(x.totalUsers),pretty(x.sessions),pct(e.channelSearch?NaN:searches.get(x.sessionSourceMedium)||0,x.totalUsers),pct(e.channelClicks?NaN:clicks.get(x.sessionSourceMedium)||0,x.totalUsers)]),e.channels);
  table('a-campaigns',['캠페인','방문자','세션'],list('campaigns').map(x=>[label(x.sessionCampaignName),pretty(x.totalUsers),pretty(x.sessions)]),e.campaigns);
  const d=list('devices'),ds=d.reduce((n,x)=>n+x.sessions,0);
  table('a-devices',['기기','세션','비중'],d.map(x=>[label(x.deviceCategory),pretty(x.sessions),pct(x.sessions,ds)]),e.devices);
  table('a-regions',['시도 / 시군구','검색 수','이용자'],list('regions').map(x=>[label(x['customEvent:province'])+' / '+label(x['customEvent:region']),pretty(x.eventCount),pretty(x.totalUsers)]),e.regions);
  table('a-apartments',['아파트 / 지역','클릭 수','이용자','링크 매핑'],list('apartments').map(x=>{const p=x['customEvent:province'],g=x['customEvent:region'],d=x['customEvent:neighborhood'],n=x['customEvent:apartment_name'];const k=typeof NaverComplexRegistry==='undefined'?-1:NaverComplexRegistry.candidates(p,g,d,n);return [label(n)+' · '+label(p)+' '+label(g)+' '+label(d),pretty(x.eventCount),pretty(x.totalUsers),k<0?'목록 조회 불가':k>0?'등록 후보 '+k+'건':'미등록']}),e.apartments);
  table('a-prices',['최저~최고 매매가','검색 수','이용자'],list('prices').map(x=>{const lo=x['customEvent:price_min'],hi=x['customEvent:price_max'];return [(lo==='(not set)'?'미설정':lo+'억')+' ~ '+(hi==='-1'?'상한 없음':hi==='(not set)'?'미설정':hi+'억 미만'),pretty(x.eventCount),pretty(x.totalUsers)]}),e.prices);
  table('a-areas',['평형 구간','검색 수','이용자'],list('areas').map(x=>[String(x['customEvent:area_band']||'').split('|').map(b=>({'lt20':'20평 미만','le20':'20평 이하','21to26':'21~26평','27to34':'27~34평','ge35':'35평 이상',all:'전체',none:'선택 없음'})[b]||label(b)).join(' + '),pretty(x.eventCount),pretty(x.totalUsers)]),e.areas);
  table('a-months',['기준 계약월','검색 수','이용자'],list('months').map(x=>[label(x['customEvent:base_year'])+'년 '+label(x['customEvent:base_month'])+'월',pretty(x.eventCount),pretty(x.totalUsers)]),e.months);
  table('a-views',['결과 보기 방식','선택 수','이용자'],list('views').map(x=>[label(x['customEvent:view_mode']),pretty(x.eventCount),pretty(x.totalUsers)]),e.views);
  table('a-events',['이벤트','건수','이용자'],list('events').map(x=>[eventLabel(x.eventName),pretty(x.eventCount),pretty(x.totalUsers)]),e.events);
  const personalEvents=["personal_dashboard_view","dashboard_my_home_click","dashboard_favorites_click","dashboard_peer_filter","dashboard_peer_view","dashboard_peer_search","dashboard_peer_more","favorite_view","favorite_add","favorite_remove","my_home_view","my_home_add","my_home_edit","my_home_remove","peer_comparison_view","peer_filter_change","peer_more_view","peer_naver_click","favorite_naver_click","my_home_naver_click","search_my_home_click","search_filter_expand","peer_expand","peer_higher_expand","peer_all_view","favorite_sort","buy_analysis_view","buy_compare_search","buy_compare_view","buy_price_analysis","buy_naver_click"];const personalMap=new Map(list('personalEvents').map(x=>[x.eventName,x]));
  table('a-personal',['개인화 기능','이벤트 건수','순 이용자','전체 방문자 대비'],personalEvents.map(k=>{const x=personalMap.get(k);return [eventLabel(k),pretty(x?.eventCount??0),pretty(x?.totalUsers??0),pct(x?.totalUsers??0,total)]}),e.personalEvents||(!Object.hasOwn(r,'personalEvents')?'개인화 통계 조회 결과 없음':undefined));
  $('analytics-results').hidden=false;
  status('조회 시각: '+new Date(j.generatedAt).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})+(Object.keys(e).length?' · 일부 보고서 조회 불가':''));
}
async function load(){
  if(dash.hidden||tab!=='analytics')return;
  const id=++seq, period=$('a-period').value;
  loaded=false;$('a-refresh').disabled=true;$('analytics-results').hidden=true;status('GA4 데이터를 조회하는 중…');
  try{
    const res=await fetch('/api/admin/analytics?period='+encodeURIComponent(period),{cache:'no-store',credentials:'same-origin'});
    const j=await res.json();if(id!==seq||dash.hidden)return;
    if(!res.ok){status(j.error||'통계 조회 실패');if(res.status===401)$('refresh').click();return}
    render(j);loaded=true;
  }catch{if(id===seq&&!dash.hidden)status('통계 조회 실패. 잠시 후 다시 시도해주세요.')}
  finally{if(id===seq)$('a-refresh').disabled=false}
}
tabA.onclick=()=>setTab('analytics');tabF.onclick=()=>setTab('feedback');tabU.onclick=()=>setTab('utm');tabD.onclick=()=>setTab('data');
$('a-period').onchange=load;$('a-refresh').onclick=load;
new MutationObserver(()=>{
  if(dash.hidden){seq++;loaded=false;$('analytics-results').hidden=true;$('a-kpis').replaceChildren();for(const id of ['a-chart','a-channels','a-campaigns','a-devices','a-regions','a-apartments','a-prices','a-areas','a-months','a-views','a-events','a-personal'])$(id).replaceChildren();status('');$('a-refresh').disabled=false;tab='analytics';}
  else setTab(tab);
}).observe(dash,{attributes:true,attributeFilter:['hidden']});
if(!dash.hidden)setTab('analytics');
})();
