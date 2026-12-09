export const apartmentKey=x=>JSON.stringify([x.pr,x.g.trim(),x.d.trim(),x.n.trim(),x.j.trim(),Math.floor(Number(x.a))]);
export function apartmentIdentity(x){return {pr:x.pr,g:x.g.trim(),d:x.d.trim(),n:x.n.trim(),j:x.j.trim(),a:Math.floor(Number(x.a)),p:x.p};}
export function fromRaw(row,approx){const [g,d,n,a,j,,pr]=row;return apartmentIdentity({g,d,n,a,j,pr,p:approx(a)});}
export function previousMonth(yyyymm){const y=Math.floor(yyyymm/100),m=yyyymm%100;return m===1?(y-1)*100+12:y*100+m-1;}
export function purchaseAmount(value){const n=Number(value);if(!String(value).trim()||!Number.isFinite(n)||n<=0||n>100000)return null;return Math.round(n*10000)||null;}
export function validIdentity(x){return x&&['seoul','gyeonggi','incheon'].includes(x.pr)&&['g','d','n','j'].every(k=>typeof x[k]==='string')&&Number.isFinite(x.a)&&x.a>0&&Number.isFinite(x.p);}
export function parseSaved(raw){if(raw==null||raw==='')return {favorites:[],home:[]};const x=JSON.parse(raw);if(!x||!Array.isArray(x.favorites)||!Array.isArray(x.home))throw Error('저장 자료 형식 오류');if(!x.favorites.every(validIdentity)||!x.home.every(a=>validIdentity(a)&&Number.isFinite(a.purchase)&&a.purchase>0&&(!a.bought||/^\d{4}-\d{2}-\d{2}$/.test(a.bought))))throw Error('저장 자료 형식 오류');return x;}
export function upsertHome(saved,a,purchase,bought){const k=apartmentKey(a),old=saved.home.find(x=>apartmentKey(x)===k),next={...old,...apartmentIdentity(a),purchase,bought};return {...saved,home:old?saved.home.map(x=>apartmentKey(x)===k?next:x):[...saved.home,next]};}
const median=values=>{const a=[...values].sort((a,b)=>a-b),m=Math.floor(a.length/2);return a.length%2?a[m]:(a[m-1]+a[m])/2;};
export function tradeStats(tx,asOf,bought=''){
 const cutoff=bought?Number(bought.replace(/-/g,'')):0;
 const trades=tx.filter(t=>t[3]&&Number.isFinite(Number(t[1]))&&Number(t[1])>0&&t[0]>=cutoff&&(!asOf||t[0]<=asOf)).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 if(!trades.length)return null;
 const lastDay=trades.at(-1)[0],recent=[lastDay,median(trades.filter(t=>t[0]===lastDay).map(t=>Number(t[1])))];
 const peak=trades.reduce((a,b)=>Number(b[1])>Number(a[1])?b:a);
 // Rolling calendar year ending at the latest dataset contract date.
 const endDay=asOf||lastDay,year=Math.floor(endDay/10000)-1,anniversaryMonth=Math.floor(endDay/100)%100;
 const anniversary=year*10000+anniversaryMonth*100+Math.min(endDay%100,new Date(Date.UTC(year,anniversaryMonth,0)).getUTCDate());
 let yearHigh=null,yearLow=null;
 for(const t of trades){
  if(t[0]<=anniversary||t[0]>endDay)continue;
  if(!yearHigh||Number(t[1])>=Number(yearHigh[1]))yearHigh=t;
  if(!yearLow||Number(t[1])<=Number(yearLow[1]))yearLow=t;
 }
 // Removed unused monthly chart and month-over-month metrics from the calculation path.
 return {recent,peak,yearHigh,yearLow};
}
export function gain(price,purchase){return {amount:price-purchase,rate:(price/purchase-1)*100};}

export const peerDefaults={region:'province',area:'band',range:2000};
const band=p=>p<=20?'20':p<=26?'21':p<=34?'27':'35';
const complexKey=x=>JSON.stringify([x.pr,x.g.trim(),x.d.trim(),x.n.trim(),x.j.trim()]);
export function purchaseMonthBounds(bought){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(bought||''))return null;
 const [y,m,day]=bought.split('-').map(Number);
 if(y<1900||m<1||m>12||day<1||day>new Date(Date.UTC(y,m,0)).getUTCDate())return null;
 return {year:y,month:m,start:y*10000+m*100+1,end:m===12?(y+1)*10000+101:y*10000+(m+1)*100+1};
}
// Both search and peer comparison use the same LandData.matchTrades implementation.
export function comparePeers(raw,home,opts,approx,matchTrades,includeAll=false){
 const bounds=purchaseMonthBounds(home.bought);
 if(!bounds||!Number.isFinite(home.purchase)||home.purchase<=0||typeof matchTrades!=='function')return null;
 const lo=Math.max(0,home.purchase-opts.range),hi=home.purchase+opts.range;
 // The owner's actual purchase price is retained; only use broker trades in
 // the month following the purchase month or later, exactly like search.
 const own=raw.find(row=>apartmentKey(fromRaw(row,approx))===apartmentKey(home));
 let ownPeak=null;
 for(const t of own?.[5]||[]){if(t[0]>=bounds.end&&t[3]&&(!ownPeak||t[1]>ownPeak[1]))ownPeak=t;}
 if(!ownPeak)return null;
 const ownRate=gain(ownPeak[1],home.purchase).rate,rows=[],seen=new Set();
 for(const row of raw){
  const a=fromRaw(row,approx);
  if(complexKey(a)===complexKey(home))continue;
  if(opts.region!=='all'&&a.pr!==home.pr)continue;
  if(opts.region==='district'&&a.g.split(' ')[0]!==home.g.split(' ')[0])continue;
  if((opts.area==='band'&&band(a.p)!==band(approx(home.a)))||(opts.area==='exact'&&a.a!==home.a))continue;
  const key=apartmentKey(a);if(seen.has(key))continue;seen.add(key);
  const matched=matchTrades(row[5],bounds.start,bounds.end,lo,hi,true);
  if(!matched)continue;
  const [base,peak,recent]=matched,rate=gain(peak[1],base[1]).rate;
  rows.push({...a,base,peak,recent,rate,diff:rate-ownRate});
 }
 const higher=rows.filter(a=>a.diff>1e-9).sort((a,b)=>b.rate-a.rate||a.n.localeCompare(b.n,'ko')||a.a-b.a);
 const total=rows.length+1,rank=higher.length+1;
 const result={higher,total,rank,percent:rank/total*100,ownRate,ownPeak,lo,hi};if(includeAll){const lower=rows.filter(a=>a.diff<=1e-9).sort((a,b)=>b.rate-a.rate||a.n.localeCompare(b.n,'ko')||a.a-b.a);result.all=[...higher,{...home,isOwn:true,base:[Number(home.bought.replace(/-/g,'')),home.purchase],peak:ownPeak,rate:ownRate,diff:0},...lower];}return result;
}

export function sortFavorites(items,stats,mode){if(mode==='added')return items;return [...items].sort((a,b)=>{if(mode==='name')return a.n.localeCompare(b.n,'ko')||a.a-b.a;const x=stats[apartmentKey(a)]?.value?.recent,y=stats[apartmentKey(b)]?.value?.recent;if(!x||!y)return x?-1:y?1:0;return mode==='recent'?y[0]-x[0]:mode==='price'?y[1]-x[1]:0;});}
