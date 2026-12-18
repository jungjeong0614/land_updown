'use strict';
// Public operational metadata only. Never include API URLs, response bodies, or secrets.
const fs=require('node:fs');
const allowed=new Set(['connection','rate_limit','auth','api_response','validation','deadline','day_changed','expired_checkpoint','pipeline','publish','verification']);
const [state,progressPath,output]=process.argv.slice(2);
if(!['running','failed','verification_pending','verified'].includes(state)||!output)throw Error('Invalid health state');
let p={};try{p=JSON.parse(fs.readFileSync(progressPath,'utf8'));}catch{}
const number=n=>Number.isInteger(n)&&n>=0?n:null;
const reason=state==='failed'?(allowed.has(process.env.MOLIT_HEALTH_REASON)?process.env.MOLIT_HEALTH_REASON:allowed.has(p.reason)?p.reason:'pipeline'):state==='verification_pending'?'verification':null;
const health={schema:1,state,updated_at:new Date().toISOString(),completed:number(p.completed),total:number(p.total),failed:number(p.failed),reason};
fs.writeFileSync(output,JSON.stringify(health));
