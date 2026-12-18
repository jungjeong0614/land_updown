/* Web path routing; legacy public links are migrated without changing storage. */
(function(g){
 const paths={today:'/today',search:'/search',buy:'/buy',home:'/my-home',favorites:'/favorites'};
 function tab(url){return Object.keys(paths).find(k=>paths[k]===url.pathname.replace(/\/$/,''))||'today';}
 function legacy(url){
  const h=url.hash;let key=Object.keys(paths).find(k=>h==='#'+paths[k].slice(1));
  if(h.startsWith('#search=')){key='search';try{const f=JSON.parse(decodeURIComponent(h.slice(8)));if(f&&typeof f==='object'&&!Array.isArray(f))url.searchParams.set('filters',JSON.stringify(f));}catch{}}
  if(h.startsWith('#today?')){key='today';const p=new URLSearchParams(h.slice(7));for(const k of ['day','region','kind','band','direct'])if(p.has(k))url.searchParams.set(k,p.get(k));if(p.has('region')&&!url.searchParams.has('today_region'))url.searchParams.set('today_region',p.get('region'));}
  if(!key)return null;url.pathname=paths[key];url.hash='';return url;
 }
 function migrate(){const original=new URL(location.href),next=legacy(new URL(original));if(!next)return;if(next.pathname==='/today'&&next.searchParams.get('today_region')!==original.searchParams.get('today_region')){location.replace(next.href);return;}history.replaceState(history.state,'',next.pathname+next.search);}
 function navigate(key){const path=paths[key];if(!path)return;history.pushState(null,'',path);g.dispatchEvent(new PopStateEvent('popstate'));}
 g.LandRoute={paths,tab,legacy,migrate,navigate};if(typeof location!=='undefined'&&typeof history!=='undefined'){migrate();g.addEventListener('hashchange',()=>{migrate();g.dispatchEvent(new PopStateEvent('popstate'));});}
})(globalThis);
