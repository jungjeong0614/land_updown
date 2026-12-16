const test=require('node:test'),assert=require('node:assert/strict'),handler=require('../api/live-data.js');
function response(){return {headers:{},code:0,body:null,setHeader(k,v){this.headers[k]=v},status(c){this.code=c;return this},end(){return this},send(b){this.body=b;return this},json(b){this.body=b;return this}};}
test('public proxy allows only validated dataset names and preserves exact bytes',async()=>{
 const original=global.fetch,body=Buffer.from('[["종로구"]]');let calls=0;
 global.fetch=async url=>{calls++;assert.equal(url,'https://raw.githubusercontent.com/jungjeong0614/land_updown/molit-data/data/live/seoul-202611-0123456789abcdef01234567.json');return {ok:true,arrayBuffer:async()=>body}};
 try{const res=response();await handler({method:'GET',query:{file:'seoul-202611-0123456789abcdef01234567.json'}},res);assert.equal(res.code,200);assert.deepEqual(res.body,body);assert.equal(res.headers['Access-Control-Allow-Origin'],'*');
 const bad=response();await handler({method:'GET',query:{file:'../secret'}},bad);assert.equal(bad.code,404);assert.equal(calls,1);
 }finally{global.fetch=original;}
});
test('unpublished or unavailable manifest is not presented as valid',async()=>{const original=global.fetch;global.fetch=async()=>({ok:true,arrayBuffer:async()=>Buffer.from('{"schema":1,"source":"MOLIT","status":"staged","partitions":[{}]}')});try{const res=response();await handler({method:'GET',query:{file:'manifest.json'}},res);assert.equal(res.code,503);assert.equal(res.headers['Cache-Control'],'no-store');}finally{global.fetch=original;}});

test('health exposes only sanitized operational fields with no cache',async()=>{
 const original=global.fetch;
 global.fetch=async()=>({ok:true,arrayBuffer:async()=>Buffer.from(JSON.stringify({schema:1,state:'failed',updated_at:'2026-12-16T00:00:00Z',reason:'connection',completed:10,total:249,failed:1,secret:'must-not-expose'}))});
 try{const res=response();await handler({method:'GET',query:{file:'health.json'}},res);assert.equal(res.code,200);assert.equal(res.headers['Cache-Control'],'no-store');assert.equal(res.body.secret,undefined);assert.equal(res.body.reason,'connection');assert.equal(res.body.completed,10);}
 finally{global.fetch=original;}
});
