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
root.replaceChildren(table);note.textContent='데이터 로더에 등록된 연도별 목록 기준입니다. 서울은 기존 혼합 파일 구조로 인해 연도별 건수를 표시하지 않습니다.';
})();