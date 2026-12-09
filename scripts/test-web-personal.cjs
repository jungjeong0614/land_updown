const fs=require('node:fs'),assert=require('node:assert/strict'),test=require('node:test'),vm=require('node:vm');
const searchSource=()=>fs.readFileSync('public/search-web.js','utf8');
test('exported UI, shared logic and navigation',()=>{
 const html=fs.readFileSync('public/index.html','utf8'),js=fs.readFileSync('public/personal-web.js','utf8');
 const nav=html.match(/<nav class="portal-nav"[^>]*>(.*?)<\/nav>/s)[1];
 assert.ok(nav.indexOf('내 아파트')<nav.indexOf('관심 아파트'));
 assert.ok(html.includes('id="personal-web"')&&searchSource().includes('data-favorite-index'));
 assert.ok(searchSource().includes('landWebBridge')&&searchSource().includes('land-results-rendered'));
 assert.equal(fs.readFileSync('public/personal-data.js','utf8'),fs.readFileSync('toss-app/src/personal-data.js','utf8'));
 assert.ok(js.includes("import {apartmentKey")&&js.includes("peerDefaults")&&js.includes("comparePeers"));
 for(const [,code] of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)){if(code.trim())new vm.Script(code);}
});
test('consent-gated events and admin reports, no personal event parameters',()=>{
 const js=fs.readFileSync('public/personal-web.js','utf8'),html=fs.readFileSync('public/index.html','utf8'),api=fs.readFileSync('api/admin/analytics.js','utf8'),admin=fs.readFileSync('public/admin-analytics.js','utf8');
 assert.ok(js.includes('const track=n=>window.landEvent?.(n)'));
 assert.ok(html.includes('if(enabled&&window.gtag)'));
 for(const e of ['favorite_view','favorite_add','favorite_remove','my_home_view','my_home_add','my_home_edit','my_home_remove','peer_comparison_view','peer_filter_change','peer_more_view','peer_naver_click','favorite_naver_click','search_my_home_click']){assert.ok(js.includes(e)&&api.includes(e)&&admin.includes(e),e);}
 assert.ok(fs.readFileSync('public/admin.html','utf8').includes('id="a-personal"'));
 assert.ok(!fs.existsSync('public/api'));
});

test('comparison link uses existing Naver resolver and no private event payload',()=>{const js=fs.readFileSync('public/personal-web.js','utf8'),html=fs.readFileSync('public/index.html','utf8');assert.ok(searchSource().includes('getResult:i=>results[i],approx,naverLink'));assert.ok(js.includes('bridge.naverLink({province:p.pr,gu:p.g,dong:p.d,name:p.n,area:p.a,j:p.j})'));assert.ok(js.includes("track('peer_naver_click');window.open(href,'_blank','noopener,noreferrer')"));});

test('comparison button is icon only and date is verified actual contract date',()=>{const js=fs.readFileSync('public/personal-web.js','utf8');assert.ok(js.includes("button('↗',"));assert.ok(js.includes("ld.dataDateLabel('2026.12.02')"));assert.ok(!js.includes("button('네이버부동산 ↗',"));});

test('comparison shows progress and does not confuse data load failure with zero candidates',()=>{const js=fs.readFileSync('public/personal-web.js','utf8');assert.ok(js.includes("비교 데이터 조회 중 · "));assert.ok(js.includes("비교 대상이 없다는 뜻은 아니에요"));assert.ok(js.includes("if(nextVersion!==snapshotVersion){clearCaches();snapshotVersion=nextVersion;}"));});

test('peer UI shares search trade matcher and describes peak basis',()=>{const js=fs.readFileSync('public/personal-web.js','utf8');assert.ok(js.includes('comparePeers(raw,a,opts,approx,ld.matchTrades,true)'));assert.ok(js.includes("metric('이후 최고가',fmt(p.peak[1]),date(p.peak[0]))"));assert.ok(js.includes('하한 이상, 상한 미만'));});

test('requested concise copy, footer source only and consent controls remain accessible',()=>{const html=fs.readFileSync('public/index.html','utf8'),js=fs.readFileSync('public/personal-web.js','utf8'),app=fs.readFileSync('toss-app/src/main.jsx','utf8'),personal=fs.readFileSync('toss-app/src/personal.jsx','utf8'),peer=fs.readFileSync('toss-app/src/peer.jsx','utf8');assert.ok(html.includes('*매일 오전 6시 갱신'));assert.ok(app.includes('*매일 오전 6시 갱신'));assert.equal(html.match(/<footer>(.*?)<\/footer>/s)[1],'데이터 출처: 서울시·국토교통부 실거래가 공개자료');assert.ok(html.match(/<header>[\s\S]*?<\/header>/)[0].includes('id="analytics-settings"'));assert.ok(html.includes('id="analytics-yes"')&&html.includes('id="analytics-no"'));assert.ok(!js.includes('매수가 대비 최근 실거래가와 유사 가격대 상승률을 비교해요.'));assert.ok(!js.includes('상승률 검색과 동일하게 매수월 가격 범위'));assert.ok(!personal.includes('매수가 대비 최근 실거래가 변화를 확인해 보세요.'));assert.ok(!peer.includes('상승률 검색과 동일하게 매수월 가격 범위'));assert.ok(js.includes('내 아파트보다 상승률이 높은 비교 대상이 없어요.'));});

