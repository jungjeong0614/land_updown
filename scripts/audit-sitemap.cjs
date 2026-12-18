'use strict';
// Read-only audit. Run after approval against the deployed environment.
const base=new URL(process.argv[2]||'https://land-updown.vercel.app/');
async function get(url){return fetch(url,{redirect:'manual',signal:AbortSignal.timeout(12000)});}
(async()=>{
 const map=await get(new URL('/sitemap.xml',base));if(map.status!==200)throw Error('Sitemap HTTP '+map.status);
 const xml=await map.text(), urls=[...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>new URL(m[1]));
 if(!urls.length||urls.length>1000||urls.some(u=>u.origin!==base.origin))throw Error('Unexpected sitemap URLs');
 const out=[];let i=0;
 await Promise.all(Array.from({length:4},async()=>{while(i<urls.length){const u=urls[i++];try{
  const r=await get(u),html=r.status===200?await r.text():'',canonical=html.match(/<link\b[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["']/i)?.[1]||html.match(/<link\b[^>]*href=["']([^"']+)["'][^>]*rel=["']canonical["']/i)?.[1];
  const noindex=/noindex/i.test(r.headers.get('x-robots-tag')||'')||/<meta\b[^>]*name=["'](?:robots|googlebot)["'][^>]*content=["'][^"']*noindex/i.test(html);
  out.push({url:u.href,status:r.status,canonical:canonical||null,noindex,location:r.headers.get('location'),ok:r.status===200&&!noindex&&canonical===u.href});
 }catch(e){out.push({url:u.href,ok:false,error:e.name});}}}));
 console.log(JSON.stringify({total:out.length,passed:out.filter(x=>x.ok).length,issues:out.filter(x=>!x.ok)},null,2));
 if(out.some(x=>!x.ok))process.exitCode=1;
})().catch(e=>{console.error(e.message);process.exitCode=1;});
