'use strict';
const DAY=86400000, KST=9*3600000;
const PROVINCES=['seoul','gyeonggi','incheon'];
function validManifest(m){
 if(!m||m.schema!==1||m.source!=='MOLIT'||m.status!=='published'||!Number.isInteger(m.latest_contract)||!Number.isFinite(Date.parse(m.collected_at))||!Array.isArray(m.partitions)||!m.partitions.length)return false;
 const seen=new Set();
 for(const p of m.partitions){
  if(!PROVINCES.includes(p.province)||typeof p.city!=='string'||!p.city||!Number.isInteger(p.month)||p.month%100<1||p.month%100>12||p.month<202301||!Number.isInteger(p.trades)||p.trades<0||!Number.isInteger(p.cancelled)||p.cancelled<0||p.source_count!==p.trades+p.cancelled||typeof p.sha256!=='string'||!/^[a-f0-9]{64}$/.test(p.sha256)||p.path!==`data/live/${p.province}-${p.month}-${p.sha256.slice(0,24)}.json`)return false;
  const key=JSON.stringify([p.province,p.city,p.month]);if(seen.has(key))return false;seen.add(key);
 }
 return PROVINCES.every(pr=>m.partitions.some(p=>p.province===pr));
}

function refreshNeeded(manifest,now=Date.now()){
 const valid=validManifest(manifest);
 if(!valid)return true;
 const collected=Date.parse(manifest.collected_at);
 const dayStart=Math.floor((now+KST)/DAY)*DAY-KST;
 const cutoff=dayStart+6*3600000;
 return !Number.isFinite(collected)||collected<cutoff||collected>now;
}
module.exports={refreshNeeded,validManifest};
if(require.main===module){
 const manifest=JSON.parse(require('node:fs').readFileSync(process.argv[2],'utf8'));
 process.stdout.write(String(refreshNeeded(manifest)));
}