test('personal pages contain only essential controls, metrics; retain actual error notices',()=>{const web=fs.readFileSync('public/personal-web.js','utf8'),app=fs.readFileSync('toss-app/src/personal.jsx','utf8');for(const s of [web,app]){assert.ok(!s.includes('관심 단지의 최근 거래와 가격 변화를 모아 보세요.'));assert.ok(!s.includes('등록한 아파트가 없어요.'));assert.ok(!s.includes('등록한 {title}가 없어요.'));assert.ok(!s.includes('실거래 자료 기준 · '));assert.ok(s.includes('최신 자료 확인 실패'));assert.ok(s.includes('거래 조회에 실패했어요.'));assert.ok(s.includes('+ 아파트 추가'));assert.ok(s.includes('거래 다시 확인'));assert.ok(!s.includes('최근 12개월 월별 실거래 중위가'));}assert.ok(!web.includes("el('figcaption'"));assert.ok(!app.includes('<figcaption>'));assert.ok(!app.includes('className="trend-range"'));assert.ok(!web.includes('등록 정보는 이 브라우저에만 저장됩니다.'));assert.ok(!app.includes('className="personal-note"'));});

test('favorites render metrics without the removed trend chart',()=>{const web=fs.readFileSync('public/personal-web.js','utf8'),app=fs.readFileSync('toss-app/src/personal.jsx','utf8');assert.ok(!web.includes('function trend(')&&!web.includes('trend(v.series)'));assert.ok(!app.includes('function Trend(')&&!app.includes('<Trend'));for(const s of [web,app]){assert.ok(s.includes('최근 거래가'));assert.ok(s.includes('최근 1년 최고가'));assert.ok(s.includes('최근 1년 최저가'));assert.ok(!s.includes('기준월 거래'));assert.ok(!s.includes('전월 중위가 대비'));assert.ok(s.includes('거래 없음'));}});

test('search home action and favorite Naver button use no private analytics payload',()=>{const html=fs.readFileSync('public/index.html','utf8'),js=fs.readFileSync('public/personal-web.js','utf8'),app=fs.readFileSync('toss-app/src/personal.jsx','utf8'),main=fs.readFileSync('toss-app/src/main.jsx','utf8');assert.ok(searchSource().includes('data-home-index')&&searchSource().includes('class="registration-cell"'));assert.ok(js.includes("track('search_my_home_click')")&&js.includes("track('favorite_naver_click');window.open(href,'_blank','noopener,noreferrer')"));assert.ok(js.includes('homeForm(dialog,existing||a')&&js.includes('save(upsertHome(data,a,p,bought.value)'));assert.ok(app.includes('SearchHomeDialog')&&app.includes('NaverButton')&&main.includes('setSelectedHome(personal.data.home.find'));assert.ok(js.includes('if(!storageReadable)return false')&&js.includes('localStorage.getItem(STORE)!==savedRaw'));});

test('web and Toss use identical search filter source and personal URLs defer initial search',()=>{const html=fs.readFileSync('public/index.html','utf8'),web=fs.readFileSync('public/personal-web.js','utf8');assert.equal(fs.readFileSync('public/search-core.js','utf8'),fs.readFileSync('toss-app/src/search.js','utf8'));assert.ok(searchSource().includes("await import('/search-core.js?v=1')")&&searchSource().includes("if(!['#my-home','#favorites'].includes(location.hash))calculate()"));assert.ok(web.includes('bridge.ensureSearch()'));});

test('mobile cards, collapsible filters and nested comparison preserve core actions',()=>{const html=fs.readFileSync('public/index.html','utf8'),web=fs.readFileSync('public/personal-web.js','utf8'),peer=fs.readFileSync('toss-app/src/peer.jsx','utf8');assert.ok(searchSource().includes('mobileRow')&&searchSource().includes('registrationButtons(i)')&&searchSource().includes('restoreSearch()'));assert.ok(web.includes('pw-compare')&&web.includes('나보다 많이 오른 아파트')&&web.includes('전체 비교 순위'));assert.ok(peer.includes('higherOpen')&&peer.includes('result.all'));});

test('generated Seoul district files are present in public build',()=>{for(const c of ['recent','older'])for(let i=0;i<25;i++)assert.ok(fs.statSync('public/data/v3/seoul-'+c+'-'+String(i).padStart(2,'0')+'.b64').size>0);});

test('external search assets and consent-gated UI analytics',()=>{new vm.Script(searchSource());const html=fs.readFileSync('public/index.html','utf8'),web=fs.readFileSync('public/personal-web.js','utf8'),api=fs.readFileSync('api/admin/analytics.js','utf8'),admin=fs.readFileSync('public/admin-analytics.js','utf8');assert.ok(html.includes('/search-web.js?v=1')&&html.includes('/search-web.css?v=1'));for(const event of ['search_filter_expand','peer_expand','peer_higher_expand','peer_all_view','favorite_sort'])assert.ok((web.includes(event)||searchSource().includes(event))&&api.includes(event)&&admin.includes(event),event);});
