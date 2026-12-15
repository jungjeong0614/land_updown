// Verified public complex metadata; fetch only a local static JSON file.
const provinces=new Set(['seoul','gyeonggi','incheon']);
const normalize=s=>String(s??'').normalize('NFC').trim().replace(/\s+/g,'');
const region=(p,g)=>p==='gyeonggi'?normalize(g).replace(/^(수원|성남|안양|부천|안산|고양|용인|화성)(?:시)?([가-힣]+구)$/,'$1시$2'):normalize(g);
const name=s=>normalize(s).replace(/아파트$/,'');
const lot=s=>{const t=normalize(s);return /^\d+(?:-\d+)?$/.test(t)?t.split('-').map(Number).join('-').replace(/-0$/,''):'';};
export function householdKey(p,g,d,j,n){const fields=[p,region(p,g),normalize(d),lot(j),name(n)];return provinces.has(p)&&fields.every(Boolean)?JSON.stringify(fields):'';}
const validDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&s>='1900-01-01'&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
export function householdIndex(data){
 if(data?.schema!==2||!Array.isArray(data.rows)||data.rows.length>150000)throw Error('Invalid complex metadata');
 const index=new Map(),conflicts=new Set();
 for(const r of data.rows){
  if(!Array.isArray(r)||r.length!==8||!r.slice(0,5).every(x=>typeof x==='string'&&x.length>0&&x.length<=200)||(r[5]!==null&&(!Number.isSafeInteger(r[5])||r[5]<1||r[5]>100000))||!['reb','bucheon'].includes(r[6])||(r[7]!==null&&(!validDate(r[7])||r[7]>data.source_date))||(r[5]===null&&r[7]===null))throw Error('Invalid complex row');
  const k=householdKey(...r.slice(0,5));if(!k)throw Error('Invalid complex identity');if(conflicts.has(k))continue;
  const old=index.get(k);if(old&&(old.count!==r[5]||old.approved!==r[7])){index.delete(k);conflicts.add(k);continue;}
  index.set(k,{count:r[5],source:r[6],approved:r[7]});
 }
 return index;
}
export function householdFor(index,a){
 const exact=index?.get(householdKey(a.pr,a.g,a.d,a.j,a.n));if(exact)return exact;
 // Only explicitly known administrative changes. Preserve exact legal dong, lot and name.
 const g=region(a.pr,a.g),aliases=a.pr==='gyeonggi'&&/^화성시(?:만세구|효행구|병점구|동탄구)$/.test(g)?['화성시']:a.pr==='incheon'?({'제물포구':['중구','동구'],'영종구':['중구'],'서해구':['서구'],'검단구':['서구']}[g]||[]):[];
 const hits=aliases.map(x=>index?.get(householdKey(a.pr,x,a.d,a.j,a.n))).filter(Boolean);
 return hits.length===1?hits[0]:null;
}
export function buildingAge(date,now=new Date()){
 if(!validDate(date))return null;const year=new Date(now.getTime()+9*3600000).getUTCFullYear(),approved=Number(date.slice(0,4));return year>=approved?year-approved+1:null;
}
export function approvalLabel(date,now=new Date()){
 const age=buildingAge(date,now);return age===null?'':date.slice(0,7).replace('-','.')+'('+age+'년차)';
}
export const householdOptions=Object.freeze([["all","전체"],["100","100세대 이상"],["300","300세대 이상"],["500","500세대 이상"],["1000","1,000세대 이상"],["2000","2,000세대 이상"]].map(Object.freeze));
export const ageOptions=Object.freeze([["all","전체"],["le5","5년차 이하"],["le10","10년차 이하"],["le15","15년차 이하"],["le20","20년차 이하"],["le30","30년차 이하"],["ge31","31년차 이상"]].map(Object.freeze));
export function complexFiltersActive(min,age){return min!=='all'||age!=='all';}
export function matchesComplexFilters(index,a,min='all',age='all',now=new Date()){
 if(!householdOptions.some(x=>x[0]===min)||!ageOptions.some(x=>x[0]===age))return false;
 if(!complexFiltersActive(min,age))return true;
 const h=householdFor(index,a);if(!h)return false;
 if(min!=='all'&&(!Number.isSafeInteger(h.count)||h.count<Number(min)))return false;
 if(age!=='all'){const years=buildingAge(h.approved,now);if(years===null)return false;if(age==='ge31'?years<31:years>Number(age.slice(2)))return false;}
 return true;
}
export function complexMetadataLabel(index,a,now=new Date()){
 const h=householdFor(index,a);if(!h)return '';const labels=[];
 if(h.count!==null)labels.push(h.count.toLocaleString('ko-KR')+'세대');
 const approved=approvalLabel(h.approved,now);if(approved)labels.push(approved);
 return labels.join(' · ');
}
let pending=null,loaded=null;
export function loadHouseholds(){
 if(loaded)return Promise.resolve(loaded);if(pending)return pending;
 pending=(async()=>{try{
  const r=await fetch('/data/complex-households.json?v=20261215-05',{credentials:'same-origin',redirect:'error',signal:AbortSignal.timeout(2500)});
  if(!r.ok)throw Error('Complex metadata unavailable');const text=await r.text();if(text.length>16000000)throw Error('Complex metadata too large');
  loaded=householdIndex(JSON.parse(text));return loaded;
 }catch{return new Map();}finally{pending=null;}})();return pending;
}
