'use strict';
// Generate only build artifacts, never modify the original historical dataset.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict');
function buildSeoulShards(root,out){
 const ld=vm.runInNewContext(fs.readFileSync(path.join(root,'data-loader.js'),'utf8')+'\nLandData',{});
 const cities=ld.districtsFor('seoul').map(x=>x.label),dir=path.join(out,'data/v3');
 assert.equal(cities.length,25);fs.mkdirSync(dir,{recursive:true});
 const counts=[];
 for(const [cohort,prefix,n] of [['recent','part-',8],['older','2024-',13]]){
  const byCity=new Map(cities.map(c=>[c,[]]));let oldBytes=0,rows=0,trades=0;
  for(let i=0;i<n;i++){const raw=fs.readFileSync(path.join(root,'data',prefix+String(i).padStart(2,'0')+'.js'),'utf8');oldBytes+=Buffer.byteLength(raw);const records=JSON.parse(raw.slice(raw.indexOf('['),raw.lastIndexOf(']')+1));for(const r of records){assert.ok(Array.isArray(r)&&r.length===6&&Array.isArray(r[5]));const list=byCity.get(r[0].split(' ')[0]);assert.ok(list,'Unknown historical district');list.push(r);rows++;trades+=r[5].length;}}
  let writtenRows=0,writtenTrades=0,bytes=0,maxCityBytes=0;
  for(const [i,c] of cities.entries()){const records=byCity.get(c),json=JSON.stringify(records),payload=zlib.gzipSync(json,{level:6}).toString('base64');assert.equal(zlib.gunzipSync(Buffer.from(payload,'base64')).toString(),json);writtenRows+=records.length;writtenTrades+=records.reduce((n,r)=>n+r[5].length,0);bytes+=payload.length;maxCityBytes=Math.max(maxCityBytes,payload.length);fs.writeFileSync(path.join(dir,'seoul-'+cohort+'-'+String(i).padStart(2,'0')+'.b64'),payload);}
  assert.equal(writtenRows,rows);assert.equal(writtenTrades,trades);counts.push({cohort,rows,trades,sourceBytes:oldBytes,shardBytes:bytes,maxCityBytes});
 }
 console.log('SEOUL_SHARDS '+JSON.stringify(counts));return counts;
}
module.exports={buildSeoulShards};
