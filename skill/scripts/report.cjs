'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawnSync}=require('node:child_process');
const {createHash,randomBytes}=require('node:crypto');
const {day}=require('./history.cjs');
const review=require('./review.cjs');
const {layout}=require('./layout.cjs');
const digest=b=>createHash('sha256').update(b).digest('hex');
const pngSignature=Buffer.from('89504e470d0a1a0a','hex');
const end=Buffer.from('0000000049454e44ae426082','hex');
const marker=Buffer.from('SelfReview-v2\0');
function check(ok,msg){ if(!ok)throw Error(msg); }
function crc32(buf){
  let n=-1;
  for(const byte of buf){n^=byte;for(let bit=0;bit<8;bit++)n=(n>>>1)^((n&1)?0xedb88320:0);}
  return (n^-1)>>>0;
}
function stamp(png,id) {
  check(png.subarray(0,8).equals(pngSignature)&&png.subarray(-12).equals(end),'无有效 PNG 输出');
  const data=Buffer.concat([marker,Buffer.from(id+' '+digest(Buffer.concat([Buffer.from(id),png])))]);
  const chunk=Buffer.alloc(data.length+12);
  chunk.writeUInt32BE(data.length);chunk.write('tEXt',4);data.copy(chunk,8);
  chunk.writeUInt32BE(crc32(chunk.subarray(4,-4)),chunk.length-4);
  return Buffer.concat([png.subarray(0,-12),chunk,end]);
}
function verify(b,expected) {
  const pos=b.lastIndexOf(marker);
  check(pos>12 && b.toString('ascii',pos-4,pos)==='tEXt','未找到校验标记，可能经过截图或转存');
  const length=b.readUInt32BE(pos-8);
  check(length<200 && pos+length+16===b.length,'校验标记不完整或文件有变化');
  const id=b.toString('ascii',pos+marker.length,pos+length).split(' ')[0];
  check(/^AI-\d{8}-[A-F0-9]{8}$/.test(id),'报告编号异常');
  const raw=Buffer.concat([b.subarray(0,pos-8),b.subarray(-12)]);
  check(stamp(raw,id).equals(b),'文件和内嵌校验值不一致');
  if(expected)check(digest(b)===expected.toLowerCase(),'与外部留存的摘要不一致');
  return {id,sha256:digest(b),match:expected?'与外部摘要相符':'内嵌校验一致，未验证签发人或数据真伪'};
}
function render(page) {
  const bytes=Buffer.from(JSON.stringify(page));
  const options={input:bytes,windowsHide:true,maxBuffer:18*1024*1024,timeout:60000};
  const runners=[], home=os.homedir(), portable=path.join(__dirname,'portable.py');
  const python=bin=>runners.push([bin,['-B',portable]]);
  if(process.env.AI_REPORT_PYTHON)python(process.env.AI_REPORT_PYTHON);
  if(process.platform==='win32'){
    const ps=path.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
    const flags=['-NoLogo','-NoProfile','-NonInteractive','-File',path.join(__dirname,'windows.ps1')];
    runners.push(['pwsh.exe',flags],[ps,flags]);
    const dep=path.resolve(path.dirname(process.execPath),'../../python/python.exe');
    if(/[/\\]dependencies[/\\]node[/\\]bin$/i.test(path.dirname(process.execPath))&&fs.existsSync(dep))python(dep);
    for (const rel of ['.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/python/python.exe','.workbuddy/binaries/python/envs/default/Scripts/python.exe']){
      const file=path.join(home,rel);
      if(fs.existsSync(file))python(file);
    }
  }
  python('python3');python('python');
  let err='';
  for(const [bin,args] of runners){
    const res=spawnSync(bin,args,options);
    if(res.status===0 && res.stdout?.subarray(0,8).equals(pngSignature))return res.stdout;
    err+=res.stderr?.toString()||'';
  }
  throw Error(err.includes('CJK_FONT_MISSING')?'需要微软雅黑、苹方或 Noto Sans CJK 中文字体':
    '渲染失败。Windows 请检查系统绘图环境，或用 AI_REPORT_PYTHON 指向已安装 Pillow 的 Python 3 解释器。');
}
function clean(s,max,key){
  check(typeof s==='string' && s.trim() && Array.from(s.trim()).length<=max,key+' 需填写 1 至 '+max+' 个字符');
  check(!/[\p{Cc}\p{Cf}]|https?:\/\/|[\w.-]+@[\w.-]+\.|(?:\d[ -]?){8,}|(?:[A-Z]:[\\/]|\/Users\/|\/home\/)|(?:sk-|ghp_)[\w-]{8,}/iu.test(s),key+' 请去除敏感信息或控制字符');
  return s.trim();
}
// The model selects a demonstrated strength. Source text and free-form copy never reach the renderer.
const profiles={
  L1:{
    提效:['善用辅助','你能把具体需求表达清楚，借助 AI 获得完整、可用的结果。这是用好 AI 的重要一步。','愿你在每一次提问中，更清楚地表达期待，发现新的可能。'],
    核验:['独立判断','你能借助 AI 提高效率，也会核对它给出的结果。你知道哪些内容值得采纳，哪些还要自己把关。','愿你继续带着好奇尝试，带着判断选择。'],
    调整:['主动校正','你能看出 AI 的输出与预期之间的差距，主动调整，让结果更符合自己的要求。','愿你更自如地表达期待，也更敏锐地发现偏差。']
  },
  L2:{
    拆解:['善于拆解','你能把复杂目标拆成彼此关联的步骤，逐步核验 AI 的输出，让前一步的成果支持下一步。','愿你看得清细节，也始终把握得住全局。'],
    衔接:['协作有序','你能看清不同环节之间的依赖，核对并串联 AI 的多次输出，减少重复整理的负担。','愿你把灵活的协作，逐渐变成自己的方法。'],
    整合:['善于整合','你能从整体目标出发，判断多项 AI 成果能否相互支持，发现不一致时主动校正。','愿你在更多可能之间，依然看得清最重要的联系。']
  },
  L3:{
    重构:['流程重构','你能重新设计完整流程，明确 AI 的职责和人的判断边界，让有效的协作方式可以重复使用。','愿你把个人的好方法，变成更多人也能掌握的能力。'],
    分工:['人机分工','你能判断哪些环节适合交给 AI，哪些决定需要由人把关，并把这种分工融入可重复执行的流程。','愿你在效率与判断之间，找到更从容的平衡。'],
    复现:['方法复用','你能提炼出人和 AI 配合的关键条件，让一次成功的尝试有清晰的步骤可循，也经得起再次验证。','愿你的方法愈发成熟，也给新的尝试留出空间。']
  },
  L4:{
    系统:['系统思维','你能从全局把握 AI 的作用，参与构建贯穿各阶段的系统，让团队能够独立复用你的方法。','愿你的系统思维，给更多人的创造力留下空间。'],
    复用:['团队复用','你能把个人的 AI 使用经验转化为团队可复用的系统。即使没有你在场，其他人也能独立使用。','愿你的经验成为更多人的起点，也从他们身上获得新启发。'],
    反馈:['持续改进','你能把 AI 的应用、结果与反馈联系起来，和团队一起完善可独立运行的系统，让经验持续积累。','愿你保持对反馈的敏锐，让每一次改进都惠及更多人。']
  }
};
const breakthrough={
  L2:'愿你从单项提效迈向多步协作，向 L2 进阶。',
  L3:'愿你把协作经验提炼成可复用的流程，向 L3 进阶。',
  L4:'愿你将成熟的方法发展为团队共享的系统，向 L4 进阶。'
};
function prepare(o) {
  check(o && typeof o==='object','需要 JSON 对象');
  const inputs=new Set(['run','item','focus','alias','demo']);
  for(const key of Object.keys(o))check(inputs.has(key),'仅填写运行编号、事项编号、能力侧重及可选代号或示例标记，请勿传入工作内容');
  const state=review.load(o.run), stats=review.overview(state);
  check(!review.range(state).length,'还有未归类的轮次，请处理完所有批次');
  const level=stats.highest||'pending';
  let copy=['静待探索','现有记录还不足以判断你的 AI 使用能力。','愿你保持好奇，在探索中找到适合自己的节奏。'];
  if(stats.highest){
    const evidence=state.items.find(i=>i.id===String(o.item));
    check(evidence && evidence.level===level,'请引用一件最高等级 '+level+' 的真实事项');
    const choices=profiles[level];
    check(typeof o.focus==='string' && Object.hasOwn(choices,o.focus),'请选择 '+level+' 的能力侧重之一，'+Object.keys(choices).join('、'));
    const [source]=review.getRows(state,[evidence.turns[0]]);
    if(level==='L1' && evidence.turns.length===1 && !evidence.recap){
      check(source.answer==='text','单次请求缺少可用答复，请重新核对交付');
      check(o.focus==='提效','单次完整交付请选提效，不能推断本人已核验或调整');
    }
    copy=choices[o.focus];
  }else check(o.item==null && o.focus==null,'暂无评级时只传运行编号及可选代号或示例标记');
  const [title,evaluation,greeting]=copy;
  const now=new Date(), id='AI-'+day(now).replaceAll('-','')+'-'+randomBytes(4).toString('hex').toUpperCase();
  return {...stats,id,created:day(now),source:state.label,from:state.from,to:state.to,project:state.project,
    level,demo:o.demo===true,alias:o.alias?clean(o.alias,10,'alias'):'',
    title,evaluation,wish:stats.challenge?breakthrough[stats.challenge]:greeting};
}
function main(){
  const args=process.argv.slice(2);
  if(args[0]==='--verify'){
    check(args[1] && fs.statSync(args[1]).size<24*1024*1024,'请指定原始 PNG');
    console.log(JSON.stringify(verify(fs.readFileSync(args[1]),args[2])));return;
  }
  check(!args.length,'通过标准输入传入 JSON，或使用 --verify PNG文件');
  let o;
  try{o=JSON.parse(fs.readFileSync(0,'utf8').replace(/^\uFEFF/,''));}catch{throw Error('输入需为 UTF-8 的 JSON 对象');}
  const r=prepare(o), data=stamp(render(layout(r)),r.id);
  const target=path.resolve((r.demo?'示例-':'')+'我的AI使用能力评估报告-2026-'+r.id+'.png');
  const proof=verify(data);
  fs.writeFileSync(target,data,{flag:'wx',mode:0o600});
  try{review.finish(o.run);}catch{console.error('报告已生成，请用 --discard 清理本次索引');}
  console.log(JSON.stringify({png:target,id:proof.id,sha256:proof.sha256}));
}
if(require.main===module){
  try{main();}catch(e){console.error(e.message);process.exitCode=1;}
}
module.exports={prepare,verify,render,stamp};
