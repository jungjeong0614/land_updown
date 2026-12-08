'use strict';
const upstream='https://raw.githubusercontent.com/jungjeong0614/land_updown/molit-data/data/live/';
const allowed=file=>file==='manifest.json'||/^(seoul|gyeonggi|incheon)-20\d{2}(0[1-9]|1[0-2])-[a-f0-9]{24}\.json$/.test(file);
module.exports=async(req,res)=>{
 res.setHeader('Access-Control-Allow-Origin','*');
 res.setHeader('Access-Control-Allow-Methods','GET, HEAD, OPTIONS');
 res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method==='OPTIONS')return res.status(204).end();
 if(!['GET','HEAD'].includes(req.method))return res.status(405).end();
 const file=req.query?.file;
 if(typeof file!=='string'||!allowed(file))return res.status(404).end();
 try{
  const r=await fetch(upstream+file,{signal:AbortSignal.timeout(9000),redirect:'error'});
  if(!r.ok)throw Error('Dataset unavailable');
  const bytes=Buffer.from(await r.arrayBuffer());
  if(bytes.length>3500000)throw Error('Dataset too large');
  if(file==='manifest.json'){const m=JSON.parse(bytes.toString('utf8'));if(m.schema!==1||m.source!=='MOLIT'||m.status!=='published'||!Array.isArray(m.partitions)||!m.partitions.length)throw Error('Unverified dataset');}
  res.setHeader('Content-Type','application/json; charset=utf-8');
  res.setHeader('Cache-Control',file==='manifest.json'?'public, max-age=0, s-maxage=60, stale-while-revalidate=120':'public, max-age=31536000, s-maxage=31536000, immutable');
  if(req.method==='HEAD')return res.status(200).end();
  return res.status(200).send(bytes);
 }catch(e){res.setHeader('Cache-Control','no-store');return res.status(503).json({error:'검증된 최신 자료를 일시적으로 조회할 수 없습니다.'});}
};
