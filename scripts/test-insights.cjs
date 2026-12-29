'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {compare,page,feature}=require('./insights.cjs');
const template=fs.readFileSync('gwanak-prugio-59.html','utf8');
const s={month:202612,latest_contract:20261228,months:[{ym:202610,seoul:4488,gyeonggi:13356,incheon:2536},{ym:202611,seoul:3680,gyeonggi:10990,incheon:2091}]};
test('pre-upgrade daily snapshot and revised counts use the right comparison base',()=>{
 assert.equal(compare(s).comparisons[0].yoy.percent,9.8);
 const revised={...s,yearAgo:{ym:202511,seoul:3680,gyeonggi:11770,incheon:2528}};
 assert.equal(compare(revised).comparisons[0].yoy.delta,0);
 assert.equal(compare({...s,months:[]}),null);
 assert.equal(compare({...s,yearAgo:{ym:202511,seoul:'<script>'}}),null);
 assert.match(feature(s),/전월 대비 -18.0%/);
});
test('distinct SSR pages with canonical, consent and one publisher script',()=>{
 for(const [key,url] of [['insights','/insights'],['volume','/insights/volume'],['districts','/insights/mapo-yeongdeungpo']]){
  const html=page(s,key,template);
  assert.ok(html.includes('rel="canonical" href="https://land-updown.vercel.app'+url+'"'));
  assert.equal(html.match(/<h1>/g).length,1);
  assert.equal(html.match(/adsbygoogle\.js/g).length,1);
  assert.ok(html.includes('landAnalyticsConsentV1'));
  assert.ok(!html.includes('land_updown_web_personal_v1'));
  if(key==='volume')assert.match(html,/889건 감소/);
 }
});
