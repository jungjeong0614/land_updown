'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{refreshNeeded}=require('./molit-refresh-needed.cjs');
const now=Date.parse('2026-12-10T01:40:00Z');
const valid={schema:1,source:'MOLIT',status:'published',partitions:['seoul','gyeonggi','incheon'].map(province=>({province,city:province,month:202612,trades:0,source_count:0,cancelled:0,sha256:'a'.repeat(64),path:'data/live/'+province+'-202612-'+'a'.repeat(24)+'.json'})),latest_contract:20261208};
test('scheduled retries skip only a valid snapshot collected after 06:00 KST today',()=>{
 for(const [collected_at,expected] of [['2026-12-09T05:37:45Z',true],['2026-12-09T20:59:59Z',true],['2026-12-09T21:00:00Z',false],['2026-12-10T00:05:00Z',false],['2026-12-10T02:00:00Z',true],['bad',true]])assert.equal(refreshNeeded({...valid,collected_at},now),expected);
 assert.equal(refreshNeeded(null,now),true);
 assert.equal(refreshNeeded({...valid,partitions:[{}],collected_at:'2026-12-10T00:05:00Z'},now),true);
 assert.equal(refreshNeeded({...valid,status:'failed',collected_at:'2026-12-10T00:05:00Z'},now),true);
 assert.equal(refreshNeeded({...valid,partitions:[],collected_at:'2026-12-10T00:05:00Z'},now),true);
});
