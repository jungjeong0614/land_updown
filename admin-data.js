(()=>{
'use strict';
const root=document.getElementById('data-inventory');
const note=document.getElementById('data-inventory-status');
if(!root||!note)return;
if(typeof LandData==='undefined'){note.textContent='데이터 목록을 불러오지 못했습니다.';return}
const list=LandData.inventory(), years=[...new Set(list.flatMap(r=>r.years.map(y=>y.year)))].sort((a,b)=>a-b);
const table=document.createElement('table');table.className='data-grid';
const row=(cells,tag)=>{const tr=document.createElement('tr');for(const value of cells){const el=document.createElement(tag);el.textContent=value;tr.appendChild(el)}return tr};
table.appendChild(row(['지역',...years.map(String)],'th'));
for(const p of list){table.appendChild(row([p.label,...years.map(y=>{const v=p.years.find(x=>x.year===y);return v?(v.trades===null?'보유':v.trades.toLocaleString('ko-KR')+'건'):'미등록'})],'td'))}
root.replaceChildren(table);const health=document.createElement('p');health.textContent='API 수집 현황 확인 중…';root.append(health);LandData.refreshLive(true).then(()=>{const info=LandData.liveInfo(),m=info.manifest;if(!m){health.textContent='API 자동 갱신: 게시된 검증 데이터 없음 · 기존 데이터 사용 중';return;}const sum=k=>m.partitions.reduce((n,f)=>n+f[k],0);health.textContent='API 자료 '+(info.state==='published'?'조회 성공':'이전 확인 자료')+' · 수집 시각 '+new Date(m.collected_at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})+' · 최근 계약일 '+LandData.latestDate('')+' · '+m.partitions.length+' 지역/월 · 유효 '+sum('trades').toLocaleString('ko-KR')+'건 · 해제 '+sum('cancelled').toLocaleString('ko-KR')+'건 (게시 스냅샷 합계)';});note.textContent='데이터 로더에 등록된 연도별 목록 기준입니다. 서울은 기존 혼합 파일 구조로 인해 연도별 건수를 표시하지 않습니다.';
})();