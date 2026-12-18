'use strict';
const s = require('../../lib/feedback-store.cjs');
const crypto = require('node:crypto');
const cache = new Map();
let auth = null, pendingAuth = null;
const PERIODS = {today:'today','7d':'6daysAgo','30d':'29daysAgo','90d':'89daysAgo'};
const scope = 'https://www.googleapis.com/auth/analytics.readonly';
const b64 = value => Buffer.from(JSON.stringify(value)).toString('base64url');

function settings(){
  const property = process.env.GA4_PROPERTY_ID || '';
  if (!/^\d+$/.test(property) || !process.env.GA4_SERVICE_ACCOUNT_JSON) s.fail(503,'GA4 연결 설정이 필요합니다.');
  let account;
  try { account = JSON.parse(process.env.GA4_SERVICE_ACCOUNT_JSON); } catch { s.fail(503,'GA4 인증 설정을 확인해주세요.'); }
  if (typeof account?.client_email !== 'string' || typeof account?.private_key !== 'string') s.fail(503,'GA4 인증 설정을 확인해주세요.');
  return {property, account};
}
async function accessToken(account){
  if (auth && auth.expires > Date.now()+60000) return auth.token;
  if (!pendingAuth) pendingAuth = (async()=>{
    const now = Math.floor(Date.now()/1000);
    const body = b64({alg:'RS256',typ:'JWT'})+'.'+b64({iss:account.client_email,scope,aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+3600});
    const assertion = body+'.'+crypto.sign('RSA-SHA256',Buffer.from(body),account.private_key).toString('base64url');
    const r = await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion}),signal:AbortSignal.timeout(8000)});
    if (!r.ok) s.fail(503,'GA4 인증 실패: 서비스 계정 설정을 확인해주세요.');
    const j = await r.json();
    if (!j.access_token) s.fail(503,'GA4 인증 실패');
    auth={token:j.access_token,expires:Date.now()+Math.min(3600,Number(j.expires_in)||300)*1000};
    return auth.token;
  })().finally(()=>{pendingAuth=null});
  return pendingAuth;
}
const names = a => a.map(name=>({name}));
const event = value => ({filter:{fieldName:'eventName',stringFilter:{matchType:'EXACT',value,caseSensitive:true}}});
function report(period,dimensions,metrics,options={}){
  return {dateRanges:[{startDate:PERIODS[period],endDate:'today'}],dimensions:names(dimensions),metrics:names(metrics),limit:'100',...options};
}
const sort = metricName => [{metric:{metricName},desc:true}];
function rows(j){
  const dims=(j.dimensionHeaders||[]).map(x=>x.name), metrics=(j.metricHeaders||[]).map(x=>x.name);
  return (j.rows||[]).map(row=>Object.fromEntries([...dims.map((k,i)=>[k,row.dimensionValues?.[i]?.value??'']),...metrics.map((k,i)=>[k,Number(row.metricValues?.[i]?.value??0)])]));
}
async function call(property,token,method,body){
  const r=await fetch('https://analyticsdata.googleapis.com/v1beta/properties/'+property+':'+method,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(9000)});
  if(!r.ok){const e=new Error('GA4 report unavailable');e.googleStatus=r.status;throw e;}
  return rows(await r.json());
}
async function collect(period){
  const {property,account}=settings();
  const token=await accessToken(account);
  const overview=['totalUsers','activeUsers','newUsers','sessions','screenPageViews','userEngagementDuration'];
  const evMetrics=['eventCount','totalUsers'];
  const byEvent=(dimensions,ev,limit='30')=>report(period,dimensions,evMetrics,{dimensionFilter:event(ev),orderBys:sort('eventCount'),limit});
  const requests={
    overview:report(period,[],overview),
    today:report('today',[],['totalUsers','sessions']),
    daily:report(period,['date'],['activeUsers','sessions'],{orderBys:[{dimension:{dimensionName:'date'}}]}),
    channels:report(period,['sessionSourceMedium'],['sessions','totalUsers'],{orderBys:sort('sessions'),limit:'30'}),
    campaigns:report(period,['sessionCampaignName'],['sessions','totalUsers'],{orderBys:sort('sessions'),limit:'30'}),
    devices:report(period,['deviceCategory'],['totalUsers','sessions'],{orderBys:sort('totalUsers')}),
    events:report(period,['eventName'],evMetrics,{orderBys:sort('eventCount'),limit:'100'}),
    personalEvents:report(period,['eventName'],evMetrics,{dimensionFilter:{filter:{fieldName:'eventName',inListFilter:{values:["personal_dashboard_view","dashboard_my_home_click","dashboard_favorites_click","dashboard_peer_filter","dashboard_peer_view","dashboard_peer_search","dashboard_peer_more","favorite_view","favorite_add","favorite_remove","my_home_view","my_home_add","my_home_edit","my_home_remove","peer_comparison_view","peer_filter_change","peer_more_view","peer_naver_click","favorite_naver_click","my_home_naver_click","search_my_home_click","search_filter_expand","peer_expand","peer_higher_expand","peer_all_view","favorite_sort","buy_analysis_view","buy_compare_search","buy_compare_view","buy_price_analysis","buy_naver_click"],caseSensitive:true}}},orderBys:sort('eventCount')}),
    searches:byEvent([], 'search'),
    naverClicks:byEvent([], 'click_naver_land'),
    apartments:byEvent(['customEvent:province','customEvent:region','customEvent:neighborhood','customEvent:apartment_name'],'click_naver_land'),
    regions:byEvent(['customEvent:province','customEvent:region'],'search'),
    areas:byEvent(['customEvent:area_band'],'search'),
    prices:byEvent(['customEvent:price_min','customEvent:price_max'],'search'),
    months:byEvent(['customEvent:base_year','customEvent:base_month'],'search'),
    views:byEvent(['customEvent:view_mode'],'select_result_view'),
    channelSearch:byEvent(['sessionSourceMedium'],'search','100'),
    channelClicks:byEvent(['sessionSourceMedium'],'click_naver_land','100'),
    dailySearch:byEvent(['date'],'search','100')
  };
  const result={}, errors={};
  const entries=Object.entries(requests);
  let cursor=0;
  async function worker(){while(cursor<entries.length){const [key,body]=entries[cursor++];try{result[key]=await call(property,token,'runReport',body)}catch(e){errors[key]=e.googleStatus===400?'GA4 측정기준 등록 또는 호환성 확인 필요':e.googleStatus===403?'GA4 속성 조회 권한 확인 필요':e.googleStatus===429?'GA4 조회 한도 초과':'GA4 통계 조회 실패';}}}
  await Promise.all([worker(),worker(),worker(),(async()=>{try{result.realtime=await call(property,token,'runRealtimeReport',{metrics:names(['activeUsers'])});}catch{errors.realtime='실시간 통계 조회 실패';}})()]);
  if(!result.overview&&!result.today)s.fail(503,'GA4 데이터를 조회할 수 없습니다. API 활성화 및 속성 권한을 확인해주세요.');
  return {period,generatedAt:new Date().toISOString(),reports:result,errors};
}
module.exports=async(req,res)=>{
  s.init(res);
  try{
    if(req.method!=='GET')return res.status(405).end();
    if(!s.session(req))s.fail(401,'로그인이 필요합니다.');
    const period=req.query?.period||'7d';
    if(typeof period!=='string'||!Object.hasOwn(PERIODS,period))s.fail(400,'기간을 확인해주세요.');
    const hit=cache.get(period);
    if(hit && hit.expires>Date.now())return res.json(await hit.promise);
    await s.limit(req,'analytics-admin-ip',10,60);
    await s.limit(req,'analytics-admin-global',30,60,true);
    const again=cache.get(period);
    if(again && again.expires>Date.now())return res.json(await again.promise);
    const promise=collect(period);
    cache.set(period,{promise,expires:Date.now()+60000});
    try{return res.json(await promise)}catch(e){if(cache.get(period)?.promise===promise)cache.delete(period);throw e;}
  }catch(e){s.error(res,e)}
};

