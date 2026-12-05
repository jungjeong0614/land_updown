(()=>{
'use strict';
const $=id=>document.getElementById(id);
const base='https://land-updown.vercel.app/';
const valid=v=>v.length<=100&&/^[\p{L}\p{N} _.\-]+$/u.test(v)&&!/\d{9,}/.test(v);
function build(source,medium,campaign,content,term,id){
 const entries=[['utm_source',source],['utm_medium',medium],['utm_campaign',campaign],['utm_content',content],['utm_term',term],['utm_id',id]];
 if(!source||!medium||!campaign)throw Error('플랫폼, 광고 유형, 캠페인명을 입력해주세요.');
 if(entries.some(([,v])=>v&&!valid(v)))throw Error('허용 문자와 100자 제한을 확인해주세요. 긴 연속 숫자는 사용할 수 없습니다.');
 const url=base+'?'+entries.filter(([,v])=>v).map(([k,v])=>k+'='+encodeURIComponent(v).replace(/%20/g,'+')).join('&');
 if(url.length>1000)throw Error('URL이 너무 깁니다. 캠페인 또는 소재명을 줄여주세요.');
 return url;
}
let current='';
function update(){
 const other=$('utm-source').value==='other';$('utm-other-wrap').hidden=!other;
 const source=(other?$('utm-other').value:$('utm-source').value).trim().toLowerCase(),medium=$('utm-medium').value,campaign=$('utm-campaign').value.trim(),content=$('utm-content').value.trim(),term=$('utm-term').value.trim(),id=$('utm-id').value.trim();
 let error='';
 try{current=build(source,medium,campaign,content,term,id)}catch(e){current='';error=e.message}
 $('utm-url').textContent=current||'입력값을 확인해주세요.';
 $('utm-copy').disabled=$('utm-test').disabled=!current;
 $('utm-status').textContent=error;
 $('utm-preview-source').textContent='유입 출처 / 매체: '+(current?source+' / '+medium:'—');
 $('utm-preview-campaign').textContent='캠페인: '+(current?campaign:'—');
 $('utm-preview-content').textContent='광고 소재: '+(current?(content||'미지정'):'—');
}
for(const id of ['utm-source','utm-medium','utm-other','utm-campaign','utm-content','utm-term','utm-id']){$(id).addEventListener('input',update);$(id).addEventListener('change',update)}
$('utm-copy').addEventListener('click',async()=>{
 if(!current)return;
 try{await navigator.clipboard.writeText(current);$('utm-status').textContent='URL을 복사했습니다.'}
 catch{const range=document.createRange();range.selectNodeContents($('utm-url'));const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);$('utm-status').textContent='자동 복사가 제한되어 있습니다. 선택된 URL을 복사해주세요.'}
});
$('utm-test').addEventListener('click',()=>{if(current)window.open(current,'_blank','noopener,noreferrer')});
new MutationObserver(()=>{if($('dashboard').hidden){$('utm-source').value='blind';$('utm-medium').value='paid_social';$('utm-campaign').value='apt_growth';for(const id of ['utm-other','utm-content','utm-term','utm-id'])$(id).value='';update()}}).observe($('dashboard'),{attributes:true,attributeFilter:['hidden']});
update();
})();