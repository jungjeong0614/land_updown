'use strict';
const fs=require('node:fs'),path=require('node:path');
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function renderReleaseHistory(root,out){
 const h=JSON.parse(fs.readFileSync(path.join(root,'release-history.json'),'utf8'));
 if(h.schema!==1||!Array.isArray(h.entries)||!h.entries.length||!/^\d{4}-\d{2}-\d{2}$/.test(h.historyFrom))throw Error('Invalid version history');
 const seen=new Set(),ordered=[...h.entries].sort((a,b)=>b.date.localeCompare(a.date)||Number(b.version.split('.').at(-1))-Number(a.version.split('.').at(-1)));
 for(const e of ordered){if(!/^v\d{4}\.\d{2}\.\d{2}\.\d{2,}$/.test(e.version)||!e.version.startsWith('v'+e.date.replaceAll('-','.')+'.')||!/^\d{4}-\d{2}-\d{2}$/.test(e.date)||!/^([0-9a-f]{40})$/.test(e.commit)||typeof e.summary!=='string'||!e.summary.trim()||seen.has(e.version)||e.startedAt!==null&&!Number.isFinite(Date.parse(e.startedAt)))throw Error('Invalid or duplicate release record');seen.add(e.version);}
 const current=ordered[0],isProduction=process.env.VERCEL_ENV==='production',activeSha=process.env.VERCEL_GIT_COMMIT_SHA;
 const activeCommit=isProduction&&/^[0-9a-f]{40}$/.test(activeSha||'')?activeSha:null;
 const stamp=e=>e.startedAt?new Date(Date.parse(e.startedAt)+9*3600000).toISOString().slice(0,16).replace('T',' '):e.date;
 const currentMarkup='<div class="a-card"><div class="version-current"><small>'+ (isProduction?'운영 배포 버전':'최근 기록 버전')+'</small><strong id="current-release-version">'+escape(current.version)+'</strong></div><p>'+escape(current.summary)+'</p><small>한국시간 '+escape(stamp(current))+(activeCommit?' · 운영 커밋 '+escape(activeCommit.slice(0,7)):'')+'</small></div>';
 const history=ordered.map(e=>'<div class="version-entry"><header><strong>'+escape(e.version)+'</strong><time>'+escape(stamp(e))+'</time></header><p>'+escape(e.summary)+'</p><a href="https://github.com/jungjeong0614/land_updown/commit/'+e.commit+'" target="_blank" rel="noopener noreferrer">기준 커밋 '+escape(e.commit.slice(0,7))+'</a></div>').join('');
 const file=path.join(out,'admin.html'),html=fs.readFileSync(file,'utf8');if(html.split('<!-- RELEASE_HISTORY -->').length!==2)throw Error('Missing version history placeholder');
 fs.writeFileSync(file,html.replace('<!-- RELEASE_HISTORY -->',currentMarkup+'<div class="version-history">'+history+'</div><p class="a-note">'+escape(h.historyFrom)+' 이후 확인된 운영 기록 · 실패 배포 제외 · 시각은 배포 시작 기준 · 기존 기록은 소급 부여</p>'));
}
module.exports={renderReleaseHistory};
