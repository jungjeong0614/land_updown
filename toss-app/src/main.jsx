import './generated/share-public.js';
import './generated/daily-web.js';
import './generated/daily-web.css';
import React,{useState,useEffect,useRef} from 'react';
import {createRoot} from 'react-dom/client';
import {TDSMobileAITProvider} from '@toss/tds-mobile-ait';
import {Button} from '@toss/tds-mobile';
import {Storage} from '@apps-in-toss/web-framework';
import {LandData} from './generated/land-data.js';
import {approx} from './generated/area.js';
import report from './generated/report.js';
import latest from './generated/date.js';
import {rankRows,byComplex} from './search.js';
import {BuyPage} from './buy.jsx';
import {MarketLive} from './market-live.jsx';
import { PersonalPage, usePersonal, SearchHomeDialog, NaverButton } from './personal.jsx';
import { apartmentKey, apartmentIdentity } from './personal-data.js';
import './style.css';
const initial={province:'seoul',region:'',year:2025,month:9,lo:'9',hi:'10',q:'',direct:false,sizes:['20','21','27','35']};
const fmt=n=>(n/10000).toLocaleString('ko-KR',{maximumFractionDigits:2})+'억';
const dates=n=>String(n).replace(/^\d{2}(\d{2})(\d{2})(\d{2})$/,'$1.$2.$3');
const provinceOptions=[['seoul','서울'],['gyeonggi','경기'],['incheon','인천'],['all','전체']];
const sizeOptions=[['20','20평 이하'],['21','21~26평'],['27','27~34평'],['35','35평 이상']];
const scrollTop=()=>window.scrollTo({top:0,behavior:'auto'});
function FilterSummary({filter,onExpand}){
 const province=provinceOptions.find(([id])=>id===filter.province)?.[1]||'전체';
 const district=filter.region?LandData.districtsFor(filter.province).find(x=>x.key===filter.region)?.label||filter.region:'전체';
 const area=filter.sizes.length===sizeOptions.length?'전체 평형':sizeOptions.filter(([id])=>filter.sizes.includes(id)).map(([,label])=>label).join(' · ');
 return <section className="filter-summary" aria-label="적용된 검색 조건">
  <button type="button" className="summary-toggle" aria-expanded={false} onClick={onExpand}><strong>검색 조건</strong><span>조건 변경 <span aria-hidden="true">⌄</span></span></button>
  <p className="summary-main">{province}{province==='전체'&&district==='전체'?' 지역':district==='전체'?' 전체':' · '+district} · {filter.year}년 {filter.month}월 · {filter.lo}{filter.hi===''?'억 이상':'~'+filter.hi+'억 미만'}</p>
  <p className="summary-extra">{area} · 직거래 {filter.direct?'포함':'제외'}{filter.q.trim()?' · '+filter.q.trim():''}</p>
 </section>;
}
function TodayPage({personal}){const root=useRef(null);const fav=useRef([]);fav.current=personal.data.favorites;useEffect(()=>globalThis.LandDaily.mount(root.current,LandData,{favorites:()=>fav.current,origin:'https://land-updown.vercel.app',initialHash:'#today'}),[personal.ready]);return <section className="panel" ref={root}/>;}
function App(){
 const [f,setF]=useState(initial),[tab,setTab]=useState('today'),[rows,setRows]=useState([]),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[count,setCount]=useState(30),[view,setView]=useState('area'),[dirty,setDirty]=useState(false);
 const [expanded,setExpanded]=useState(false),[applied,setApplied]=useState(null);
 const personal=usePersonal();const [buyEntry,setBuyEntry]=useState(null);const openBuy=(mode,a)=>{setBuyEntry({mode,a});setTab('buy');scrollTop();};const [selectedHome,setSelectedHome]=useState(null);
 const [dataDate,setDataDate]=useState(latest);
 const goTab=id=>{if(id==='buy')setBuyEntry(null);setTab(id);scrollTop();};
 const token=useRef(0),cached=useRef(null),startedSearch=useRef(false);const [restored,setRestored]=useState(false);
 const expand=()=>{setExpanded(true);scrollTop();};
 const collapse=()=>{setExpanded(false);scrollTop();};
 const update=(key,value)=>{token.current++;setBusy(false);setDirty(true);setMessage('조건을 변경했어요. 조건 적용을 눌러 주세요.');setF(x=>({...x,[key]:value,...(key==='province'?{region:''}:{})}));};
 async function run(filter=f,collapseOnSuccess=true){
   const id=++token.current;setBusy(true);setDirty(false);setRows([]);setCount(30);setMessage('데이터를 불러오는 중이에요.');
   try{
    const lo=Number(filter.lo),hi=filter.hi===''?Infinity:Number(filter.hi);
    if(filter.lo===''||!Number.isFinite(lo)||lo<0||Number.isNaN(hi)||hi<=lo)throw Error('가격 범위를 확인해 주세요.');
    if(!filter.sizes.length)throw Error('평형을 하나 이상 선택해 주세요.');
    await LandData.refreshLive();if(id!==token.current)return;setDataDate(LandData.latestDate(latest));
    const plan=LandData.plan(filter.province,filter.year,filter.month,new Set(filter.region?[filter.region]:[]));
    let raw=cached.current?.key===plan.key?cached.current.raw:null;
    if(!raw){raw=await LandData.load(plan,(n,total)=>{if(id===token.current)setMessage('데이터 로딩 '+n+' / '+total)},()=>id===token.current);if(!raw||id!==token.current)return;cached.current={key:plan.key,raw};}
    if(id!==token.current)return;
    setMessage('가격을 계산하는 중이에요.');await new Promise(r=>setTimeout(r,0));
    if(id!==token.current)return;
    const results=rankRows(raw,LandData,approx,filter);
    setRows(results);setApplied({...filter,sizes:[...filter.sizes]});setMessage(results.length?'':'조건에 맞는 비교 거래가 없어요.');
    if(collapseOnSuccess&&results.length){collapse();Storage.setItem('land_updown_search_v1',JSON.stringify(filter)).catch(()=>{});}else if(!results.length)setExpanded(true);
   }catch(e){if(id===token.current){setExpanded(true);setMessage(e.message||'데이터를 읽지 못했어요. 다시 시도해 주세요.');}}
   finally{if(id===token.current)setBusy(false);}
 }
 useEffect(()=>{let active=true;Storage.getItem('land_updown_search_v1').then(raw=>{let saved=null;try{saved=JSON.parse(raw||'null');}catch{}const valid=saved&&LandData.years[saved.province]?.includes(saved.year)&&Number.isInteger(saved.month)&&saved.month>=1&&saved.month<=12&&typeof saved.lo==='string'&&saved.lo.trim()&&Number.isFinite(+saved.lo)&&+saved.lo>=0&&typeof saved.hi==='string'&&(saved.hi===''||Number.isFinite(+saved.hi)&&+saved.hi>+saved.lo)&&Array.isArray(saved.sizes)&&saved.sizes.length&&saved.sizes.every(s=>sizeOptions.some(([id])=>id===s))&&typeof saved.q==='string'&&typeof saved.region==='string'&&(!saved.region||LandData.districtsFor(saved.province).some(d=>d.key===saved.region));if(!active)return;const f=valid?{...initial,...saved}:initial;setF(f);setRestored(true);}).catch(()=>{if(active)setRestored(true);});return()=>{active=false;token.current++}},[]);
 useEffect(()=>{if(tab==='search'&&restored&&!startedSearch.current){startedSearch.current=true;run(f,false);}},[tab,restored]);
 const displayed=view==='complex'?byComplex(rows):rows;
 return <main><nav aria-label="주요 메뉴">{[['today','오늘'],['search','상승률 검색'],['buy','매수 분석'],['home','내 아파트'],['favorites','관심 아파트']].map(([id,label])=><button key={id} type="button" aria-current={tab===id?'page':undefined} onClick={()=>goTab(id)}>{label}</button>)}</nav>
 {tab==='today'?<TodayPage personal={personal}/>:tab==='search'?<><header className="search-header"><p><strong>내가 매수한, 혹은 고민했던 아파트는 올해 가격이 얼마나 올랐을까?</strong></p><p>*매일 오전 6시 갱신</p><details className="site-settings"><summary>이용 안내 · 개인정보 및 문의</summary><button type="button" className="guide-link" onClick={()=>goTab('guide')}>이용 안내 보기</button><p>실거래 자료 기준 · {dataDate}</p></details></header>
 {expanded?<section className="panel"><div className="panel-heading"><h2>가격 조건 설정</h2>{applied&&rows.length>0&&!dirty&&!busy&&<button type="button" className="fold-button" aria-expanded={true} onClick={collapse}>접기 ⌃</button>}</div><div className="chips">{provinceOptions.map(([id,label])=><button key={id} aria-pressed={f.province===id} onClick={()=>update('province',id)}>{label}</button>)}</div>
 <div className="pair location-pair"><label>시·군·구<select value={f.region} onChange={e=>update('region',e.target.value)}><option value="">전체 시·군·구</option>{LandData.districtsFor(f.province).map(x=><option key={x.key} value={x.key}>{x.label}</option>)}</select></label>
 <label>단지 검색<input value={f.q} onChange={e=>update('q',e.target.value)} placeholder="법정동 또는 아파트명"/></label></div>
 <div role="group" aria-label="평형" className="size-group"><div className="sizes">{sizeOptions.map(([id,label])=><label key={id}><input type="checkbox" checked={f.sizes.includes(id)} onChange={e=>update('sizes',e.target.checked?[...f.sizes,id]:f.sizes.filter(x=>x!==id))}/>{label}</label>)}</div></div>
 <div className="pair inline-pair"><span className="field-title">계약월</span><label><span className="sr-only">계약 연도</span><select value={f.year} onChange={e=>update('year',+e.target.value)}>{LandData.years[f.province].map(y=><option key={y} value={y}>{y}년</option>)}</select></label><label><span className="sr-only">계약월</span><select value={f.month} onChange={e=>update('month',+e.target.value)}>{Array.from({length:12},(_,i)=><option key={i+1} value={i+1}>{i+1}월</option>)}</select></label></div>
 <div className="pair inline-pair price-pair"><span className="field-title">매매가</span><label><span className="sr-only">최저가 (억 원)</span><input type="number" inputMode="decimal" min="0" step=".1" value={f.lo} onChange={e=>update('lo',e.target.value)}/></label><span className="price-separator">~</span><label><span className="sr-only">최고가 미만 (억 원)</span><input type="number" inputMode="decimal" min="0" step=".1" value={f.hi} placeholder="제한 없음" onChange={e=>update('hi',e.target.value)}/></label><span className="price-unit">{f.hi===''?'억 이상':'억 미만'}</span></div>
 <div className="apply-row"><label className="check"><input type="checkbox" checked={f.direct} onChange={e=>update('direct',e.target.checked)}/>직거래 포함</label>
 <div className="primary"><Button onClick={()=>run()} disabled={busy}>{busy?'조회 중':'조건 적용'}</Button></div></div>
 </section>:<FilterSummary filter={applied||initial} onExpand={expand}/> }
 <section className="results" aria-busy={busy}>{personal.error&&<p role="status" className="personal-error">{personal.error}</p>}<h2>상승률 순위 {!dirty&&<small>{displayed.length.toLocaleString('ko-KR')+'건'}</small>}</h2>{!dirty&&!busy&&applied&&rows.length>0&&<button type="button" onClick={()=>{const a=applied;const filter={province:a.province,year:a.year,month:a.month,lo:a.lo,hi:a.hi,q:a.q,direct:a.direct,sizes:a.sizes.map(v=>({'20':'le20','21':'21to26','27':'27to34','35':'ge35'}[v])),regions:a.region?[a.region]:[],householdMin:'all',buildingAgeBand:'all'};globalThis.LandShare.show(globalThis.LandShare.rankData(rows,filter,LandData.labels[a.province]+' · '+a.year+'년 '+a.month+'월 · '+a.lo+'~'+(a.hi||'제한 없음')+'억',dataDate))}}>결과 공유</button>}<div className="chips"><button aria-pressed={view==='area'} onClick={()=>{setView('area');setCount(30)}}>전체 보기</button><button aria-pressed={view==='complex'} onClick={()=>{setView('complex');setCount(30)}}>단지별 보기</button></div>
 {message&&<p role="status" className="message">{message}</p>}{displayed.slice(0,count).map((x,i)=><article className="result" key={JSON.stringify([x.pr,x.g,x.d,x.n,x.j,x.a])}><div className="result-head"><div className="result-title-row"><span className="rank">{i+1}</span><div className="result-name"><h3>{x.n}</h3><NaverButton a={x}/></div><strong className={x.rise>=0?'positive':'negative'}>{x.rise>0?'+':''}{x.rise.toFixed(1)}%</strong></div><div className="result-meta"><p className="result-location">{LandData.labels[x.pr]} {x.g} {x.d}</p><p className="result-area">전용 {x.a}㎡ · 약 {x.p}평</p><div className="result-registration"><button type="button" className="favorite-star" disabled={!personal.ready||personal.saving} aria-label={personal.data.favorites.some(a=>apartmentKey(a)===apartmentKey(x))?'관심 아파트 삭제':'관심 아파트 등록'} aria-pressed={personal.data.favorites.some(a=>apartmentKey(a)===apartmentKey(x))} onClick={()=>personal.toggleFavorite(apartmentIdentity(x))}>{personal.data.favorites.some(a=>apartmentKey(a)===apartmentKey(x))?'★':'☆'}</button><button type="button" className="home-icon" disabled={!personal.ready||personal.saving} aria-label={personal.data.home.some(a=>apartmentKey(a)===apartmentKey(x))?'내 아파트 수정':'내 아파트 등록'} aria-pressed={personal.data.home.some(a=>apartmentKey(a)===apartmentKey(x))} onClick={()=>setSelectedHome(personal.data.home.find(a=>apartmentKey(a)===apartmentKey(x))||apartmentIdentity(x))}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true"><path d="M3 10.5 12 3l9 7.5M5 9v12h14V9M10 21v-6h4v6"/></svg></button></div></div></div><dl>{[['기준가',x.base],['이후 최고가',x.peak],['최근 거래가',x.recent]].map(([k,t])=><div key={k}><dt>{k}</dt><dd>{fmt(t[1])}</dd><small>{dates(t[0])}</small></div>)}</dl></article>)}
 {displayed.length>count&&<Button onClick={()=>setCount(n=>n+30)}>더 보기</Button>}</section></>:tab==='buy'?<BuyPage personal={personal} entry={buyEntry}/>:tab==='favorites'||tab==='home'?<PersonalPage key={tab} kind={tab} personal={personal} onBuy={openBuy}/>:tab==='market'?<><header><h1>시장 동향·분석</h1><p>등록된 실거래 자료 기준</p></header><MarketLive/><div className="market" dangerouslySetInnerHTML={{__html:report}}/></>:<section className="guide"><h1>이용 안내</h1><h2>분석 기준</h2><p>기준가는 선택한 계약월과 가격 범위 내 최저 실거래가예요. 이후 최고가는 다음 달부터의 최고 실거래가이며 상승률은 (이후 최고가 ÷ 기준가 - 1) × 100으로 계산해요.</p><p>단지·법정동·지번·전용면적 정수값으로 묶으며 표시 평형은 추정치예요. 동일 호수의 실제 수익률이 아니며 신고 지연이나 정정에 따라 달라질 수 있어요.</p><h2>개인정보 및 문의</h2><p>테스트 버전은 로그인, 광고 및 외부 사용자 행동 통계를 사용하지 않아요. 검색은 공개 실거래 자료를 조회하고, 검증된 최신 자료를 연결할 수 없을 때는 기기 내 자료를 사용해요. 관심 아파트와 내 아파트의 매수가·매수일은 토스 기기 저장소에 보관하며 운영자 서버로 전송하지 않아요. 기기 변경이나 미니앱 삭제 시 유지되지 않을 수 있어요.</p><p>운영자 문의: prayforyou.official@gmail.com</p></section>}
 {selectedHome&&<SearchHomeDialog key={apartmentKey(selectedHome)} x={selectedHome} personal={personal} onClose={()=>setSelectedHome(null)}/>}<footer><div className="app-footer-links"><button type="button" onClick={()=>goTab("market")} aria-current={tab==="market"?"page":undefined}>시장 동향</button><button type="button" onClick={()=>goTab("guide")} aria-current={tab==="guide"?"page":undefined}>이용 가이드 · 개인정보처리방침</button></div>데이터 출처: 서울시·국토교통부 실거래가 공개자료</footer></main>;
}
createRoot(document.getElementById('root')).render(<TDSMobileAITProvider><App/></TDSMobileAITProvider>);

