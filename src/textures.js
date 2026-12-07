import * as THREE from 'three';
import {clamp} from './config.js';
function makeTex(size,fn,rep=1){
  const c=document.createElement('canvas');c.width=c.height=size;
  fn(c.getContext('2d'),size);
  const t=new THREE.CanvasTexture(c);
  t.wrapS=t.wrapT=THREE.RepeatWrapping;
  t.repeat.set(rep,rep);
  t.colorSpace=THREE.SRGBColorSpace;
  t.anisotropy=(typeof ANISO!=='undefined'&&ANISO)||8;
  t.canvas=c;
  return t;
}
function deriveMaps(src,o){
  const s=src.canvas.width;
  const g=src.canvas.getContext('2d');
  const d=g.getImageData(0,0,s,s).data;
  const lum=new Float32Array(s*s);
  for(let i=0;i<s*s;i++)lum[i]=(d[i*4]*.299+d[i*4+1]*.587+d[i*4+2]*.114)/255;
  const nc=document.createElement('canvas');nc.width=nc.height=s;
  const ng=nc.getContext('2d'),ni=ng.createImageData(s,s);
  const rc=document.createElement('canvas');rc.width=rc.height=s;
  const rg=rc.getContext('2d'),ri=rg.createImageData(s,s);
  for(let y=0;y<s;y++)for(let x=0;x<s;x++){
    const i=y*s+x;
    const l=lum[y*s+(x+s-1)%s],r2=lum[y*s+(x+1)%s];
    const u=lum[((y+s-1)%s)*s+x],dn=lum[((y+1)%s)*s+x];
    const nx=(l-r2)*o.strength*2,ny=(u-dn)*o.strength*2,nz=1;
    const inv=1/Math.hypot(nx,ny,nz);
    ni.data[i*4]=(nx*inv*.5+.5)*255;
    ni.data[i*4+1]=(ny*inv*.5+.5)*255;
    ni.data[i*4+2]=(nz*inv*.5+.5)*255;
    ni.data[i*4+3]=255;
    const rv=clamp(o.rough+(lum[i]-.5)*2*o.rv,o.rough*.45,1);
    const v=Math.round(rv*255);
    ri.data[i*4]=v;ri.data[i*4+1]=v;ri.data[i*4+2]=v;ri.data[i*4+3]=255;
  }
  ng.putImageData(ni,0,0);rg.putImageData(ri,0,0);
  const mk=c2=>{
    const t=new THREE.CanvasTexture(c2);
    t.wrapS=t.wrapT=src.wrapS;
    t.repeat.copy(src.repeat);
    t.colorSpace=THREE.NoColorSpace;
    t.anisotropy=src.anisotropy;
    return t;
  };
  return {n:mk(nc),r:mk(rc)};
}
function speckle(g,s,n,dark,light){
  for(let i=0;i<n;i++){
    g.fillStyle=Math.random()<.5?dark:light;
    g.globalAlpha=Math.random()*.16;
    g.fillRect(Math.random()*s,Math.random()*s,1+Math.random()*3,1+Math.random()*3);
  }
  g.globalAlpha=1;
}
let ANISO=8;
const TEX={};
function buildTextures(){
  TEX.asphalt=makeTex(512,(g,s)=>{
    g.fillStyle='#3a3a3c';g.fillRect(0,0,s,s);
    speckle(g,s,2600,'#202022','#565658');
    g.strokeStyle='rgba(15,15,16,.5)';
    for(let i=0;i<7;i++){
      g.lineWidth=1+Math.random()*1.5;g.beginPath();
      let x=Math.random()*s,y=Math.random()*s;g.moveTo(x,y);
      for(let j=0;j<5;j++){x+=(Math.random()-.5)*90;y+=(Math.random()-.5)*90;g.lineTo(x,y)}
      g.stroke();
    }
  },256);
  TEX.concrete=makeTex(256,(g,s)=>{
    g.fillStyle='#a29d92';g.fillRect(0,0,s,s);
    speckle(g,s,1400,'#6a665c','#c4bfb2');
    for(let i=0;i<12;i++){
      g.fillStyle='rgba(60,56,48,.10)';
      g.fillRect(Math.random()*s,0,2+Math.random()*7,s);
    }
    g.fillStyle='rgba(40,38,32,.14)';
    for(let i=0;i<5;i++)g.fillRect(Math.random()*s,Math.random()*s,30+Math.random()*60,20+Math.random()*40);
  },1);
  TEX.brick=makeTex(256,(g,s)=>{
    g.fillStyle='#6a6055';g.fillRect(0,0,s,s);
    const bh=16,bw=38;
    for(let y=0;y<s;y+=bh){
      const off=(Math.floor(y/bh)%2)*bw/2;
      for(let x=-bw;x<s;x+=bw){
        const v=Math.random()*.22-.11;
        g.fillStyle=`rgb(${Math.round(112+38*v+Math.random()*10)},${Math.round(72+22*v)},${Math.round(56+16*v)})`;
        g.fillRect(x+off+1.5,y+1.5,bw-3,bh-3);
      }
    }
    g.fillStyle='rgba(0,0,0,.12)';g.fillRect(0,0,s,s*.06);
  },1);
  TEX.wood=makeTex(256,(g,s)=>{
    g.fillStyle='#6a5238';g.fillRect(0,0,s,s);
    for(let x=0;x<s;x+=22){
      g.fillStyle='rgba(30,20,10,.35)';g.fillRect(x,0,2,s);
      g.fillStyle='rgba(120,92,58,.14)';g.fillRect(x+3,0,8,s);
    }
    speckle(g,s,700,'#2a1c0e','#8a6a42');
  },1);
  TEX.grass=makeTex(256,(g,s)=>{
    g.fillStyle='#59603a';g.fillRect(0,0,s,s);
    speckle(g,s,2400,'#3c4423','#7c8048');
    for(let i=0;i<420;i++){
      g.strokeStyle='rgba('+(70+Math.random()*40)+','+(85+Math.random()*35)+',40,'+(Math.random()*.45+.2)+')';
      g.lineWidth=1;
      const x=Math.random()*s,y=Math.random()*s;
      g.beginPath();g.moveTo(x,y);g.lineTo(x+(Math.random()-.5)*5,y-3-Math.random()*6);g.stroke();
    }
    for(let i=0;i<9;i++){
      g.fillStyle='rgba(96,88,66,'+(Math.random()*.16+.06)+')';
      g.beginPath();g.ellipse(Math.random()*s,Math.random()*s,10+Math.random()*26,6+Math.random()*14,Math.random()*3,0,6.3);g.fill();
    }
  },6);
  TEX.gunmetal=makeTex(128,(g,s)=>{
    g.fillStyle='#23262b';g.fillRect(0,0,s,s);
    speckle(g,s,320,'#141619','#3d434c');
    for(let i=0;i<26;i++){
      g.strokeStyle='rgba(96,106,118,'+(Math.random()*.22+.05)+')';
      g.lineWidth=1;const y=Math.random()*s;
      g.beginPath();g.moveTo(0,y);g.lineTo(s,y+(Math.random()-.5)*4);g.stroke();
    }
    for(let i=0;i<9;i++){
      g.strokeStyle='rgba(165,168,172,'+(Math.random()*.2+.07)+')';
      g.lineWidth=1;const x=Math.random()*s,y=Math.random()*s;
      g.beginPath();g.moveTo(x,y);g.lineTo(x+(Math.random()-.5)*44,y+(Math.random()-.5)*12);g.stroke();
    }
  },1);
  TEX.steel=makeTex(128,(g,s)=>{
    g.fillStyle='#8d9299';g.fillRect(0,0,s,s);
    for(let i=0;i<64;i++){
      g.strokeStyle='rgba('+(178+Math.random()*66|0)+','+(184+Math.random()*60|0)+','+(192+Math.random()*54|0)+','+(Math.random()*.3+.1)+')';
      g.lineWidth=1;const y=Math.random()*s;
      g.beginPath();g.moveTo(0,y);g.lineTo(s,y);g.stroke();
    }
    speckle(g,s,140,'#5c6066','#c2c6ce');
    for(let i=0;i<6;i++){
      g.fillStyle='rgba(120,86,50,'+(Math.random()*.16+.04)+')';
      g.beginPath();g.ellipse(Math.random()*s,Math.random()*s,6+Math.random()*16,4+Math.random()*9,Math.random()*3,0,6.3);g.fill();
    }
  },1);
  TEX.grip=makeTex(128,(g,s)=>{
    g.fillStyle='#1c1c1f';g.fillRect(0,0,s,s);
    for(let i=0;i<440;i++){
      g.fillStyle='rgba(74,74,80,'+(Math.random()*.5+.2)+')';
      g.beginPath();g.arc(Math.random()*s,Math.random()*s,1+Math.random()*1.6,0,6.3);g.fill();
    }
    for(let y=6;y<s;y+=14){
      g.strokeStyle='rgba(10,10,12,.5)';g.lineWidth=2;
      g.beginPath();g.moveTo(0,y);g.lineTo(s,y);g.stroke();
    }
  },1);
  TEX.leather=makeTex(128,(g,s)=>{
    g.fillStyle='#5c3e28';g.fillRect(0,0,s,s);
    speckle(g,s,900,'#3a2517','#7c5838');
    for(let i=0;i<14;i++){
      g.strokeStyle='rgba(42,26,15,.3)';g.lineWidth=1;
      g.beginPath();g.moveTo(Math.random()*s,Math.random()*s);
      g.quadraticCurveTo(Math.random()*s,Math.random()*s,Math.random()*s,Math.random()*s);g.stroke();
    }
  },1);
  TEX.flash=makeTex(64,(g,s)=>{
    const r=g.createRadialGradient(32,32,2,32,32,30);
    r.addColorStop(0,'rgba(255,242,205,1)');
    r.addColorStop(.35,'rgba(255,185,80,.85)');
    r.addColorStop(1,'rgba(255,120,20,0)');
    g.fillStyle=r;g.fillRect(0,0,s,s);
  },1);
  TEX.tuft=makeTex(128,(g,s)=>{
    g.clearRect(0,0,s,s);
    for(let i=0;i<26;i++){
      const x=s/2+(Math.random()-.5)*s*.6;
      g.strokeStyle='rgba('+(74+Math.random()*46)+','+(92+Math.random()*40)+','+(34+Math.random()*22)+',.95)';
      g.lineWidth=2+Math.random()*2;
      g.beginPath();g.moveTo(x,s);
      g.quadraticCurveTo(x+(Math.random()-.5)*22,s*.5,x+(Math.random()-.5)*40,s*(.1+Math.random()*.4));
      g.stroke();
    }
  },1);
  TEX.plaster=makeTex(512,(g,s)=>{
    g.fillStyle='#b2a894';g.fillRect(0,0,s,s);
    for(let i=0;i<70;i++){
      g.fillStyle='rgba('+(150+Math.random()*50|0)+','+(142+Math.random()*46|0)+','+(122+Math.random()*40|0)+','+(Math.random()*.3+.12)+')';
      g.beginPath();g.ellipse(Math.random()*s,Math.random()*s,20+Math.random()*70,14+Math.random()*50,Math.random()*3,0,6.3);g.fill();
    }
    speckle(g,s,2600,'#7c7466','#d6cebc');
    for(let i=0;i<9;i++){
      g.strokeStyle='rgba(70,62,50,'+(Math.random()*.3+.12)+')';
      g.lineWidth=1;g.beginPath();
      let x=Math.random()*s,y=Math.random()*s;g.moveTo(x,y);
      for(let j=0;j<6;j++){x+=(Math.random()-.5)*60;y+=Math.random()*70;g.lineTo(x,y)}
      g.stroke();
    }
    for(let i=0;i<6;i++){
      g.fillStyle='rgba(96,72,44,'+(Math.random()*.14+.05)+')';
      g.beginPath();g.ellipse(Math.random()*s,Math.random()*s,12+Math.random()*40,8+Math.random()*24,Math.random()*3,0,6.3);g.fill();
    }
  },1);
  TEX.shingle=makeTex(512,(g,s)=>{
    g.fillStyle='#2e2c29';g.fillRect(0,0,s,s);
    const rh=s/8;
    for(let row=0;row<8;row++){
      const off=(row%2)*.5;
      for(let i=-1;i<5;i++){
        const x=(i+off)*s/4;
        const v=Math.random()*.3-.15;
        g.fillStyle='rgb('+(74+38*v|0)+','+(70+34*v|0)+','+(64+30*v|0)+')';
        g.fillRect(x+2,row*rh+2,s/4-4,rh-4);
        g.fillStyle='rgba(0,0,0,.28)';
        g.fillRect(x+2,(row+1)*rh-5,s/4-4,3);
        g.fillStyle='rgba(255,255,255,.05)';
        g.fillRect(x+2,row*rh+2,s/4-4,3);
        for(let n=0;n<10;n++){
          g.fillStyle='rgba('+(30+Math.random()*40|0)+','+(28+Math.random()*36|0)+','+(26+Math.random()*30|0)+',.4)';
          g.fillRect(x+4+Math.random()*(s/4-12),row*rh+4+Math.random()*(rh-10),3+Math.random()*8,2+Math.random()*4);
        }
      }
    }
    speckle(g,s,900,'#1a1917','#4e4a44');
  },1);
  TEX.tile=makeTex(512,(g,s)=>{
    g.fillStyle='#8d8a80';g.fillRect(0,0,s,s);
    const n=8,ts=s/n;
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const v=Math.random()*.16-.08;
      g.fillStyle='rgb('+(186+30*v|0)+','+(182+28*v|0)+','+(170+26*v|0)+')';
      g.fillRect(x*ts+2,y*ts+2,ts-4,ts-4);
      g.fillStyle='rgba(255,255,255,.12)';
      g.fillRect(x*ts+2,y*ts+2,ts-4,3);
      g.fillStyle='rgba(0,0,0,.1)';
      g.fillRect(x*ts+2,(y+1)*ts-6,ts-4,4);
      for(let k=0;k<3;k++){
        g.fillStyle='rgba(110,100,88,'+(Math.random()*.2+.06)+')';
        g.beginPath();g.ellipse(x*ts+Math.random()*ts,y*ts+Math.random()*ts,2+Math.random()*7,2+Math.random()*5,Math.random()*3,0,6.3);g.fill();
      }
    }
    speckle(g,s,500,'#6a675e','#d8d4c8');
  },1);
  TEX.rustmetal=makeTex(512,(g,s)=>{
    g.fillStyle='#5e6368';g.fillRect(0,0,s,s);
    for(let i=0;i<80;i++){
      g.strokeStyle='rgba('+(130+Math.random()*50|0)+','+(136+Math.random()*46|0)+','+(142+Math.random()*40|0)+','+(Math.random()*.25+.08)+')';
      g.lineWidth=1+Math.random()*2;g.beginPath();
      g.moveTo(0,Math.random()*s);g.lineTo(s,Math.random()*s);g.stroke();
    }
    for(let i=0;i<26;i++){
      const x=Math.random()*s,y=Math.random()*s,r=8+Math.random()*44;
      const gr=g.createRadialGradient(x,y,1,x,y,r);
      gr.addColorStop(0,'rgba('+(130+Math.random()*40|0)+','+(72+Math.random()*26|0)+','+(34+Math.random()*16|0)+',.75)');
      gr.addColorStop(.6,'rgba('+(104+Math.random()*30|0)+','+(58+Math.random()*20|0)+','+(30+Math.random()*12|0)+',.35)');
      gr.addColorStop(1,'rgba(90,50,26,0)');
      g.fillStyle=gr;g.beginPath();g.ellipse(x,y,r,r*(.5+Math.random()*.6),Math.random()*3,0,6.3);g.fill();
    }
    speckle(g,s,1600,'#3a2618','#8a9096');
    for(let i=0;i<10;i++){
      g.fillStyle='rgba(20,16,12,'+(Math.random()*.3+.1)+')';
      g.beginPath();g.ellipse(Math.random()*s,Math.random()*s,4+Math.random()*10,3+Math.random()*8,Math.random()*3,0,6.3);g.fill();
    }
  },1);
  for(const k of ['gunmetal','steel','grip','leather','flash']){
    TEX[k].wrapS=TEX[k].wrapT=THREE.ClampToEdgeWrapping;
  }
  TEX.N={};TEX.R={};
  const pbrSets={
    asphalt:{strength:.55,rough:.93,rv:.06},
    concrete:{strength:1.25,rough:.88,rv:.1},
    brick:{strength:1.7,rough:.9,rv:.08},
    wood:{strength:1.0,rough:.8,rv:.12},
    grass:{strength:.8,rough:.97,rv:.05},
    plaster:{strength:.9,rough:.95,rv:.07},
    shingle:{strength:1.5,rough:.88,rv:.1},
    tile:{strength:1.1,rough:.38,rv:.1},
    rustmetal:{strength:1.5,rough:.62,rv:.26}
  };
  for(const k in pbrSets){
    const m=deriveMaps(TEX[k],pbrSets[k]);
    TEX.N[k]=m.n;TEX.R[k]=m.r;
  }
}
function setAniso(v){ANISO=v;for(const k in TEX)TEX[k].anisotropy=v;if(TEX.N)for(const k in TEX.N)TEX.N[k].anisotropy=v;if(TEX.R)for(const k in TEX.R)TEX.R[k].anisotropy=v;}
export {TEX,buildTextures,setAniso};
