'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {buildSnapshot,validSnapshot,renderHome}=require('./today-snapshot.cjs');
const {createHandler}=require('../api/today-home.js');
const root=path.resolve(__dirname,'..'),template=fs.readFileSync(path.join(root,'index.html'),'utf8');
const ld=new Function(fs.readFileSync(path.join(root,'data-loader.js'),'utf8')+'\nreturn LandData;')();
const rows=[
 ['마포구','염리동','테스트 <단지>',59,'1',[[20250901,60000,1,1],[20251001,90000,1,1],[20261210,100000,1,1],[20261211,110000,1,1]],'seoul'],
 ['마포구','염리동','테스트 <단지>',84,'1',[[20261212,120000,1,1]],'seoul'],
 ['화성시','동탄동','경기 단지',59,'2',[[20250901,50000,1,1],[20261212,60000,1,1]],'gyeonggi'],
 ['연수구','송도동','인천 단지',84,'3',[[20250901,40000,1,1],[20261212,45000,1,1]],'incheon']
];
const s=buildSnapshot(rows,ld,{collected_at:'2026-12-17T21:30:00Z'});
test('actual aggregate, apartment area deduplication, rise formula, bands',()=>{
 assert.equal(s.cityTop[0].name,'마포구');assert.equal(s.cityTop[0].count,3);
 assert.equal(s.aptTop[0].count,3);assert.equal(s.latest_contract,20261212);
 assert.equal(s.months.at(-1).seoul,3);assert.equal(s.riseTop[0].base,60000);
 assert.equal(s.riseTop[0].peak,110000);assert.equal(s.topics[0].rank[0].name,'테스트 <단지>');
 assert.equal(validSnapshot({...s,latest_contract:0}),false);
 assert.equal(validSnapshot({...s,riseTop:[{...s.riseTop[0],rise:999}]}),false);
});
test('first HTML contains data and preserves existing identity',()=>{
 const html=renderHome(template,s);
 assert.match(html,/id="today-panel" aria-label="오늘의 부동산">/);
 assert.match(html,/테스트 &lt;단지&gt;/);assert.match(html,/12억/);assert.match(html,/2026.12.12/);assert.match(html,/data-land-share=/);
 assert.match(html,/id="search" hidden/);assert.match(html,/ca-pub-9419624407917113/);
 assert.match(html,/rel="canonical"/);assert.match(html,/서울 현재 확인된 중개거래/);
 assert.match(html,/거래량 많은 지역 TOP 10/);assert.match(html,/최고가 거래 TOP 12/);assert.doesNotMatch(html,/월별 실거래량/);
 assert.doesNotMatch(html,/<단지>/);assert.doesNotMatch(html,/daily-analysis-summary|비교 브리핑은|숫자보다 중요한 비교 기준/);assert.match(html,/data-today-province="seoul"/);assert.doesNotMatch(html,/<h4>경기/);
});
function response(){return {headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.code=n;return this},end(b){this.body=b;return this}}}
test('published HTML, HEAD and fallback on upstream failure',async()=>{
 let fail=false;
 const h=createHandler({fetchRemote:async()=>{if(fail)throw Error('test upstream');return s},template:()=>template,fallback:()=>null});
 const a=response();await h({method:'GET'},a);assert.equal(a.code,200);assert.equal(a.headers['X-Today-Snapshot'],'published');assert.match(a.body,/테스트/);assert.match(a.body,/data-today-province="seoul"/);const scoped=response();await h({method:'GET',query:{today_region:'incheon'}},scoped);assert.equal(scoped.code,200);assert.match(scoped.body,/data-today-province="incheon"/);
 fail=true;const b=response();await h({method:'GET'},b);assert.equal(b.code,200);assert.equal(b.headers['X-Today-Snapshot'],'last_good');
 const c=response();await h({method:'HEAD'},c);assert.equal(c.body,undefined);
 const d=response();await h({method:'POST'},d);assert.equal(d.code,405);
 const h2=createHandler({fetchRemote:async()=>{throw Error('test upstream')},template:()=>template,fallback:()=>s});
 const e=response();await h2({method:'GET'},e);assert.equal(e.code,200);assert.equal(e.headers['X-Today-Snapshot'],'build_fallback');
});

test('region filter and regional apartment leader',()=>{const html=renderHome(template,s,'gyeonggi');assert.match(html,/data-today-province="gyeonggi"/);assert.match(html,/경기 현재 확인된 중개거래/);assert.match(html,/경기 단지/);assert.doesNotMatch(html,/테스트 &lt;단지&gt;/);assert.match(renderHome(template,s,'all'),/수도권 현재 확인된 중개거래/);assert.match(renderHome(template,s,'incheon'),/인천 현재 확인된 중개거래/);assert.match(renderHome(template,s,'invalid'),/data-today-province="seoul"/);});

test('clean today links and direct search route SSR',async()=>{const h=createHandler({fetchRemote:async()=>s,template:()=>template,fallback:()=>s});const a=response();await h({method:'GET',query:{route:'today',today_region:'gyeonggi'}},a);assert.equal(a.code,200);assert.match(a.body,/href="\/today\?today_region=gyeonggi"/);assert.match(a.body,/href="\/market.html"/);assert.doesNotMatch(a.body,/href="\/#(?:today|search|buy|my-home|favorites)/);const b=response();await h({method:'GET',query:{route:'search'}},b);assert.equal(b.code,200);assert.match(b.body,/id="search">/);assert.match(b.body,/id="today-panel" aria-label="오늘의 부동산" hidden/);assert.match(b.body,/data-personal-tab="search" aria-current="page"/);});

test('contract day aggregation and historic data are explicit',()=>{const day=s.contract_days[0];assert.equal(day.day,20261212);assert.equal(day.regions.reduce((n,r)=>n+r.count,0),3);assert.equal(day.regions.find(r=>r.p==='gyeonggi').high,1);assert.match(renderHome(template,s,'all','today','20261210'),/2026.12.10/);assert.match(renderHome(template,s,'all','today','20261201'),/공유된 계약일 자료는 현재 제공되지/);});

test('public routes expose distinct initial HTML metadata and canonical URLs',()=>{const home=renderHome(template,s);for(const view of ['search','buy']){const html=renderHome(template,s,'seoul',view);assert.ok(html.includes('rel="canonical" href="https://land-updown.vercel.app/'+view+'"'));assert.ok(html.includes('property="og:url" content="https://land-updown.vercel.app/'+view+'"'));assert.notEqual(html.match(/<title>(.*?)<\/title>/)[1],home.match(/<title>(.*?)<\/title>/)[1]);assert.notEqual(html.match(/name="description" content="([^"]*)"/)[1],home.match(/name="description" content="([^"]*)"/)[1]);assert.ok(html.includes('landAnalyticsConsentV1'));}assert.ok(home.includes('rel="canonical" href="https://land-updown.vercel.app/"'));});
