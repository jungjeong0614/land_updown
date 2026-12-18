const test=require('node:test'),assert=require('node:assert/strict');
require('../web-route.js');require('../share-public.js');require('../daily-web.js');
test('public search share round trip preserves filters and Korean text',()=>{
 const f={province:'seoul',year:2025,month:9,lo:'8',hi:'10',q:'마포구',direct:false,sizes:['27to34'],regions:['seoul:마포구'],householdMin:'300',buildingAgeBand:'all'};
 const link=LandShare.shareSearch(f);
 assert.equal(new URL(link).origin,'https://land-updown.vercel.app');
 assert.equal(new URL(link).pathname,'/search');assert.equal(new URL(link).hash,'');assert.deepEqual(LandShare.fromURL(new URL(link)),f);
 const legacy=LandRoute.legacy(new URL('https://land-updown.vercel.app/#search='+encodeURIComponent(JSON.stringify(f))));assert.deepEqual(LandShare.fromURL(legacy),f);assert.equal(legacy.hash,'');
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

test('legacy tabs migrate while preserving campaign and today filters',()=>{for(const [name,path] of Object.entries(LandRoute.paths)){const u=LandRoute.legacy(new URL('https://land-updown.vercel.app/?utm_source=test#'+path.slice(1)));assert.equal(u.pathname,path);assert.equal(u.hash,'');assert.equal(u.searchParams.get('utm_source'),'test');assert.equal(LandRoute.tab(u),name);}const t=LandRoute.legacy(new URL('https://land-updown.vercel.app/?today_region=gyeonggi#today?day=2026-12-18&region=gyeonggi&band=10'));assert.equal(t.pathname,'/today');assert.equal(t.searchParams.get('day'),'2026-12-18');assert.equal(t.searchParams.get('today_region'),'gyeonggi');assert.equal(t.hash,'');});

test('route migration does not read or mutate personal localStorage and saved schema stays unchanged',async()=>{const fs=require('node:fs'),vm=require('node:vm');const raw=JSON.stringify({favorites:[{pr:'seoul',g:'마포구',d:'염리동',n:'테스트',j:'1',a:84,p:32}],home:[{pr:'seoul',g:'마포구',d:'염리동',n:'테스트',j:'1',a:84,p:32,purchase:96000,bought:'2025-09-10',other:'preserved'}]});let state=raw;const url=new URL('https://land-updown.vercel.app/#my-home');const ctx={URL,URLSearchParams,location:{href:url.href},history:{state:null,replaceState(_s,_t,p){assert.equal(p,'/my-home');}},addEventListener(){},localStorage:{getItem(){throw Error('routing must not read personal storage')},setItem(){throw Error('routing must not write personal storage')}}};vm.runInNewContext(fs.readFileSync(require.resolve('../web-route.js'),'utf8'),ctx);const source=fs.readFileSync(require.resolve('../toss-app/src/personal-data.js'),'utf8');const {parseSaved}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));assert.deepEqual(parseSaved(state),JSON.parse(raw));assert.equal(state,raw);assert.match(fs.readFileSync(require.resolve('../personal-web.js'),'utf8'),/land_updown_web_personal_v1/);});
