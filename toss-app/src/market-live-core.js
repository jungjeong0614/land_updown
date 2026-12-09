// Aggregate only complete published month/province partitions; no transaction file downloads.
export function liveMarketRows(manifest,districtsFor){
 if(!manifest||!Array.isArray(manifest.partitions))return [];
 const p=['seoul','gyeonggi','incheon'],months=[...new Set(manifest.partitions.map(f=>f.month))].sort((a,b)=>b-a).slice(0,3);
 return months.map(month=>({month,counts:p.map(pr=>{const expected=new Set(districtsFor(pr).map(d=>d.key)),found=manifest.partitions.filter(f=>f.province===pr&&f.month===month),actual=new Set(found.map(f=>pr+':'+f.city));if(!expected.size||actual.size!==expected.size||found.length!==actual.size||[...expected].some(k=>!actual.has(k)))return null;return found.reduce((n,f)=>n+f.trades,0);})}));
}
export const marketDate=n=>String(n).replace(/^(\d{4})(\d{2})(\d{2})$/,'$1.$2.$3');
export const marketMonth=n=>String(n).replace(/^(\d{4})(\d{2})$/,'$1.$2');
export function mountMarketLive(root,ld){
 let active=true;const el=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
 const section=el('section');section.className='market-summary market-live';const h=el('h2','최근 3개월 거래 건수'),status=el('p','최신 거래 자료 확인 중…');status.setAttribute('role','status');section.append(h,status);root.replaceChildren(section);
 ld.refreshLive().then(()=>{if(!active)return;const info=ld.liveInfo(),m=info.manifest,rows=liveMarketRows(m,ld.districtsFor);if(info.state!=='published'||!rows.length){status.textContent='최신 거래 자료 확인 실패 · 아래 기존 분석 참고';return;}
 status.textContent='최신 계약일 '+marketDate(m.latest_contract)+' · 수집 '+new Date(m.collected_at).toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'}).replace(/-/g,'.');
 const table=el('table');table.className='live-market-table';const head=el('thead'),hr=el('tr');for(const label of ['계약월','서울','경기','인천']){const th=el('th',label);th.scope='col';hr.append(th);}head.append(hr);table.append(head);const body=el('tbody');for(const r of rows){const tr=el('tr');tr.append(el('td',marketMonth(r.month)),...r.counts.map(n=>el('td',n===null?'미확인':n.toLocaleString('ko-KR')+'건')));body.append(tr);}table.append(body);section.append(table,el('p','신고 지연·정정에 따라 변동될 수 있습니다. 아래 분석은 별도 기준일 자료입니다.'));
 }).catch(()=>{if(active)status.textContent='최신 거래 자료 확인 실패 · 아래 기존 분석 참고';});
 return ()=>{active=false;root.replaceChildren();};
}
