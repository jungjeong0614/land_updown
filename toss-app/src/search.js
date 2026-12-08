export function rankRows(raw,LandData,approx,f){
 const start=f.year*10000+f.month*100+1,end=f.month===12?(f.year+1)*10000+101:f.year*10000+(f.month+1)*100+1;
 const lo=Math.round(Number(f.lo)*10000),hi=f.hi===''?Infinity:Math.round(Number(f.hi)*10000);
 if(!Number.isFinite(lo)||lo<0||Number.isNaN(hi)||hi<=lo)throw Error('상한은 최저가보다 높아야 해요.');
 if(!f.sizes.length)throw Error('평형을 하나 이상 선택해 주세요.');
 const q=f.q.replace(/\s/g,'').toLowerCase(),result=[];
 for(const [g,d,n,a,j,tx,pr] of raw){
   if(q&&!(LandData.labels[pr]+g+d+n).replace(/\s/g,'').toLowerCase().includes(q))continue;
   const p=approx(a),band=p<=20?'20':p<=26?'21':p<=34?'27':'35';
   if(!f.sizes.includes(band))continue;
   const matched=LandData.matchTrades(tx,start,end,lo,hi,!f.direct);if(!matched)continue;
   const [base,peak,recent]=matched;
   result.push({g,d,n,a,j,pr,p,base,peak,recent,rise:(peak[1]/base[1]-1)*100});
 }
 return result.sort((a,b)=>b.rise-a.rise||a.a-b.a||a.base[1]-b.base[1]);
}
export function byComplex(rows){const seen=new Set();return rows.filter(x=>{const key=JSON.stringify([x.pr,x.g,x.d,x.n,x.j]);if(seen.has(key))return false;seen.add(key);return true;});}
