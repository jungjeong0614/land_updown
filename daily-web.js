(function(g){
 const labels={all:'수도권',seoul:'서울',gyeonggi:'경기',incheon:'인천'};
 const fmtDate=n=>String(n).replace(/^(\d{4})(\d{2})(\d{2})$/,'$1.$2.$3');
 const time=s=>new Date(s).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'});
 const count=rows=>rows.reduce((n,r)=>n+r[10],0);
 const favoriteKey=r=>JSON.stringify([r[0],r[1].trim(),r[2].trim(),r[3].trim(),r[5].trim(),r[4]]);
 function filterRows(rows,p,kind,band,direct){return rows.filter(r=>(p==='all'||r[0]===p)&&(kind==='all'||r[11]===kind)&&(direct||r[9])&&(band==='all'||r[7]>=Number(band)*10000&&(band==='25'||r[7]<(Number(band)+5)*10000)));}
 function validRef(r){return r&&/^\d{4}-\d{2}-\d{2}$/.test(r.date)&&Number.isFinite(Date.parse(r.collected_at))&&/^[a-f0-9]{64}$/.test(r.sha256)&&r.path==='data/live/daily-'+r.sha256.slice(0,24)+'.json';}
 async function getReport(ref,origin){
   const response=await fetch(origin+'/'+ref.path,{signal:AbortSignal.timeout(12000)});
   if(!response.ok)throw Error('브리핑 파일 조회 실패');
   const raw=await response.text();
   if(!g.crypto?.subtle)throw Error('브리핑 무결성을 확인할 수 없는 환경이에요.');
   const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw)))].map(v=>v.toString(16).padStart(2,'0')).join('');
   if(hash!==ref.sha256)throw Error('브리핑 데이터 검증 실패');
   const r=JSON.parse(raw);
   if(r.schema!==1||r.source!=='MOLIT'||r.date!==ref.date||r.collected_at!==ref.collected_at||!Array.isArray(r.rows)||!r.rows.every(x=>Array.isArray(x)&&x.length===12&&Object.hasOwn(labels,x[0])&&typeof x[1]==='string'&&typeof x[2]==='string'&&typeof x[3]==='string'&&Number.isFinite(x[4])&&typeof x[5]==='string'&&Number.isInteger(x[6])&&Number.isFinite(x[7])&&Number.isInteger(x[10])&&x[10]>0&&['','high','low'].includes(x[11])))throw Error('브리핑 형식 검증 실패');
   return r;
 }
 function monthlySummary(m){
   const month=Math.floor(Number(m?.latest_contract)/100);
   const items=(m?.partitions||[]).filter(f=>f.month===month&&['seoul','gyeonggi','incheon'].includes(f.province)&&Number.isInteger(f.trades)&&f.trades>=0);
   const groups=['seoul','gyeonggi','incheon'].map(province=>({province,total:items.filter(f=>f.province===province).reduce((n,f)=>n+f.trades,0),rank:items.filter(f=>f.province===province).sort((a,b)=>b.trades-a.trades||a.city.localeCompare(b.city,'ko'))}));
   return {month,total:groups.reduce((n,g)=>n+g.total,0),groups,available:items.length>0};
 }
 function topRegions(summary){
   const sorted=summary.groups.flatMap(g=>g.rank).filter(f=>f.trades>0).sort((a,b)=>b.trades-a.trades);
   return sorted.filter(f=>f.trades===sorted[0]?.trades);
 }
 function parseRiseRow(province,cells,date){
   if(!['seoul','gyeonggi','incheon'].includes(province)||!/^\d{4}\.\d{2}\.\d{2}$/.test(date)||cells.length!==9||cells[0]!=='1'||!cells[1].startsWith(labels[province]+' ')||!cells[3]||!/^\d+$/.test(cells[4])||!/^[-+]?\d+(?:\.\d+)?%$/.test(cells[8]))throw Error('상승률 순위 형식 불일치');
   const price=x=>{const hit=x.match(/^(\d+(?:\.\d+)?억) \(\d{4}\.\d{2}\.\d{2}\)$/);if(!hit)throw Error('거래가 형식 불일치');return hit[1];};
   return {province,region:cells[1],name:cells[3],area:Number(cells[4]),base:price(cells[5]),peak:price(cells[6]),rise:Number(cells[8].slice(0,-1)),date};
 }
 function riseLeaders(ranks){
   if(ranks.length!==3||new Set(ranks.map(r=>r.province)).size!==3||new Set(ranks.map(r=>r.date)).size!==1)throw Error('지역별 비교 자료의 기준일이 일치하지 않아요.');
   const max=Math.max(...ranks.map(r=>r.rise));return ranks.filter(r=>r.rise===max);
 }
 async function loadRiseRank(province,origin){
   const response=await fetch(origin+'/ranking-'+province+'.html',{signal:AbortSignal.timeout(12000)});
   if(!response.ok)throw Error('상승률 분석 조회 실패');
   const doc=new DOMParser().parseFromString(await response.text(),'text/html');
   const header=doc.querySelector('header')?.textContent||'',date=header.match(/전체 자료 최신 계약일 (\d{4}\.\d{2}\.\d{2})/)?.[1];
   const section=[...doc.querySelectorAll('section')].find(x=>x.querySelector('h2')?.textContent.trim()==='2025년 9월 기준 상승률 비교');
   const cells=Array.from(section?.querySelectorAll('tbody tr:first-child td')||[],x=>x.textContent.trim());
   return parseRiseRow(province,cells,date||'');
 }
 function mount(root,ld,{favorites=()=>[],origin=location.origin,initialHash=location.hash}={}){
   let active=true,seq=0,refs=[],manifest=null,shown=null,limit=30,marketEpoch=0;
   const params=new URLSearchParams(initialHash.split('?')[1]||(origin===location.origin?location.search:''));
   const staticProvince=root.querySelector('[data-today-static]')?.dataset.todayProvince;
   const chosenProvince=Object.hasOwn(labels,staticProvince)?staticProvince:'seoul';
   const el=(tag,t,cls)=>{const n=document.createElement(tag);if(t!==undefined)n.textContent=t;if(cls)n.className=cls;return n};
   const button=(t,fn)=>{const b=el('button',t);b.type='button';b.onclick=fn;return b};
   const select=(label,opts,val)=>{const l=el('label',label),s=el('select');for(const [v,t] of opts){const o=el('option',t);o.value=v;s.append(o)}s.value=val;l.append(s);return [l,s]};
   const heading=el('div',undefined,'daily-heading');heading.append(el('h2','오늘의 부동산'),button('새로 확인',()=>load(true)));
   const freshness=el('p','수집 상태 확인 중…','daily-note'),status=el('p','','daily-note');status.setAttribute('role','status');
   const [dateLabel,date]=select('수집일',[],'');
   const [regionLabel,region]=select('지역',Object.entries(labels),Object.hasOwn(labels,staticProvince)?chosenProvince:(Object.hasOwn(labels,params.get('region'))?params.get('region'):'all'));
   const [kindLabel,kind]=select('가격 변동',[['all','전체'],['high','이전 최고 초과'],['low','이전 최저 미만']],['high','low'].includes(params.get('kind'))?params.get('kind'):'all');
   const [bandLabel,band]=select('가격대',[['all','전체'],['0','5억 미만'],['5','5~10억'],['10','10~15억'],['15','15~20억'],['20','20~25억'],['25','25억 이상']], 'all');
   const direct=el('input');direct.type='checkbox';const dl=el('label','직거래 포함');dl.prepend(direct);
   const controls=el('div',undefined,'daily-controls');controls.append(dateLabel,regionLabel,kindLabel,bandLabel,dl);if(staticProvince)regionLabel.hidden=true;
   const content=el('div'),market=el('section',undefined,'daily-market'),leaders=el('section',undefined,'daily-leaders'),marketDetails=el('section',undefined,'daily-market'),themes=el('section',undefined,'daily-topics');
   const brief=el('section',undefined,'daily-brief');brief.append(el('h3','새로 공개된 거래'),status,controls,content);controls.hidden=true;
   const searchLink=(label,p,lo,hi,{city='',sizes=['le20','21to26','27to34','ge35'],topic='price_band',id=''}={})=>{
     const a=el('a',label);a.href=LandShare.shareSearch({province:p,year:2025,month:9,lo,hi,q:'',direct:false,sizes,regions:city?[p+':'+city]:[],householdMin:'all',buildingAgeBand:'all'});
     if(origin===location.origin){const u=new URL(a.href);a.href=u.pathname+u.search;}
     a.addEventListener('click',()=>g.landEvent?.('today_topic_click',{province:p,content_type:topic,content_id:id||topic}));
     return a;
   };
   themes.append(el('h3','가격대별 상승률'),el('p','2025년 9월 매수 기준 · 이후 최고 실거래가 비교','daily-note'));
   const topicGrid=el('div',undefined,'daily-topic-grid');
   for(const [label,p,lo,hi,desc] of [['서울 6~7억','seoul','6','7','6억대 아파트 비교'],['서울 8~9억','seoul','8','9','8억대 아파트 비교'],['서울 9~10억','seoul','9','10','9억대 아파트 비교'],['경기 5~6억','gyeonggi','5','6','5억대 아파트 비교'],['경기 7~8억','gyeonggi','7','8','7억대 아파트 비교'],['인천 4~5억','incheon','4','5','4억대 아파트 비교']]){
     const a=searchLink(label,p,lo,hi,{id:p+'_'+lo+'_'+hi});a.className='daily-topic';a.replaceChildren(el('strong',label),el('small',desc),el('span','상승률 보기 →'));topicGrid.append(a);
   }
   themes.append(topicGrid);
   const pre=root.querySelector('[data-today-static]'),staticBrief=pre?.querySelector('.daily-static-brief');
   const onTopic=e=>{const a=e.target.closest('a[data-today-topic]');if(a&&pre?.contains(a))g.landEvent?.('today_topic_click',{province:a.dataset.province,content_type:a.dataset.todayTopic,content_id:a.dataset.contentId});};
   if(pre){brief.hidden=true;const insert=pre.querySelector('[data-daily-insert]');if(insert)insert.append(brief);else root.append(brief);root.addEventListener('click',onTopic);}else {root.replaceChildren(heading,freshness,brief);const a=el('a','계약일별 실거래 확인 →');a.href='/today?today_region='+chosenProvince;root.append(a);const b=el('a','월별 시장 동향 →');b.href='/market.html';root.append(b);}
   const paintMarket=m=>{
     const epoch=++marketEpoch;leaders.replaceChildren();market.replaceChildren();marketDetails.replaceChildren();
     const summary=monthlySummary(m);
     if(!summary.available){market.append(el('p','월간 실거래 현황을 아직 확인할 수 없어요.','daily-note'));return;}
     const month=summary.month%100,year=Math.floor(summary.month/100);
     const top=topRegions(summary), volume=el('div',undefined,'daily-leader daily-leader-volume');
     volume.append(el('span',month+'월 거래량 '+(top.length>1?'공동 1위':'1위')+' 지역','daily-leader-label'));
     if(top.length){
       volume.append(el('strong',top[0].trades.toLocaleString()+'건','daily-leader-number'));
       for(const f of top){const a=searchLink(labels[f.province]+' '+f.city,f.province,'0','',{city:f.city,topic:'city_volume',id:'volume_leader'});a.className='daily-leader-name';volume.append(a);}
       volume.append(el('small','수도권 시·군·구 · 직거래 포함'));
     }else volume.append(el('small','집계된 거래 없음'));
     const rise=el('div',undefined,'daily-leader daily-leader-rise');rise.append(el('span','수도권 상승률 1위','daily-leader-label'));
     const riseBody=el('div','상승률 확인 중…','daily-leader-body');rise.append(riseBody);
     leaders.append(volume,rise);
     if(origin===location.origin){
       Promise.all(['seoul','gyeonggi','incheon'].map(p=>loadRiseRank(p,origin))).then(ranks=>{
         if(!active||epoch!==marketEpoch)return;const winners=riseLeaders(ranks);
         const value=winners[0].rise;riseBody.replaceChildren();
         if(winners.length>1)rise.firstChild.textContent='수도권 상승률 공동 1위 (표시값 기준)';
         riseBody.append(el('strong',(value>0?'+':'')+value.toFixed(1)+'%','daily-leader-number'));
         for(const r of winners){
           const a=el('a',r.name+' · '+r.area+'㎡','daily-leader-name');a.href='/ranking-'+r.province+'.html';
           a.addEventListener('click',()=>g.landEvent?.('today_topic_click',{province:r.province,content_type:'rise_leader',content_id:'rise_leader'}));
           riseBody.append(a,el('small',r.region+' · '+r.base+' → '+r.peak));
         }
         riseBody.append(el('small','2025년 9월 계약 기준 · 이후 최고가 · 직거래 제외'),el('small','자료 최신 계약일 '+winners[0].date));
       }).catch(()=>{if(active&&epoch===marketEpoch)riseBody.textContent='상승률 자료 확인 중 · 새로 확인해 주세요.';});
     }else{
       const a=el('a','웹에서 상승률 순위 보기','daily-leader-name');a.href=LandShare.link('apartment-rankings.html');riseBody.replaceChildren(a);
     }
     const hero=el('div',undefined,'daily-market-hero');hero.append(el('span',year+'년 '+month+'월 수도권 신고 거래'),el('strong',summary.total.toLocaleString()+'건'),el('small','취소 제외 · 직거래 포함 · 계약월 기준'));
     const totals=el('div',undefined,'daily-market-totals');
     for(const group of summary.groups){const b=el('div');b.append(el('small',labels[group.province]),el('strong',group.total.toLocaleString()+'건'));totals.append(b);}
     market.append(hero,totals);
     const title=el('h3',month+'월 거래량 많은 지역');marketDetails.append(title);
     const ranks=el('div',undefined,'daily-rank-grid');marketDetails.append(ranks);
     for(const group of summary.groups){
       const box=el('div',undefined,'daily-rank-card');box.append(el('h4',labels[group.province]));
       for(const [i,f] of group.rank.slice(0,5).entries()){
         const a=searchLink(f.city,group.province,'0','',{city:f.city,topic:'city_volume'});a.className='daily-rank-row';
         a.replaceChildren(el('span',String(i+1),'daily-rank-number'),el('strong',f.city),el('span',f.trades.toLocaleString()+'건','daily-rank-count'));box.append(a);
       }
       if(!group.rank.length)box.append(el('p','조회 가능한 지역 없음','daily-note'));
       ranks.append(box);
     }
     marketDetails.append(el('p','국토교통부 실거래가 공개 자료 · '+fmtDate(m.latest_contract)+' 계약분까지 · 신고 지연 및 취소에 따라 집계가 달라질 수 있어요. 지역을 누르면 상승률을 조회할 수 있어요.','daily-note'));
     const recent=el('section',undefined,'daily-recent');recent.append(el('h3','거래량 1위 지역 최근 실거래'),el('p','각 시·도의 이번 달 거래량 1위 지역 · 중개거래 최신 계약일순','daily-note'));
     marketDetails.append(recent);
     if(typeof ld.load!=='function'){recent.hidden=true;return;}
     const grid=el('div',undefined,'daily-rank-grid');recent.append(grid);
     for(const group of summary.groups){
       const f=group.rank.find(x=>x.trades>0);if(!f)continue;
       const card=el('div',undefined,'daily-rank-card'),body=el('div','실거래 확인 중…','daily-note');
       card.append(el('h4',labels[group.province]+' '+f.city),body);grid.append(card);
       const spec={paths:[{...f,p:f.province,type:'live'}],selected:new Set([f.province+':'+f.city]),key:'daily-market:'+f.sha256};
       ld.load(spec,()=>{},()=>active&&epoch===marketEpoch).then(rows=>{
         if(!active||epoch!==marketEpoch||!rows)return;
         const tx=rows.flatMap(([gu,dong,name,area,j,ts])=>ts.filter(t=>t[3]===1).map(t=>({gu,dong,name,area,t}))).sort((a,b)=>b.t[0]-a.t[0]||b.t[1]-a.t[1]).slice(0,3);
         body.className='';body.replaceChildren();
         for(const r of tx){const item=el('div',undefined,'daily-recent-row'),left=el('div'),right=el('div');left.append(el('strong',r.name),el('small',r.dong+' · '+r.area+'㎡'));right.append(el('strong',LandShare.money(r.t[1])),el('small',fmtDate(r.t[0])));item.append(left,right);body.append(item);}
         if(!tx.length)body.append(el('p','공개 중개거래 없음','daily-note'));
       }).catch(()=>{if(active&&epoch===marketEpoch)body.textContent='최근 실거래 조회 실패 · 새로 확인해 주세요.';});
     }
   };
   const render=()=>{
     content.replaceChildren();if(!shown)return;
     const rows=filterRows(shown.rows,region.value,kind.value,band.value,direct.checked);
     const metrics=el('div',undefined,'daily-metrics');
     for(const [t,v] of [['공개 추가 기록',count(rows)],['이전 최고 초과',count(rows.filter(r=>r[11]==='high'))],['이전 최저 미만',count(rows.filter(r=>r[11]==='low'))]]){const b=el('div');b.append(el('strong',v.toLocaleString()+'건'),el('small',t));metrics.append(b)}
     content.append(metrics,el('p','직전 수집본 대비 추가된 기록이며, 정정 신고가 포함될 수 있어요. 가격 비교는 이전 공개 이력의 중개거래·같은 단지/면적 기준이며 역대 최고·최저를 뜻하지 않아요.','daily-note'));
     const matched=new Set(favorites().map(a=>JSON.stringify([a.pr,a.g.trim(),a.d.trim(),a.n.trim(),a.j.trim(),Math.floor(Number(a.a))])));
     const hits=rows.filter(r=>matched.has(favoriteKey(r)));
     if(matched.size){const b=el('div',undefined,'daily-interest');b.append(el('h3','내 관심 단지 소식 · '+count(hits)+'건'));for(const r of hits.slice(0,5))b.append(el('p',r[3]+' · '+r[4]+'㎡ · '+LandShare.money(r[7])));if(!hits.length)b.append(el('p','선택한 조건에 해당하는 추가 기록이 없어요.'));content.append(b)}
     const rank=new Map();for(const r of rows){const k=labels[r[0]]+' '+r[1];rank.set(k,(rank.get(k)||0)+r[10]);}
     const groups=el('div',undefined,'daily-regions');groups.append(el('h3','지역별 공개 추가 기록'));for(const [k,v] of [...rank].sort((a,b)=>b[1]-a[1]).slice(0,10)){const row=el('p',k+' '+v+'건');groups.append(row)}content.append(groups);
     const shareData=()=>({title:shown.date+' 공개 추가 거래',subtitle:labels[region.value]+' · '+(kind.value==='all'?'전체':kind.value==='high'?'이전 최고 초과':'이전 최저 미만')+' · '+band.options[band.selectedIndex].textContent+' · '+(direct.checked?'직거래 포함':'직거래 제외')+' · '+count(rows)+'건',lines:rows.slice(0,5).map(r=>r[3]+' '+r[4]+'㎡ · '+LandShare.money(r[7])+' · '+fmtDate(r[6])),foot:'수집본 비교 · 국토부 실거래 · 계약일 별도 표시',url:(()=>{const u=new URL(LandShare.link('today?'+new URLSearchParams({day:shown.date,region:region.value,kind:kind.value,band:band.value,direct:direct.checked?'1':'0'})),location.origin);u.searchParams.set('today_region',region.value);return u.href})()});
     content.append(button('브리핑 공유',()=>LandShare.show({...shareData(),type:'daily_brief'})));
     if(rank.size)groups.append(button('지역별 순위 공유',()=>LandShare.show({...shareData(),title:'지역별 공개 추가 기록',lines:[...rank].sort((a,b)=>b[1]-a[1]).slice(0,8).map(([k,v])=>k+' '+v+'건'),type:'daily_rank'})));
     if(!rows.length)content.append(el('p','해당 조건의 추가 기록이 없어요.'));
     for(const r of rows.slice(0,limit)){
       const row=el('article',undefined,'daily-trade'),top=el('div');top.append(el('strong',r[3]),el('small',labels[r[0]]+' '+r[1]+' '+r[2]));
       const detail=el('div');detail.append(el('strong',LandShare.money(r[7])),el('small',r[4]+'㎡ · '+(r[8]??'미상')+'층 · '+fmtDate(r[6])+' 계약 · '+(r[9]?'중개':'직거래')+(r[10]>1?' · '+r[10]+'건':'')+(r[11]==='high'?' · 이전 최고 초과':r[11]==='low'?' · 이전 최저 미만':'')));
       row.append(top,detail,button('공유',()=>LandShare.show({...shareData(),title:r[3]+' 실거래',type:'daily_trade',subtitle:labels[r[0]]+' '+r[1]+' · '+r[4]+'㎡',lines:[LandShare.money(r[7])+' · '+fmtDate(r[6])+' 계약'],foot:'국토부 실거래 · 수집 '+shown.date})));content.append(row);
     }
     if(rows.length>limit)content.append(button('더 보기',()=>{limit+=30;render()}));
   };
   async function choose(){if(staticBrief)staticBrief.hidden=false;const token=++seq;shown=null;content.replaceChildren();status.textContent='브리핑 조회 중…';const ref=refs.find(r=>r.date===date.value);if(!ref){status.textContent='비교 가능한 수집본이 아직 없어요. 정상 수집 후 제공됩니다.';return}
      try{const report=await getReport(ref,origin);if(!active||token!==seq)return;shown=report;if(staticBrief&&report.compared_partitions)staticBrief.hidden=true;status.textContent='비교 기간: '+time(report.previous_collected_at)+' ~ '+time(report.collected_at)+' · 기준 없는 파티션 '+report.uncompared_partitions+'개 제외 · 감소 기록 '+report.removed_records+'건';if(!report.compared_partitions){shown=null;status.textContent='같은 기간의 비교 자료가 없어 집계할 수 없어요.';}render()}catch(e){if(active&&token===seq)status.textContent=e.message+' · 새로 확인해 주세요.'}
   }
   async function load(force=false){const token=++seq;shown=null;content.replaceChildren();status.textContent='수집 상태 확인 중…';await ld.refreshLive(force);if(!active||token!==seq)return;const info=ld.liveInfo();manifest=info.manifest;
     if(!manifest){controls.hidden=true;freshness.textContent='최신 운영 데이터 조회 실패';status.textContent='확인 가능한 브리핑이 없어요.';return}
     freshness.textContent='최근 수집 '+time(manifest.collected_at)+' · 최신 계약일 '+fmtDate(manifest.latest_contract)+(info.state!=='published'?' · 이전 확인 자료':'');
     refs=(Array.isArray(manifest.daily_reports)?manifest.daily_reports:[]).filter(validRef);controls.hidden=!refs.length;
     date.replaceChildren(...refs.map(r=>{const o=el('option',r.date);o.value=r.date;return o}));
     if(refs.some(x=>x.date===params.get('day')))date.value=params.get('day');else if(params.get('day')&&refs.length){const unavailable=el('option','공유 수집일 조회 불가');unavailable.value='';date.prepend(unavailable);date.value='';status.textContent='공유된 수집일의 브리핑을 조회할 수 없어요. 다른 수집일을 선택해 주세요.';return;}
     if(!refs.length){brief.hidden=false;status.textContent='신규 공개 거래 비교 자료가 아직 없습니다. 아래는 계약일 기준 확인된 거래입니다.';return}brief.hidden=false;
     if(refs[0].collected_at!==manifest.collected_at)freshness.textContent+=' · 최신 브리핑 준비 중';
     choose();
   }
   band.value=[...band.options].some(o=>o.value===params.get('band'))?params.get('band'):'all';direct.checked=params.get('direct')==='1';
   date.onchange=()=>{limit=30;choose()};for(const x of [region,kind,band,direct])x.onchange=()=>{limit=30;render()};
   load();return ()=>{active=false;seq++;if(pre){brief.remove();root.removeEventListener('click',onTopic);if(staticBrief)staticBrief.hidden=false;}else root.replaceChildren()};
 }
 g.LandDaily={mount,filterRows,count,validRef,getReport,monthlySummary,topRegions,parseRiseRow,riseLeaders};
})(globalThis);

