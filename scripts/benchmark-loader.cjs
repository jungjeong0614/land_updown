'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process'),{webcrypto,createHash}=require('node:crypto'),{performance}=require('node:perf_hooks');
const baseline=process.argv[2],liveRoot=process.argv[3];if(!baseline||!liveRoot)throw Error('baseline and published data required');
const gitFile=p=>execFileSync('git',['show',baseline+':'+p],{encoding:'utf8'});
const oldLoader=gitFile('data-loader.js'),newLoader=fs.readFileSync('data-loader.js','utf8');
const oldPersonal=gitFile('toss-app/src/personal-data.js');
const shardRoot=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'land-shards-'));require('./build-seoul-shards.cjs').buildSeoulShards('.',shardRoot);process.on('exit',()=>fs.rmSync(shardRoot,{recursive:true,force:true}));
const approx=vm.runInNewContext(fs.readFileSync('search-web.js','utf8').match(/const approx=[^\n]+/)[0]+'\napprox');
const importSource=s=>import('data:text/javascript;base64,'+Buffer.from(s).toString('base64'));
function fixture(code){let fetches=0,parses=0,bytes=0;
 const ld=vm.runInNewContext(code+'\nLandData',{JSON:{stringify:JSON.stringify,parse:s=>{parses++;return JSON.parse(s);}},fetch:async url=>{fetches++;const p=url.replace(/^\//,'');try{const s=fs.readFileSync(path.join(p.startsWith('data/live/')?liveRoot:p.startsWith('data/v3/')?shardRoot:'.',p),'utf8');bytes+=Buffer.byteLength(s);return {ok:true,json:async()=>JSON.parse(s),text:async()=>s};}catch{return {ok:false,status:404};}},AbortController,AbortSignal,setTimeout,clearTimeout,TextEncoder,crypto:webcrypto,Blob,Response,DecompressionStream,atob});
 if(ld.setHistoryShards)ld.setHistoryShards(true);return {ld,counts:()=>({fetches,parses,bytes})};
}
function signature(rows){const hashes=rows.map(r=>JSON.stringify([r.slice(0,5),r[6],r[5].map(t=>JSON.stringify(t)).sort()]));return createHash('sha256').update(hashes.sort().join('\n')).digest('hex');}
function rankSignature(rows){return createHash('sha256').update(rows.map(r=>JSON.stringify([r.pr,r.g,r.d,r.n,r.j,r.a,r.base,r.peak,r.recent,r.rise])).sort().join('\n')).digest('hex');}
function delta(after,before){return {fetches:after.fetches-before.fetches,parses:after.parses-before.parses,bytes:after.bytes-before.bytes};}
async function measure(f,scenario){const {ld}=f;await ld.refreshLive();assert.equal(ld.liveInfo().state,'published');const spec=ld.plan(scenario.p,scenario.y,scenario.m,new Set(scenario.selected));let before=f.counts(),start=performance.now();const rows=await ld.load(spec);const cold={ms:Math.round(performance.now()-start),...delta(f.counts(),before)};const times=[],requests=[],parses=[];for(let i=0;i<3;i++){before=f.counts();start=performance.now();const warm=await ld.load(spec);times.push(Math.round(performance.now()-start));requests.push(delta(f.counts(),before).fetches);parses.push(delta(f.counts(),before).parses);assert.equal(signature(warm),signature(rows));}
 return {rows,cold,warmMs:times.sort((a,b)=>a-b)[1],warmFetches:requests,warmParses:parses,cache:ld.cacheStats?.(),fileCount:spec.paths.length};}
(async()=>{const beforePersonal=await importSource(oldPersonal),afterPersonal=await import('../toss-app/src/personal-data.js'),oldSearch=await importSource(gitFile('toss-app/src/search.js')),newSearch=await import('../toss-app/src/search.js');
 for(const scenario of [{id:'seoul_default',p:'seoul',y:2025,m:9,selected:[]},{id:'seoul_saved_district',p:'seoul',y:2023,m:1,selected:['seoul:영등포구']},{id:'gyeonggi_saved_city',p:'gyeonggi',y:2023,m:1,selected:['gyeonggi:부천시']},{id:'incheon_saved_district',p:'incheon',y:2023,m:1,selected:['incheon:연수구']}]){
  const old=fixture(oldLoader),fresh=fixture(newLoader);const a=await measure(old,scenario),b=await measure(fresh,scenario);assert.equal(signature(a.rows),signature(b.rows),scenario.id+' data mismatch');
  const f={year:scenario.y,month:scenario.m,lo:'4',hi:'18',q:'',direct:false,sizes:['20','21','27','35']};
  const r1=oldSearch.rankRows(a.rows,old.ld,approx,f),r2=newSearch.rankRows(b.rows,fresh.ld,approx,f);assert.equal(rankSignature(r1),rankSignature(r2),scenario.id+' ranking mismatch');
  const asOf=fresh.ld.liveInfo().manifest.latest_contract;let stats=0;
  for(const row of b.rows.slice(0,100)){const old=beforePersonal.tradeStats(row[5],asOf),next=afterPersonal.tradeStats(row[5],asOf);assert.deepEqual(next,old?{recent:old.recent,peak:old.peak,yearHigh:old.yearHigh,yearLow:old.yearLow}:null);stats++;}
  const candidate=b.rows.find(r=>r[5].some(t=>t[3]&&t[0]>=20250901&&t[0]<20251001)&&r[5].some(t=>t[3]&&t[0]>=20251001));if(candidate){const base=candidate[5].find(t=>t[3]&&t[0]>=20250901&&t[0]<20251001);const home={...afterPersonal.fromRaw(candidate,approx),purchase:base[1],bought:'2025-09-'+String(base[0]).slice(-2)};const x=beforePersonal.comparePeers(a.rows,home,beforePersonal.peerDefaults,approx,old.ld.matchTrades),y=afterPersonal.comparePeers(b.rows,home,afterPersonal.peerDefaults,approx,fresh.ld.matchTrades);assert.equal(JSON.stringify(x),JSON.stringify(y));}
  const summary=x=>({cold:x.cold,warmMs:x.warmMs,warmFetches:x.warmFetches,warmParses:x.warmParses,cache:x.cache});
  console.log('BENCH '+JSON.stringify({scenario:scenario.id,files:b.fileCount,rows:b.rows.length,trades:b.rows.reduce((n,r)=>n+r[5].length,0),ranked:r2.length,statsChecked:stats,old:summary(a),new:summary(b)}));
  if(global.gc)global.gc();
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
