'use strict';
const fs=require('node:fs'),path=require('node:path');
const {renderReport}=require('../scripts/generate-seo-reports.cjs');
const {fileOK,validPayload,validIndex,sitemap}=require('../scripts/seo-live.cjs');
const upstream='https://raw.githubusercontent.com/jungjeong0614/land_updown/molit-data/data/seo/';
const fallback='https://land-updown.vercel.app/seo-snapshot/';
const template=()=>fs.readFileSync(path.join(__dirname,'../market.html'),'utf8');
async function bounded(url,max){const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(3000)});if(!r.ok)throw Error('Snapshot unavailable');const size=Number(r.headers.get('content-length')||0);if(size>max)throw Error('Snapshot too large');const text=await r.text();if(Buffer.byteLength(text)>max)throw Error('Snapshot too large');return text;}
module.exports=async(req,res)=>{
 if(!['GET','HEAD'].includes(req.method))return res.status(405).end();
 const file=req.query?.file;if(file!=='sitemap.xml'&&!fileOK(file))return res.status(404).end();
 res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('Content-Type',file==='sitemap.xml'?'application/xml; charset=utf-8':'text/html; charset=utf-8');
 let body,source='published';const started=Date.now();
 try{const p=JSON.parse(await bounded(upstream+(file==='sitemap.xml'?'manifest.json?minute='+Math.floor(Date.now()/60000):file+'.json'),350000));if(file==='sitemap.xml'){if(!validIndex(p))throw Error('Invalid index');body=require('../scripts/journal.cjs').sitemap(sitemap(p.files),p.editions);}else{if(!validPayload(p,file))throw Error('Invalid report');body=renderReport(p.report,p.report.related,p.latest_contract,template(),true);}}
 catch{source='build-fallback';try{body=fs.readFileSync(path.join(__dirname,'../public/seo-snapshot',file),'utf8');if(!body||Buffer.byteLength(body)>350000)throw Error('Invalid local fallback');}catch{try{body=await bounded(fallback+file,350000);}catch{console.warn('SEO_REPORT '+JSON.stringify({file,status:503,elapsed_ms:Date.now()-started}));res.setHeader('Cache-Control','no-store');return res.status(503).send('분석 자료를 일시적으로 조회할 수 없습니다.');}}}
 if(file==='sitemap.xml'&&source==='build-fallback')body=require('../scripts/journal.cjs').sitemap(body,(await require('../scripts/journal.cjs').archive()).map(x=>x.date));
 const elapsed=Date.now()-started;res.setHeader('Server-Timing','seo;dur='+elapsed);if(source!=='published'||elapsed>1000)console.warn('SEO_REPORT '+JSON.stringify({file,source,status:200,elapsed_ms:elapsed}));
 res.setHeader('X-SEO-Snapshot',source);
 res.setHeader('Cache-Control',source==='published'?'public, max-age=0, s-maxage=120, stale-while-revalidate=60':'public, max-age=0, s-maxage=30');
 return req.method==='HEAD'?res.status(200).end():res.status(200).send(body);
};
