'use strict';
const {sky}=require('./art.cjs');
const {basis,levels,names}=require('./review.cjs');
const REPO_URL='https://github.com/Lanshuangan/dsh-ai-talent-assessment';
const INSTALL_TEXT='安装ai-talent-assessment，输入AI能力自测生成你的评估报告';
const REPO_LABEL='报告插件开源地址：';
const requirements=Object.fromEntries(basis.slice(1).map(([id,,text])=>[id,text.replace('AI',' AI ')]));
const fmt=n=>n.toLocaleString('en-US');
const width=t=>Array.from(t).reduce((a,c)=>a+(/\s/.test(c)?.36:/[a-z0-9]/.test(c)?.66:/[A-Z]/.test(c)?.84:1.04),0);
function wrap(t,max){
  const words=Array.from(t),out=[];
  while(words.length){
    let n=0,v=0,br=0;
    while(n<words.length && v+width(words[n])<=max){
      v+=width(words[n]);n++;
      if('，。！、：？'.includes(words[n-1])&&v>=max*.59)br=n;
    }
    if(n===words.length){out.push(words.join(''));break;}
    if(br && width(words.slice(br).join(''))<=max) n=br;
    else if(words.length-n<5)n-=5;
    if('，。！、：？）”'.includes(words[n]))n++;
    if(n>2&&/[a-zA-Z0-9]/.test(words[n-1])&&/[a-zA-Z0-9]/.test(words[n]))n--;
    out.push(words.splice(0,Math.max(1,n)).join(''));
  }
  return out;
}
function layout(r){
  const w=1200,h=2392,ops=[],cream='#FFF9EE',ink='#211B48',purple='#5641C6',
    gold='#FFDE86',muted='#6E6782',lilac='#C5BAFF',salmon='#F26845';
  const tx=(s,x,y,sz,c=ink,b=false,align=0,en=false)=>ops.push(['text',c,x,y,sz,+b,align,String(s),+en]);
  const fit=(s,x,y,size,px,c=ink,b=false,a=0,en=false)=>tx(s,x,y,Math.min(size,Math.floor(px/width(s))),c,b,a,en);
  const rect=(c,x,y,ww,hh)=>ops.push(['rect',c,x,y,ww,hh]);
  const dot=(c,x,y,rad)=>ops.push(['oval',c,x-rad,y-rad,2*rad,2*rad]);
  const line=(c,x,y,xx,yy,t=1)=>ops.push(['line',c,x,y,xx,yy,t]);
  const poly=(c,...xy)=>ops.push(['poly',c,...xy]);
  function star(x,y,r,c){
    const dx=r*.19;
    poly(c,x,y-r,x+dx,y-dx,x+r*.85,y,x+dx,y+dx,x,y+r,x-dx,y+dx,x-r*.85,y,x-dx,y-dx);
  }
  function para(t,x,y,size,maxWidth,limit,c,b=false){
    let lines=wrap(t,maxWidth/size);
    while(lines.length>limit){size--;lines=wrap(t,maxWidth/size);}
    lines.forEach((v,i)=>tx(v,x,y+i*size*1.41,size,c,b));
  }
  function disc(x,y,rad,c){
    for(let i=0;i<8;i++){
      const a=i*Math.PI/8,dx=rad*Math.cos(a),dy=rad*Math.sin(a);
      line(c,x-dx,y-dy,x+dx,y+dy,rad*.16);
    }
    dot(c,x,y,rad*.45);
  }
  // An orbital cover generated from this year's mix of work.
  let n=65498+r.total;
  const rand=()=>{n=(n*1664525+1013904223)>>>0;return n/4294967296;};
  for(let i=0;i<198;i++){
    const x=rand()*1200,y=rand()*510;
    if((x<622&&y>95)||(Math.hypot(x-935,y-302)<222)||(x<780&&y<102))continue;
    dot(i%4===0?'#EAC6C5':'#AA9CDB',x,y,rand()*1.28+.5);
  }
  star(616,180,22,gold);star(640,152,8,cream);star(570,384,12,lilac);
  star(1085,457,20,cream);star(1160,322,9,gold);star(795,70,7,cream);
  dot('#EC927B',690,292,13);dot(gold,686,289,9);
  disc(87,71,23,gold);
  tx('我的AI使用能力评估报告',130,70,43,cream,true);
  fit('2026  /  '+(r.demo?'模拟示例':(r.alias||r.source)),1136,66,28,352,'#ECE7FF',true,2);
  const graded=!!r.highest;
  tx('2026 年度能力等级',69,161,29,lilac,true);
  if(graded) tx(r.score,58,286,r.score.length===5?172:194,cream,true,0,true);
  else tx('暂无评级',65,281,112,cream,true);
  fit(graded?names[r.highest]:'缺少可判级的实践',67,428,60,470,gold,true);
  fit('年度关键词   /   '+r.title,70,513,31,506,'#E7DEFF',false);
  // Only rated items appear in the distribution.
  rect(cream,0,580,w,h-580);
  const key=r.id.slice(-8);
  for(const [x,y] of [[363,698],[951,787],[890,997],[744,1139]])
    tx(key,x,y,23,'#F5EFE7',true,1,true);
  tx('四层能力',65,659,47,ink,true);
  fit('已判级 '+fmt(r.classified)+' 件',1134,661,31,545,muted,false,2);
  const colors={L1:'#26877F',L2:'#6650D8',L3:'#E96B4B',L4:'#C87D19'};
  for(const [k,lv] of levels.entries()){
    const v=r.counts[lv],y=732+98*k;
    tx(lv,69,y,35,colors[lv],true,0,true);
    tx(names[lv],146,y,33,ink,lv===r.level);
    tx(requirements[lv],146,y+40,26,'#615C73');
    rect('#EDE7E0',385,y-11,490,22);
    if(v>0)rect(colors[lv],385,y-11,Math.max(1,490*v/r.classified),22);
    fit(fmt(v)+' 次',1025,y,32,137,ink,true,2);
    const pct=r.classified?100*v/r.classified:0;
    const percent=!r.classified?'—':(pct>0&&pct<1?'<1':pct>99&&pct<100?'>99':Math.round(pct))+'%';
    tx(percent,1130,y,26,muted,false,2,true);
  }
  line('#DBD3CF',68,1116,1132,1116,1.6);
  tx('能力成长轨迹',66,1186,45,ink,true);
  tx('累计最高等级',1130,1188,27,muted,false,2);
  const cut=Number(r.to.slice(5,7)), points=[];
  for(let i=0;i<cut;i++){
    const score=r.progress[i];
    if(!score)continue;
    // Plot ordinal levels so the transition from L3.99 to L4.0 is a distinct step.
    const [main,suffix]=score.slice(1).split('.');
    const rank=levels.indexOf('L'+main)*11+(suffix==='99'?10:Number(suffix));
    points.push({x:96+91*i,rank,score});
  }
  const base=1500,first=points[0],last=points.at(-1);
  // One series only. Leave months before the first rated item blank.
  const span=first?Math.max(10,last.rank-first.rank):10;
  for(const p of points)p.y=Math.round(1384+162*((first.rank+last.rank)/2-p.rank)/span);
  for(let j=0;j<4;j++)line('#E6DFDC',78,base-64*j,1122,base-64*j,1.4);
  if(last){
    if(points.length>1){
      poly('#EBE4FA',first.x,base,...points.flatMap(p=>[p.x,p.y]),last.x,base);
      for(let j=1;j<points.length;j++){
        const a=points[j-1],b=points[j];
        line(purple,a.x,a.y,b.x,b.y,6);
      }
    }
    for(const p of points){
      dot(purple,p.x,p.y,8.5);
      dot(cream,p.x,p.y,4);
    }
    dot(cream,last.x,last.y,16);
    dot(salmon,last.x,last.y,11);
    const lx=Math.max(138,Math.min(last.x,1063));
    tx(last.score,lx,last.y-45,38,salmon,true,1,true);
  }else{
    rect(cream,297,1350,606,88);
    tx('暂无可绘制的等级记录',600,1395,30,muted,false,1);
  }
  for(let i=0;i<12;i++)
    tx((i+1)+'月',96+91*i,1538,24,i<cut?muted:'#A69FB4',false,1);
  rect('#EAE4FC',0,1590,1200,294);
  star(90,1650,20,purple);
  tx('能力表现评价',131,1649,33,purple,true);
  para(r.evaluation,70,1710,31,1040,2,ink);
  line('#C6BDDE',70,1801,1130,1801,1.5);
  tx('2027 寄语',70,1842,29,purple,true);
  fit(r.wish,255,1842,29,878,ink,true);

  // Reference only. Keep both lines of each cell together and split at phrase boundaries.
  tx('等级判定依据',66,1930,30,ink,true);
  const x=[66,134,296,564,1134],head=1962,rowH=58;
  rect('#EDE7F7',x[0],head,x[4]-x[0],36);
  ['等级','人才类型','能力要求','需要看到的本人行为'].forEach((label,i)=>
    tx(label,x[i]+12,head+18,19,'#4B406B',true));
  const breaks=[
    ['','自己凭经验完成，'],['','答复或成果。'],['使用AI完成','多个 AI 产物，'],
    ['重构完整流程，','AI 的固定职责、'],['全生命周期的','从产生到结束']
  ];
  for(const [k,row] of basis.entries()){
    const top=head+36+k*rowH,mid=top+rowH/2;
    if(k%2)rect('#FAF4EC',x[0],top,x[4]-x[0],rowH);
    tx(row[0],x[0]+12,mid,20,colors[row[0]]||muted,true,0,true);
    tx(row[1],x[1]+12,mid,19,ink,true);
    for(const col of [2,3]){
      const cell=row[col],token=breaks[k][col-2];
      const cut=token?cell.indexOf(token)+token.length:0;
      const lines=cut?[cell.slice(0,cut),cell.slice(cut)]:[cell];
      lines.forEach((v,i)=>fit(v,x[col]+12,mid+23*(i-(lines.length-1)/2),18,x[col+1]-x[col]-20,'#514C65'));
    }
    line('#DDD6D1',x[0],top+rowH,x[4],top+rowH);
  }
  for(const pos of x.slice(1,-1))line('#DDD6D1',pos,head,pos,head+36+rowH*basis.length);
  const limit=r.to==='2026-12-31'?'2026 全年':'截至 '+r.to.replaceAll('-','.');
  const scope=(r.demo?r.source+' 模拟 · ':r.alias?r.source+' · ':'')+limit+(r.project?' · 本项目':' · 本地可见记录')+(r.partial?' · 覆盖不完整':'');
  fit(scope,1132,1931,20,788,muted,false,2);
  tx(r.id,1132,2322,18,muted,false,2,true);
  fit(INSTALL_TEXT,66,2322,20,790,'#756D88');
  fit(REPO_LABEL+REPO_URL,66,2354,18,1040,'#756D88');
  return {w,h,sky:sky(r),ops};
}
module.exports={layout,names,REPO_URL,INSTALL_TEXT,REPO_LABEL};
