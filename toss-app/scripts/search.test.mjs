import test from 'node:test';import assert from 'node:assert/strict';import {rankRows,byComplex,filterRows} from '../src/search.js';
const mock={labels:{seoul:'서울'},matchTrades(tx,s,e,lo,hi,broker){const a=tx.filter(t=>t[0]>=s&&t[0]<e&&t[1]>=lo&&t[1]<hi&&(!broker||t[3])).sort((x,y)=>x[1]-y[1])[0];const future=tx.filter(t=>t[0]>=e&&(!broker||t[3]));return a&&future.length?[a,[...future].sort((x,y)=>y[1]-x[1])[0],future.at(-1)]:null}};
const tx=[[20250901,90000,3,1],[20250902,100000,3,1],[20251001,120000,3,1],[20251101,110000,3,1]],raw=[['영등포구','영등포동','테스트',59,'1',tx,'seoul']];
test('base/peak/recent and filters',()=>{const f={year:2025,month:9,lo:'9',hi:'10',q:'',direct:false,sizes:['21']};const r=rankRows(raw,mock,()=>24,f);assert.equal(r.length,1);assert.equal(r[0].base[1],90000);assert.equal(r[0].peak[1],120000);assert.equal(r[0].recent[1],110000);assert.ok(Math.abs(r[0].rise-100/3)<1e-8);assert.equal(byComplex([...r,...r]).length,1);assert.equal(rankRows(raw,mock,()=>24,{...f,q:'없는단지'}).length,0);assert.throws(()=>rankRows(raw,mock,()=>24,{...f,sizes:[]}));});

import {apartmentKey,fromRaw,parseSaved,purchaseAmount,tradeStats,gain,previousMonth,upsertHome} from '../src/personal-data.js';
test('personal identity distinguishes area and lot while grouping integer areas',()=>{const x=fromRaw(raw[0],()=>24);assert.equal(apartmentKey(x),apartmentKey({...x,a:59.9}));assert.notEqual(apartmentKey(x),apartmentKey({...x,j:'2'}));assert.equal(parseSaved(JSON.stringify({favorites:[x],home:[{...x,purchase:94000}]})).home.length,1);});
test('personal calculations use broker trades, latest-day median and purchase cutoff',()=>{const v=tradeStats([[20251101,100000,3,1],[20251201,120000,3,1],[20251201,140000,3,1],[20251202,200000,3,0]],20251231,'2025-11-01');assert.deepEqual(v.recent,[20251201,130000]);assert.equal(v.peak[1],140000);assert.equal(v.yearHigh[1],140000);assert.equal(v.yearLow[1],100000);assert.equal(tradeStats(tx,20251231,'2026-01-01'),null);assert.equal(purchaseAmount('9.4'),94000);assert.equal(purchaseAmount('0'),null);assert.equal(purchaseAmount(''),null);assert.equal(previousMonth(202601),202512);assert.equal(gain(130000,100000).amount,30000);});

import {comparePeers,peerDefaults,purchaseMonthBounds} from '../src/personal-data.js';
test('peer uses search matcher, exclusive upper price, next-month peak and own actual purchase',()=>{
 const h={...fromRaw(raw[0],()=>24),purchase:94000,bought:'2025-09-15'};
 const mk=(n,a,base,peak,end,pr='seoul',g='영등포구')=>[g,'동',n,a,'2',[[20250831,92000,3,1],[20250901,base,3,1],[20250902,base-5000,3,0],[20250930,250000,3,1],[20251001,peak,3,1],[20251101,end,3,1]],pr];
 const rows=[raw[0],mk('하한',59,92000,170000,100000),mk('상한',59,96000,200000,180000),mk('초과',59,96001,200000,180000),mk('다른평형',84,94000,180000,100000),mk('다른지역',59,94000,180000,100000,'gyeonggi','부천시'),mk('낮은상승률',59,94000,100000,95000)];
 const ap=a=>a===59?24:32;
 const x=comparePeers(rows,h,peerDefaults,ap,mock.matchTrades);
 assert.equal(x.total,3);assert.equal(x.rank,2);assert.deepEqual(x.higher.map(a=>a.n),['하한']);assert.equal(x.higher[0].peak[1],170000);assert.equal(x.ownPeak[1],120000);
 assert.equal(x.ownRate,(120000/94000-1)*100);
 const search=rankRows(rows.filter(r=>r[6]==='seoul'),mock,ap,{year:2025,month:9,lo:'9.2',hi:'9.6',q:'',direct:false,sizes:['21']});
 const expected=search.filter(r=>r.n!==h.n&&r.rise>x.ownRate);
 assert.deepEqual(x.higher.map(r=>[r.n,r.rate,r.base,r.peak]),expected.map(r=>[r.n,r.rise,r.base,r.peak]));
 assert.equal(comparePeers(rows,h,{region:'all',area:'all',range:2000},ap,mock.matchTrades).total,5);
 assert.equal(comparePeers(rows.slice(1),h,peerDefaults,ap,mock.matchTrades),null);
 assert.equal(purchaseMonthBounds('2025-02-30'),null);assert.equal(purchaseMonthBounds('2025-12-01').end,20260101);
});

