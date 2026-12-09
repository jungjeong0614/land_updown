import {fromRaw,apartmentKey} from './personal-data.js';
// Calendar windows use actual latest published contract date, not device clock.
export function monthsBefore(day,n){
 const y=Math.floor(day/10000),m=Math.floor(day/100)%100,d=day%100;
 if(!Number.isInteger(day)||y<1900||m<1||m>12||d<1||d>new Date(Date.UTC(y,m,0)).getUTCDate())throw Error('자료 기준일 확인 필요');
 const target=new Date(Date.UTC(y,m-1-n,1)),ty=target.getUTCFullYear(),tm=target.getUTCMonth()+1;
 return ty*10000+tm*100+Math.min(d,new Date(Date.UTC(ty,tm,0)).getUTCDate());
}
const median=values=>{const sorted=[...values].sort((a,b)=>a-b),i=Math.floor(sorted.length/2);return sorted.length%2?sorted[i]:(sorted[i-1]+sorted[i])/2;};
export function buyStats(tx,asOf,direct=false){
 const y=monthsBefore(asOf,12),q=monthsBefore(asOf,3);
 const rows=tx.filter(t=>Number.isInteger(t[0])&&t[0]<=asOf&&Number.isFinite(t[1])&&t[1]>0&&(direct||t[3])).slice().sort((a,b)=>b[0]-a[0]||b[1]-a[1]);
 if(!rows.length)return null;
 const day=rows[0][0],recent=[day,median(rows.filter(t=>t[0]===day).map(t=>t[1]))],quarter=rows.filter(t=>t[0]>q),year=rows.filter(t=>t[0]>y);
 const high=year.reduce((a,b)=>!a||b[1]>a[1]?b:a,null),low=year.reduce((a,b)=>!a||b[1]<a[1]?b:a,null);
 return {recent,high,low,representative:quarter.length?median(quarter.map(t=>t[1])):null,count:quarter.length,discount:high?(recent[1]/high[1]-1)*100:null,history:quarter,yearCount:year.length};
}
export const sizeBand=p=>p<=20?'20':p<=26?'21':p<=34?'27':'35';
export function buyRange(lo,hi){if(String(lo).trim()===''||!Number.isFinite(+lo)||+lo<0||String(hi).trim()===''||!Number.isFinite(+hi)||+hi<=+lo)throw Error('최고 매매가는 최저 매매가보다 높아야 해요.');const a=Math.round(+lo*10000),b=Math.round(+hi*10000);if(!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||b<=a)throw Error('매매가 범위를 확인해 주세요.');return [a,b];}
export function buyCandidates(raw,asOf,approx,f){
 const [lo,hi]=buyRange(f.lo,f.hi),out=[];
 for(const row of raw){const a=fromRaw(row,approx);if(f.size!=='all'&&sizeBand(a.p)!==f.size)continue;
 const s=buyStats(row[5],asOf,f.direct);if(!s||!s.yearCount||s.recent[1]<lo||s.recent[1]>=hi)continue;
 out.push({...a,stats:s});}
 return out;
}
export function sortBuy(rows,mode){return [...rows].sort((a,b)=>{const x=a.stats,y=b.stats;return (mode==='discount'?(x.discount??Infinity)-(y.discount??Infinity):mode==='volume'?y.count-x.count:mode==='recent'?y.recent[0]-x.recent[0]:x.recent[1]-y.recent[1])||a.n.localeCompare(b.n,'ko')||a.a-b.a;});}
export function priceDifference(ask,ref){return Number.isFinite(ask)&&ask>0&&Number.isFinite(ref)&&ref>0?{amount:ask-ref,rate:(ask/ref-1)*100}:null;}
export function findBuyRow(raw,a,approx){return raw.find(r=>apartmentKey(fromRaw(r,approx))===apartmentKey(a));}
