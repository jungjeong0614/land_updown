'use strict';
const fs=require('node:fs'),path=require('node:path');
const {validSnapshot,renderHome}=require('../scripts/today-snapshot.cjs');
const root=path.resolve(__dirname,'..');
const upstream='https://raw.githubusercontent.com/jungjeong0614/land_updown/molit-data/data/seo/today.json';
async function remote(){
 const r=await fetch(upstream+'?minute='+Math.floor(Date.now()/60000),{redirect:'error',signal:AbortSignal.timeout(1800)});
 if(!r.ok)throw Error('upstream_'+r.status);
 const b=await r.arrayBuffer();if(b.byteLength>500000)throw Error('oversize');
 const s=JSON.parse(Buffer.from(b));if(!validSnapshot(s)||s.source!=='MOLIT')throw Error('invalid_snapshot');return s;
}
const readTemplate=()=>fs.readFileSync(path.join(root,'index.html'),'utf8');
const readFallback=()=>JSON.parse(fs.readFileSync(path.join(root,'public/today-snapshot.json'),'utf8'));
const enriched=s=>Array.isArray(s?.contract_days);
const freshness=s=>s?.collected_at?Date.parse(s.collected_at):0;
function createHandler({fetchRemote=remote,template=readTemplate,fallback=readFallback}={}){
 let last=null;
 return async(req,res)=>{
  const started=Date.now();let reason='',source='published',s=null;
  if(!['GET','HEAD'].includes(req.method)){res.setHeader('Allow','GET, HEAD');return res.status(405).end();}
  const journal=require('../scripts/journal.cjs');
  const route=req.query?.route;
  const pending=(route==='journal'||route==='insights')?journal.archive():null;
  try{const local=fallback();if(validSnapshot(local))s=local;}catch{}
  if(last&&(!s||freshness(last)>freshness(s)))s=last;
  try{const next=await fetchRemote();if(!validSnapshot(next)||next.source!=='MOLIT')throw Error('invalid_snapshot');if(s&&enriched(s)&&!enriched(next))throw Error('daily_snapshot_pending');if(s&&freshness(next)<freshness(s))throw Error('older_snapshot');if(s&&freshness(next)===freshness(s)&&enriched(s)&&!enriched(next)){source='build_fallback';}else s=last=next;}catch(e){source=last&&s===last?'last_good':'build_fallback';reason=String(e.name==='TimeoutError'?'timeout':e.message).slice(0,80);}
  try{
   if(!s)throw Error('missing_snapshot');
   const region=req.query?.today_region??new URL(req.url||'/', 'https://land-updown.vercel.app').searchParams.get('today_region');
   const view=req.query?.route||new URL(req.url||'/', 'https://land-updown.vercel.app').searchParams.get('route')||'today';
   const day=req.query?.contract_day??new URL(req.url||'/', 'https://land-updown.vercel.app').searchParams.get('contract_day');
   const issues=await pending||journal.seed;
   if(view==='insights'&&s.journalHead?.date>issues[0].date){
    res.setHeader('Cache-Control','no-store');
    return res.status(503).end('분석 목록을 다시 불러오고 있습니다.');
   }
   let edition=null;
   if(view==='journal'){
    const key=req.query?.edition;
    const i=issues.findIndex(x=>x.date===key);
    if(i<0){
     const missing=journal.dayOK(key)&&key>issues[0].date&&key<=s.journalHead?.date;
     res.setHeader('Cache-Control','no-store');
     return res.status(missing?503:404).end();
    }
    edition=journal.article(issues,i);
   }
   const html=['journal','insights','volume','districts'].includes(view)
    ?require('../scripts/insights.cjs').page(s,view,fs.readFileSync(path.join(root,'gwanak-prugio-59.html'),'utf8'),issues,edition)
    :renderHome(template(),s,region||'seoul',view,day||'');
   const elapsed=Date.now()-started;
   res.setHeader('Content-Type','text/html; charset=utf-8');
   res.setHeader('Cache-Control',source==='published'?'public, max-age=0, s-maxage=90, stale-while-revalidate=60':'public, max-age=0, s-maxage=30, stale-while-revalidate=120');
   res.setHeader('X-Today-Snapshot',source);
   res.setHeader('X-Today-Data-Date',String(s.latest_contract));
   if(s.collected_at)res.setHeader('X-Today-Collected-At',s.collected_at);
   res.setHeader('Server-Timing','today;dur='+elapsed);
   if(reason||elapsed>1000)console.warn('TODAY_HOME '+JSON.stringify({source,reason,elapsed_ms:elapsed,status:200}));
   return res.status(200).end(req.method==='HEAD'?undefined:html);
  }catch(e){console.error('TODAY_HOME '+JSON.stringify({status:503,reason:'render_failure',elapsed_ms:Date.now()-started}));res.setHeader('Cache-Control','no-store');return res.status(503).end(req.method==='HEAD'?undefined:'분석 자료를 준비 중입니다. 잠시 후 다시 시도해 주세요.');}
 };
}
module.exports=createHandler();module.exports.createHandler=createHandler;
