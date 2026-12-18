'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{pathToFileURL}=require('node:url');
test('previous-year matching: KST boundary, broker only, half-open band, cross-province, exact size and current price',async()=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'dashboard-test-'));
 try{
  fs.copyFileSync(path.resolve(__dirname,'../toss-app/src/personal-data.js'),path.join(temp,'personal-data.mjs'));
  fs.writeFileSync(path.join(temp,'dashboard.mjs'),fs.readFileSync(path.resolve(__dirname,'../personal-dashboard.js'),'utf8').replace('./personal-data.js?v=ui-2','./personal-data.mjs'));
  const {comparisonMonth,monthlyBase,recentDays,matchDailyPeers,compareFullPeers}=await import(pathToFileURL(path.join(temp,'dashboard.mjs')));
  const {apartmentKey}=await import(pathToFileURL(path.join(temp,'personal-data.mjs')));
  const b=comparisonMonth(new Date('2026-12-18T12:00:00+09:00'));
  assert.deepEqual(b,{year:2025,month:12,start:20251201,end:20260101});
  assert.equal(comparisonMonth(new Date('2027-01-01T00:30:00+09:00')).start,20260101);
  assert.equal(monthlyBase([[20251201,90000,1,0],[20251202,95000,1,1],[20251203,105000,1,1]],b,95000,105000)[1],95000);
  assert.equal(monthlyBase([[20251201,105000,1,1]],b,95000,105000),null);
  assert.deepEqual(recentDays([[20260101,100,1,1],[20260102,120,1,1],[20260102,140,1,1],[20260103,200,1,0]],b),[[20260102,130],[20260101,100]]);
  const home={pr:'seoul',g:'마포구',d:'염리동',n:'내 집',j:'1',a:59,p:24},other={pr:'gyeonggi',g:'성남시',d:'정자동',n:'비교',j:'2',a:59,p:24},outside={...other,j:'3'},wide={...other,j:'4',a:84,p:32},approx=a=>a===59?24:32;
  const old=[20251201,100000,1,1],tx=[old,[20261201,132000,1,1]],raw=(a,t)=>[a.g,a.d,a.n,a.a,a.j,t,a.pr],row=(a,broker=1)=>[a.pr,a.g,a.d,a.n,a.a,a.j,20261201,132000,5,broker,1,''];
  const idx=new Map([[apartmentKey(other),tx],[apartmentKey(outside),[[20251201,105000,1,1]]],[apartmentKey(wide),tx]]);
  const daily=matchDailyPeers([row(home),row(other),row(other,0),row(outside),row(wide)],idx,home,old,b,approx);
  assert.equal(daily.length,1);assert.equal(daily[0].a.pr,'gyeonggi');assert.ok(Math.abs(daily[0].rate-32)<1e-8);
  assert.equal(matchDailyPeers([row(other)],idx,home,old,b,approx,'seoul').length,0);
  const full=compareFullPeers([raw(home,tx),raw(other,tx),raw(outside,[[20251201,105000,1,1],[20261201,132000,1,1]]),raw(wide,tx)],home,old,b,approx);
  assert.equal(full.length,1);assert.equal(full[0].recent[1],132000);
 }finally{fs.rmSync(temp,{recursive:true,force:true});}
});
