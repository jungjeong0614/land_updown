'use strict';
// Import the official Korean Real Estate Board CSV as data, never execute source content.
// Required CSV columns follow public data portal dataset 15106861.
const fields=['단지고유번호','필지고유번호','주소','단지명_공시가격','단지명_건축물대장','단지명_도로명주소','단지종류','세대수'];
function parseCSV(input){
 const text=input.replace(/^\uFEFF/,''),rows=[];let row=[],value='',quoted=false,closed=false;
 function field(){row.push(value);value='';closed=false;}
 function end(){field();if(row.some(x=>x!==''))rows.push(row);row=[];}
 for(let i=0;i<text.length;i++){const c=text[i];
  if(quoted){if(c==='"'){if(text[i+1]==='"'){value+='"';i++;}else{quoted=false;closed=true;}}else value+=c;continue;}
  if(c==='"'){if(value||closed)throw Error('Malformed CSV quote');quoted=true;}
  else if(c===',')field();
  else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;end();}
  else{if(closed)throw Error('Malformed CSV field');value+=c;}
 }
 if(quoted)throw Error('Unclosed CSV quote');if(row.length||value||closed)end();return rows;
}
const norm=x=>String(x??'').normalize('NFC').trim().replace(/\s+/g,'');
const name=x=>norm(x).replace(/아파트$/,'');
const province={'서울특별시':'seoul','서울':'seoul','경기도':'gyeonggi','경기':'gyeonggi','인천광역시':'incheon','인천':'incheon'};
function parseAddress(address,pnu){
 if(!/^\d{19}$/.test(pnu)||pnu[10]!=='1')return null;
 const raw=String(address).normalize('NFC').trim().replace(/\s+/g,' ');
 const t=raw.split(' '),p=province[t.shift()];if(!p)return null;
 if((p==='seoul'&&!pnu.startsWith('11'))||(p==='gyeonggi'&&!pnu.startsWith('41'))||(p==='incheon'&&!pnu.startsWith('28')))return null;
 if(!/^\d+(?:-\d+)?$/.test(t.at(-1)||''))return null;
 const j=t.pop().split('-').map(Number).join('-').replace(/-0$/,'');
 const official=String(Number(pnu.slice(11,15)))+(Number(pnu.slice(15))?'-'+Number(pnu.slice(15)):'');if(j!==official)return null;
 const gs=[];while(t.length&&/^[가-힣0-9]+(?:시|군|구)$/.test(t[0]))gs.push(t.shift());
 if(!gs.length||gs.length>2||!t.length||t.length>2||!t.every(x=>/^[가-힣0-9·]+(?:동|읍|면|리|가)$/.test(x)))return null;
 return [p,gs.join(' '),t.join(' '),j];
}
function build(csv,seed,sourceDate){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(sourceDate)||!Number.isFinite(Date.parse(sourceDate)))throw Error('Specify official source file date YYYY-MM-DD');
 const data=parseCSV(csv),header=data.shift()?.map(x=>x.trim());if(!header||new Set(header).size!==header.length||fields.some(x=>!header.includes(x)))throw Error('Official CSV column schema mismatch');
 const at=Object.fromEntries(fields.map(x=>[x,header.indexOf(x)])),get=(r,k)=>r[at[k]].trim(),records=new Map(),blocked=new Set(),complexes=new Set();let skipped=0;
 function add(row,id){
  const k=JSON.stringify([row[0],norm(row[1]),norm(row[2]),row[3],name(row[4])]);if(blocked.has(k))return;
  const prior=records.get(k);
  if(prior&&(prior.row[5]!==row[5]||(prior.id!==id&&prior.id!=='reviewed'&&id!=='reviewed'))){records.delete(k);blocked.add(k);return;}
  if(!prior||id==='reviewed')records.set(k,{row,id});
 }
 for(const r of data){
  if(r.length!==header.length)throw Error('Inconsistent CSV row width');
  if(get(r,'단지종류')!=='1')continue;
  const id=get(r,'단지고유번호'),pnu=get(r,'필지고유번호'),addr=parseAddress(get(r,'주소'),pnu),count=Number(get(r,'세대수').replace(/,/g,''));
  if(!id||!addr||!Number.isSafeInteger(count)||count<1||count>100000){skipped++;continue;}
  complexes.add(id);
  const names=[...new Set(['단지명_공시가격','단지명_건축물대장','단지명_도로명주소'].map(k=>get(r,k)).filter(x=>x&&x.length<=200&&name(x)))];
  if(!names.length){skipped++;continue;}
  for(const n of names)add([...addr,n,count,'reb'],id);
 }
 for(const row of seed.rows.filter(r=>r[6]==='bucheon'))add(row,'reviewed');
 const rows=[...records.values()].map(x=>x.row).sort((a,b)=>JSON.stringify(a.slice(0,5)).localeCompare(JSON.stringify(b.slice(0,5)),'ko'));
 return {schema:1,coverage:'reb_csv',source_date:sourceDate,sources:seed.sources,stats:{input_rows:data.length,complexes:complexes.size,skipped,conflicts:blocked.size,index_rows:rows.length},rows};
}
module.exports={parseCSV,parseAddress,build};
if(require.main===module){
 const fs=require('node:fs'),path=require('node:path');const [input,sourceDate]=process.argv.slice(2);
 if(!input||!sourceDate)throw Error('Usage: node scripts/import-households.cjs official.csv YYYY-MM-DD');
 const bytes=fs.readFileSync(input);if(bytes.length>50000000)throw Error('CSV too large');
 let csv;try{csv=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{csv=new TextDecoder('euc-kr',{fatal:true}).decode(bytes);}
 const target=path.join(__dirname,'../data/complex-households.json'),seed=JSON.parse(fs.readFileSync(target,'utf8')),next=build(csv,seed,sourceDate);
 if(next.stats.complexes<1000||!['seoul','gyeonggi','incheon'].every(p=>next.rows.some(r=>r[0]===p)))throw Error('Refusing incomplete capital-region source');
 if(seed.coverage==='reb_csv'&&(next.source_date<seed.source_date||next.rows.length<seed.rows.length*.75))throw Error('Refusing older or significantly incomplete source');
 fs.writeFileSync(target+'.tmp',JSON.stringify(next));fs.renameSync(target+'.tmp',target);console.log(JSON.stringify(next.stats));
}
