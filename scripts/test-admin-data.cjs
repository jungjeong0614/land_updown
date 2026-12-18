const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync('admin-data.js','utf8');
const now=Date.parse('2026-12-16T00:30:00Z');
const fresh={latest_contract:20261214,collected_at:'2026-12-16T00:00:00Z',partitions:[]};
function fixture(manifest,health,loaderState='published'){
 const elements={};const node=()=>({textContent:'',style:{},children:[],appendChild(x){this.children.push(x)},append(x){this.children.push(x)},replaceChildren(x){this.children=[x]},addEventListener(k,v){this[k]=v}});
 const document={getElementById(id){return elements[id]??=node()},createElement:node};
 let fetches=0,loads=0;
 class Clock extends Date{static now(){return now}}
 const sandbox={document,Date:Clock,AbortSignal,fetch:async()=>{fetches++;return {ok:!!health,json:async()=>health}},LandData:{refreshLive:async()=>{loads++},liveInfo:()=>({manifest,state:loaderState}),inventory:()=>[]}};
 vm.runInNewContext(source,sandbox);
 return {elements,fetches:()=>fetches,loads:()=>loads,trigger:()=>elements['tab-data'].click()};
}
test('admin only queries health on data tab; fresh collection date separate from contract date',async()=>{
 const f=fixture(fresh,{schema:1,state:'verified',updated_at:'2026-12-16T00:10:00Z'});
 assert.equal(f.fetches(),0);assert.equal(f.loads(),0);
 await f.trigger();assert.equal(f.fetches(),1);assert.equal(f.loads(),1);assert.equal(f.elements['data-health-state'].textContent,'오늘 데이터 반영 완료');assert.equal(f.elements['data-health-contract'].textContent,'2026.12.14');
});
test('failed or stale data is not presented as fresh',async()=>{
 const f=fixture({...fresh,collected_at:'2026-12-15T00:00:00Z'},{schema:1,state:'failed',reason:'connection',updated_at:'2026-12-16T00:20:00Z'});
 await f.trigger();assert.match(f.elements['data-health-state'].textContent,/갱신 지연/);assert.match(f.elements['data-health-detail'].textContent,/국토부 API 연결 오류/);
 const g=fixture(fresh,null,'cached');await g.trigger();assert.match(g.elements['data-health-state'].textContent,/조회 오류/);
});
