const test=require('node:test'),assert=require('node:assert/strict');
require('../share-public.js');require('../daily-web.js');
test('public search share round trip preserves filters and Korean text',()=>{
 const f={province:'seoul',year:2025,month:9,lo:'8',hi:'10',q:'마포구',direct:false,sizes:['27to34'],regions:['seoul:마포구'],householdMin:'300',buildingAgeBand:'all'};
 const link=LandShare.shareSearch(f);
 assert.equal(new URL(link).origin,'https://land-updown.vercel.app');
 assert.deepEqual(LandShare.fromHash(new URL(link).hash),f);
 assert.equal(LandShare.fromHash('#search=%invalid'),null);
 const d=LandShare.rankData([{name:'공개단지',area:84,rise:12.3}],f,'조건','2026.12.01');
 assert.equal(d.lines[0],'1. 공개단지 · 84㎡  +12.3%');
 assert.equal(d.url,link);
});
test('report filtering defaults to brokerage records and preserves repeated transactions',()=>{
 const a=['seoul','마포구','동','단지',84,'1',20261201,100000,3,1,2,'high'];
 const b=['seoul','마포구','동','단지',84,'1',20261201,300000,3,1,1,'low'];
 const c=['gyeonggi','구','동','단지',84,'1',20261201,50000,3,0,3,''];
 assert.equal(LandDaily.count(LandDaily.filterRows([a,b,c],'all','all','all',false)),3);
 assert.deepEqual(LandDaily.filterRows([a,b,c],'seoul','high','10',false),[a]);
 assert.deepEqual(LandDaily.filterRows([a,b,c],'all','all','25',false),[b]);
 assert.deepEqual(LandDaily.filterRows([a,b,c],'gyeonggi','all','5',true),[c]);
});
test('report paths are immutable and constrained',()=>{
 const sha='a'.repeat(64),r={date:'2026-12-18',collected_at:'2026-12-18T00:00:00Z',sha256:sha,path:'data/live/daily-'+sha.slice(0,24)+'.json'};
 assert.ok(LandDaily.validRef(r));
 assert.ok(!LandDaily.validRef({...r,path:'https://other.test/a'}));
});

test('monthly market totals use only the latest contract month, independent of daily reports',()=>{
 const m={latest_contract:20261217,partitions:[{province:'seoul',city:'마포구',month:202612,trades:12},{province:'seoul',city:'서초구',month:202612,trades:40},{province:'seoul',city:'마포구',month:202611,trades:999},{province:'gyeonggi',city:'부천시',month:202612,trades:20}]};
 const s=LandDaily.monthlySummary(m);
 assert.equal(s.total,72);assert.equal(s.groups[0].total,52);assert.equal(s.groups[0].rank[0].city,'서초구');
 assert.equal(LandDaily.monthlySummary(null).available,false);
});

test('top region is the overall monthly winner and retains tied regions',()=>{
 const m={latest_contract:20261217,partitions:[{province:'seoul',city:'마포구',month:202612,trades:40},{province:'gyeonggi',city:'화성시',month:202612,trades:40},{province:'incheon',city:'부평구',month:202612,trades:20}]};
 assert.deepEqual(LandDaily.topRegions(LandDaily.monthlySummary(m)).map(x=>x.city),['마포구','화성시']);
 assert.deepEqual(LandDaily.topRegions(LandDaily.monthlySummary(null)),[]);
});
test('rise leaders compare all three same-date reports and preserve display ties',()=>{
 const row=(p,region,rise,date='2026.12.17')=>LandDaily.parseRiseRow(p,['1',region,'동','단지','84','4.60억 (2025.09.10)','11.50억 (2026.10.27)','11.10억 (2026.10.30)',rise],date);
 const a=row('seoul','서울 마포구','+126.6%'),b=row('gyeonggi','경기 성남시','+150.0%'),c=row('incheon','인천 연수구','+80.7%');
 assert.deepEqual(LandDaily.riseLeaders([a,b,c]),[b]);
 assert.equal(LandDaily.riseLeaders([a,b,{...c,rise:150}]).length,2);
 assert.throws(()=>LandDaily.riseLeaders([a,b,{...c,date:'2026.12.16'}]));
 assert.throws(()=>LandDaily.parseRiseRow('seoul',[],a.date));
});
