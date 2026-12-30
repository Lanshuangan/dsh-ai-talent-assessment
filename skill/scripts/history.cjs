'use strict';
// 2026 local transcript reader. No network, child processes, tool payloads or transcript copies.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const {createHash} = require('node:crypto'), zlib = require('node:zlib');
const apps = {
  codex: ['Codex', 'CODEX_HOME', '.codex', 'sessions'],
  dsh: ['DeepSeek Harness', 'DSH_HOME', '.dsh', 'sessions'],
  workbuddy: ['WorkBuddy', 'WORKBUDDY_CONFIG_DIR', '.workbuddy', 'projects'],
  claude: ['Claude Code', 'CLAUDE_CONFIG_DIR', '.claude', 'projects']
};
const day = t => { const d = new Date(t); return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'); };
const hash = s => createHash('sha256').update(s).digest('hex');
const ms = t => (typeof t === 'number' || typeof t==='string' && /^\d{10,13}$/.test(t)) ? (+t < 1e11 ? +t * 1000 : +t) : (typeof t === 'string' ? Date.parse(t) : NaN);
const selfTest = /ai-talent-assessment|(?:AI|人工智能)\s*(?:工作|能力|工作能力)?\s*(?:年报|年度报告|年度回顾)|(?:生成|看看|测测)(?:我的)?\s*2026\s*(?:AI|人工智能)\s*(?:工作)?年报|(?:AI|人工智能).{0,6}(?:能力自[测评]|使用能力评估|使用能力自[测评]|应用能力评估|工作能力报告|人才测评)|(?:评估|测测|分析).{0,8}(?:我|本人).{0,12}AI.{0,8}(?:能力|等级|水平)/i;
const hidden = /^(?:# AGENTS\.md instructions|<(?:environment_context|permissions instructions|user_instructions|system-reminder|skill|skills_instructions|command-name|command-message|local-command|subagent|task-notification|agent_notification|turn_aborted|context_summary|developer_instruction|ide_opened_file)\b|This session is being continued from a previous conversation)/i;
function scrub(s) {
  // Best effort, not an anonymization guarantee. Ignore raw text with particularly sensitive context.
  if (!s || /(?:BEGIN [A-Z ]*PRIVATE KEY|恢复助记词|信用卡号|我的病历|诊断报告|个人病史|体检报告|恋爱咨询|密码管理器|身份证正反面)/i.test(s)) return '';
  return s.replace(/<system-reminder\b[^>]*>[\s\S]*?<\/system-reminder>/gi,' ')
    .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ')
    .replace(/(?:https?|file):\/\/[^\s。，；]+/gi,'[链接]')
    .replace(/(?:[\w.-]+@[\w.-]+\.[a-z]{2,})/gi,'[邮箱]')
    .replace(/(?:\b[A-Z]:[\\/]|\\\\|\/(?:Users|home|var|mnt|tmp|private|opt|root)\/)[^，。；\s"'<>]+/gi,'[路径]')
    .replace(/(?:api[-_ ]?key|token|授权码|secret|密码|密钥|cookie|authorization|access[_ -]?key|验证码|password|bearer)[\s"'=:：]*(?:bearer\s+)?[^\s，。；]+/gi,'[隐去]')
    .replace(/(?:sk-|ghp_|github_pat_|xox[baprs]-)[\w.-]+|[a-z0-9+/_=-]{24,}/gi,'[隐去]')
    .replace(/(?:\d[ -]?){7,}[\dxX]?/g,'[号码]')
    .replace(/(?:客户|联系人|姓名|员工姓名|公司名称)[：:]\s*[^，。；\s]+/g,'[隐去]')
    .replace(/\s+/g,' ').trim();
}
// A shortened preview is not a truncated generation. Only explicit platform signals
// establish a failed response. The model still checks whether the text fulfils the request.
const partSize=1600;
function delivery(r,m){
  const states=[m,r,r.data,r.providerData,m.providerData].filter(Boolean).flatMap(v=>[
    v.status,v.stop_reason,v.finish_reason,v.stopReason,v.finishReason,v.incomplete_details?.reason
  ]).filter(v=>typeof v==='string').map(v=>v.toLowerCase());
  if(m.error||r.error||r.isApiErrorMessage||m.isApiErrorMessage||
     states.some(v=>/^(error|failed|failure|api_error|content_filter|refusal)$/.test(v)))return 'error';
  if(m.truncated===true||r.truncated===true||
     states.some(v=>/^(length|max_tokens|max_output_tokens|max_completion_tokens|truncated|model_context_window_exceeded)$/.test(v)))return 'truncated';
  if(states.some(v=>/^(incomplete|aborted|interrupted|cancelled|canceled|in_progress|tool_use|tool_calls|pause_turn)$/.test(v)))return 'incomplete';
  return 'text';
}
function getText(c) {
  if (typeof c === 'string') return c.trim();
  if (!Array.isArray(c)) return '';
  return c.filter(b=>b && ['text','input_text','output_text'].includes(b.type) && typeof b.text==='string')
    .map(b=>b.text.trim()).filter(t=>!hidden.test(t)).join(' ').trim();
}
function parseMessage(app, r) {
  let m;
  if (app==='codex') {
    if (r.type==='event_msg' && r.payload?.type==='user_message') return ['user',r.payload.message,'event'];
    if (r.type==='event_msg' && r.payload?.type==='turn_aborted') return ['assistant','','event','incomplete'];
    if (r.type==='event_msg' && r.payload?.type==='error') return ['assistant','','event','error'];
    if (r.type==='event_msg' && r.payload?.type==='agent_message' && r.payload.phase==='final_answer')
      return ['assistant',r.payload.message,'event',delivery(r,r.payload)];
    if (r.type!=='response_item' || r.payload?.type!=='message' || r.payload.phase==='commentary') return;
    m=r.payload;
  } else if (app==='dsh') {
    if (r.type==='user/message') {
      m=r.data?.message || r.data;
      if (m?.source?.kind!=='user') return;
    } else if (r.type==='assistant/message') m=r.data?.message || r.data;
    else return;
  } else if (app==='workbuddy') {
    if (r.type!=='message'||r.role==='user' && (r.status==='incomplete'||r.providerData?.startsNewUserRequest===false)) return;
    m=r;
  } else {
    if (!['user','assistant'].includes(r.type)||r.isMeta||r.isSidechain||r.isCompactSummary||r.toolUseResult) return;
    m=r.message;
  }
  if (!m || !['user','assistant'].includes(m.role)) return;
  return [m.role, getText(m.content),'message',m.role==='assistant'?delivery(r,m):null];
}
function* chunks(file,stats){
  if(/\.zst(?:d)?$/i.test(file)){
    if(!zlib.zstdDecompressSync){stats.noZstd++;return;}
    // DSH stores many independent frames. Decode incrementally, including split UTF-8 lines.
    if(fs.statSync(file).size>256*1024*1024){stats.oversized++;return;}
    let buf=fs.readFileSync(file);
    while(buf.length){
      const res=zlib.zstdDecompressSync(buf,{info:true,maxOutputLength:256*1024*1024});
      const n=res.engine.bytesWritten;
      if(!(n>0 && n<=buf.length))throw Error('Zstandard frame error');
      yield res.buffer;buf=buf.subarray(n);
    }
    return;
  }
  const fd=fs.openSync(file,'r');
  try{
    const b=Buffer.alloc(512*1024);
    let len;
    while((len=fs.readSync(fd,b,0,b.length,null))>0)yield b.subarray(0,len);
  }finally{fs.closeSync(fd);}
}
function* jsonLines(file,stats){
  let pending=[],n=0;
  const max=16*1024*1024;
  for(const chunk of chunks(file,stats)){
    let at=0;
    while(at<chunk.length){
      const e=chunk.indexOf(10,at), stop=e<0?chunk.length:e;
      n+=stop-at;
      if(n<=max && stop>at) pending.push(e<0?Buffer.from(chunk.subarray(at,stop)):chunk.subarray(at,stop));
      if(e<0)break;
      if(n>max)stats.oversized++;
      else if(n)yield (pending.length===1?pending[0]:Buffer.concat(pending)).toString('utf8');
      pending=[];n=0;at=e+1;
    }
  }
  if(n>max)stats.oversized++;
  else if(n)yield Buffer.concat(pending).toString('utf8');
}
function listFiles(root,app,stats){
  const files=[], maxDepth=app==='codex'?5:app==='dsh'?4:2;
  function walk(dir,depth) {
    let items;
    try{items=fs.readdirSync(dir,{withFileTypes:true});}
    catch(e){if(!depth&&e.code==='ENOENT')stats.missing=true;else stats.unreadable++;return;}
    for(const entry of items){
      if(entry.isSymbolicLink()||entry.name.startsWith('.')||/^(?:subagents|tool-results|backups?|archive|agent-)/i.test(entry.name)) continue;
      const full=path.join(dir,entry.name);
      if(entry.isDirectory() && depth<maxDepth){walk(full,depth+1);continue;}
      if(!entry.isFile()||!/\.jsonl(?:\.zstd?)?$/i.test(entry.name)||/orphaned|superseded|backup/i.test(entry.name))continue;
      if(app==='dsh'&&!/^session(?:\.v\d+)?\.jsonl/i.test(entry.name))continue;
      if(app==='codex'&&!/^rollout-/.test(entry.name))continue;
      try{
        files.push({full,key:hash(path.relative(root,full))});
      }catch{stats.unreadable++;}
    }
  }
  walk(root,0);
  return files.sort((a,b)=>a.full.localeCompare(b.full));
}
function readSession(file, app, start, stop, stats, project, part) {
  let cwd='', session='', rows=[], unknownDate=false, suppress=false;
  try {
    for(const line of jsonLines(file,stats)){
      if(!line.trim())continue;
      let r;try{r=JSON.parse(line.replace(/^\uFEFF/,''));}catch{stats.badLines++;continue;}
      if(!r||typeof r!=='object')continue;
      if(r.type==='session_meta' && app==='codex'){
        const p=r.payload||{};
        if(p.parent_thread_id||p.source?.subagent||p.thread_source==='subagent')return;
        session=p.session_id||p.id; cwd=p.cwd;
      }
      if(app==='dsh' && r.type==='session'){
        if(r.delegationDepth>0||r.parentSessionId)return;
        session=r.id; cwd=r.cwd;
      }
      if(app==='claude' && r.isSidechain)continue;
      session ||= r.sessionId;cwd ||= r.cwd;
      if(project && cwd && path.relative(process.cwd(),path.resolve(cwd))!=='')return;
      const m=parseMessage(app,r); if(!m || typeof m[1]!=='string') continue;
      const t=ms(r.timestamp??r.time);
      if(!Number.isFinite(t)){unknownDate=true;continue;}
      if(t<start||t>=stop)continue;
      const user=m[0]==='user', raw=m[1].trim();
      if(user && selfTest.test(raw.slice(0,500))) {suppress=true;continue;}
      if(user && (!raw||hidden.test(raw)||/^\/(?:help|compact|clear|resume|init)\b/.test(raw)))continue;
      if(user && /(?:我的体检|我的家人|我[的想要]*看病|心理咨询|亲密关系|家庭住址|银行卡号|个人隐私|私密聊天|medical history|my diagnosis)/i.test(raw))return;
      if(user && suppress && /^(?:继续|好的|重做|再来|修改|换个|就这样|谢谢|好的?了?|[0-9])[\s。！]*$/i.test(raw))continue;
      const text=hidden.test(raw)?'':scrub(raw);
      if(user)suppress=!text;
      if(suppress)continue;
      const status=m[3]==='text'&&!text?(raw?'hidden':'empty'):m[3];
      const preview=user?text.slice(0,520):text.length<=156?text:text.slice(0,94)+' … '+text.slice(-59);
      rows.push({user,text:preview,t,source:m[2],status,length:text.length,
        chunk:part?text.slice((part-1)*partSize,part*partSize):undefined});
    }
  } catch{stats.unreadable++;}
  if(unknownDate)stats.undated++;
  if(project && !cwd)return;
  // A Codex user message may appear as an event AND as a response item.
  // Don't discard distinct messages when only some turns have event twins.
  const turns=[];
  for(const r of rows){
    if(r.user){
      const last=turns.at(-1);
      if(last && last.u===r.text && !last.a && Math.abs(last.t-r.t)<5000)continue;
      turns.push({t:r.t,u:r.text,uPart:r.chunk,answer:'none',uLength:r.length,aLength:0});
    }else if(turns.length){
      const turn=turns.at(-1);
      // Some Codex transcripts contain two representations of the very same answer.
      if(r.source==='event' && r.status==='text' && turn.a===r.text && turn.answer!=='text')continue;
      Object.assign(turn,{a:r.text,aPart:r.chunk,answer:r.status,aLength:r.length});
    }
  }
  if(turns.length)return {session:session||file,turns};
}
function scan({app,project=false,cutoff=Date.now(),only=null,part=0}){
  if(!Object.hasOwn(apps,app))throw Error('请指定 codex、dsh、workbuddy 或 claude');
  const [label,env,folder,sub]=apps[app], root=path.join(process.env[env]||path.join(os.homedir(),folder),sub);
  // Fixed local calendar year. Use timestamps, never the file's modification date.
  const start=new Date(2026,0,1).getTime(),stop=Math.min(cutoff+1,new Date(2027,0,1).getTime());
  const stats={missing:false,unreadable:0,oversized:0,noZstd:0,badLines:0,undated:0};
  const files=listFiles(root,app,stats), sessions=new Map(), seen=new Set();
  for(const file of files){
    if(only && !only.has(file.key))continue;
    const s=readSession(file.full,app,start,stop,stats,project,part);
    if(!s)continue;
    const sid=hash(app+'|'+s.session).slice(0,16);
    for(const row of s.turns){
      const key=hash(JSON.stringify([row.t,row.u]));
      if(seen.has(key))continue;
      seen.add(key);
      if(!sessions.has(sid))sessions.set(sid,[]);
      sessions.get(sid).push({sid,file:file.key,key,...row});
    }
  }
  const groups=Array.from(sessions.values(),v=>v.sort((a,b)=>a.t-b.t));
  groups.sort((a,b)=>a[0].t-b[0].t||a[0].sid.localeCompare(b[0].sid));
  return {app,label,project,cutoff,from:day(start),to:day(stop-1),files:files.length,
    sessions:groups.length,stats,rows:groups.flat()};
}
module.exports={scan,apps,day,hash,partSize};
if(require.main===module)require('./review.cjs').cli(process.argv.slice(2));
