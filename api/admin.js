const s=require('../lib/feedback-store.cjs');
module.exports=async(req,res)=>{s.init(res);try{
if(req.method==='POST'){s.requireOrigin(req);const b=s.body(req);if(b.action==='login'){await s.limit(req,'login-ip',5,3600);await s.limit(req,'login-global',15,3600,true);if(typeof b.password!=='string'||b.password.length>256||!s.same(s.sign(b.password),s.sign(s.config().password)))s.fail(401,'비밀번호가 올바르지 않습니다.');const p=(Date.now()+2*3600000)+':'+s.crypto.randomBytes(24).toString('hex');s.cookie(res,p+'.'+s.sign(p),7200);return res.json({ok:true})}
if(b.action==='logout'){s.cookie(res,'',0);return res.json({ok:true})}
if(!s.session(req))s.fail(401,'로그인이 필요합니다.');
if(b.action==='update'){if(!/^[0-9a-f-]{36}$/i.test(b.id)||!s.STATES.includes(b.status)||typeof b.note!=='string'||b.note.length>1000)s.fail(400,'입력값을 확인해주세요.');const rows=await s.db('feedback?id=eq.'+encodeURIComponent(b.id),{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({status:b.status,note:b.note})});if(!rows?.length)s.fail(404,'의견을 찾을 수 없습니다.');return res.json({ok:true})}s.fail(400,'잘못된 요청')}
if(req.method==='GET'){if(!s.session(req))s.fail(401,'로그인이 필요합니다.');const page=Math.min(100000,Math.max(0,parseInt(req.query.page||'0',10)||0));const rows=await s.db('feedback?select=*&order=created_at.desc,id.desc&limit=101&offset='+page*100);return res.json({rows:rows.slice(0,100),more:rows.length>100})}
return res.status(405).end()
}catch(e){s.error(res,e)}};