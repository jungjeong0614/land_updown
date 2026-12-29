(()=>{
 const filters=document.querySelector('.ix-filter');
 if(!filters)return;
 filters.hidden=false;
 const buttons=[...filters.querySelectorAll('button')];
 buttons.forEach((button,i)=>button.onclick=()=>{
  if(button.getAttribute('aria-pressed')==='true')return;
  buttons.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
  document.querySelectorAll('[data-ix]').forEach(row=>row.hidden=i!==0&&Number(row.dataset.ix)!==i-1);
  window.landEvent?.('insight_filter',{content_type:['all','volume','districts','complex'][i]});
 });
})();
