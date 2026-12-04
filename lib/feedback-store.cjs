const crypto=require('node:crypto');
const CATEGORIES=['기능 제안','이용 불편','데이터 오류','기타 의견'],STATES=['미확인','검토 중','처리 완료'];
function fail(status,message){const e=new Error(message);e.status=status;throw e}
function config(){const {SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY,FEEDBACK_SESSION_SECRET,FEEDBACK_ADMIN_PASSWORD}=process.env;if(!SUPABASE_URL||!SUPABASE_SERVICE_ROLE_KEY||!FEEDBACK_SESSION_SECRET||FEEDBACK_SESSION_SECRET.length<32||/^(eyJ|sb_)/.test(FEEDBACK_SESSION_SECRET)||!FEEDBACK_ADMIN_PASSWORD)fail(503,'설정이 완료되지 않았습니다.');return {url:SUPABASE_URL.replace(/\/$/,''),key:SUPABASE_SERVICE_ROLE_KEY,secret:FEEDBACK_SESSION_SECRET,password:FEEDBACK_ADMIN_PASSWORD}}
async function db(path,opts={}){const c=config();const r=await fetch(c.url+'/rest/v1/'+path,{...opts,headers:{apikey:c.key,...(c.key.startsWith('sb_secret_')?{}:{Authorization:'Bearer '+c.key}),'Content-Type':'application/json',...opts.headers}});if(!r.ok)fail(503,'저장소 오류');const text=await r.text();return text?JSON.parse(text):null}
function sign(value){return crypto.createHmac('sha256',config().secret).update(value).digest('hex')}
function same(a,b){const x=Buffer.from(String(a)),y=Buffer.from(String(b));return x.length===y.length&&crypto.timingSafeEqual(x,y)}
function ipKey(req){return sign(String(req.headers['x-vercel-forwarded-for']||req.headers['x-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0].trim())}
async function limit(req,group,max,seconds,global=false){const ok=await db('rpc/feedback_take_limit',{method:'POST',body:JSON.stringify({p_key:group+':'+(global?'all':ipKey(req)),p_max:max,p_seconds:seconds})});if(ok!==true)fail(429,'요청이 너무 많습니다. 잠시 후 다시 시도하세요.')}
function requireOrigin(req){if(req.headers.origin!=='https://'+req.headers.host&&!(process.env.NODE_ENV!=='production'&&req.headers.origin==='http://'+req.headers.host))fail(403,'허용되지 않은 요청')}
function body(req){let b=req.body;if(typeof b==='string'){try{b=JSON.parse(b)}catch{fail(400,'잘못된 입력')}}if(!b||typeof b!=='object'||Array.isArray(b)||JSON.stringify(b).length>12000)fail(400,'잘못된 입력');return b}
function session(req){const token=(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith('land_admin='))?.slice(11);if(!token)return false;const [payload,mac]=token.split('.');if(!payload||!mac||!same(sign(payload),mac))return false;const exp=Number(payload.split(':')[0]);return Number.isFinite(exp)&&exp>Date.now()}
function cookie(res,token,max){res.setHeader('Set-Cookie','land_admin='+token+'; Path=/api/admin; HttpOnly; Secure; SameSite=Strict; Max-Age='+max)}
function init(res){res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff')}
function error(res,e){res.status(e.status||503).json({error:e.status?e.message:'일시적인 서버 오류'})}
module.exports={CATEGORIES,STATES,config,db,sign,same,limit,requireOrigin,body,session,cookie,init,error,fail,crypto};