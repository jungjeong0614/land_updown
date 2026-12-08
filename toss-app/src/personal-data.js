export const apartmentKey=x=>JSON.stringify([x.pr,x.g.trim(),x.d.trim(),x.n.trim(),x.j.trim(),Math.floor(Number(x.a))]);
export function apartmentIdentity(x){return {pr:x.pr,g:x.g.trim(),d:x.d.trim(),n:x.n.trim(),j:x.j.trim(),a:Math.floor(Number(x.a)),p:x.p};}
export function fromRaw(row,approx){const [g,d,n,a,j,,pr]=row;return apartmentIdentity({g,d,n,a,j,pr,p:approx(a)});}
export function previousMonth(yyyymm){const y=Math.floor(yyyymm/100),m=yyyymm%100;return m===1?(y-1)*100+12:y*100+m-1;}
export function purchaseAmount(value){const n=Number(value);if(!String(value).trim()||!Number.isFinite(n)||n<=0||n>100000)return null;return Math.round(n*10000)||null;}
export function validIdentity(x){return x&&['seoul','gyeonggi','incheon'].includes(x.pr)&&['g','d','n','j'].every(k=>typeof x[k]==='string')&&Number.isFinite(x.a)&&x.a>0&&Number.isFinite(x.p);}
export function parseSaved(raw){if(raw==null||raw==='')return {favorites:[],home:[]};const x=JSON.parse(raw);if(!x||!Array.isArray(x.favorites)||!Array.isArray(x.home))throw Error('저장 자료 형식 오류');return {favorites:x.favorites.filter(validIdentity),home:x.home.filter(a=>validIdentity(a)&&Number.isFinite(a.purchase)&&a.purchase>0&&(!a.bought||/^\d{4}-\d{2}-\d{2}$/.test(a.bought)))};}
const median=values=>{const a=[...values].sort((a,b)=>a-b),m=Math.floor(a.length/2);return a.length%2?a[m]:(a[m-1]+a[m])/2;};
export function tradeStats(tx,asOf,bought=''){
 const cutoff=bought?Number(bought.replace(/-/g,'')):0;
 const trades=tx.filter(t=>t[3]&&Number.isFinite(Number(t[1]))&&Number(t[1])>0&&t[0]>=cutoff&&(!asOf||t[0]<=asOf)).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 if(!trades.length)return null;
 const lastDay=trades.at(-1)[0],recent=[lastDay,median(trades.filter(t=>t[0]===lastDay).map(t=>Number(t[1])))];
 const peak=trades.reduce((a,b)=>Number(b[1])>Number(a[1])?b:a);
 const endMonth=Math.floor((asOf||lastDay)/100),prev=previousMonth(endMonth);
 const current=trades.filter(t=>Math.floor(t[0]/100)===endMonth),previous=trades.filter(t=>Math.floor(t[0]/100)===prev);
 const monthMap=new Map();
 for(const t of trades){const month=Math.floor(t[0]/100);if(!monthMap.has(month))monthMap.set(month,[]);monthMap.get(month).push(Number(t[1]));}
 const series=[];let month=endMonth;for(let i=0;i<12;i++){const v=monthMap.get(month);series.unshift({month,price:v?median(v):null});month=previousMonth(month);}
 return {recent,peak,monthCount:current.length,change:current.length&&previous.length?median(current.map(t=>Number(t[1])))-median(previous.map(t=>Number(t[1]))):null,series};
}
export function gain(price,purchase){return {amount:price-purchase,rate:(price/purchase-1)*100};}
