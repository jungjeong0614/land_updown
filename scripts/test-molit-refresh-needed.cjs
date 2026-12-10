'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{refreshNeeded}=require('./molit-refresh-needed.cjs');
const now=Date.parse('2026-12-10T01:40:00Z');
const valid={schema:1,source:'MOLIT',status:'published',partitions:[{}],latest_contract:20261208};
test('scheduled retries skip only a valid snapshot collected after 06:00 KST today',()=>{
 for(const [collected_at,expected] of [['2026-12-09T05:37:45Z',true],['2026-12-09T20:59:59Z',true],['2026-12-09T21:00:00Z',false],['2026-12-10T00:05:00Z',false],['2026-12-10T02:00:00Z',true],['bad',true]])assert.equal(refreshNeeded({...valid,collected_at},now),expected);
 assert.equal(refreshNeeded(null,now),true);
 assert.equal(refreshNeeded({...valid,status:'failed',collected_at:'2026-12-10T00:05:00Z'},now),true);
 assert.equal(refreshNeeded({...valid,partitions:[],collected_at:'2026-12-10T00:05:00Z'},now),true);
});
