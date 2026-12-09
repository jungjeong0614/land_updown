import React,{useEffect,useRef,useState} from 'react';
import {Storage} from '@apps-in-toss/web-framework';
import {Button} from '@toss/tds-mobile';
import {LandData} from './generated/land-data.js';
import {approx} from './generated/area.js';
import latest from './generated/date.js';
import {PeerComparison} from './peer.jsx';
import {naverLink} from './generated/naver.js';
import {apartmentKey,apartmentIdentity,fromRaw,parseSaved,purchaseAmount,tradeStats,gain,upsertHome,purchaseMonthBounds,sortFavorites} from './personal-data.js';
const STORE='land_updown_personal_v1',empty={favorites:[],home:[]};
const fmt=n=>(n/10000).toLocaleString('ko-KR',{maximumFractionDigits:4})+'억';
const signed=n=>(n>0?'+':n<0?'−':'')+fmt(Math.abs(n));
const date=n=>String(n).replace(/^(\d{4})(\d{2})(\d{2})$/,'$1.$2.$3');
const dataDate=()=>LandData.latestDate(latest);
const dataAsOf=()=>/^\d{4}\.\d{2}\.\d{2}$/.test(dataDate())?Number(dataDate().replace(/\./g,'')):0;
const norm=s=>String(s).replace(/\s/g,'').toLowerCase();
const place=x=>LandData.labels[x.pr]+' '+x.g+' '+x.d+' · '+(x.j?'지번 '+x.j+' · ':'')+'전용 '+x.a+'㎡ · 약 '+x.p+'평';
const cap=30;
export function usePersonal(){
 const [data,setData]=useState(empty),[ready,setReady]=useState(false),[saving,setSaving]=useState(false),[error,setError]=useState('');
 const value=useRef(empty),lock=useRef(false);
 useEffect(()=>{let active=true;Promise.resolve().then(()=>Storage.getItem(STORE)).then(raw=>{if(!active)return;value.current=parseSaved(raw);setData(value.current);setReady(true);}).catch(()=>{if(active)setError('저장 정보를 불러오지 못했어요. 앱을 다시 열어 주세요.');});return()=>{active=false};},[]);
 async function save(fn){
  if(!ready||lock.current)return false;
  lock.current=true;setSaving(true);setError('');
  try{const next=fn(value.current);await Storage.setItem(STORE,JSON.stringify(next));value.current=next;setData(next);return true;}
  catch(e){setError(e.message||'저장하지 못했어요. 다시 시도해 주세요.');return false;}
  finally{lock.current=false;setSaving(false);}
 }
 const toggleFavorite=x=>save(prev=>{const exists=prev.favorites.some(a=>apartmentKey(a)===apartmentKey(x));if(!exists&&prev.favorites.length>=cap)throw Error('관심 아파트는 최대 30개까지 등록할 수 있어요.');return {...prev,favorites:exists?prev.favorites.filter(a=>apartmentKey(a)!==apartmentKey(x)):[...prev.favorites,apartmentIdentity(x)]};});
 const saveHome=(x,purchase,bought)=>save(prev=>{const exists=prev.home.some(a=>apartmentKey(a)===apartmentKey(x));if(!exists&&prev.home.length>=cap)throw Error('내 아파트는 최대 30개까지 등록할 수 있어요.');return upsertHome(prev,x,purchase,bought);});
 const remove=(kind,x)=>save(prev=>({...prev,[kind]:prev[kind].filter(a=>apartmentKey(a)!==apartmentKey(x))}));
 return {data,ready,saving,error,toggleFavorite,saveHome,remove};
}
async function loadDistrict(pr,region,active){await LandData.refreshLive();if(!active())return null;const plan=LandData.plan(pr,Math.min(...LandData.years[pr]),1,new Set([region]));return LandData.load(plan,()=>{},active);}
function Picker({kind,personal,onPick,onClose}){
 const [pr,setPr]=useState('seoul'),[region,setRegion]=useState(''),[q,setQ]=useState(''),[rows,setRows]=useState([]),[status,setStatus]=useState(''),[busy,setBusy]=useState(false),[limit,setLimit]=useState(40);
 const token=useRef(0);
 useEffect(()=>()=>{token.current++},[]);
 const reset=()=>{token.current++;setRows([]);setBusy(false);setStatus('');setLimit(40);};
 async function search(){
  if(!region||!q.trim())return;
  const id=++token.current;setBusy(true);setRows([]);setStatus('단지를 찾고 있어요.');setLimit(40);
  try{const raw=await loadDistrict(pr,region,()=>id===token.current);if(!raw||id!==token.current)return;
   const term=norm(q);const found=raw.map(r=>fromRaw(r,approx)).filter(x=>norm(x.g+x.d+x.n).includes(term)).sort((a,b)=>a.n.localeCompare(b.n,'ko')||a.a-b.a);
   setRows(found);setStatus(found.length?found.length+'개 면적을 찾았어요.':'일치하는 단지가 없어요. 단지명이나 법정동을 확인해 주세요.');
  }catch(e){if(id===token.current)setStatus('데이터를 읽지 못했어요. 다시 시도해 주세요.');}
  finally{if(id===token.current)setBusy(false);}
 }
 return <section className="personal-box picker"><div className="personal-heading"><h2>아파트 찾기</h2><button type="button" className="text-action" onClick={onClose}>닫기</button></div>
 <div className="chips">{[['seoul','서울'],['gyeonggi','경기'],['incheon','인천']].map(([id,label])=><button key={id} aria-pressed={pr===id} onClick={()=>{reset();setPr(id);setRegion('');}}>{label}</button>)}</div>
 <label>시·군·구<select value={region} onChange={e=>{reset();setRegion(e.target.value)}}><option value="">선택해 주세요</option>{LandData.districtsFor(pr).map(x=><option key={x.key} value={x.key}>{x.label}</option>)}</select></label>
 <form onSubmit={e=>{e.preventDefault();search()}}><label>단지명 또는 법정동<input value={q} onChange={e=>{reset();setQ(e.target.value)}} placeholder="아파트 이름을 입력해 주세요"/></label><div className="primary"><Button disabled={busy||!region||!q.trim()} onClick={e=>{e?.preventDefault?.();search()}}>{busy?'검색 중':'단지 검색'}</Button></div></form>
 {status&&<p role="status" className="picker-status">{status}</p>}
 {rows.slice(0,limit).map(x=>{const exists=personal.data[kind].some(a=>apartmentKey(a)===apartmentKey(x));return <button type="button" className="pick-row" key={apartmentKey(x)} disabled={exists||personal.saving} onClick={()=>onPick(x)}><span><b>{x.n}</b><small>{place(x)}</small></span><b>{exists?'등록됨':'선택'}</b></button>})}
 {rows.length>limit&&<button className="text-action" type="button" onClick={()=>setLimit(n=>n+40)}>더 보기</button>}</section>;
}
function HomeForm({x,personal,onClose}){
 const [price,setPrice]=useState(x.purchase?String(x.purchase/10000):''),[bought,setBought]=useState(x.bought||'');
 const maxDate=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'});
 const valid=purchaseAmount(price)!==null&&!!purchaseMonthBounds(bought)&&bought<=maxDate;
 return <section className="personal-box"><div className="personal-heading"><h2>{x.purchase?'내 아파트 수정':'내 아파트 등록'}</h2><button className="text-action" type="button" onClick={onClose}>취소</button></div><b>{x.n}</b><p>{place(x)}</p><label>매수가 (억 원)<input type="number" inputMode="decimal" min=".0001" step=".0001" value={price} onChange={e=>setPrice(e.target.value)} placeholder="예: 9.4"/></label><label>매수 계약일<input type="date" max={maxDate} value={bought} onChange={e=>setBought(e.target.value)}/></label>{personal.error&&<p role="status" className="personal-error">{personal.error}</p>}<div className="primary"><Button disabled={!valid||personal.saving} onClick={async()=>{if(await personal.saveHome(x,purchaseAmount(price),bought))onClose()}}>저장하기</Button></div></section>;
}
export function NaverButton({a}){return <a className="naver-icon" href={naverLink(a)} target="_blank" rel="noopener noreferrer" aria-label={a.n+' 네이버부동산 열기 (새 창)'} title="네이버부동산 열기">↗</a>;}
export function SearchHomeDialog({x,personal,onClose}){const ref=useRef(null);useEffect(()=>{const d=ref.current;d.showModal();return()=>{if(d.open)d.close();};},[]);return <dialog className="search-home-dialog" ref={ref} onCancel={e=>{e.preventDefault();if(!personal.saving)onClose();}} aria-label={x.purchase?'내 아파트 수정':'내 아파트 등록'}><HomeForm x={x} personal={personal} onClose={onClose}/></dialog>;}
export function PersonalPage({kind,personal,onBuy}){
 const home=kind==='home',items=personal.data[kind];const [sortMode,setSortMode]=useState('added');useEffect(()=>{let active=true;Storage.getItem('land_updown_favorite_sort_v1').then(s=>{if(active&&['added','name','recent','price'].includes(s))setSortMode(s);}).catch(()=>{});return()=>{active=false};},[]);
 const [picker,setPicker]=useState(false),[editing,setEditing]=useState(null),[stats,setStats]=useState({}),[loading,setLoading]=useState(false),[refresh,setRefresh]=useState(0),[removeKey,setRemoveKey]=useState(null);
 const signature=JSON.stringify(items);
 const [dateWarning,setDateWarning]=useState('');
 useEffect(()=>{let active=true;LandData.refreshLive(refresh>0).then(()=>{if(active)setDateWarning(LandData.liveInfo().state==='published'?'':'최신 자료 확인 실패 · '+LandData.dataDateLabel(latest));});return()=>{active=false};},[refresh]);
 useEffect(()=>{
  let active=true;setStats({});
  if(!items.length){setLoading(false);return;}
  setLoading(true);
  const groups=new Map();for(const a of items){const region=LandData.cityKey(a.pr,a.g);if(!groups.has(region))groups.set(region,[]);groups.get(region).push(a);}
  (async()=>{for(const [region,group] of groups){if(!active)return;try{const raw=await loadDistrict(group[0].pr,region,()=>active);if(!raw||!active)return;const map=new Map(raw.map(r=>[apartmentKey(fromRaw(r,approx)),r[5]]));const next={};for(const a of group){const key=apartmentKey(a);const tx=map.get(key);next[key]={value:tx?tradeStats(tx,dataAsOf(),home?a.bought:''):null};}if(active)setStats(old=>({...old,...next}));}catch(e){if(active)setStats(old=>({...old,...Object.fromEntries(group.map(a=>[apartmentKey(a),{error:true}]))}));}}if(active)setLoading(false);})();
  return()=>{active=false};
 },[signature,refresh,home]);
 const title=home?'내 아파트':'관심 아파트';
 async function choose(x){if(home){setPicker(false);setEditing(x);}else if(await personal.toggleFavorite(x)){setPicker(false);}}
 return <section className="personal-page"><div className="personal-heading"><h2>{title} <small>{items.length}개</small></h2><button type="button" className="text-action" disabled={!personal.ready||personal.saving} onClick={()=>{setEditing(null);setPicker(v=>!v)}}>{picker?'닫기':'+ 아파트 추가'}</button></div>
 {!home&&items.length>0&&<button className="text-action" type="button" onClick={()=>onBuy('compare')}>비슷한 가격대 비교</button>}
 {items.length>0&&dateWarning&&<p role="status" className="personal-date">{dateWarning}</p>}
 {personal.error&&<p role="status" className="personal-error">{personal.error}</p>}{!personal.ready&&!personal.error&&<p role="status">저장 정보를 불러오는 중이에요.</p>}
 {picker&&<Picker kind={kind} personal={personal} onPick={choose} onClose={()=>setPicker(false)}/>}
 {editing&&<HomeForm key={apartmentKey(editing)} x={editing} personal={personal} onClose={()=>setEditing(null)}/>}

 {!home&&items.length>1&&<label className="favorite-sort">정렬<select value={sortMode} onChange={e=>{setSortMode(e.target.value);Storage.setItem('land_updown_favorite_sort_v1',e.target.value).catch(()=>{});}}><option value="added">등록순</option><option value="name">단지명순</option><option value="recent">최근 거래순</option><option value="price">최근 가격 높은 순</option></select></label>}
 {items.length>0&&<div className="personal-tools"><button className="text-action" disabled={loading} onClick={()=>setRefresh(x=>x+1)}>{loading?'거래 조회 중':'거래 다시 확인'}</button></div>}
 {(home?items:sortFavorites(items,stats,sortMode)).map((a,index)=>{const key=apartmentKey(a),s=stats[key],v=s?.value,g=home&&v?gain(v.recent[1],a.purchase):null;return <article className="personal-box saved-card" key={key}><div className="personal-heading"><div className="saved-name"><h3>{a.n}</h3>{!home&&<NaverButton a={a}/>}</div><div className="saved-actions">{!home&&<button className="text-action" type="button" onClick={()=>onBuy('price',a)}>매수 희망가 분석</button>}{home&&<button className="text-action" disabled={personal.saving} onClick={()=>{setPicker(false);setEditing(a);window.scrollTo({top:0,behavior:'auto'})}}>수정</button>}<button className="text-action remove-action" disabled={personal.saving} onClick={()=>setRemoveKey(key)}>삭제</button></div></div><p>{place(a)}</p>
 {removeKey===key&&<div className="remove-confirm"><span>등록을 삭제할까요?</span><button className="text-action" onClick={()=>setRemoveKey(null)}>취소</button><button className="text-action remove-action" disabled={personal.saving} onClick={async()=>{if(await personal.remove(kind,a))setRemoveKey(null)}}>삭제</button></div>}
 {home&&<p className="personal-date">매수가 {fmt(a.purchase)}{a.bought?' · '+a.bought.replace(/-/g,'.'):''}</p>}
 {!s?<p className="picker-status">실거래 조회 중이에요.</p>:s.error?<p className="personal-error">거래 조회에 실패했어요. 다시 확인해 주세요.</p>:!v?<p className="picker-status">해당 기간의 비교 가능한 중개 거래가 없어요.</p>:<>
 {home?<><p className="personal-date">최근 실거래 기준 예상 가격 차이</p><div className={'gain '+(g.amount>=0?'positive':'negative')}><strong>{signed(g.amount)}</strong><span>{g.rate>0?'+':''}{g.rate.toFixed(1)}%</span></div><dl><div><dt>매수가</dt><dd>{fmt(a.purchase)}</dd></div><div><dt>최근 거래가</dt><dd>{fmt(v.recent[1])}</dd><small>{date(v.recent[0])}</small></div><div><dt>{a.bought?'매수 후 최고가':'자료 내 최고가'}</dt><dd>{fmt(v.peak[1])}</dd><small>{date(v.peak[0])}</small></div></dl></>:<><dl><div><dt>최근 거래가</dt><dd>{fmt(v.recent[1])}</dd><small>{date(v.recent[0])}</small></div><div><dt>1년 최고가</dt><dd>{v.yearHigh?fmt(v.yearHigh[1]):'거래 없음'}</dd>{v.yearHigh&&<small>{date(v.yearHigh[0])}</small>}</div><div><dt>1년 최저가</dt><dd>{v.yearLow?fmt(v.yearLow[1]):'거래 없음'}</dd>{v.yearLow&&<small>{date(v.yearLow[0])}</small>}</div></dl></>}
 </>}{home&&<PeerComparison home={a} stats={v} personal={personal} refresh={refresh} onEdit={()=>{setPicker(false);setEditing(a);window.scrollTo({top:0,behavior:'auto'})}}/>}</article>})}
 </section>;
}
