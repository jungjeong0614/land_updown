'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const provinces=['seoul','gyeonggi','incheon'];
const day=x=>new Date(Date.parse(x)+9*3600000).toISOString().slice(0,10);
const key=(p,g,d,n,a,j)=>JSON.stringify([p,g.trim(),d.trim(),n.trim(),Math.floor(a),j.trim()]);
const median=a=>{const b=a.slice().sort((x,y)=>x-y);return (b[(b.length-1)>>1]+b[b.length>>1])/2};
function issue(rows,m,d,archive){
 const date=day(m.collected_at);
 if(archive.some(x=>x.date===date)||!d||d.date!==date||d.source!=='MOLIT'||d.schema!==1||
    d.collected_at!==m.collected_at||!(Date.parse(d.previous_collected_at)<Date.parse(d.collected_at))||
    !d.compared_partitions||d.uncompared_partitions||!Array.isArray(d.rows))return null;
 const existing=new Set(archive.map(x=>x.signature));
 const recent=new Set(archive.slice(0,30).flatMap(x=>x.cases.map(a=>a.name)));
 const index=new Map(rows.map(([g,d,n,a,j,tx,p])=>[key(p,g,d,n,a,j),tx]));
 const counts=[0,0,0],candidates=[],lags=[];
 let eligible=0;
 for(const [p,g,town,name,area,j,contract,price,floor,broker,count] of d.rows){
  if(broker!==1)continue;
  const i=provinces.indexOf(p), time=Date.UTC(Math.floor(contract/10000),Math.floor(contract/100)%100-1,contract%100);
  const lag=(Date.parse(date)-time)/86400000;
  if(i<0||!Number.isSafeInteger(count)||count<1||count>10000||!Number.isFinite(lag)||lag<0||!Number.isInteger(price)||price<1)throw Error('Invalid daily transaction');
  const tx=index.get(key(p,g,town,name,area,j));
  if(!tx||tx.filter(t=>t[0]===contract&&t[1]===price&&t[2]===floor&&t[3]===1).length<count)throw Error('Daily transaction not verified');
  counts[i]+=count;
  for(let k=0;k<count;k++)lags.push(lag);
  if(lag>45||floor<1||recent.has(name))continue;
  const start=Number(new Date(time-90*86400000).toISOString().slice(0,10).replaceAll('-',''));
  const history=tx.filter(t=>t[0]>=start&&t[0]<contract&&t[3]===1&&t[2]>0);
  if(history.length<5||new Set(history.map(t=>t[0])).size<3)continue;
  eligible+=count;
  const prices=history.map(t=>t[1]),mid=median(prices);
  const near=history.filter(t=>Math.abs(t[2]-floor)<=3).map(t=>t[1]);
  if(!mid||Math.abs(price/mid-1)>.4||near.length<3)continue;
  candidates.push({region:i,city:g,town,name,area,contract,price,floor,start,n:prices.length,mid,min:Math.min(...prices),max:Math.max(...prices),near:median(near),similar:near.length});
 }
 if(lags.length<20||!eligible)return null;
 const score=x=>Math.abs(x.price/x.mid-1);
 candidates.sort((a,b)=>score(b)-score(a)||b.n-a.n||b.contract-a.contract);
 const first=candidates.find(x=>score(x)>=.03);
 if(!first)return null;
 const peers=candidates.filter(x=>x.name!==first.name&&score(x)>=.01);
 const second=peers.find(x=>(x.price-x.mid)*(first.price-first.mid)<0)||peers.find(x=>x.city!==first.city);
 if(!second)return null;
 const cases=[first,second];
 const signature=crypto.createHash('sha256').update(JSON.stringify(cases.map(x=>[x.name,x.contract,x.area,x.price]).sort())).digest('hex');
 if(existing.has(signature))return null;
 return {date,signature,counts,lag:median(lags),week:lags.filter(x=>x>=7).length,cases,previous:day(d.previous_collected_at)};
}
function publishJournal(dest,rows,m){
 const file=path.join(dest,'data/journal.json');
 const priorIndex=path.join(dest,'data/seo/manifest.json');
 const days=fs.existsSync(priorIndex)?JSON.parse(fs.readFileSync(priorIndex,'utf8')).editions||[]:[];
 const archive=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):require('./journal-seed.json').slice();
 if(!require('./journal.cjs').validArchive(archive)||days.some(date=>!archive.some(x=>x.date===date)))throw Error('Invalid journal archive');
 const ref=m.daily_reports?.[0];
 if(ref&&ref.date>archive[0].date&&ref.date===day(new Date().toISOString())){
  if(!/^[a-f0-9]{64}$/.test(ref.sha256)||ref.path!=='data/live/daily-'+ref.sha256.slice(0,24)+'.json')throw Error('Invalid journal source');
  const blob=fs.readFileSync(path.join(dest,ref.path));
  if(crypto.createHash('sha256').update(blob).digest('hex')!==ref.sha256)throw Error('Journal source checksum mismatch');
  const next=issue(rows,m,JSON.parse(blob),archive);
  if(next)archive.unshift(next);
  else console.log('JOURNAL_SKIP insufficient distinct comparable trades',ref.date);
 }
 if(!require('./journal.cjs').validArchive(archive))throw Error('Invalid edition');
 fs.writeFileSync(file+'.tmp',JSON.stringify(archive)+'\n');
 fs.renameSync(file+'.tmp',file);
 console.log('JOURNAL',archive.length,archive[0].date);
 return archive;
}
module.exports={issue,publishJournal};
