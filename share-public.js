/* Only public market results are supplied to this helper. No saved home data. */
(function(g){
 const site='https://land-updown.vercel.app/';
 const textOf=({title,subtitle,lines,foot,url})=>[title,subtitle,...lines,foot,url].filter(Boolean).join('\n');
 const link=(hash)=>site+hash;
 const shareSearch=f=>link('search?'+new URLSearchParams({filters:JSON.stringify(f)}));
 const fromHash=hash=>{try{if(!hash.startsWith('#search='))return null;const v=JSON.parse(decodeURIComponent(hash.slice(8)));return v&&typeof v==='object'&&!Array.isArray(v)?v:null}catch{return null}};
 const fromURL=u=>{try{const raw=u.searchParams.get('filters');if(raw){const f=JSON.parse(raw);return f&&typeof f==='object'&&!Array.isArray(f)?f:null;}return fromHash(u.hash);}catch{return null}};
 const money=n=>(n/10000).toLocaleString('ko-KR',{maximumFractionDigits:2})+'억';
 const rankData=(rows,f,subtitle,latest)=>({title:'아파트 상승률 TOP '+Math.min(5,rows.length),subtitle,
   lines:[...rows].sort((a,b)=>b.rise-a.rise).slice(0,5).map((x,i)=>(i+1)+'. '+(x.name||x.n)+' · '+(x.area||x.a)+'㎡  '+(x.rise>0?'+':'')+x.rise.toFixed(1)+'%'),
   foot:'기준월 이후 최고가 기준 · 최신 계약일 '+latest+' · 국토부 실거래',url:shareSearch(f)});
 function card(data){
   const c=document.createElement('canvas');c.width=1080;c.height=420+data.lines.length*95;
   const x=c.getContext('2d');if(!x)throw Error('이미지 생성 불가');
   x.fillStyle='#f3f6fa';x.fillRect(0,0,c.width,c.height);x.fillStyle='#173650';x.fillRect(0,0,c.width,185);
   function draw(t,y,size,color,weight='600'){x.font=weight+' '+size+'px sans-serif';x.fillStyle=color;let s=String(t||'');while(x.measureText(s).width>980&&s.length>1)s=s.slice(0,-2)+'…';x.fillText(s,50,y);}
   draw('수도권 아파트 상승률 판독기',65,30,'#c2e1ef');draw(data.title,139,49,'white','700');draw(data.subtitle,245,30,'#28475d');
   data.lines.forEach((line,i)=>{x.fillStyle='white';x.fillRect(42,270+i*95,996,77);draw(line,319+i*95,35,'#173650')});
   draw(data.foot,c.height-80,24,'#455a6b');draw('land-updown.vercel.app',c.height-32,28,'#173650');return c;
 }
 async function copy(t){if(navigator.clipboard?.writeText){try{await navigator.clipboard.writeText(t);return}catch{}}const a=document.createElement('textarea');a.value=t;document.body.append(a);a.select();let ok=false;try{ok=document.execCommand('copy')}finally{a.remove()}if(!ok)throw Error('복사 권한이 없어요. 텍스트를 직접 선택해 복사해 주세요.')}
 function show(data){
   const old=document.querySelector('.land-share-dialog');if(old)old.remove();
   const d=document.createElement('dialog');d.className='land-share-dialog';d.setAttribute('aria-label','결과 공유');
   const h=document.createElement('h2');h.textContent='결과 공유';d.append(h);
   const preview=card(data);preview.setAttribute('aria-label',data.title);d.append(preview);
   const note=document.createElement('p');note.textContent='링크는 공유한 조건을 다시 조회하며, 데이터 갱신에 따라 결과가 달라질 수 있어요.';d.append(note);
   const status=document.createElement('p');status.setAttribute('role','status');
   const buttons=document.createElement('div');buttons.className='land-share-actions';
   function button(label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=async()=>{try{await fn()}catch(e){status.textContent=e.message||'공유하지 못했어요.'}};buttons.append(b)}
   button('링크 복사',async()=>{await copy(data.url);status.textContent='링크를 복사했어요.'});
   button('요약 복사',async()=>{await copy(textOf(data));status.textContent='요약을 복사했어요.'});
   button('이미지 저장',()=>{const a=document.createElement('a');a.href=preview.toDataURL('image/png');a.download='land-updown-share.png';a.click();status.textContent='이미지 다운로드를 요청했어요.'});
   if(navigator.share)button('다른 앱으로 공유',()=>navigator.share({title:data.title,text:data.subtitle,url:data.url}));
   button('캡처 모드',()=>{d.classList.toggle('capture');status.textContent=d.classList.contains('capture')?'이 화면을 캡처해 주세요.':'캡처 모드를 종료했어요.'});
   button('닫기',()=>d.close());d.append(buttons,status);
   const manual=document.createElement('textarea');manual.readOnly=true;manual.value=textOf(data);manual.setAttribute('aria-label','직접 복사할 요약');d.append(manual);
   d.addEventListener('close',()=>d.remove());document.body.append(d);d.showModal();
 }
 g.LandShare={show,copy,shareSearch,fromHash,fromURL,rankData,money,link,textOf};
})(globalThis);
