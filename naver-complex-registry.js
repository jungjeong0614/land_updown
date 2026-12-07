'use strict';
/* Reviewed records only; no network collection. */
const NaverComplexRegistry=(()=>{
const rows=[
  {
    "province": "gyeonggi",
    "region": "부천시 원미구",
    "dong": "중동",
    "jibun": "1104",
    "name": "꿈마을(한진)",
    "complexNo": "1414",
    "url": "https://fin.land.naver.com/map?center=3z9dPi-2AJiVS&layer=NobwRAlgJmBcYGMD2BbADgGwKYA8D6UWALgIYQZgA0YaJATiSgM5zjLrY4CSMsAjABZBAX2pMs9BAAsACvUYtY4UgCM4YIgwB2TEgiIQkWqpCYA1chhJwAZiQzjRYOsQCudLSRXY4m11mEAXSA&realEstateTypes=A01-A04-B01&tradeTypes=A1-B1&zoom=15.855798540866509",
    "source": "user_confirmed_map"
  },
  {
    "province": "seoul",
    "region": "영등포구",
    "dong": "영등포동",
    "jibun": "647",
    "name": "영등포푸르지오",
    "complexNo": "3457",
    "url": "https://fin.land.naver.com/complexes/3457?tab=transaction",
    "source": "existing_registered_link"
  },
  {
    "province": "seoul",
    "region": "동작구",
    "dong": "노량진동",
    "jibun": "323",
    "name": "우성",
    "complexNo": "362",
    "url": "https://fin.land.naver.com/map?center=3zghJM-2AJFrm&realEstateTypes=A01-A04-B01&tradeTypes=A1-B1&zoom=15.855798540866509&layer=NobwRAlgJmBcYGMD2BbADgGwKYA8D6UWALgIYQZgA0YaJATiSgM5zjLrY4CSMsAzADYATAF9qTLPQQALAAr1GLWOFIAjOGCIMAdkxIIiEJNqqQmANXIYScAGYkMEkSIC6QA",
    "source": "existing_registered_link"
  }
];
const key=(p,g,d,j,n)=>[p,g,d,j,n].map(v=>String(v??'').trim()).join('|');
const map=new Map(),byName=new Map();for(const r of rows){if(!/^\d+$/.test(r.complexNo)||!['seoul','gyeonggi','incheon'].includes(r.province)||!r.region||!r.dong||!r.jibun||!r.name)throw Error('Invalid complex registry row');const k=key(r.province,r.region,r.dong,r.jibun,r.name);if(map.has(k))throw Error('Duplicate complex key');map.set(k,Object.freeze(r));const n=key(r.province,r.region,r.dong,'',r.name);byName.set(n,(byName.get(n)||0)+1)}
function find(x){return map.get(key(x.province,x.gu,x.dong,x.j,x.name))||null}
function urlFor(x){const r=find(x);return r?(r.url||'https://fin.land.naver.com/complexes/'+r.complexNo+'?tab=transaction'):''}
function candidates(p,g,d,n){return byName.get(key(p,g,d,'',n))||0}
return Object.freeze({find,urlFor,candidates,count:map.size});
})();
