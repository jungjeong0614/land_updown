import React,{useEffect,useState} from 'react';
import {LandData} from './generated/land-data.js';
import {approx} from './generated/area.js';
import latest from './generated/date.js';
import {apartmentKey,comparePeers,peerDefaults,purchaseMonthBounds} from './personal-data.js';
const dataAsOf=()=>{const d=LandData.latestDate(latest);return /^\d{4}\.\d{2}\.\d{2}$/.test(d)?Number(d.replace(/\./g,'')):0;};
const fmt=n=>(n/10000).toLocaleString('ko-KR',{maximumFractionDigits:4})+'억';
const date=n=>String(n).replace(/^(\d{4})(\d{2})(\d{2})$/,'$1.$2.$3');
const rate=n=>(n>0?'+':'')+n.toFixed(1)+'%';
const regions=[['all','수도권 전체'],['province','동일 시·도'],['district','동일 시·군·구']];
const areas=[['all','전체 평형'],['band','동일 평형대'],['exact','동일 전용면적']];
const ranges=[[1000,'±1,000만 원'],[2000,'±2,000만 원'],[5000,'±5,000만 원'],[10000,'±1억 원']];
const label=(list,key)=>list.find(([k])=>k===key)?.[1];
export function PeerComparison({home,stats,personal,defaultOpen,refresh,onEdit}){
 const [higherOpen,setHigherOpen]=useState(false),[allOpen,setAllOpen]=useState(false),[allLimit,setAllLimit]=useState(30);const [open,setOpen]=useState(false),[settings,setSettings]=useState(false),[draft,setDraft]=useState(peerDefaults),[opts,setOpts]=useState(peerDefaults),[result,setResult]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[limit,setLimit]=useState(3),[retry,setRetry]=useState(0),[progress,setProgress]=useState('');
 const bounds=purchaseMonthBounds(home.bought),recent=stats?.recent;
 const eligible=!!(bounds&&recent&&recent[0]>=bounds.end);
 const supported=!!(bounds&&bounds.year>=Math.min(...LandData.years[home.pr]));
 const signature=JSON.stringify([apartmentKey(home),home.purchase,home.bought,recent,opts,refresh,retry]);
 useEffect(()=>{
  let active=true;setResult(null);setError('');setLimit(3);setProgress('');
  if(!open||!eligible||!supported){setBusy(false);return;}
  setBusy(true);
  (async()=>{try{
   await LandData.refreshLive();if(!active)return;
   const province=opts.region==='all'?'all':home.pr;
   const selected=new Set(opts.region==='district'?[LandData.cityKey(home.pr,home.g)]:[]);
   const plan=LandData.plan(province,bounds.year,bounds.month,selected);
   const raw=await LandData.load(plan,(n,total)=>{if(active)setProgress(n+'/'+total)},()=>active);
   if(!active||!raw)return;
   const computed=comparePeers(raw,home,opts,approx,LandData.matchTrades,true);
   if(active){setResult(computed);if(!computed)setError('매수월 다음 달 이후 내 아파트의 중개 거래를 확인하지 못했어요.');}
  }catch(e){if(active)setError('일부 실거래 자료를 불러오지 못해 비교 결과를 계산하지 못했어요. 다시 시도해 주세요.');}
  finally{if(active)setBusy(false);}})();
  return()=>{active=false};
 },[open,signature,eligible,supported]);
 const lo=Math.max(0,home.purchase-opts.range),hi=home.purchase+opts.range;
 return <section className="peer-section" aria-label="비슷한 가격에 더 많이 오른 아파트">
 <div className="personal-heading"><h3>비슷한 가격대 비교</h3><button type="button" className="text-action" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{open?'접기':'비교하기'}</button></div>
 {open&&<>{!bounds?<div className="peer-empty"><p>같은 계약월의 아파트를 비교하려면 매수 계약일이 필요해요.</p><button className="text-action" onClick={onEdit}>매수 계약일 입력</button></div>:!supported?<p className="peer-empty">2023년 이후 매수 계약월부터 비교할 수 있어요.</p>:!eligible?<p className="peer-empty">{!stats?'내 아파트 거래 조회 후 비교할 수 있어요.':'매수 다음 달 이후의 내 아파트 중개 거래가 확인되면 비교 순위를 볼 수 있어요.'}</p>:<>
 <div className="peer-conditions"><p>{bounds.year}년 {bounds.month}월 · {fmt(lo)}~{fmt(hi)} (하한 이상, 상한 미만)</p><button type="button" className="text-action" aria-expanded={settings} onClick={()=>{setDraft(opts);setSettings(v=>!v)}}>조건 변경</button></div>
 <p className="peer-caption">{label(regions,opts.region)} · {label(areas,opts.area)} · 직거래 제외</p>
 {settings&&<div className="peer-settings"><label>비교 지역<select value={draft.region} onChange={e=>setDraft(v=>({...v,region:e.target.value}))}>{regions.map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><label>비교 면적<select value={draft.area} onChange={e=>setDraft(v=>({...v,area:e.target.value}))}>{areas.map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><label>매수가 오차 범위<select value={draft.range} onChange={e=>setDraft(v=>({...v,range:+e.target.value}))}>{ranges.map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><button type="button" className="peer-apply" onClick={()=>{setOpts({...draft});setSettings(false)}}>조건 적용</button></div>}
 {busy&&<p role="status" className="peer-empty">비슷한 가격대의 아파트를 비교하고 있어요. {progress}</p>}
 {error&&<div role="status" className="peer-empty">{error} <button className="text-action" onClick={()=>setRetry(n=>n+1)}>다시 시도</button></div>}
 {result&&<>{result.total>1?<div className="peer-rank"><p>비교 대상 내 최고가 기준 상승률 순위</p><div><strong>{result.rank}위</strong><span> / {result.total}개</span><b>상위 {result.percent.toFixed(1)}%</b></div><p>내 아파트 {rate(result.ownRate)} · 이후 최고가 {fmt(result.ownPeak[1])} ({date(result.ownPeak[0])})</p></div>:<p className="peer-empty">조건에 맞는 다른 비교 대상이 없어요.</p>}
 {result.total>1&&!result.higher.length&&<p className="peer-empty">내 아파트보다 상승률이 높은 비교 대상이 없어요.</p>}
 <button type="button" className="peer-apply secondary" aria-expanded={higherOpen} onClick={()=>setHigherOpen(v=>!v)}>나보다 많이 오른 아파트 {result.higher.length}개 {higherOpen?'접기':'보기 ⌄'}</button>
 {higherOpen&&<>{result.higher.slice(0,limit).map((a,i)=>{const saved=personal.data.favorites.some(x=>apartmentKey(x)===apartmentKey(a));return <article className="peer-row" key={apartmentKey(a)}><div className="peer-row-head"><small>{i+1}</small><strong>{a.n}</strong><b className="positive">{rate(a.rate)}</b><button type="button" className="favorite-star" aria-label={saved?'관심 아파트 삭제':'관심 아파트 등록'} aria-pressed={saved} disabled={!personal.ready||personal.saving} onClick={()=>personal.toggleFavorite(a)}>{saved?'★':'☆'}</button></div><p>{LandData.labels[a.pr]} {a.g} {a.d} · 전용 {a.a}㎡ · 약 {a.p}평</p><dl><div><dt>당시 거래가</dt><dd>{fmt(a.base[1])}</dd><small>{date(a.base[0])}</small></div><div><dt>이후 최고가</dt><dd>{fmt(a.peak[1])}</dd><small>{date(a.peak[0])}</small></div><div><dt>내 집 대비</dt><dd className="positive">+{a.diff.toFixed(1)}%p</dd></div></dl></article>})}
 {result.higher.length>limit&&<button type="button" className="peer-apply secondary" onClick={()=>setLimit(n=>n+30)}>더 보기 ({result.higher.length-limit}개 남음)</button>}</>}
 <button type="button" className="peer-apply secondary" aria-expanded={allOpen} onClick={()=>setAllOpen(v=>!v)}>전체 비교 순위 {result.total}개 {allOpen?'접기':'보기 ⌄'}</button>{allOpen&&<>{result.all.slice(0,allLimit).map((a,i)=><div className="peer-all-row" key={apartmentKey(a)}><span>{i+1}위 · {a.isOwn?'내 아파트 · ':''}{a.n} · 전용 {a.a}㎡</span><b className={a.rate>=0?'positive':'negative'}>{rate(a.rate)}</b></div>)}{result.all.length>allLimit&&<button type="button" className="peer-apply secondary" onClick={()=>setAllLimit(n=>n+30)}>더 보기</button>}</>}
 </>}
 </>}</>}
 </section>;
}
