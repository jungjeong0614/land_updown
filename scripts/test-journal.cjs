'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const j=require('./journal.cjs'),{issue}=require('./journal-build.cjs');
const template=fs.readFileSync('gwanak-prugio-59.html','utf8');
const m={collected_at:'2026-12-29T21:20:00Z'};
const d={source:'MOLIT',schema:1,previous_collected_at:'2026-12-28T21:20:00Z',collected_at:m.collected_at,date:'2026-12-30',compared_partitions:3,uncompared_partitions:0,rows:[]},rows=[];
for(let i=0;i<20;i++){
 const name='가상'+i,tx=Array.from({length:6},(_,k)=>[20261201+k,55000+k*1000,10,1]);
 const next=[20261227,i===1?51000:63000,11,1];tx.push(next);
 rows.push(['가상구','가상동',name,59,'1',tx,'seoul']);
 d.rows.push(['seoul','가상구','가상동',name,59,'1',...next,1,'']);
}
const x=issue(rows,m,d,j.seed),archive=[x,...j.seed];
test('KST date, no duplicate, no weak evidence, no partial region',()=>{
 assert.equal(x.date,'2026-12-30');assert.equal(x.cases[0].mid,57500);
 assert.equal(issue(rows,m,d,archive),null);
 assert.equal(issue(rows,m,{...d,rows:d.rows.slice(0,19)},j.seed),null);
 assert.equal(issue(rows,m,{...d,uncompared_partitions:1},j.seed),null);
 assert.throws(()=>issue([],m,d,j.seed));
});
test('archive preserves prior values, both link directions and dated sitemap entries',()=>{
 assert.ok(j.validArchive(archive));assert.ok(!j.validArchive(archive.slice().reverse()));
 assert.equal(j.article(archive,1).title,j.article(j.seed,0).title);
 assert.match(j.article(archive,0).body,/href="\/insights\/2026-12-29"/);
 assert.match(j.article(archive,1).body,/href="\/insights\/2026-12-30"/);
 const xml=j.sitemap('<urlset></urlset>',archive.map(x=>x.date));
 assert.equal((xml.match(/<lastmod>/g)||[]).length,2);
 assert.match(xml,/2026-12-29<\/loc><lastmod>2026-12-29/);
});
test('HTML content, crawlable links, escaped names and matching article data',()=>{
 const edited=structuredClone(archive);
 edited[0].cases[0].name='</script><img src=x>';
 const r=j.article(edited,0),page=require('./insights.cjs').page;
 const html=page({months:[],latest_contract:20261228},'journal',template,edited,r);
 assert.ok(!html.includes('<img src=x>'));
 const meta=JSON.parse(html.match(/application\/ld\+json">(.+?)<\/script>/)[1]);
 assert.equal(meta.datePublished,x.date);assert.ok(html.includes('rel="canonical" href="'+meta.mainEntityOfPage+'"'));
 assert.match(html,/직전 90일/);assert.match(html,/report_to_search/);
 assert.match(page({months:[],latest_contract:20261228},'insights',template,archive),/href="\/insights\/2026-12-30"/);
});
