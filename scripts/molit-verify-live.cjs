'use strict';
const fs=require('node:fs'),crypto=require('node:crypto');
const {refreshNeeded,validManifest}=require('./molit-refresh-needed.cjs');
const BASE='https://land-updown.vercel.app/';
const PROVINCES=['seoul','gyeonggi','incheon'];
const DAY=86400000,KST=9*3600000;
function sameSnapshot(actual,expected){
 if(!validManifest(actual)||!validManifest(expected)||actual.collected_at!==expected.collected_at||actual.latest_contract!==expected.latest_contract||actual.partitions.length!==expected.partitions.length)return false;
 const keys=m=>m.partitions.map(p=>JSON.stringify([p.province,p.city,p.month,p.sha256,p.trades,p.cancelled])).sort().join('\n');
 return keys(actual)===keys(expected);
}
async function getBytes(path,fetcher=fetch){
 const r=await fetcher(BASE+path,{cache:'no-store',signal:AbortSignal.timeout(15000),redirect:'error'});
 if(!r.ok)throw Error('HTTP '+r.status);
 const b=Buffer.from(await r.arrayBuffer());
 if(b.length>3500000)throw Error('response too large');
 return b;
}
async function verify({expected=null,now=Date.now(),fetcher=fetch}={}){
 try{
  const live=JSON.parse(await getBytes('data/live/manifest.json',fetcher));
  if(!validManifest(live))return {ok:false,reason:'invalid_manifest'};
  if(refreshNeeded(live,now))return {ok:false,reason:'stale_manifest',collected_at:live.collected_at,latest_contract:live.latest_contract};
  if(expected&&!sameSnapshot(live,expected))return {ok:false,reason:'snapshot_mismatch'};
  const latestMonth=Math.max(...live.partitions.map(p=>p.month));
  for(const pr of PROVINCES){
   const p=live.partitions.filter(f=>f.province===pr&&f.month===latestMonth).sort((a,b)=>b.trades-a.trades)[0];
   if(!p)return {ok:false,reason:'missing_province'};
   const bytes=await getBytes(p.path,fetcher);
   if(crypto.createHash('sha256').update(bytes).digest('hex')!==p.sha256)return {ok:false,reason:'partition_hash_mismatch'};
  }
  return {ok:true,reason:'verified',collected_at:live.collected_at,latest_contract:live.latest_contract,partitions:live.partitions.length};
 }catch(e){return {ok:false,reason:'live_unavailable'};}
}
function shouldAlert(now=Date.now()){
 const hour=new Date(now+KST).getUTCHours();
 return hour===9||hour===21;
}
module.exports={validManifest,sameSnapshot,verify,shouldAlert};
if(require.main===module)(async()=>{
 const expected=process.argv[2]?JSON.parse(fs.readFileSync(process.argv[2],'utf8')):null;
 const tries=process.env.MOLIT_VERIFY_WAIT==='1'?10:1;
 let result;
 for(let i=0;i<tries;i++){
  result=await verify({expected});
  if(result.ok)break;
  if(i+1<tries)await new Promise(r=>setTimeout(r,15000));
 }
 console.log(JSON.stringify(result));
 if(!result.ok)process.exitCode=1;
})().catch(()=>{console.log(JSON.stringify({ok:false,reason:'verification_error'}));process.exitCode=1;});
