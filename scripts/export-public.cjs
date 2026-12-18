'use strict';
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),out=path.join(root,'public');
const required=['index.html','market.html','guide.html','privacy.html','admin.html','ads.txt','robots.txt','sitemap.xml','data-loader.js','content-analytics.js','feedback.js','naver-complex-registry.js','admin-analytics.js','admin-data.js','admin-feedback.js','admin-utm.js','coupang-banner.html','personal-web.js','personal-web.css','layout-fixes.css','search-web.js','search-web.css','share-public.js','web-route.js','daily-web.js','daily-web.css','personal-dashboard.js','personal-dashboard.css'];
for(const name of required)if(!fs.statSync(path.join(root,name)).isFile())throw Error('Missing public file '+name);
if(fs.existsSync(out))throw Error('Unexpected pre-existing public output; refusing overwrite');
fs.mkdirSync(out);
for(const name of fs.readdirSync(root)){
  if(!/^[\w.-]+\.(html|js|css|png|jpg|jpeg|webp|svg|ico|txt|xml|woff2)$/i.test(name))continue;
  const src=path.join(root,name);
  if(fs.lstatSync(src).isFile())fs.copyFileSync(src,path.join(out,name));
}
fs.copyFileSync(path.join(root,'toss-app','src','personal-data.js'),path.join(out,'personal-data.js'));
fs.copyFileSync(path.join(root,'toss-app','src','search.js'),path.join(out,'search-core.js'));
for(const f of ['buy-core.js','buy-ui.js','buy-ui.css','market-live-core.js'])fs.copyFileSync(path.join(root,'toss-app','src',f),path.join(out,f));
fs.cpSync(path.join(root,'data'),path.join(out,'data'),{recursive:true,filter:src=>!fs.lstatSync(src).isSymbolicLink()});
require('./build-seoul-shards.cjs').buildSeoulShards(root,out);
require('./generate-seo-reports.cjs').exportReports(root,out);
for(const name of required)if(!fs.existsSync(path.join(out,name)))throw Error('Missing exported '+name);
const complexInfo=JSON.parse(fs.readFileSync(path.join(out,'data','complex-households.json'),'utf8'));
if(complexInfo.schema!==2||complexInfo.coverage!=='reb_csv'||complexInfo.rows.length<10000||!['seoul','gyeonggi','incheon'].every(p=>complexInfo.rows.some(r=>r[0]===p)))throw Error('Full verified capital-region complex data required before deployment');
if(!fs.existsSync(path.join(out,'data','v2','seoul-default-202509-int.json')))throw Error('Missing initial search data');
for(const privatePath of ['db','lib','scripts','api','vercel.json','.git'])if(fs.existsSync(path.join(out,privatePath)))throw Error('Unexpected private path '+privatePath);
console.log('Public static files exported; API handlers remain in project root.');


