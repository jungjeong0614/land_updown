'use strict';
const fields=['단지고유번호','필지고유번호','주소','단지명_공시가격','단지명_건축물대장','단지명_도로명주소','단지종류','세대수','사용승인일'];
function parseCSV(input){
 const text=input.replace(/^\uFEFF/,''),rows=[];let row=[],value='',quoted=false,closed=false;
 function field(){row.push(value);value='';closed=false;}function end(){field();if(row.some(x=>x!==''))rows.push(row);row=[];}
 for(let i=0;i<text.length;i++){const c=text[i];if(quoted){if(c==='"'){if(text[i+1]==='"'){value+='"';i++;}else{quoted=false;closed=true;}}else value+=c;continue;}if(c==='"'){if(value||closed)throw Error('Malformed CSV quote');quoted=true;}else if(c===',')field();else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;end();}else{if(closed)throw Error('Malformed CSV field');value+=c;}}
 if(quoted)throw Error('Unclosed CSV quote');if(row.length||value||closed)end();return rows;
}
const norm=x=>String(x??'').normalize('NFC').trim().replace(/\s+/g,'');
const name=x=>norm(x).replace(/아파트$/,'');
const province={'서울특별시':'seoul','경기도':'gyeonggi','인천광역시':'incheon'};
const validDate=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&s>='1900-01-01'&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
function parseAddress(address,pnu){
 if(!/^\d{19}$/.test(pnu)||pnu[10]!=='1')return null;
 const t=String(address).normalize('NFC').trim().split(/\s+/),p=province[t.shift()];if(!p||t.length<3||pnu.slice(0,2)!==({seoul:'11',gyeonggi:'41',incheon:'28'}[p]))return null;
 if(!/^\d+(?:-\d+)?$/.test(t.at(-1)||''))return null;
 const j=t.pop().split('-').map(Number).join('-').replace(/-0$/,''),main=String(Number(pnu.slice(11,15))),sub=Number(pnu.slice(15)),official=main+(sub?'-'+sub:'');
 // REB frequently supplies the main-lot PNU while the explicit address supplies the sub-lot.
 if(j!==official&&(sub!==0||j.split('-')[0]!==main))return null;
 let g=t.shift();
 if(p==='gyeonggi'){g=g.replace(/^(수원|성남|안양|부천|안산|고양|용인|화성)(?:시)?([가-힣]+구)$/,'$1시 $2');if(g.endsWith('시')&&!g.includes(' ')&&t[0]?.endsWith('구'))g+=' '+t.shift();}
 if(!g||!t.length||t.length>2||!t.every(x=>/^[가-힣0-9·]+(?:동|읍|면|리|가)$/.test(x)))return null;
 return [p,g,t.join(' '),j];
}
function build(csv,seed,sourceDate){
 if(!validDate(sourceDate))throw Error('Specify official source date YYYY-MM-DD');
 const data=parseCSV(csv),header=data.shift()?.map(x=>x.trim());if(!header||new Set(header).size!==header.length||fields.some(x=>!header.includes(x)))throw Error('Official CSV column schema mismatch');
 const at=Object.fromEntries(fields.map(x=>[x,header.indexOf(x)])),get=(r,k)=>r[at[k]].trim(),records=new Map(),blocked=new Set(),ids=new Map(),stats={input_rows:data.length,capital_apartments:0,address_skipped:0,no_values:0,no_names:0};
 for(const r of data){
  if(r.length!==header.length)throw Error('Inconsistent CSV row width');
  if(get(r,'단지종류')!=='1'||!province[get(r,'주소').split(/\s+/)[0]])continue;stats.capital_apartments++;
  const id=get(r,'단지고유번호'),addr=parseAddress(get(r,'주소'),get(r,'필지고유번호'));
  if(!id||!addr){stats.address_skipped++;continue;}
  const n=Number(get(r,'세대수')),count=Number.isSafeInteger(n)&&n>=1&&n<=100000?n:null,d=get(r,'사용승인일'),approved=validDate(d)&&d<=sourceDate?d:null;
  if(count===null&&approved===null){stats.no_values++;continue;}
  const names=[...new Set(['단지명_공시가격','단지명_건축물대장','단지명_도로명주소'].map(k=>name(get(r,k))).filter(x=>x&&x.length<=200))];
  if(!names.length){stats.no_names++;continue;}
  if(!ids.has(addr[0]))ids.set(addr[0],new Set());ids.get(addr[0]).add(id);
  for(const n of names){const row=[...addr,n,count,'reb',approved],k=JSON.stringify([...addr.map(norm),n]);if(blocked.has(k))continue;const prior=records.get(k);if(prior&&(prior.id!==id||prior.row[5]!==count||prior.row[7]!==approved)){records.delete(k);blocked.add(k);continue;}records.set(k,{id,row});}
 }
 const rows=[...records.values()].map(x=>x.row).sort((a,b)=>JSON.stringify(a.slice(0,5)).localeCompare(JSON.stringify(b.slice(0,5)),'ko'));
 return {schema:2,coverage:'reb_csv',source_date:sourceDate,sources:{reb:'https://www.data.go.kr/data/15106861/fileData.do'},stats:{...stats,conflicts:blocked.size,index_rows:rows.length,rows_with_count:rows.filter(r=>r[5]!==null).length,rows_with_approval:rows.filter(r=>r[7]!==null).length},valid_complexes:Object.fromEntries([...ids].map(([p,v])=>[p,v.size])),rows};
}
module.exports={parseCSV,parseAddress,build};
if(require.main===module){
 const fs=require('node:fs'),path=require('node:path');const [input,sourceDate]=process.argv.slice(2);if(!input||!sourceDate)throw Error('Usage: node scripts/import-households.cjs official.csv YYYY-MM-DD');
 const bytes=fs.readFileSync(input);if(bytes.length>50000000)throw Error('CSV too large');let csv;try{csv=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{csv=new TextDecoder('euc-kr',{fatal:true}).decode(bytes);}
 const target=path.join(__dirname,'../data/complex-households.json'),seed=JSON.parse(fs.readFileSync(target,'utf8')),next=build(csv,seed,sourceDate);
 if(next.stats.capital_apartments<10000||!['seoul','gyeonggi','incheon'].every(p=>(next.valid_complexes[p]||0)>=100))throw Error('Refusing incomplete capital-region source');
 if(seed.coverage==='reb_csv'&&(next.source_date<seed.source_date||next.rows.length<seed.rows.length*.75))throw Error('Refusing older or significantly incomplete source');
 fs.writeFileSync(target+'.tmp',JSON.stringify(next));fs.renameSync(target+'.tmp',target);console.log(JSON.stringify(next.stats));
}
