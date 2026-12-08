'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{webcrypto}=require('node:crypto');
const liveRoot=process.argv[2];
if(!liveRoot)throw Error('Expected local published data checkout');
const loader=fs.readFileSync('data-loader.js','utf8');
const manifest=JSON.parse(fs.readFileSync(path.join(liveRoot,'data/live/manifest.json'),'utf8'));
const approx=a=>{const bands=[[35,42,16],[48,52,20],[58,63,24],[73,77,29],[82,86,32],[99,103,39],[112,116,44],[133,137,50]];return bands.find(([l,h])=>a>=l&&a<h)?.[2]??Math.max(1,Math.round(a*.39));};
function fixture(live){let count=0;const ld=vm.runInNewContext(loader+'\nLandData',{fetch:async url=>{count++;const p=url.replace(/^\//,'');try{const s=fs.readFileSync(path.join(p.startsWith('data/live/')?liveRoot:'.',p),'utf8');return {ok:!p.endsWith('manifest.json')||live,json:async()=>JSON.parse(s),text:async()=>s};}catch(e){return {ok:false,status:404}}},AbortController,setTimeout,clearTimeout,TextEncoder,crypto:webcrypto,Blob,Response,DecompressionStream,atob});return {ld,count:()=>count};}
(async()=>{const {fromRaw,comparePeers,tradeStats,peerDefaults,apartmentKey}=await import('../toss-app/src/personal-data.js');const old=fixture(false),fresh=fixture(true);await fresh.ld.refreshLive();assert.equal(fresh.ld.liveInfo().state,'published');
 for(const province of ['seoul','gyeonggi','incheon']){
  const oldRows=await old.ld.load(old.ld.plan(province,2025,9,new Set())),newRows=await fresh.ld.load(fresh.ld.plan(province,2025,9,new Set()));
  const map=new Map(newRows.map(r=>[apartmentKey(fromRaw(r,approx)),r]));
  const all=oldRows.filter(r=>r[5].some(t=>t[3]&&t[0]>=20250901&&t[0]<20251001&&t[1]>=40000&&t[1]<180000)&&r[5].some(t=>t[3]&&t[0]>=20251001));
  let tested=0,oldHigher=0,newHigher=0,oldTotal=0,newTotal=0,disappeared=0,missing=0,zeroNow=0;
  const examples=[];
  for(let i=0;i<all.length&&tested<40;i+=Math.max(1,Math.floor(all.length/40))){
   const r=all[i],a=fromRaw(r,approx),base=r[5].find(t=>t[3]&&t[0]>=20250901&&t[0]<20251001&&t[1]>=40000&&t[1]<180000);
   const home={...a,purchase:base[1],bought:'2025-09-'+String(base[0]).slice(-2)};
   const updated=map.get(apartmentKey(a));if(!updated){missing++;continue;}
   const before=tradeStats(r[5],20261202,home.bought),after=tradeStats(updated[5],manifest.latest_contract,home.bought);
   if(!before||!after)continue;
   const b=comparePeers(oldRows,home,before.recent,peerDefaults,approx,20261202),n=comparePeers(newRows,home,after.recent,peerDefaults,approx,manifest.latest_contract);
   if(!b||!n)continue;tested++;oldHigher+=b.higher.length;newHigher+=n.higher.length;oldTotal+=b.total;newTotal+=n.total;
   if(b.higher.length>0&&n.higher.length===0){zeroNow++;examples.push({before:b.higher.length,after:n.higher.length,beforeTotal:b.total,afterTotal:n.total,ownBefore:b.ownRate,ownAfter:n.ownRate});}
   if(n.total<b.total*.5)disappeared++;
  }
  console.log(JSON.stringify({province,oldRows:oldRows.length,newRows:newRows.length,oldTrades:oldRows.reduce((n,r)=>n+r[5].length,0),newTrades:newRows.reduce((n,r)=>n+r[5].length,0),tested,missing,oldHigher,newHigher,oldTotal,newTotal,zeroNow,disappeared,examples:examples.slice(0,3),requests:fresh.count()}));
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