test('saved home and favorites from old versions survive data refresh and peer comparison',()=>{const x=fromRaw(raw[0],()=>24);const saved={favorites:[x],home:[{...x,purchase:94000,bought:'2025-09-01'},{...x,j:'2',purchase:93000}]};const str=JSON.stringify(saved);const before=parseSaved(str);tradeStats(raw[0][5],20261207);assert.deepEqual(parseSaved(str),before);assert.deepEqual(before,saved);});

test('rolling year uses individual broker transaction extrema, not monthly medians; excludes anniversary and future trades',()=>{
 const rows=[[20251207,1000,3,1],[20251208,90000,3,1],[20260101,180000,3,1],[20260101,120000,3,1],[20261001,140000,3,1],[20261107,156500,3,1],[20261108,999999,3,0],[20261208,999999,3,1]];
 const before=JSON.stringify(rows),v=tradeStats(rows,20261207);
 assert.deepEqual(v.yearHigh,[20260101,180000,3,1]);assert.deepEqual(v.yearLow,[20251208,90000,3,1]);assert.deepEqual(v.recent,[20261107,156500]);assert.equal(JSON.stringify(rows),before);
 const stale=tradeStats([[20241101,100000,3,1]],20261207);assert.equal(stale.yearHigh,null);assert.equal(stale.yearLow,null);assert.deepEqual(stale.recent,[20241101,100000]);
 const leap=tradeStats([[20230228,80000,3,1],[20230301,90000,3,1],[20240229,100000,3,1]],20240229);assert.equal(leap.yearLow[0],20230301);assert.equal(leap.yearHigh[0],20240229);
 const tied=tradeStats([[20260101,100000,3,1],[20261201,100000,3,1]],20261207);assert.equal(tied.yearHigh[0],20261201);assert.equal(tied.yearLow[0],20261201);
});

test('search registration and editing preserve other records, unknown fields and existing stored values',()=>{const x=fromRaw(raw[0],()=>24),other={...x,j:'2',purchase:85000};const saved={favorites:[{...x,extra:'keep'}],home:[{...x,purchase:94000,bought:'2025-09-01',note:'keep'},other],futureSetting:{v:1}};const parsed=parseSaved(JSON.stringify(saved));assert.deepEqual(parsed,saved);const edited=upsertHome(parsed,x,96000,'2025-09-30');assert.deepEqual(edited.home[0],{...saved.home[0],purchase:96000,bought:'2025-09-30'});assert.deepEqual(edited.home[1],other);assert.deepEqual(edited.favorites,saved.favorites);assert.deepEqual(edited.futureSetting,saved.futureSetting);assert.deepEqual(parsed,saved);assert.throws(()=>parseSaved(JSON.stringify({...saved,home:[...saved.home,{unknown:true}]})));});

test('shared search filtering preserves region, area, inclusive lower and exclusive upper price',()=>{const m={...mock,cityKey:(p,g)=>p+':'+g.split(' ')[0]};const f={year:2025,month:9,lo:'9',hi:'10',q:'테스트',direct:false,sizes:['21'],selected:new Set(['seoul:영등포구'])};assert.deepEqual(filterRows(raw,m,()=>24,f),rankRows(raw,m,()=>24,f));assert.equal(filterRows(raw,m,()=>24,{...f,selected:new Set(['seoul:마포구'])}).length,0);});

test('full peer ranking includes own record exactly once with consistent rank',()=>{const h={...fromRaw(raw[0],()=>24),purchase:94000,bought:'2025-09-15'},other=['영등포구','동','다른단지',59,'2',[[20250901,94000,3,1],[20251001,180000,3,1]],'seoul'];const x=comparePeers([...raw,other],h,peerDefaults,()=>24,mock.matchTrades,true);assert.equal(x.all.length,x.total);assert.equal(x.all[x.rank-1].isOwn,true);assert.equal(x.all.filter(a=>a.isOwn).length,1);});
