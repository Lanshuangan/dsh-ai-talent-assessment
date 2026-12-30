'use strict';
// During a run keep only hashes, timestamps and task assignments in a private temp file.
// No names, prompts, AI output, project paths or report prose are persisted.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {randomBytes}=require('node:crypto');
const {scan,day,hash,partSize}=require('./history.cjs');
// The last section includes a manual-work reference. Only AI use enters the chart and score.
const basis=[
  ['L0','传统工作者','依靠个人经验完成工作','本人对代表性工作有明确复盘，主要环节由自己凭经验完成，AI 未实质参与。零记录不能作为依据。'],
  ['L1','AI辅助型','使用AI提高单项效率','本人提出工作请求，AI 交付完整、可用的答复或成果。无需本人追问或确认，单次请求最高为 L1。'],
  ['L2','AI协作型','拆解任务，使用AI完成多项工作，提升协同效率','本人拆解有关联的子任务，核验并衔接多个 AI 产物，减少重复整理或交接工作。'],
  ['L3','AI原生型','重构完整流程，让AI嵌入业务流程','本人改变原有流程，明确业务触发、AI 的固定职责、人工核验与最终交付，已跑通且能再次执行。'],
  ['L4','AI系统构建型','建立覆盖业务全生命周期的AI系统，供团队复用','本人主导或实质参与系统构建，将业务从产生到结束及反馈的关键阶段串联，有团队独立运行或交接验收的证据。']
];
const names=Object.fromEntries(basis.slice(1).map(([id,name])=>[id,name]));
const levels=Object.keys(names);
const valid=new Set([...levels,'pending']);
const batch=48;
const assert=(ok,msg)=>{if(!ok)throw Error(msg);};
const location=id=>{
  assert(/^[a-f0-9]{24}$/.test(id),'无效的运行编号');
  return path.join(os.tmpdir(),'ai-work-2026-'+id+'.json');
};
function save(state,fresh){
  const filename=location(state.run);
  if(!fresh)assert(fs.lstatSync(filename).isFile(),'临时索引异常');
  fs.writeFileSync(filename,JSON.stringify(state),{flag:fresh?'wx':'w',mode:0o600});
}
function load(run){
  const filename=location(run);
  assert(fs.lstatSync(filename).isFile(),'索引不可用');
  const state=JSON.parse(fs.readFileSync(filename,'utf8'));
  assert(state.run===run&&[3,4,5].includes(state.version)&&state.scope===hash(process.cwd()),'请回到开始自测时的工作目录');
  if(state.version<5){
    // Older runs used 2–5 for AI and 1 for manual work. Preserve item IDs and evidence.
    const manual=state.items.filter(item=>item.level==='L1');
    state.skipped+=new Set(manual.flatMap(item=>item.turns)).size;
    state.items=state.items.filter(item=>item.level!=='L1');
    for(const item of state.items){
      if(item.level==='pending')continue;
      assert(/^L[2-5]$/.test(item.level),'旧索引等级异常，请重新运行');
      item.level='L'+(Number(item.level[1])-1);
    }
    state.version=5;
  }
  if(Date.now()-state.cutoff>86400000){finish(run);throw Error('本次索引已过期，请重新运行');}
  return state;
}
function finish(run){ fs.unlinkSync(location(run)); }
function create(options){
  const {rows,...meta}=scan(options);
  const state={...meta,version:5,scope:hash(process.cwd()),run:randomBytes(12).toString('hex'),
    rows:rows.map(({key,sid,t,file,answer})=>({key,sid,t,file,answer})),page:1,items:[],skipped:0};
  save(state,true);
  return show(state,rows);
}
function getRows(s,indexes,part=0){
  const need=new Set(indexes.map(i=>s.rows[i-1].file));
  const check=scan({...s,only:need,part}), map=new Map(check.rows.map(r=>[r.key,r]));
  return indexes.map(i=>{
    const ref=s.rows[i-1],r=map.get(ref.key);
    assert(r && r.sid===ref.sid,'会话记录或读取范围已变化，请重新建立索引');
    return r;
  });
}
function range(s){
  const a=(s.page-1)*batch, b=Math.min(a+batch,s.rows.length);
  return Array.from({length:Math.max(0,b-a)},(_,j)=>a+j+1);
}
const emptyCounts=()=>Object.fromEntries(levels.map(k=>[k,0]));
// Only the highest demonstrated level contributes to the suffix. Never carry to another level.
function rating(counts){
  const highest=levels.filter(k=>counts[k]>0).at(-1)||null;
  const levelCount=highest?counts[highest]:0;
  const score=highest?highest+'.'+(levelCount>=11?'99':String(levelCount-1)):null;
  const next=highest?levels[levels.indexOf(highest)+1]||null:null;
  const challenge=levelCount>=11 && next && !counts[next] ? next : null;
  return {highest,score,levelCount,challenge};
}
function overview(s){
  const counts=emptyCounts(), months=Array(12).fill(0);
  const perMonth=Array.from({length:12},emptyCounts);
  const active=new Set(), sessions=new Set();
  let pending=0;
  for(const item of s.items){
    if(item.level==='pending')pending++;else counts[item.level]++;
    let t=Infinity;
    for(const n of item.turns){
      const r=s.rows[n-1];t=Math.min(t,r.t);
      active.add(day(r.t));sessions.add(r.sid);
    }
    const m=new Date(t).getMonth();
    months[m]++;
    if(item.level!=='pending')perMonth[m][item.level]++;
  }
  const total=s.items.length,classified=Object.values(counts).reduce((a,b)=>a+b,0);
  assert(classified+pending===total&&months.reduce((a,b)=>a+b,0)===total,'事项计数不一致');
  const max=Math.max(...months), peaks=max?months.flatMap((v,i)=>v===max?[i+1]:[]):[];
  const running=emptyCounts();
  const through=s.to?Number(s.to.slice(5,7)):12;
  const progress=perMonth.map((month,index)=>{
    if(index>=through)return null;
    for(const k of levels)running[k]+=month[k];
    return rating(running).score;
  });
  const result=rating(counts);
  assert(result.score===progress[through-1],'累计评级不一致');
  return {total,classified,pending,counts,months,peaks,progress,activeDays:active.size,workSessions:sessions.size,
    ...result,partial:Object.values(s.stats).some(Boolean)};
}
function show(s,firstRows){
  const indexes=range(s);
  const status={run:s.run,app:s.app,from:s.from,to:s.to,project:s.project,stats:s.stats,
    indexedTurns:s.rows.length,reviewedTurns:Math.min((s.page-1)*batch,s.rows.length),
    done:!indexes.length,pages:Math.ceil(s.rows.length/batch),page:indexes.length?s.page:null,
    tally:overview(s)};
  if(!indexes.length)return status;
  const rows=firstRows?indexes.map(i=>firstRows[i-1]):getRows(s,indexes);
  const sids=new Set(rows.map(r=>r.sid));
  const prior=s.items.filter(i=>i.turns.some(t=>sids.has(s.rows[t-1].sid))).slice(-15);
  status.prior=prior.map(i=>[i.id,i.level,i.turns.at(-1)]);
  status.turns=rows.map((r,i)=>[indexes[i],r.sid.slice(0,7),day(r.t).slice(5),r.u.slice(0,156),r.a||'',evidenceInfo(r)]);
  return status;
}
function expand(text,allowed){
  assert(['string','number'].includes(typeof text)&&/^\d+(?:-\d+)?(?:,\d+(?:-\d+)?)*$/.test(String(text)),'轮次应为 1 或 1-3,5');
  const result=[];
  for(const token of String(text).split(',')){
    const [a,b=a]=token.split('-').map(Number);
    assert(allowed.has(a)&&allowed.has(b)&&a<=b&&b-a<batch,'轮次不在当前范围');
    for(let i=a;i<=b;i++)result.push(i);
  }
  return result;
}
function evidenceInfo(r,part=0){
  const info={answer:r.answer};
  if(part || r.uLength>156 || r.aLength>156){
    info.parts=Math.max(1,Math.ceil(Math.max(r.uLength,r.aLength)/partSize));
    if(part)info.part=part;
  }
  return info;
}
// A single request does not establish multi-step collaboration. A retrospective can
// document earlier actions, but the model must explicitly distinguish it from a request.
function checkSingle(s,turns,level,recap){
  if(turns.length!==1||level==='pending')return;
  const [id]=turns;
  const answer=s.rows[id-1].answer??getRows(s,[id])[0].answer;
  if(recap && answer==='none')return;
  assert(answer==='text','轮次 '+id+' 缺少有效交付或已中断，标 pending，后续补齐再合并');
  assert(recap || level==='L1','单次工作请求完整交付最高 L1，未交付用 pending。仅复盘已有实践可标 recap');
}
function record(s,payload){
  const indexes=range(s), remain=new Set(indexes);
  assert(indexes.length&&payload.page===s.page&&Array.isArray(payload.items),'请提交当前批次的 page 与 items');
  for(const row of payload.items){
    assert(Array.isArray(row)&&row.length>=2&&row.length<=4,'每项填写轮次、等级，可选已有事项编号和复盘标记');
    const [ref,kind,join,mode]=row, turns=expand(ref,remain);
    assert(mode==null||mode==='recap'&&turns.length===1&&join==null&&kind!=='skip','仅单轮本人复盘可指定 recap');
    const recap=mode==='recap';
    for(const t of turns)assert(remain.delete(t),'同一轮次重复归类');
    const id=String(Math.min(...turns));
    if(kind==='skip'){
      assert(join==null,'跳过的记录不能合并');s.skipped+=turns.length;
    }else if(Array.isArray(kind)){
      assert(turns.length===1&&kind.length>=2&&kind.length<=26&&join==null,'同一轮的独立交付请用等级数组');
      kind.forEach((v,j)=>{
        assert(valid.has(v),'无效等级');
        checkSingle(s,turns,v,recap);
        s.items.push({id:id+String.fromCharCode(97+j),level:v,turns:[...turns],recap});
      });
    }else{
      assert(valid.has(kind),'等级用 L1 至 L4、pending 或 skip');
      if(join!=null){
        const old=s.items.find(i=>i.id===String(join));
        assert(old,'合并的事项编号不存在');
        old.turns.push(...turns);old.level=kind;
      }else{
        checkSingle(s,turns,kind,recap);
        s.items.push({id,level:kind,turns,recap});
      }
    }
  }
  assert(!remain.size,'本页仍有未处理轮次 '+[...remain].join(','));
  s.page++;save(s,false);return show(s);
}
function detail(s,ref,part=1){
  assert(Number.isSafeInteger(part)&&part>=1&&part<=Math.ceil(16*1024*1024/partSize),'详情段号从 1 开始');
  const all=new Set(s.rows.map((_,j)=>j+1));
  const ids=expand(ref,all);assert(ids.length<=16,'每次最多细看 16 轮');
  const data=getRows(s,ids,part);
  return data.map((r,j)=>{
    const info=evidenceInfo(r,part);
    assert(part<=info.parts,'轮次 '+ids[j]+' 详情共 '+info.parts+' 段');
    return [ids[j],r.sid.slice(0,7),day(r.t),r.uPart||'',r.aPart||'',info];
  });
}
function merge(s,rows){
  assert(Array.isArray(rows)&&!range(s).length,'全部归类后才能合并');
  for(const pair of rows){
    assert(Array.isArray(pair)&&pair.length===3&&valid.has(pair[2]),'需传入两个编号和确认后的等级');
    const [a,b]=pair.slice(0,2).map(key=>s.items.find(i=>i.id===String(key)));
    assert(a&&b&&a!==b,'两项必须存在且不同');
    const turns=[...new Set([...a.turns,...b.turns])].sort((a,b)=>a-b);
    checkSingle(s,turns,pair[2],a.recap&&b.recap);
    a.turns=turns;a.level=pair[2];
    s.items.splice(s.items.indexOf(b),1);
  }
  save(s,false);return show(s);
}
function cli(args){
  try{
    const [cmd,run,ref]=args;
    const input=()=>JSON.parse(fs.readFileSync(0,'utf8').replace(/^\uFEFF/,''));
    let result;
    if(cmd?.startsWith('--')){
      const s=load(run);
      if(cmd==='--record')result=record(s,input());
      else if(cmd==='--next')result=show(s);
      else if(cmd==='--detail')result=detail(s,ref,Number(args[3]??1));
      else if(cmd==='--merge')result=merge(s,input());
      else if(cmd==='--list'){
        const page=Number(ref||1);assert(Number.isInteger(page)&&page>0,'页码从 1 开始');
        result={pages:Math.ceil(s.items.length/100),items:s.items.slice((page-1)*100,page*100).map(i=>[i.id,i.level,i.turns])};
      }else if(cmd==='--discard'){finish(run);result={discarded:true};}
      else throw Error('未知选项，请查阅运行说明');
    }else{
      assert(args.slice(1).every(a=>['--project','--stats'].includes(a)),'仅支持 2026 年，可选 --project 或 --stats');
      const opts={app:cmd,project:args.includes('--project')};
      if(args.includes('--stats')){const {rows,...meta}=scan(opts);result={...meta,turns:rows.length};}
      else result=create(opts);
    }
    process.stdout.write(JSON.stringify(result)+'\n');
  }catch(e){console.error(e instanceof SyntaxError?'输入需为 JSON 对象':e.message);process.exitCode=1;}
}
module.exports={basis,levels,names,rating,cli,load,finish,overview,range,getRows,record,create,show,merge,detail};
