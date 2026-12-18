(()=>{
'use strict';
const $=id=>document.getElementById(id);
const root=$('data-inventory'),note=$('data-inventory-status'),state=$('data-health-state'),contract=$('data-health-contract'),collected=$('data-health-collected'),detail=$('data-health-detail'),refresh=$('data-health-refresh'),tab=$('tab-data');
if(!root||!note||!state||!contract||!collected||!detail||!refresh||!tab)return;
if(typeof LandData==='undefined'){state.textContent='데이터 모듈을 불러오지 못했습니다.';return}
const DAY=86400000,KST=9*3600000;
const cutoff=now=>Math.floor((now+KST)/DAY)*DAY-KST+6*3600000;
const dateText=n=>String(n||'').replace(/^(\d{4})(\d{2})(\d{2})$/,'$1.$2.$3')||'—';
const timeText=s=>s&&Number.isFinite(Date.parse(s))?new Date(s).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}):'—';
const reasons={connection:'국토부 API 연결 오류',rate_limit:'API 호출 한도 또는 요청 제한',auth:'API 인증 오류',api_response:'API 응답 오류',validation:'수집 데이터 검증 실패',deadline:'수집 실행 시간 초과',day_changed:'수집 기준일 변경',expired_checkpoint:'임시 수집 데이터 유효기간 만료',pipeline:'수집 또는 발행 단계 오류',publish:'데이터 발행 오류',verification:'운영 데이터 검증 대기'};
function inventory(m){
 const list=LandData.inventory(),years=[...new Set(list.flatMap(r=>r.years.map(y=>y.year)))].sort((a,b)=>a-b);
 const table=document.createElement('table');table.className='data-grid';
 const row=(cells,tag)=>{const tr=document.createElement('tr');for(const value of cells){const el=document.createElement(tag);el.textContent=value;tr.appendChild(el)}return tr};
 table.appendChild(row(['지역',...years.map(String)],'th'));
 for(const p of list)table.appendChild(row([p.label,...years.map(y=>{const v=p.years.find(x=>x.year===y);return v?(v.trades===null?'보유':v.trades.toLocaleString('ko-KR')+'건'):'미등록'})],'td'));
 root.replaceChildren(table);
 if(m){const p=document.createElement('p');const sum=k=>m.partitions.reduce((n,f)=>n+f[k],0);p.textContent='게시 스냅샷: '+m.partitions.length+' 지역/월 · 유효 '+sum('trades').toLocaleString('ko-KR')+'건 · 해제 '+sum('cancelled').toLocaleString('ko-KR')+'건';root.append(p);}
 note.textContent='데이터 로더에 등록된 연도별 목록 기준입니다. 서울은 기존 혼합 파일 구조로 인해 연도별 건수를 표시하지 않습니다.';
}
let pending=null;
async function health(){
 try{const r=await fetch('/data/live/health.json',{cache:'no-store',signal:AbortSignal.timeout(10000)});if(!r.ok)return null;const h=await r.json();return h.schema===1&&Number.isFinite(Date.parse(h.updated_at))?h:null;}catch{return null;}
}
async function homeHealth(){
 try{const start=performance.now(),r=await fetch('/',{method:'HEAD',cache:'no-store',signal:AbortSignal.timeout(5000)});return {ms:Math.round(performance.now()-start),status:r.status,source:r.headers.get('X-Today-Snapshot'),date:r.headers.get('X-Today-Data-Date')};}catch{return null;}
}
function update(){
 if(pending)return pending;
 refresh.disabled=true;state.textContent='갱신 현황 확인 중…';
 pending=(async()=>{
  const [,h,home]=await Promise.all([LandData.refreshLive(true),health(),homeHealth()]);
  const info=LandData.liveInfo(),m=info.manifest,now=Date.now(),start=cutoff(now);
  const date=m?Date.parse(m.collected_at):NaN, healthy=info.state==='published'&&Number.isFinite(date);
  const fresh=healthy&&date>=start&&date<=now;
  const hAt=h?Date.parse(h.updated_at):NaN;
  const current=h&&hAt>=start&&hAt<=now;
  const running=current&&h.state==='running'&&now-hAt<45*60000;
  contract.textContent=dateText(m?.latest_contract);collected.textContent=timeText(m?.collected_at);
  state.textContent=fresh?'오늘 데이터 반영 완료':!healthy?'운영 데이터 조회 오류':running?'자동 수집 중':now<start?'다음 수집 대기':'갱신 지연 · 이전 데이터 유지';
  state.style.color=fresh?'#137944':running?'#24598b':'#a45108';
  const parts=[];
  if(fresh&&current&&h.state==='verified')parts.push('운영 데이터 검증 완료');
  if(fresh&&(!current||h.state!=='verified'))parts.push('상세 검증 상태 미확인');
  if(current&&h.reason&&reasons[h.reason])parts.push(reasons[h.reason]);
  if(current&&Number.isInteger(h.completed)&&Number.isInteger(h.total)&&h.total>0)parts.push('수집 확인 '+h.completed+'/'+h.total+' 지역/월');
  if(running)parts.push('실패 지역 재수집 시 당일 체크포인트 사용');
  if(!fresh&&!running)parts.push('자동 갱신 또는 재시도 예약 확인');
  if(h)parts.push('상태 기록 '+timeText(h.updated_at));
  if(home){parts.push('첫 HTML HEAD 응답 '+home.status+' / '+home.ms+'ms (현재 측정)');if(home.source)parts.push('분석 스냅샷 '+home.source+' · 최신 계약 '+dateText(home.date));}else parts.push('첫 HTML 응답 측정 실패');
  detail.textContent=parts.join(' · ');
  inventory(m);
 })().catch(()=>{state.textContent='데이터 갱신 상태를 확인하지 못했습니다.';state.style.color='#a45108';}).finally(()=>{refresh.disabled=false;pending=null});
 return pending;
}
tab.addEventListener('click',update);refresh.addEventListener('click',update);
})();
