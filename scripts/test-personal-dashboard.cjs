'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const source=path.resolve(__dirname,'..'),root=fs.existsSync(path.join(source,'public/personal-dashboard.js'))?path.join(source,'public'):source;
const dataRoot=fs.existsSync(path.join(root,'personal-data.js'))?root:path.join(source,'toss-app/src');
const fixture=`<!doctype html><html lang="ko"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/search-web.css"><link rel="stylesheet" href="/web-design.css"><link rel="stylesheet" href="/personal-dashboard.css"><body><main><header><h1>수도권 아파트 상승률 판독기</h1><p>매일 업데이트</p></header><nav class="portal-nav"><a aria-current="page" href="/today">오늘</a><a href="/my-home">내 아파트</a><a href="/favorites">관심 아파트</a><a href="/search">상승률 판독기</a><a href="/buy">매수 아파트 찾기</a></nav><section id="today-panel" class="panel"><div data-today-static>공개 시장 통계 유지</div></section></main><script type="module">
import {mountDashboard,comparisonMonth,monthlyBase,matchDailyPeers,compareFullPeers} from '/personal-dashboard.js';
const assert=(x,msg)=>{if(!x)throw new Error(msg)};
const b=comparisonMonth(new Date('2026-12-18T12:00:00+09:00'));
assert(b.start===20251201&&b.end===20260101,'December rollover');assert(comparisonMonth(new Date('2027-01-01T00:30:00+09:00')).start===20260101,'KST January rollover');
const bounds=comparisonMonth(),d=bounds.end,old=bounds.start,approx=a=>a===59?24:a===84?32:20;
const home={pr:'seoul',g:'마포구',d:'염리동',n:'내 집 테스트',j:'1',a:59,p:24,purchase:96000,bought:'2025-02-01'},fav={pr:'seoul',g:'마포구',d:'염리동',n:'관심 단지 테스트',j:'2',a:59,p:24},other={pr:'gyeonggi',g:'성남시 분당구',d:'정자동',n:'다른 급지가 아니라 비교할 매우 긴 이름의 아파트',j:'3',a:59,p:24};
const raw=(a,tx)=>[a.g,a.d,a.n,a.a,a.j,tx,a.pr];const current=d+1;
const raws=[raw(home,[[old,100000,1,1],[current,128000,1,1]]),raw(fav,[[old,150000,1,1],[current,151000,1,1]]),raw(other,[[old,102000,1,1],[current,132000,1,1]])];
const make=(a,p,broker=1)=>[a.pr,a.g,a.d,a.n,a.a,a.j,current,p,5,broker,1,''];
const daily=[make(home,128000),make(fav,151000),make(other,132000),make(other,80000,0)];
assert(monthlyBase([[old,90000,1,0],[old,100000,1,1]],bounds)[1]===100000,'broker only');
assert(monthlyBase([[old,90000,1,1],[old,100000,1,1],[old,105000,1,1]],bounds,95000,105000)[1]===100000,'half-open range');
assert(compareFullPeers(raws,home,raws[0][5][0],bounds,approx).length===1,'same price and exact band cross-province');
const saved={home:[home],favorites:[fav]},calls=[],events=[];
if(location.search.includes('empty')){saved.home=[];saved.favorites=[]}
window.LandDaily={validRef:()=>true,getReport:async()=>({date:'2026-12-18',compared_partitions:1,rows:daily})};
window.LandShare={shareSearch:()=>'/search'};
const ld={cityKey:(p,g)=>p+':'+g,plan:(p,y,m,sel)=>({p,sel}),load:async(plan)=>{calls.push(plan);return raws.filter(r=>(plan.p==='all'||r[6]===plan.p)&&(!plan.sel.size||plan.sel.has(r[6]+':'+r[0])))},refreshLive:async()=>{},liveInfo:()=>({state:'published',manifest:{daily_reports:[{collected_at:'2026-12-18T00:00:00Z'}]}})};
window.calls=calls;window.events=events;window.saved=saved;window.dispose=mountDashboard(document.querySelector('#today-panel'),{ld,approx,getSaved:()=>saved,toggleFavorite:a=>{const i=saved.favorites.findIndex(x=>x.n===a.n);if(i>=0)saved.favorites.splice(i,1);else saved.favorites.push(a);return true;},track:n=>events.push(n)});
</script>`;
const server=http.createServer((req,res)=>{const p=new URL(req.url,'http://localhost').pathname;if(p==='/'){res.setHeader('Content-Type','text/html');return res.end(fixture);}const file=path.join(p==='/personal-data.js'?dataRoot:root,p.slice(1));try{res.setHeader('Content-Type',p.endsWith('.css')?'text/css':'application/javascript');res.end(fs.readFileSync(file));}catch{res.statusCode=404;res.end('missing');}});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true,args:['--no-sandbox']});try{
for(const width of [320,390,1280]){const page=await browser.newPage({viewport:{width,height:900},timezoneId:'Asia/Seoul'});const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(origin);await page.getByText('신규 공개 거래 1건',{exact:true}).waitFor();assert.equal(await page.locator('.pd-hero-title').textContent(),'새로 공개된 실거래 3건');assert.match(await page.locator('.pd-home-card').textContent(),/12.8억.*\+33.3%/);assert.match(await page.locator('.pd-peer-item').first().textContent(),/13.2억/);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'horizontal overflow '+width);await page.getByRole('button',{name:'주변 아파트 전체 비교'}).click();await page.getByText('전체 비교 1개 · 최신 계약일순').waitFor();await page.locator('.pd-full-results').getByRole('button',{name:'관심 아파트 등록'}).click();assert.equal(await page.evaluate(()=>saved.favorites.length),2);assert.ok(await page.locator('[data-today-static]').isVisible());assert.equal(errors.length,0,errors.join(';'));if(width===390&&process.env.DASHBOARD_SCREENSHOT)await page.screenshot({path:process.env.DASHBOARD_SCREENSHOT,fullPage:true});await page.evaluate(()=>dispose());assert.equal(await page.locator('.personal-dashboard').count(),0);await page.close();}
const empty=await browser.newPage();await empty.goto(origin+'/?empty');await empty.getByText('내 아파트부터 등록해 보세요').waitFor();assert.equal(await empty.evaluate(()=>calls.length),0);await empty.close();
console.log('Dashboard browser verification: 320, 390, 1280px; comparison, interest toggle, public content, no-data, no overflow.');
}finally{await browser.close();server.close();}})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
