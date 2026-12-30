'use strict';
// A locally rendered night sky. The palette and orbital phase follow this year's data.
const {deflateSync}=require('node:zlib');
const clamp=t=>Math.max(0,Math.min(1,t));
function mix(a,b,t){t=clamp(t);return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];}
function palette(colors,t){
  const v=clamp(t)*(colors.length-1),i=Math.min(Math.floor(v),colors.length-2);
  return mix(colors[i],colors[i+1],v-i);
}
function chunk(type,data){
  const buf=Buffer.alloc(data.length+12);
  buf.writeUInt32BE(data.length);buf.write(type,4);data.copy(buf,8);
  let crc=-1;
  for(let i=4;i<buf.length-4;i++){
    crc^=buf[i];for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
  }
  buf.writeUInt32BE((crc^-1)>>>0,buf.length-4);
  return buf;
}
function sky(r){
  const w=1800,h=1104,s=1.5,cx=935,cy=302,R=210;
  const raw=Buffer.alloc((3*w+1)*h), header=Buffer.alloc(13);
  header.writeUInt32BE(w);header.writeUInt32BE(h,4);header[8]=8;header[9]=2;
  const level=Number(r.level[1])||0;
  let seed=r.total*53+r.workSessions*19+r.activeDays*13+149;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const tilt=.322+(r.activeDays%19)/200;
  const cos=Math.cos(tilt),sin=Math.sin(tilt);
  const dark=[24,19,64], dusk=[65,49,139], edge=[199,134,247];
  const hot=[[255,245,203],[255,207,129],[255,131,105],[255,87,121],[196,77,178],[123,68,181],[64,47,146],[31,25,84]];
  const cold=[[235,255,215],[121,245,228],[92,204,245],[131,146,255],[136,96,226],[83,59,171],[53,44,124],[29,24,80]];
  const colors=(level===1||level===3)?cold:hot;
  const rim=[255,228,168], band=[255,204,116],violet=[204,177,255];
  let at=0;
  for(let j=0;j<h;j++){
    const y=j/s;at++;
    for(let i=0;i<w;i++){
      const x=i/s,xx=x-cx,yy=y-cy,u=xx*cos-yy*sin,v=xx*sin+yy*cos;
      const d=Math.sqrt(xx*xx+yy*yy),q=d/R;
      const glow=Math.exp(-((x-960)**2/175000+(y-280)**2/95000));
      let c=mix(dark,dusk,.16+.9*glow+.09*Math.sin(x*.006+y*.008));
      c=mix(c,edge,Math.exp(-Math.abs(d-R)/63)*.35);
      // Elliptical tracks pass behind the planet on the upper side.
      const orbit=Math.sqrt(u*u+(v/.247)**2);
      if(q>1){
        const lane=Math.sqrt(u*u+(v/.46)**2);
        if(Math.abs(lane-531)<1.1)c=mix(c,violet,.33);
        if(Math.abs(lane-551)<.9)c=mix(c,violet,.21);
      }else{
        const z=Math.sqrt(1-q*q);
        const t=v/R+.115*z+.024*Math.sin(7*u/R+1.6*v/R)+.012*Math.sin(11*u/R+v*.025);
        const waves=Math.sin(t*56)+.6*Math.sin(t*103+.3)+.3*Math.sin(t*198)+.18*Math.cos(t*460);
        const k=.48+.43*t+.065*u/R+.043*waves-.095*z;
        c=palette(colors,k);
        const shade=clamp((.55*xx/R+.72*yy/R-.27*z+.12)*1.5);
        c=mix(c,[39,24,92],shade*.69);
        c=mix(c,colors[0],Math.pow(q,28)*clamp(.24-.55*(xx+yy)/R));
        if(v>0&&orbit>254&&orbit<404)c=mix(c,[39,24,88],.37);
        if(q>.993)c=mix(c,rim,.52);
      }
      if(q>1||v>0){
        if(orbit>258&&orbit<425){
          const t=(orbit-258)/167;
          const fine=.5+.3*Math.sin(orbit*2.7)+.18*Math.sin(orbit*6.4);
          let a=.13+.22*fine;
          if(t>.12&&t<.48)a=.7+.21*fine;
          if(t>.515&&t<.74)a=.64+.24*fine;
          if(t>.76&&t<.88)a=.34+.29*fine;
          if(t>.9)a*=.4;
          c=mix(c,mix(band,[255,246,218],.26+.54*t),a);
        }
        if(Math.abs(orbit-284)<2.5||Math.abs(orbit-341)<2.8||Math.abs(orbit-384)<2||Math.abs(orbit-437)<1.6)c=mix(c,rim,.94);
      }
      if(x<647&&y>290)c=mix(c,dark,(647-x)/146*clamp((y-290)/68));
      if(y>485)c=mix(c,dark,(y-485)/80);
      const grain=(random()-.5)*(q<1?19:8);
      for(let k=0;k<3;k++)raw[at++]=Math.max(0,Math.min(255,Math.round(c[k]+grain)));
    }
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),chunk('IDAT',deflateSync(raw,{level:3})),chunk('IEND',Buffer.alloc(0))]).toString('base64');
}
module.exports={sky};
