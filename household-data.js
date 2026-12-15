// Verified public complex information; no external API or credentials in the browser.
const provinces=new Set(['seoul','gyeonggi','incheon']);
const normalize=s=>String(s??'').normalize('NFC').trim().replace(/\s+/g,'');
const name=s=>normalize(s).replace(/아파트$/,'');
const lot=s=>{const t=normalize(s);return /^\d+(?:-\d+)?$/.test(t)?t.split('-').map(Number).join('-').replace(/-0$/,''):'';};
export function householdKey(p,g,d,j,n){const fields=[p,normalize(g),normalize(d),lot(j),name(n)];return provinces.has(p)&&fields.every(Boolean)?JSON.stringify(fields):'';}
export function householdIndex(data){
 if(data?.schema!==1||!Array.isArray(data.rows)||data.rows.length>150000)throw Error('Invalid household data');
 const index=new Map(),conflicts=new Set();
 for(const r of data.rows){
  if(!Array.isArray(r)||r.length!==7||!r.slice(0,5).every(x=>typeof x==='string'&&x.length>0&&x.length<=200)||!Number.isSafeInteger(r[5])||r[5]<1||r[5]>100000||!['reb','bucheon'].includes(r[6]))throw Error('Invalid household row');
  const k=householdKey(...r.slice(0,5));if(!k)throw Error('Invalid household identity');
  if(conflicts.has(k))continue;
  if(index.has(k)&&index.get(k).count!==r[5]){index.delete(k);conflicts.add(k);continue;}
  index.set(k,{count:r[5],source:r[6]});
 }
 return index;
}
export function householdFor(index,a){return index?.get(householdKey(a.pr,a.g,a.d,a.j,a.n))||null;}
let pending=null,loaded=null;
export function loadHouseholds(){
 if(loaded)return Promise.resolve(loaded);if(pending)return pending;
 pending=(async()=>{try{
  const r=await fetch('/data/complex-households.json?v=20261215-05',{credentials:'same-origin',redirect:'error',signal:AbortSignal.timeout(2500)});
  if(!r.ok)throw Error('Household data unavailable');const text=await r.text();if(text.length>16000000)throw Error('Household data too large');
  loaded=householdIndex(JSON.parse(text));return loaded;
 }catch{return new Map();}finally{pending=null;}})();return pending;
}
