'use strict';
const DAY=86400000, KST=9*3600000;
function refreshNeeded(manifest,now=Date.now()){
 const valid=manifest&&manifest.schema===1&&manifest.source==='MOLIT'&&manifest.status==='published'&&Array.isArray(manifest.partitions)&&manifest.partitions.length>0;
 if(!valid)return true;
 const collected=Date.parse(manifest.collected_at);
 const dayStart=Math.floor((now+KST)/DAY)*DAY-KST;
 const cutoff=dayStart+6*3600000;
 return !Number.isFinite(collected)||collected<cutoff||collected>now;
}
module.exports={refreshNeeded};
if(require.main===module){
 const manifest=JSON.parse(require('node:fs').readFileSync(process.argv[2],'utf8'));
 process.stdout.write(String(refreshNeeded(manifest)));
}
