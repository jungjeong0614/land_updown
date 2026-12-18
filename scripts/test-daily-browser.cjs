const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
 try{
 const page=await browser.newPage({viewport:{width:390,height:844}});
 const report={schema:1,source:'MOLIT',date:'2026-12-18',collected_at:'2026-12-17T22:00:00Z',previous_collected_at:'2026-12-16T22:00:00Z',latest_contract:20261202,compared_partitions:1,uncompared_partitions:0,removed_records:0,rows:[['seoul','마포구','염리동','공개단지',84,'1',20261202,110000,4,1,1,'high'],['gyeonggi','부천시','중동','다른단지',59,'2',20261201,50000,1,1,1,'']]};
 const body=JSON.stringify(report),sha=crypto.createHash('sha256').update(body).digest('hex'),ref={date:report.date,collected_at:report.collected_at,sha256:sha,path:'data/live/daily-'+sha.slice(0,24)+'.json'};
 const manifest={collected_at:report.collected_at,latest_contract:report.latest_contract,daily_reports:[ref]};
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('http://localhost/**',async route=>{let pathname=new URL(route.request().url()).pathname;if(pathname==='/')return route.fulfill({contentType:'text/html',body:'<html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/daily-web.css"></head><body><section id="root"></section><script src="/share-public.js"></script><script src="/daily-web.js"></script></body></html>'});if(pathname==='/'+ref.path)return route.fulfill({contentType:'application/json',body});if(['/share-public.js','/daily-web.js','/daily-web.css'].includes(pathname))return route.fulfill({contentType:pathname.endsWith('.css')?'text/css':'text/javascript',body:fs.readFileSync(path.join(__dirname,'..',pathname.slice(1)))});return route.abort();});
 await page.goto('http://localhost/');
 const saved=JSON.stringify({home:[{pr:'seoul',g:'마포구',n:'개인보유',bought:'2025-09',price:96000}],favorites:[{pr:'seoul',g:'마포구',d:'염리동',n:'공개단지',j:'1',a:84}]});
 await page.evaluate(({manifest,saved})=>{localStorage.setItem('land_updown_web_personal_v1',saved);window.dispose=LandDaily.mount(document.querySelector('#root'),{refreshLive:async()=>manifest,liveInfo:()=>({state:'published',manifest})},{favorites:()=>JSON.parse(localStorage.getItem('land_updown_web_personal_v1')).favorites})},{manifest,saved});
 await page.getByText('내 관심 단지 소식 · 1건').waitFor();
 assert.equal(await page.locator('.daily-trade').count(),2);
 await page.getByLabel('지역',{exact:true}).selectOption('seoul');
 assert.equal(await page.locator('.daily-trade').count(),1);
 await page.getByRole('button',{name:'브리핑 공유'}).click();
 await page.locator('dialog[open] canvas').waitFor();
 const summary=await page.getByRole('textbox',{name:'직접 복사할 요약'}).inputValue();
 assert.ok(!summary.includes('개인보유')&&!summary.includes('96000')&&!summary.includes('내 관심'));
 assert.ok(summary.includes('region=seoul'));
 await page.getByRole('button',{name:'닫기'}).click();
 assert.equal(await page.evaluate(()=>localStorage.getItem('land_updown_web_personal_v1')),saved);
 assert.deepEqual(errors,[]);
 console.log('Mobile daily report, filters, share canvas and personal storage preservation: PASS');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
