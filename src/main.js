import * as THREE from 'three';
import {EffectComposer} from 'three/examples/jsm/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/examples/jsm/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {GTAOPass} from 'three/examples/jsm/postprocessing/GTAOPass.js';
import {ShaderPass} from 'three/examples/jsm/postprocessing/ShaderPass.js';
import {OutputPass} from 'three/examples/jsm/postprocessing/OutputPass.js';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import './style.css';
import {B,ROADHALF,GRAV,JUMP,clamp,$} from './config.js';
import {ITEMS,SB_ITEMS,RECIPES} from './items.js';
import {sfx} from './audio.js';
import {TEX,buildTextures,setAniso} from './textures.js';

let VIEW=2;
let quality='medium';
try{quality=localStorage.getItem('lastlight_gfx')||'medium'}catch(e){}
const QUALITY={
  low:{dpr:1,shadow:1024,ao:false,msaa:0,bloom:.2,view:1},
  medium:{dpr:1.25,shadow:2048,ao:false,msaa:0,bloom:.32,view:2},
  high:{dpr:1.5,shadow:3072,ao:true,msaa:2,bloom:.38,view:2},
  ultra:{dpr:2,shadow:4096,ao:true,msaa:4,bloom:.42,view:2}
};

function xmur3(str){let h=1779033703^str.length;for(let i=0;i<str.length;i++){h=Math.imul(h^str.charCodeAt(i),3432918353);h=h<<13|h>>>19}return function(){h=Math.imul(h^h>>>16,2246822507);h=Math.imul(h^h>>>13,3266489909);return (h^=h>>>16)>>>0}}
function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}}
function rngFor(seed,salt){return mulberry32(xmur3(seed+'::'+salt)())}

let world=null, worlds=[];
try{worlds=JSON.parse(localStorage.getItem('lastlight_worlds')||'[]')}catch(e){worlds=[]}
function saveWorlds(){localStorage.setItem('lastlight_worlds',JSON.stringify(worlds))}

let renderer,scene,camera,sun,hemi,flash,flashTarget,dust,ground,skyMesh,skyU;
let composer,bloomPass,gradePass,gtaoPass;
let chunks=new Map(), zombies=[], clock, running=false, paused=false, invOpen=false, sbOpen=false;
const keys={};
const player={pos:new THREE.Vector3(0,0,0),vel:new THREE.Vector3(),yaw:0,pitch:0,hp:100,maxhp:100,hunger:100,onGround:false,dead:false};
let inv=new Array(36).fill(null), hotIdx=0, cursorStack=null;
let viewWeapon=null, viewWeaponFlash=null, swingT=1, gunCd=0, walkCycle=0, gunKick=0;
let bodyGroup=null,pLegL=null,pLegR=null,stepAcc=0,swayX=0,swayY=0;
let bloodParts=[],decals=[],tracers=[];
let timeOfDay=.28, looted=new Set(), broken=new Set(), placed=new Map();
let saveTimer=0, spawnTimer=0, inHouse=null;
let survivors=[],sleepBusy=false;

function std(o){const m=new THREE.MeshStandardMaterial(o);m.envMapIntensity=.35;return m}
const MAT={};
function buildMaterials(){
  MAT.asphalt=std({map:TEX.asphalt,normalMap:TEX.N.asphalt,roughnessMap:TEX.R.asphalt,roughness:1,metalness:0});
  MAT.sidewalk=std({map:TEX.concrete,normalMap:TEX.N.concrete,roughnessMap:TEX.R.concrete,color:0x9a958a,roughness:1});
  MAT.concrete=std({map:TEX.concrete,normalMap:TEX.N.concrete,roughnessMap:TEX.R.concrete,color:0xbab5a8,roughness:1});
  MAT.concrete2=std({map:TEX.concrete,normalMap:TEX.N.concrete,roughnessMap:TEX.R.concrete,color:0x9a9488,roughness:1});
  MAT.brick=std({map:TEX.brick,normalMap:TEX.N.brick,roughnessMap:TEX.R.brick,roughness:1});
  MAT.brick2=std({map:TEX.brick,normalMap:TEX.N.brick,roughnessMap:TEX.R.brick,color:0x8a7a70,roughness:1});
  MAT.roof=std({map:TEX.shingle,normalMap:TEX.N.shingle,roughnessMap:TEX.R.shingle,roughness:1});
  MAT.plaster=std({map:TEX.plaster,normalMap:TEX.N.plaster,roughnessMap:TEX.R.plaster,roughness:1});
  MAT.rustmetal=std({map:TEX.rustmetal,normalMap:TEX.N.rustmetal,roughnessMap:TEX.R.rustmetal,metalness:.72,roughness:1});
  MAT.tile=std({map:TEX.tile,normalMap:TEX.N.tile,roughnessMap:TEX.R.tile,roughness:1});
  MAT.dark=std({color:0x2a2826,roughness:.8});
  MAT.wood=std({map:TEX.wood,normalMap:TEX.N.wood,roughnessMap:TEX.R.wood,roughness:1});
  MAT.wood2=std({map:TEX.wood,normalMap:TEX.N.wood,roughnessMap:TEX.R.wood,color:0x8a705a,roughness:1});
  MAT.metal=std({color:0x8a8f94,roughness:.4,metalness:.75});
  MAT.rust=std({color:0x8a5a34,roughness:.8,metalness:.3});
  MAT.sleepbag=std({color:0x5a6248,roughness:.95});
  MAT.pillow=std({color:0x9a9484,roughness:.95});
  MAT.tent=std({color:0x6a5638,roughness:.95,side:THREE.DoubleSide});
  MAT.ember=new THREE.MeshStandardMaterial({color:0x30100a,emissive:0xff6a20,emissiveIntensity:2.2,roughness:.7});
  MAT.glass=std({color:0x30404a,roughness:.12,metalness:.85,transparent:true,opacity:.72});
  MAT.interior=std({map:TEX.wood,color:0x8a7c68,roughness:.9});
  MAT.paper=std({color:0xb8b4a4,roughness:.85});
  MAT.blood=std({color:0x521610,roughness:.6});
  MAT.lootOpen=std({color:0x3a332a,roughness:.9});
  MAT.lampGlow=new THREE.MeshStandardMaterial({color:0x1c1a16,emissive:0xffd9a0,emissiveIntensity:0,roughness:.6});
  MAT.winLit=std({color:0x40382c,emissive:0xffc880,emissiveIntensity:0,roughness:.3});
  MAT.dash=std({color:0xc8c4b0,roughness:.9,transparent:true,opacity:.55});
  MAT.trunk=std({color:0x4a3a2a,roughness:.95});
  MAT.branch=std({color:0x3e3226,roughness:.95});
  MAT.foliage=std({color:0x3a4028,roughness:.95});
  MAT.grass=std({map:TEX.grass,normalMap:TEX.N.grass,roughnessMap:TEX.R.grass,roughness:1});
  MAT.charred=std({map:TEX.concrete,bumpMap:TEX.concrete,bumpScale:.05,color:0x2b2723,roughness:.96});
  MAT.dumpster=std({color:0x2e4a34,roughness:.75,metalness:.3});
  MAT.sand=std({color:0xb8a878,roughness:.95});
  MAT.dirt=std({color:0x5c4a34,roughness:.95});
  MAT.tuft=new THREE.MeshStandardMaterial({map:TEX.tuft,transparent:true,alphaTest:.35,side:THREE.DoubleSide,roughness:1});
  MAT.tuft.envMapIntensity=.25;
  MAT.ship=std({color:0x7a4a30,roughness:.7,metalness:.35});
  MAT.headlight=std({color:0xb8bcc4,roughness:.18,metalness:.6});
  MAT.tail=std({color:0x701812,roughness:.4});
  MAT.gunmetal=std({map:TEX.gunmetal,roughness:.38,metalness:.75});
  MAT.steel=std({map:TEX.steel,roughness:.2,metalness:.9});
  MAT.grip=std({map:TEX.grip,roughness:.95});
  MAT.leather=std({map:TEX.leather,roughness:.8});
  MAT.lens=std({color:0x8a8468,emissive:0xffe9b0,emissiveIntensity:0,roughness:.3});
}
const randMat=t=>t[Math.floor(Math.random()*t.length)];

const GradeShader={
  uniforms:{tDiffuse:{value:null},time:{value:0},res:{value:new THREE.Vector2(1,1)}},
  vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
  fragmentShader:`
    uniform sampler2D tDiffuse;uniform float time;uniform vec2 res;varying vec2 vUv;
    void main(){
      vec2 uv=vUv;vec2 d=uv-.5;float r2=dot(d,d);
      float ab=r2*.014;
      vec3 col;
      col.r=texture2D(tDiffuse,uv+d*ab).r;
      col.g=texture2D(tDiffuse,uv).g;
      col.b=texture2D(tDiffuse,uv-d*ab).b;
      col*=1.0-r2*.6;
      float g=fract(sin(dot(uv*res+mod(time,10.)*61.7,vec2(12.9898,78.233)))*43758.5453);
      col+=(g-.5)*.032;
      float l=dot(col,vec3(.299,.587,.114));
      col=mix(vec3(l),col,1.14);
      col=mix(col,col*vec3(1.03,1.0,.94),.5);
      gl_FragColor=vec4(col,1.0);
    }`
};

const skyVert=`varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`;
const skyFrag=`
  varying vec3 vP;
  uniform vec3 topC,midC,botC,sunDir;uniform float sunI,time,cloudAmt;
  float hash2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
    return mix(mix(hash2(i),hash2(i+vec2(1.0,0.0)),f.x),mix(hash2(i+vec2(0.0,1.0)),hash2(i+vec2(1.0,1.0)),f.x),f.y);}
  float fbm(vec2 p){float v=0.0,a=0.5;for(int i=0;i<5;i++){v+=a*vnoise(p);p*=2.03;a*=0.5;}return v;}
  void main(){
    vec3 dir=normalize(vP);
    float h=dir.y*.5+.5;
    vec3 col=mix(botC,midC,smoothstep(.32,.55,h));
    col=mix(col,topC,smoothstep(.52,.96,h));
    float s=max(dot(dir,normalize(sunDir)),0.0);
    col+=vec3(1.0,.72,.42)*pow(s,420.0)*sunI*4.0;
    col+=vec3(1.0,.6,.32)*pow(s,10.0)*sunI*.3;
    col+=vec3(.9,.5,.3)*pow(max(1.0-abs(dir.y)*6.0,0.0),2.0)*sunI*.06;
    float night=clamp(1.0-sunI*2.4,0.0,1.0);
    if(night>0.01&&dir.y>-.05){
      vec2 sp=dir.xz/(dir.y+1.35)*90.0;
      vec2 id=floor(sp),sf=fract(sp);
      float rn=hash2(id+3.17);
      if(rn>.93){
        vec2 sp2=vec2(hash2(id),hash2(id+17.7))*.8+.1;
        float sd=length(sf-sp2);
        float tw=.55+.45*sin(time*2.6+rn*90.0);
        col+=vec3(.82,.88,1.05)*smoothstep(.09,.0,sd)*night*tw*1.5*smoothstep(-.05,.15,dir.y);
      }
      float m=max(dot(dir,normalize(-sunDir)),0.0);
      col+=vec3(.88,.9,.96)*smoothstep(.99935,.99975,m)*night*1.35;
      col+=vec3(.45,.5,.62)*pow(m,80.0)*night*.3;
    }
    if(dir.y>.015){
      vec2 cuv=dir.xz/(dir.y+.28)*1.5+vec2(time*.006,time*.0023);
      float cl=fbm(cuv);
      float cov=smoothstep(.5,.8,cl)*cloudAmt*smoothstep(.015,.13,dir.y);
      vec3 cc=mix(vec3(.30,.31,.36),vec3(1.04,1.0,.93),clamp(sunI*1.25,0.0,1.0));
      cc+=vec3(1.0,.55,.3)*pow(s,6.0)*.4*sunI;
      col=mix(col,cc,cov*.88);
    }
    gl_FragColor=vec4(col,1.0);
  }`;

const distCache=new Map();
function districtAt(bx,bz){
  const k=bx+','+bz;
  if(distCache.has(k))return distCache.get(k);
  const r=rngFor(world.seed,'dist:'+k);
  const v=r();
  let d;
  if(v<.13){
    const ms=[],n=2+Math.floor(r()*3);
    for(let i=0;i<n;i++)ms.push({x:bx*B+B/2+(r()-.5)*24,z:bz*B+B/2+(r()-.5)*24,a:1.1+r()*2.2,rr:6+r()*8});
    d={type:'park',mounds:ms};
  }
  else if(v<.25)d={type:'industrial'};
  else if(v<.34)d={type:'downtown'};
  else d={type:'city'};
  distCache.set(k,d);
  return d;
}
function groundH(x,z){
  const bx=Math.floor(x/B),bz=Math.floor(z/B);
  const d=districtAt(bx,bz);
  if(d.type!=='park')return 0;
  let h=0;
  for(const m of d.mounds){const dx=x-m.x,dz=z-m.z;h+=m.a*Math.exp(-(dx*dx+dz*dz)/(m.rr*m.rr))}
  const lx=x-bx*B,lz=z-bz*B;
  return h*clamp(Math.min(lx,B-lx,lz,B-lz)/7,0,1);
}

function buildComposer(){
  const q=QUALITY[quality];
  if(composer&&composer.dispose)composer.dispose();
  composer=new EffectComposer(renderer);
  if(renderer.capabilities.isWebGL2&&q.msaa>0){composer.renderTarget1.samples=q.msaa;composer.renderTarget2.samples=q.msaa}
  composer.addPass(new RenderPass(scene,camera));
  gtaoPass=null;
  if(renderer.capabilities.isWebGL2&&q.ao){
    try{
      gtaoPass=new GTAOPass(scene,camera,innerWidth,innerHeight);
      gtaoPass.output=GTAOPass.OUTPUT.Default;
      gtaoPass.blendIntensity=.9;
      gtaoPass.updateGtaoMaterial({radius:.4,distanceExponent:1.3,thickness:1,distanceFallOff:.5,scale:1.1,samples:12});
      gtaoPass.updatePdMaterial({lumaPhi:10,depthPhi:2,normalPhi:3,radius:8,rings:2,samples:12});
      composer.addPass(gtaoPass);
    }catch(e){gtaoPass=null}
  }
  bloomPass=new UnrealBloomPass(new THREE.Vector2(innerWidth,innerHeight),q.bloom,.75,.82);
  composer.addPass(bloomPass);
  gradePass=new ShaderPass(GradeShader);
  composer.addPass(gradePass);
  composer.addPass(new OutputPass());
  composer.setSize(innerWidth,innerHeight);
  gradePass.uniforms.res.value.set(innerWidth,innerHeight);
}

function setQuality(q){
  if(!QUALITY[q]||!renderer)return;
  quality=q;
  try{localStorage.setItem('lastlight_gfx',q)}catch(e){}
  const Q=QUALITY[q];
  renderer.setPixelRatio(Math.min(devicePixelRatio,Q.dpr));
  renderer.setSize(innerWidth,innerHeight);
  const shs=Q.shadow;
  if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null}
  sun.shadow.mapSize.set(shs,shs);
  VIEW=Q.view;
  buildComposer();
  if(running)updateChunks();
  markQualityButtons();
  toast('Graphics: '+q.toUpperCase());
}
function markQualityButtons(){
  document.querySelectorAll('#gfxRow b,#gfxRowP b').forEach(b=>b.classList.toggle('sel',b.dataset.q===quality));
}
markQualityButtons();
document.querySelectorAll('#gfxRow b,#gfxRowP b').forEach(b=>b.addEventListener('click',()=>setQuality(b.dataset.q)));

function initThree(){
  renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
  renderer.setSize(innerWidth,innerHeight);
  renderer.setPixelRatio(Math.min(devicePixelRatio,QUALITY[quality].dpr));
  setAniso(Math.min(8,renderer.capabilities.getMaxAnisotropy()));
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.06;
  $('game').appendChild(renderer.domElement);
  buildTextures();
  buildMaterials();
  scene=new THREE.Scene();
  scene.fog=new THREE.FogExp2(0x8a8578,.0095);
  const pmrem=new THREE.PMREMGenerator(renderer);
  scene.environment=pmrem.fromScene(new RoomEnvironment(),.06).texture;
  camera=new THREE.PerspectiveCamera(75,innerWidth/innerHeight,.08,700);
  hemi=new THREE.HemisphereLight(0xb8b2a0,0x3a352c,.9);scene.add(hemi);
  sun=new THREE.DirectionalLight(0xe8dcc0,1.6);
  sun.castShadow=true;
  const shs=QUALITY[quality].shadow;
  sun.shadow.mapSize.set(shs,shs);
  sun.shadow.camera.left=-42;sun.shadow.camera.right=42;
  sun.shadow.camera.top=42;sun.shadow.camera.bottom=-42;
  sun.shadow.camera.far=260;sun.shadow.bias=-0.00022;sun.shadow.normalBias=.04;
  scene.add(sun);scene.add(sun.target);
  flash=new THREE.SpotLight(0xffe8b0,0,32,.5,.45,1.2);
  camera.add(flash);flash.position.set(0,0,0);
  flashTarget=new THREE.Object3D();flashTarget.position.set(0,0,-5);camera.add(flashTarget);flash.target=flashTarget;
  scene.add(camera);
  skyU={topC:{value:new THREE.Color(0x0c0e14)},midC:{value:new THREE.Color(0x7a4a30)},botC:{value:new THREE.Color(0x2a2018)},sunDir:{value:new THREE.Vector3(0,1,0)},sunI:{value:0},time:{value:0},cloudAmt:{value:.45}};
  skyMesh=new THREE.Mesh(new THREE.SphereGeometry(500,32,18),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,uniforms:skyU,vertexShader:skyVert,fragmentShader:skyFrag}));
  scene.add(skyMesh);
  ground=new THREE.Mesh(new THREE.PlaneGeometry(1536,1536),MAT.asphalt);
  ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;
  scene.add(ground);
  const dustGeo=new THREE.BufferGeometry(),dn=350,dp=new Float32Array(dn*3);
  for(let i=0;i<dn;i++){dp[i*3]=(Math.random()-.5)*90;dp[i*3+1]=Math.random()*16;dp[i*3+2]=(Math.random()-.5)*90}
  dustGeo.setAttribute('position',new THREE.BufferAttribute(dp,3));
  dust=new THREE.Points(dustGeo,new THREE.PointsMaterial({color:0xb0a890,size:.06,transparent:true,opacity:.45}));
  scene.add(dust);
  buildPlayerBody();
  buildComposer();
  addEventListener('resize',()=>{
    camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
    renderer.setSize(innerWidth,innerHeight);
    composer.setSize(innerWidth,innerHeight);
    gradePass.uniforms.res.value.set(innerWidth,innerHeight);
  });
  clock=new THREE.Clock();
  animate();
}

function skyUpdate(){
  const t=timeOfDay;
  const dayAmt=clamp(Math.sin((t-.25)*Math.PI*2)*1.4+.5,0,1);
  const night=new THREE.Color(0x0a0c12),dusk=new THREE.Color(0x8a4a2a),day=new THREE.Color(0xa8a396);
  let mid;
  if(dayAmt<.35){mid=night.clone().lerp(dusk,dayAmt/.35)}
  else{mid=dusk.clone().lerp(day,(dayAmt-.35)/.65)}
  const top=mid.clone().lerp(new THREE.Color(0x141a2a),.55);
  const bot=mid.clone().lerp(new THREE.Color(0x3a2c1e),.5);
  skyU.midC.value.copy(mid);skyU.topC.value.copy(top);skyU.botC.value.copy(bot);
  const sunA=(t-.25)*Math.PI*2;
  const sd=new THREE.Vector3(Math.cos(sunA),Math.max(.08,Math.sin(sunA)*.9+.1),.35).normalize();
  skyU.sunDir.value.copy(sd);
  skyU.sunI.value=clamp(dayAmt*1.3,.05,1);
  scene.fog.color.copy(mid);
  scene.background=null;
  sun.intensity=dayAmt*1.7;
  sun.color.copy(new THREE.Color(0xff8a3c)).lerp(new THREE.Color(0xfff2dc),clamp(dayAmt*1.4,0,1));
  hemi.intensity=.15+dayAmt*.85;
  sun.position.copy(player.pos).add(new THREE.Vector3(sd.x*80,sd.y*80+10,sd.z*80));
  sun.target.position.copy(player.pos);
  renderer.toneMappingExposure=.78+dayAmt*.4;
  const nightF=1-dayAmt;
  MAT.lampGlow.emissiveIntensity=nightF*2.2;
  MAT.winLit.emissiveIntensity=nightF*1.6;
  bloomPass.strength=.25+nightF*.3;
}

function boxUV(geo,w,h,d,tile){
  const uv=geo.attributes.uv;
  if(!uv||uv.count!==24)return;
  const dims=[[d,h],[d,h],[w,d],[w,d],[w,h],[w,h]];
  for(let f=0;f<6;f++){
    const su=dims[f][0]/tile,sv=dims[f][1]/tile;
    for(let i=0;i<4;i++){
      const k=f*4+i;
      uv.setXY(k,uv.getX(k)*su,uv.getY(k)*sv);
    }
  }
  uv.needsUpdate=true;
}

function addBox(group,colliders,x,y,z,w,h,d,mat,solid=true,shadow=true){
  const geo=new THREE.BoxGeometry(w,h,d);
  boxUV(geo,w,h,d,2.6);
  const m=new THREE.Mesh(geo,mat);
  m.position.set(x,y+h/2,z);
  m.castShadow=shadow;m.receiveShadow=true;
  group.add(m);
  if(solid&&colliders){
    const c={min:new THREE.Vector3(x-w/2,y,z-d/2),max:new THREE.Vector3(x+w/2,y+h,z+d/2),mesh:m};
    m.userData.collider=c;colliders.push(c);
  }
  return m;
}
function addRBox(group,colliders,x,y,z,w,h,d,mat,solid=true,radius=.1){
  const r=Math.min(radius,w/2.05,h/2.05,d/2.05);
  const geo=new RoundedBoxGeometry(w,h,d,2,r);
  const uv=geo.attributes.uv;
  if(uv){const sc=Math.max(w,h,d)/2.6;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*sc,uv.getY(i)*sc)}
  const m=new THREE.Mesh(geo,mat);
  m.position.set(x,y+h/2,z);
  m.castShadow=true;m.receiveShadow=true;
  group.add(m);
  if(solid&&colliders){
    const c={min:new THREE.Vector3(x-w/2,y,z-d/2),max:new THREE.Vector3(x+w/2,y+h,z+d/2),mesh:m};
    m.userData.collider=c;colliders.push(c);
  }
  return m;
}
function addCyl(group,colliders,x,y,z,r,h,mat,solid=true){
  const geo=new THREE.CylinderGeometry(r,r,h,10);
  const uv=geo.attributes.uv;
  if(uv){const cu=2*Math.PI*r/2.6,cv=h/2.6;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*cu,uv.getY(i)*cv)}
  const m=new THREE.Mesh(geo,mat);
  m.position.set(x,y+h/2,z);
  m.castShadow=true;m.receiveShadow=true;
  group.add(m);
  if(solid&&colliders){
    const c={min:new THREE.Vector3(x-r,y,z-r),max:new THREE.Vector3(x+r,y+h,z+r),mesh:m};
    m.userData.collider=c;colliders.push(c);
  }
  return m;
}

function wallWithGaps(group,colliders,axis,fixed,from,to,y,h,thick,mat,gaps,brk,bid,hpDef=12){
  const segs=[];let cur=from;
  const sorted=gaps.slice().sort((a,b)=>a[0]-b[0]);
  for(const g of sorted){
    if(g[0]>cur)segs.push([cur,g[0]]);
    cur=Math.max(cur,g[1]);
  }
  if(cur<to)segs.push([cur,to]);
  let wi=0;
  const reg=m=>{
    if(!brk||!m)return;
    m.userData.breakable={hp:hpDef,item:'brick',id:bid+'w'+(wi++),label:'wall section'};
    brk.push(m);
  };
  for(const s of segs){
    const len=s[1]-s[0],mid=(s[0]+s[1])/2;
    if(len<=.05)continue;
    if(axis==='x')reg(addBox(group,colliders,mid,y,fixed,len,h,thick,mat));
    else reg(addBox(group,colliders,fixed,y,mid,thick,h,len,mat));
  }
  for(const g of sorted){
    const len=g[1]-g[0],mid=(g[0]+g[1])/2;
    if(g[2]<h-.1){
      const ly=y+g[2],lh=h-g[2];
      if(axis==='x')reg(addBox(group,colliders,mid,ly,fixed,len,lh,thick,mat));
      else reg(addBox(group,colliders,fixed,ly,mid,thick,lh,len,mat));
    }
  }
}

function makeRoof(group,hx,hz,w,d,yBase,mat,rng){
  const pitched=rng()<.62;
  if(!pitched){
    addBox(group,null,hx,yBase,hz,w+.6,.28,d+.6,MAT.concrete2);
    addBox(group,null,hx,yBase+.28,hz-d/2+.1,w+.6,.34,.22,MAT.concrete2);
    addBox(group,null,hx,yBase+.28,hz+d/2-.1,w+.6,.34,.22,MAT.concrete2);
    addBox(group,null,hx-w/2+.1,yBase+.28,hz,.22,.34,d+.6,MAT.concrete2);
    addBox(group,null,hx+w/2-.1,yBase+.28,hz,.22,.34,d+.6,MAT.concrete2);
    return;
  }
  const alongX=w>=d;
  const pw=(alongX?w:d),pd=(alongX?d:w);
  const rise=Math.min(pw,pd)*.32,ov=.55;
  const span=pd/2+ov,len=Math.hypot(span,rise),ang=Math.atan2(rise,span);
  const put=(off,rot)=>{
    const p=addBox(group,null,0,0,0,alongX?pw+2*ov:len,.16,alongX?len:pw+2*ov,mat,false);
    if(alongX){
      p.position.set(hx,yBase+rise/2,hz+off);
      p.rotation.x=rot;
    } else {
      p.position.set(hx+off,yBase+rise/2,hz);
      p.rotation.z=rot;
    }
    return p;
  };
  put(span/2,alongX?ang:-ang);
  put(-span/2,alongX?-ang:ang);
  const triG=new THREE.BufferGeometry();
  triG.setAttribute('position',new THREE.BufferAttribute(new Float32Array([0,0,-pd/2, 0,0,pd/2, 0,rise,0]),3));
  triG.computeVertexNormals();
  const tm=new THREE.MeshStandardMaterial({map:TEX.concrete,color:0xa8a296,roughness:.9,side:THREE.DoubleSide});
  tm.envMapIntensity=.3;
  for(const sx of [-1,1]){
    const t=new THREE.Mesh(triG,tm);
    if(alongX){t.position.set(hx+sx*(pw/2+.15),yBase,hz);t.rotation.y=sx*Math.PI/2}
    else{t.position.set(hx,yBase,hz+sx*(pw/2+.15));t.rotation.y=Math.PI/2}
    t.castShadow=true;
    group.add(t);
  }
  if(rng()<.6){
    const ch=addRBox(group,null,hx+(rng()-.5)*pw*.4,0,hz+(alongX?0:(rng()-.5)*pd*.3),.8,rise+1.1,.8,MAT.brick2,false);
    ch.position.y=yBase+rise*.4;
  }
}

function makePorch(group,colliders,hx,fz,liv){
  addBox(group,colliders,hx,0,fz-1.35,4.6,.14,2.4,MAT.concrete2);
  addBox(group,null,hx,0,fz-2.75,4.6,.12,.7,MAT.concrete2);
  addBox(group,null,hx,.1,fz-2.85,4.6,.1,.5,MAT.concrete2);
  for(const px of [hx-2,hx+2])addCyl(group,null,px,.14,fz-2.2,.09,2.3,MAT.wood2);
  addBox(group,null,hx,2.44,fz-1.5,4.9,.14,2.2,MAT.roof);
}

function makeDeadTree(group,colliders,x,z,rng,y=0){
  const h=2.6+rng()*1.8,r=.09+rng()*.09;
  addCyl(group,colliders,x,y,z,r,h,MAT.trunk);
  const nb=2+Math.floor(rng()*2);
  for(let i=0;i<nb;i++){
    const bl=.8+rng()*1.3;
    const br=addCyl(group,null,x,y,z,r*.5,bl,MAT.branch,false);
    br.position.set(x+r*.4,y+h*(.5+rng()*.4),z);
    br.rotation.z=(.5+rng()*.7)*(i%2?1:-1);
    br.rotation.y=rng()*6.28;
  }
}

function makeCar(group,colliders,x,z,rot,y=0){
  const g=new THREE.Group();
  const body=addRBox(g,null,0,0,0,4.2,.72,1.9,randMat([MAT.rust,MAT.metal,MAT.brick2,MAT.dark]),true,.16);
  addRBox(g,null,-.2,.72,0,2.2,.62,1.68,randMat([MAT.dark,MAT.glass]),false,.2);
  for(const [wx,wz] of [[-1.4,.95],[1.4,.95],[-1.4,-.95],[1.4,-.95]]){
    const w=new THREE.Mesh(new THREE.CylinderGeometry(.34,.34,.26,14),MAT.dark);
    w.rotation.z=Math.PI/2;w.position.set(wx,.34,wz);w.castShadow=true;g.add(w);
    const hub=new THREE.Mesh(new THREE.CylinderGeometry(.13,.13,.27,10),MAT.metal);
    hub.rotation.z=Math.PI/2;hub.position.set(wx,.34,wz);g.add(hub);
  }
  for(const bx2 of [2.08,-2.08]){
    const bump=new THREE.Mesh(new RoundedBoxGeometry(.16,.16,1.72,1,.04),MAT.dark);
    bump.position.set(bx2,.28,0);bump.castShadow=true;g.add(bump);
  }
  for(const [lx2,lz2,lm] of [[2.16,.62,MAT.headlight],[2.16,-.62,MAT.headlight],[-2.16,.62,MAT.tail],[-2.16,-.62,MAT.tail]]){
    const lt=new THREE.Mesh(new RoundedBoxGeometry(.05,.09,.13,1,.015),lm);
    lt.position.set(lx2,.55,lz2);g.add(lt);
  }
  g.rotation.z=(Math.random()-.5)*.045;
  g.position.set(x,y,z);g.rotation.y=rot;
  group.add(g);
  const hw=Math.abs(Math.cos(rot))*2.1+Math.abs(Math.sin(rot))*.95;
  const hd=Math.abs(Math.sin(rot))*2.1+Math.abs(Math.cos(rot))*.95;
  const c={min:new THREE.Vector3(x-hw,y,z-hd),max:new THREE.Vector3(x+hw,y+1.4,z+hd),mesh:body};
  body.userData.collider=c;colliders.push(c);
  return g;
}

function makeRubble(group,colliders,breakables,x,z,rng,id,y=0){
  const n=2+Math.floor(rng()*4);
  for(let i=0;i<n;i++){
    const s=.4+rng()*1.1;
    const m=addRBox(group,colliders,x+(rng()-.5)*3.4,y+s*.28,z+(rng()-.5)*3.4,s,s*.7,s,randMat([MAT.concrete,MAT.concrete2,MAT.brick2,MAT.paper]),i===0,.09);
    m.rotation.y=rng()*3;
    m.rotation.z=(rng()-.5)*.2;
  }
  const pile=addBox(group,colliders,x,y,z,1.4,1,1.4,MAT.concrete2,false);
  pile.userData.breakable={hp:3,item:'scrap',id,label:'debris'};
  breakables.push(pile);
  return pile;
}

function makeContainer(group,colliders,containers,x,z,kind,rot,liv,id,y=0){
  const g=new THREE.Group();
  let w,d,h,mat,r=.06;
  if(kind==='fridge'){w=.9;d=.8;h=1.9;mat=MAT.paper;r=.09}
  else if(kind==='crate'){w=1.1;d=1.1;h=.8;mat=MAT.wood2;r=.05}
  else if(kind==='toolbox'){w=1;d=.55;h=.5;mat=MAT.rust;r=.08}
  else if(kind==='safe'){w=.7;d=.7;h=.9;mat=MAT.metal;r=.07}
  else if(kind==='wardrobe'){w=1.1;d=.62;h=2.05;mat=MAT.wood2;r=.05}
  else if(kind==='dumpster'){w=2.4;d=1.4;h=1.5;mat=MAT.dumpster;r=.08}
  else if(kind==='shelf'){w=1.7;d=.42;h=1.15;mat=MAT.wood;r=.04}
  else{w=1.2;d=.55;h=1.5;mat=MAT.wood;r=.04}
  const body=addRBox(g,null,0,0,0,w,h,d,mat,true,r);
  g.position.set(x,y,z);g.rotation.y=rot||0;
  group.add(g);
  const c={min:new THREE.Vector3(x-w/2,y,z-d/2),max:new THREE.Vector3(x+w/2,y+h,z+d/2),mesh:body};
  body.userData.collider=c;colliders.push(c);
  const cont={id,kind,liv,mesh:body,looted:false};
  body.userData.container=cont;
  containers.push(cont);
  return cont;
}

function makeSleepbag(group,x,z,id,rot,y=0){
  const g=new THREE.Group();
  const bag=addRBox(g,null,0,0,0,.82,.2,2.0,MAT.sleepbag,false,.09);
  addRBox(g,null,0,.13,-.72,.58,.14,.4,MAT.pillow,false,.06);
  g.position.set(x,y,z);g.rotation.y=rot||0;
  group.add(g);
  bag.userData.sleep={id};
  return bag;
}

function furnishHouse(group,colliders,containers,breakables,hx,hz,w,d,liv,rng,ck,baseId){
  makeContainer(group,colliders,containers,hx-w/2+1.2,hz-d/2+1.2,'cabinet',0,liv,ck+':c'+baseId+'0');
  if(rng()<.8)makeContainer(group,colliders,containers,hx+w/2-1.3,hz-d/2+1.3,rng()<.5?'fridge':'crate',0,liv,ck+':c'+baseId+'1');
  if(rng()<.5)makeContainer(group,colliders,containers,hx+w*.28,hz+d*.25,rng()<.4?'toolbox':'crate',rng()*3,liv,ck+':c'+baseId+'2');
  if(liv>=7&&rng()<.5)makeContainer(group,colliders,containers,hx-w*.28,hz+d*.2,'safe',rng()*3,liv,ck+':c'+baseId+'3');
  addRBox(group,colliders,hx-w*.3,0,hz+d*.28,1.8,.5,2.6,MAT.wood2,true,.09);
  addRBox(group,null,hx-w*.3,.5,hz+d*.28,1.7,.2,2.4,MAT.paper,false,.09);
  addRBox(group,colliders,hx+w*.28,0,hz-d*.05,1.5,.78,.9,MAT.wood,true,.06);
  if(liv>=5){
    addRBox(group,null,hx+w*.28,.78,hz-d*.05,.5,.16,.4,MAT.paper,false,.05);
    addBox(group,null,hx+w*.28,.222,hz-d*.02,2.6,.02,2.8,MAT.tile,false);
  }
  if(rng()<.55)makeContainer(group,colliders,containers,hx-w*.2,hz-d*.28,'shelf',0,liv,ck+':c'+baseId+'4');
  if(rng()<.45)makeContainer(group,colliders,containers,hx+w*.42,hz+d*.3,'wardrobe',Math.PI/2,liv,ck+':c'+baseId+'5');
  if(liv>=4&&rng()<.55)makeSleepbag(group,hx-w*.32,hz-d*.05,ck+':sb'+baseId,(rng()-.5)*.5);
  if(rng()<.6)makeRubble(group,colliders,breakables,hx+(rng()-.5)*w*.5,hz+(rng()-.5)*d*.4,rng,ck+':f'+baseId);
  if(liv<=3&&rng()<.5)addBox(group,null,hx+(rng()-.5)*w*.5,0,hz+d*.1,.9,.9,.9,MAT.blood,false);
}

function buildHouse(group,colliders,containers,breakables,spawns,houses,hx,hz,w,d,liv,rng,ck,suf,burned){
  const floors=rng()<.3?2:1;
  const wallMats=burned?[MAT.charred]:[MAT.concrete,MAT.brick,MAT.concrete2,MAT.brick2,MAT.plaster,MAT.plaster];
  const wm=wallMats[Math.floor(rng()*wallMats.length)];
  const hgt=3.1;
  addBox(group,colliders,hx,0,hz,w,.22,d,MAT.interior);
  const doorW=2.1,winW=1.8,winY=1.05;
  const fz=hz-d/2;
  wallWithGaps(group,colliders,'x',fz,hx-w/2,hx+w/2,0,hgt,.35,wm,[[hx-doorW/2,hx+doorW/2,2.2]],breakables,ck+':h'+suf+'a');
  const backGaps=rng()<.6?[[hx-.95,hx+.95,2.2],[hx+winW*.8,hx+winW*.8+winW,winY]]:[[hx-winW/2,hx+winW/2,winY],[hx+1,hx+1+winW,winY]];
  wallWithGaps(group,colliders,'x',hz+d/2,hx-w/2,hx+w/2,0,hgt,.35,wm,backGaps,breakables,ck+':h'+suf+'b');
  wallWithGaps(group,colliders,'z',hx-w/2,hz-d/2,hz+d/2,0,hgt,.35,wm,rng()<.5?[[hz-.9,hz+.9,winY]]:(rng()<.45?[[hz-.95,hz+.95,2.2]]:[]),breakables,ck+':h'+suf+'c');
  const rightGaps=rng()<.35?[[hz-2.4,hz-2.4+winW,winY],[hz+.9,hz+.9+doorW,2.2]]:[[hz-2.2,hz-2.2+winW,winY]];
  wallWithGaps(group,colliders,'z',hx+w/2,hz-d/2,hz+d/2,0,hgt,.35,wm,rightGaps,breakables,ck+':h'+suf+'d');
  const hasPorch=!burned&&liv>=4&&rng()<.7;
  if(hasPorch)makePorch(group,colliders,hx,fz,liv);
  if(floors===2){
    wallWithGaps(group,colliders,'x',hz+d/2-.35,hx-w/2+1,hx+w/2-1,hgt+.5,hgt,.3,wm,[[hx-1.2,hx+1.2,winY]],breakables,ck+':h'+suf+'e');
  }
  const collapsed=burned&&rng()<.6;
  if(collapsed){
    makeRubble(group,colliders,breakables,hx,hz,rng,ck+':col'+suf);
    addBox(group,null,hx,hgt-.4,hz+d*.2,w*.7,.3,.5,MAT.wood2,false);
  } else {
    makeRoof(group,hx,hz,w,d,floors===2?hgt*2+.72:hgt+.22,burned?MAT.charred:MAT.roof,rng);
  }
  if(rng()<.45&&!burned&&!hasPorch){
    const fy=fz-2.9;
    wallWithGaps(group,colliders,'x',fy,hx-w/2-1,hx+w/2+1,0,.9,.12,MAT.wood2,[[hx-1.3,hx+1.3,.9]],breakables,ck+':fe'+suf,3);
    if(rng()<.7){
      addBox(group,null,hx,0,fy+1.2,1.4,.06,1.8,MAT.concrete2,false);
      addBox(group,null,hx,0,fy+2.4,1.4,.06,1,MAT.concrete2,false);
    }
  }
  let gi=0;
  for(const gx of [hx-winW/2-.2,hx+winW/2+.2]){
    const gm=(liv>=8&&rng()<.6)?MAT.winLit:MAT.glass;
    const gl=addBox(group,null,gx,winY,fz,winW*.9,1.3,.06,gm,false);
    if(burned||rng()<.35)gl.visible=false;
    else{gl.userData.breakable={hp:1,item:'scrap',id:ck+':g'+suf+(gi++),label:'window'};breakables.push(gl)}
  }
  furnishHouse(group,colliders,containers,breakables,hx,hz,w,d,liv,rng,ck,suf);
  houses.push({min:new THREE.Vector3(hx-w/2,0,hz-d/2),max:new THREE.Vector3(hx+w/2,(floors===2?hgt*2:hgt)+2,hz+d/2),liv});
  const sn=1+Math.floor(rng()*2);
  for(let i=0;i<sn;i++)spawns.push(new THREE.Vector3(hx+(rng()-.5)*w,0,fz-3-rng()*4));
}

function genParking(group,colliders,containers,spawns,breakables,cx,cz,inner,rng,ck){
  for(let row=0;row<2;row++){
    const z=cz+(row?4.5:-4.5);
    for(let i=0;i<4;i++){
      const px=cx-10.5+i*7;
      if(rng()<.75)makeCar(group,colliders,px+(rng()-.5)*1.2,z,(rng()<.5?0:Math.PI)+(rng()-.5)*.12);
      addBox(group,null,px-3.5,.03,z,3.2,.02,.16,MAT.dash,false);
    }
  }
  if(rng()<.75)makeContainer(group,colliders,containers,cx+inner*.3,cz+inner*.26,'dumpster',(rng()-.5)*.5,2+Math.floor(rng()*4),ck+':pk0');
  if(rng()<.6)makeContainer(group,colliders,containers,cx-inner*.32,cz+inner*.28,rng()<.5?'toolbox':'crate',rng()*3,3+Math.floor(rng()*4),ck+':pk1');
  if(rng()<.55)makeRubble(group,colliders,breakables,cx+(rng()-.5)*inner*.5,cz+(rng()-.5)*inner*.5,rng,ck+':pk2');
  if(rng()<.4)makeDeadTree(group,colliders,cx-inner*.38,cz-inner*.3,rng);
  spawns.push(new THREE.Vector3(cx,0,cz+9));
}

function genGasStation(group,colliders,containers,spawns,breakables,cx,cz,inner,rng,ck){
  const gx=cx-inner*.15,gz=cz-inner*.12;
  const pw=13,pd=9,ph=4.6;
  for(const px of [-1,1])for(const pz of [-1,1])
    addCyl(group,colliders,gx+px*(pw/2-1),0,gz+pz*(pd/2-1),.28,ph,MAT.concrete2);
  addBox(group,null,gx,ph,gz,pw+1.4,.5,pd+1.4,MAT.concrete2,false);
  addBox(group,null,gx,ph+.5,gz,pw+1.4,.14,pd+1.4,MAT.rust,false);
  for(let i=0;i<3;i++){
    if(rng()<.85){
      const px=gx-4+i*4;
      addRBox(group,colliders,px,0,gz,1,1.7,.7,MAT.rust,true,.06);
      addBox(group,null,px,1.7,gz,.9,.3,.6,MAT.dark,false);
    }
  }
  const kx=cx+inner*.22,kz=cz+inner*.18,kw=8,kd=6,hgt=3.2;
  addBox(group,colliders,kx,0,kz,kw,.2,kd,MAT.interior);
  wallWithGaps(group,colliders,'x',kz-kd/2,kx-kw/2,kx+kw/2,0,hgt,.3,MAT.concrete2,[[kx-1.2,kx+1.2,2.2],[kx+2.2,kx+4,1.1]],breakables,ck+':gsa');
  wallWithGaps(group,colliders,'x',kz+kd/2,kx-kw/2,kx+kw/2,0,hgt,.3,MAT.concrete2,[[kx-2.6,kx-.8,1.1],[kx+1,kx+2.8,1.1]],breakables,ck+':gsb');
  wallWithGaps(group,colliders,'z',kx-kw/2,kz-kd/2,kz+kd/2,0,hgt,.3,MAT.concrete2,[],breakables,ck+':gsc');
  wallWithGaps(group,colliders,'z',kx+kw/2,kz-kd/2,kz+kd/2,0,hgt,.3,MAT.concrete2,[[kz-1.5,kz+1.5,1.1]],breakables,ck+':gsd');
  makeRoof(group,kx,kz,kw,kd,hgt+.18,MAT.concrete2,rng);
  makeContainer(group,colliders,containers,kx-kw*.25,kz+kd*.15,'shelf',0,5+Math.floor(rng()*5),ck+':gs0');
  makeContainer(group,colliders,containers,kx+kw*.25,kz-kd*.2,rng()<.5?'fridge':'crate',0,4+Math.floor(rng()*5),ck+':gs1');
  if(rng()<.65)makeCar(group,colliders,gx+(rng()-.5)*6,gz+pd/2+3.5,rng()<.5?0:Math.PI);
  if(rng()<.5)makeRubble(group,colliders,breakables,gx-pw/2-2,gz+2,rng,ck+':gs2');
  spawns.push(new THREE.Vector3(gx,0,gz-pd/2-3));
}

function genPlayground(group,colliders,containers,spawns,breakables,cx,cz,inner,rng,ck){
  const px=cx-inner*.14,pz=cz-inner*.08;
  const sand=addBox(group,null,px,.02,pz,14,.1,10,MAT.sand,false);
  sand.castShadow=false;
  const sx=px-4.5,sz=pz;
  for(const off of [-1.6,1.6]){
    addCyl(group,colliders,sx+off,0,sz-1,.06,2.4,MAT.metal);
    addCyl(group,colliders,sx+off,0,sz+1,.06,2.4,MAT.metal);
  }
  const bar=new THREE.Mesh(new THREE.CylinderGeometry(.055,.055,3.6,8),MAT.metal);
  bar.rotation.x=Math.PI/2;bar.position.set(sx,2.4,sz);bar.castShadow=true;group.add(bar);
  for(const czo of [-.9,.9]){
    for(const cxo of [-.25,.25]){
      const ch=new THREE.Mesh(new THREE.BoxGeometry(.018,1.82,.018),MAT.metal);
      ch.position.set(sx+cxo,1.49,sz+czo);group.add(ch);
    }
    const seat=new THREE.Mesh(new THREE.BoxGeometry(.55,.045,.22),MAT.wood2);
    seat.position.set(sx,.58,sz+czo);seat.castShadow=true;group.add(seat);
  }
  const lx=px+4,lz=pz-2;
  addBox(group,colliders,lx,1.5,lz,1.8,.14,1.8,MAT.wood2);
  for(const [ox2,oz2] of [[-.7,-.7],[.7,-.7],[-.7,.7],[.7,.7]])
    addCyl(group,colliders,lx+ox2,0,lz+oz2,.06,1.5,MAT.metal);
  const ramp=addBox(group,null,lx+1.9,1.05,lz,2.8,.08,1,MAT.metal,false);
  ramp.rotation.z=-.5;
  const mx=px+3.5,mz=pz+3.2;
  addCyl(group,colliders,mx,0,mz,.14,.9,MAT.metal);
  const disc=new THREE.Mesh(new THREE.CylinderGeometry(1.5,1.5,.12,20),MAT.metal);
  disc.position.set(mx,.96,mz);disc.castShadow=true;group.add(disc);
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2;
    const hb=new THREE.Mesh(new THREE.CylinderGeometry(.03,.03,.8,6),MAT.metal);
    hb.position.set(mx+Math.cos(a)*1.1,1.3,mz+Math.sin(a)*1.1);group.add(hb);
  }
  if(rng()<.7)makeContainer(group,colliders,containers,px+(rng()-.5)*8,pz+6.5,'crate',rng()*3,2+Math.floor(rng()*5),ck+':pg0');
  makeDeadTree(group,colliders,px+8,pz-4,rng);
  if(rng()<.5)makeRubble(group,colliders,breakables,px-6,pz+5,rng,ck+':pg1');
  spawns.push(new THREE.Vector3(px,0,pz+7));
}

function genConstruction(group,colliders,containers,spawns,breakables,cx,cz,inner,rng,ck){
  const px=cx-inner*.12,pz=cz;
  addBox(group,colliders,px,0,pz,12,.4,10,MAT.concrete2);
  for(let i=0;i<6;i++)addCyl(group,colliders,px-5+i*2,.4,pz-3+rng()*6,.05,1.5+rng()*1.5,MAT.rust);
  for(let i=0;i<3;i++){
    const pile=new THREE.Mesh(new THREE.SphereGeometry(1.6+rng(),10,7),MAT.dirt);
    pile.position.set(px+9+(rng()-.5)*5,-.4,pz+(rng()-.5)*12);
    pile.scale.y=.55;pile.castShadow=true;pile.receiveShadow=true;group.add(pile);
  }
  const sx=px-9,sz2=pz-2;
  for(const ox2 of [-1.4,1.4])for(const oz2 of [-1.4,1.4])
    addCyl(group,colliders,sx+ox2,0,sz2+oz2,.06,6,MAT.rust);
  for(let l=0;l<3;l++){
    addBox(group,null,sx,1.8+l*1.8,sz2,3.4,.1,3.4,MAT.wood2,false);
    addBox(group,null,sx,2.3+l*1.8,sz2-1.72,3.4,.08,.08,MAT.rust,false);
  }
  const mx=px+2,mz=pz+7;
  addCyl(group,colliders,mx,0,mz,.5,1,MAT.rust);
  const drum=new THREE.Mesh(new THREE.CylinderGeometry(1.1,.7,1.6,12),MAT.rust);
  drum.position.set(mx,1.9,mz);drum.rotation.z=.7;drum.castShadow=true;group.add(drum);
  for(let i=0;i<3;i++){
    const m2=addRBox(group,colliders,px+6.5+i*2,0,pz-4,1.2,.5,.6,MAT.concrete2,true,.05);
    m2.userData.breakable={hp:3,item:'brick',id:ck+':cs'+i,label:'materials'};
    breakables.push(m2);
  }
  if(rng()<.75)makeContainer(group,colliders,containers,px-4,pz+6,'toolbox',rng()*3,4+Math.floor(rng()*4),ck+':cs0');
  if(rng()<.55)makeContainer(group,colliders,containers,px+7,pz+2,'dumpster',(rng()-.5)*.6,2+Math.floor(rng()*4),ck+':cs1');
  if(rng()<.5)makeCar(group,colliders,px-2,pz-7.5,rng()<.5?0:Math.PI);
  spawns.push(new THREE.Vector3(px,0,pz+9));
}

function genPark(group,colliders,containers,spawns,breakables,cx,cz,inner,rng,ck){
  const geo=new THREE.PlaneGeometry(inner,inner,16,16);
  geo.rotateX(-Math.PI/2);
  const pa=geo.attributes.position;
  for(let i=0;i<pa.count;i++)pa.setY(i,groundH(cx+pa.getX(i),cz+pa.getZ(i))+.02);
  geo.computeVertexNormals();
  const ter=new THREE.Mesh(geo,MAT.grass);
  ter.position.set(cx,0,cz);
  ter.receiveShadow=true;
  group.add(ter);
  for(let i=0;i<14;i++){
    const x=cx+(rng()-.5)*inner*.85,z=cz+(rng()-.5)*inner*.85,gy=groundH(x,z);
    for(const a of [0,Math.PI/2]){
      const p=new THREE.Mesh(new THREE.PlaneGeometry(1,.6),MAT.tuft);
      p.position.set(x,gy+.28,z);p.rotation.y=a+rng();
      group.add(p);
    }
  }
  const n=3+Math.floor(rng()*4);
  for(let i=0;i<n;i++){
    const x=cx+(rng()-.5)*inner*.8,z=cz+(rng()-.5)*inner*.8;
    makeDeadTree(group,colliders,x,z,rng,groundH(x,z));
  }
  for(let i=0;i<3;i++){
    const x=cx+(rng()-.5)*inner*.7,z=cz+(rng()-.5)*inner*.7,gy=groundH(x,z);
    addBox(group,colliders,x,gy,z,2.2,.5,.55,MAT.wood2);
    addCyl(group,null,x-1,gy,z-.18,.07,.48,MAT.wood2,false);
    addCyl(group,null,x+1,gy,z-.18,.07,.48,MAT.wood2,false);
  }
  if(rng()<.75)makeContainer(group,colliders,containers,cx+(rng()-.5)*16,cz+(rng()-.5)*16,'crate',rng()*3,2+Math.floor(rng()*5),ck+':pc0',groundH(cx,cz));
  if(rng()<.5)makeRubble(group,colliders,breakables,cx+(rng()-.5)*14,cz+(rng()-.5)*14,rng,ck+':pr0',groundH(cx,cz));
  if(rng()<.55)makeCar(group,colliders,cx+(rng()-.5)*20,cz+(rng()-.5)*20,rng()*6.28,groundH(cx,cz));
  spawns.push(new THREE.Vector3(cx,groundH(cx,cz),cz));
}

function genIndustrial(group,colliders,containers,spawns,breakables,cx,cz,inner,ox,oz,rng,ck){
  const hw=14+rng()*8,hd=12+rng()*8,hgt=5.2;
  const wx=cx+(rng()-.5)*6,wz=cz+(rng()-.5)*6;
  const wm=rng()<.5?MAT.concrete2:MAT.brick2;
  const dw=4;
  addBox(group,colliders,wx-(hw+dw)/4,0,wz-hd/2,(hw-dw)/2,hgt,.3,wm);
  addBox(group,colliders,wx+(hw+dw)/4,0,wz-hd/2,(hw-dw)/2,hgt,.3,wm);
  addBox(group,colliders,wx,hgt-1.4,wz-hd/2,dw,1.4,.3,wm);
  addBox(group,colliders,wx,0,wz+hd/2,hw,hgt,.3,wm);
  addBox(group,colliders,wx-hw/2,0,wz,.3,hgt,hd,wm);
  addBox(group,colliders,wx+hw/2,0,wz,.3,hgt,hd,wm);
  const rpr=rng();
  if(rpr<.7)addBox(group,null,wx,hgt,wz,hw+.5,.28,hd*.5,MAT.concrete2);
  if(rpr<.4)addBox(group,null,wx,hgt,wz+hd*.25,hw*.5,.28,hd*.5,MAT.concrete2);
  makeContainer(group,colliders,containers,wx-hw*.25,wz-hd*.2,'toolbox',rng()*3,4+Math.floor(rng()*4),ck+':ic0');
  makeContainer(group,colliders,containers,wx+hw*.2,wz+hd*.15,'crate',rng()*3,3+Math.floor(rng()*4),ck+':ic1');
  if(rng()<.6)makeContainer(group,colliders,containers,wx+hw*.3,wz-hd*.3,'safe',rng()*3,5+Math.floor(rng()*4),ck+':ic2');
  for(let i=0;i<4;i++)if(rng()<.7)addCyl(group,colliders,wx+(rng()-.5)*hw*.7,0,wz+(rng()-.5)*hd*.7,.42,1.1,rng()<.5?MAT.rust:MAT.metal);
  const ns=2+Math.floor(rng()*3);
  for(let i=0;i<ns;i++){
    const x=cx+(rng()-.5)*(inner-16),z=cz+(rng()-.5)*(inner-16);
    const layers=1+Math.floor(rng()*2),cm=randMat([MAT.rustmetal,MAT.rustmetal,MAT.metal,MAT.ship]);
    for(let j=0;j<layers;j++)addRBox(group,colliders,x+(rng()-.5)*.3,j*2.62,z+(rng()-.5)*.3,6.1,2.6,2.5,cm,j===0,.12);
  }
  if(rng()<.6)makeRubble(group,colliders,breakables,cx+(rng()-.5)*inner*.5,cz+(rng()-.5)*inner*.5,rng,ck+':ir0');
  if(rng()<.5)makeDeadTree(group,colliders,ox+6+rng()*4,oz+6+rng()*4,rng);
  spawns.push(new THREE.Vector3(wx+dw,0,wz-hd/2-3));
}

function genDowntown(group,colliders,containers,spawns,breakables,cx,cz,inner,rng,ck){
  const tw=10+rng()*8,td=10+rng()*8,floors=2+Math.floor(rng()*3),fh=3.4;
  const wx=cx+(rng()-.5)*6,wz=cz+(rng()-.5)*6;
  const wm=rng()<.5?MAT.concrete:MAT.brick2;
  for(let f=0;f<floors;f++){
    const y=f*fh;
    addBox(group,colliders,wx,y,wz,tw,.28,td,MAT.concrete2);
    for(const px of [-1,1])for(const pz of [-1,1])
      addBox(group,colliders,wx+px*(tw/2-.45),y,wz+pz*(td/2-.45),.9,fh,.9,wm);
    wallWithGaps(group,colliders,'x',wz-td/2,wx-tw/2,wx+tw/2,y+.28,fh-.28,.35,wm,[[wx-1.7,wx+1.7,1.1]],breakables,ck+':t'+f+'a');
    wallWithGaps(group,colliders,'x',wz+td/2,wx-tw/2,wx+tw/2,y+.28,fh-.28,.35,wm,[[wx-1.7,wx+1.7,1.1]],breakables,ck+':t'+f+'b');
    wallWithGaps(group,colliders,'z',wx-tw/2,wz-td/2,wz+td/2,y+.28,fh-.28,.35,wm,rng()<.5?[[wz-1.7,wz+1.7,1.1]]:[],breakables,ck+':t'+f+'c');
  }
  addBox(group,null,wx,floors*fh,wz,tw+.6,.3,td+.6,MAT.concrete2);
  if(rng()<.7)addRBox(group,null,wx+(rng()-.5)*tw*.4,floors*fh+.3,wz+(rng()-.5)*td*.4,1.6,1,1.2,MAT.concrete2,false,.08);
  makeRubble(group,colliders,breakables,wx+tw/2+2.2,wz,rng,ck+':tr0');
  makeRubble(group,colliders,breakables,wx-tw/2-2,wz+3,rng,ck+':tr1');
  if(rng()<.65)makeContainer(group,colliders,containers,wx+2.5,wz-3,rng()<.5?'crate':'toolbox',rng()*3,3+Math.floor(rng()*5),ck+':tc0');
  if(rng()<.5)makeCar(group,colliders,wx+tw/2+5,wz-4,rng()*6.28);
  spawns.push(new THREE.Vector3(wx,0,wz-td/2-4));
}

function genSettlement(group,colliders,containers,spawns,breakables,fires,cx,cz,inner,ox,oz,rng,ck){
  addBox(group,colliders,cx,-.02,cz,inner+.4,.12,inner+.4,MAT.sidewalk);
  const names=['Ellie','Marcus','Ruth','Dmitri','Sana','Cole','Yara','Bennett'];
  const fireX=cx+(rng()-.5)*6,fireZ=cz+(rng()-.5)*6;
  for(let i=0;i<8;i++){
    const a=i/8*Math.PI*2;
    const st=addRBox(group,colliders,fireX+Math.cos(a)*.62,.09,fireZ+Math.sin(a)*.62,.3,.2,.24,MAT.concrete2,true,.05);
    st.rotation.y=a;
  }
  const log1=addCyl(group,null,fireX,.14,fireZ,.07,1.0,MAT.charred,false);
  log1.rotation.z=Math.PI/2;log1.rotation.y=rng()*3;
  const log2=addCyl(group,null,fireX,.14,fireZ,.07,1.0,MAT.charred,false);
  log2.rotation.z=Math.PI/2;log2.rotation.y=log1.rotation.y+1.2;
  const ember=new THREE.Mesh(new THREE.ConeGeometry(.32,.75,7),MAT.ember);
  ember.position.set(fireX,.42,fireZ);group.add(ember);
  const fl=new THREE.PointLight(0xff7a30,2.4,15,1.6);
  fl.position.set(fireX,1.1,fireZ);group.add(fl);
  fires.push({light:fl,ember,phase:rng()*10});
  const nH=2+Math.floor(rng()*2);
  for(let i=0;i<nH;i++){
    const w=8+rng()*5,d=8+rng()*4;
    const ang=i/nH*Math.PI*2+rng();
    const hx=fireX+Math.cos(ang)*(11+rng()*5),hz=fireZ+Math.sin(ang)*(11+rng()*5);
    buildHouse(group,colliders,containers,breakables,spawns,houses,clamp(hx,ox+ROADHALF+w/2+2,ox+B-ROADHALF-w/2-2),clamp(hz,oz+ROADHALF+d/2+2,oz+B-ROADHALF-d/2-2),w,d,1+Math.floor(rng()*3),rng,ck+':s'+i,'s'+i,rng()<.5);
  }
  const nT=1+Math.floor(rng()*2);
  for(let i=0;i<nT;i++){
    const tx=fireX+(rng()-.5)*9,tz=fireZ+(rng()-.5)*9,ta=rng()*Math.PI;
    const t1=new THREE.Mesh(new THREE.PlaneGeometry(2.6,2.2),MAT.tent);
    t1.position.set(tx,1,tz);t1.rotation.y=ta;t1.rotation.x=-Math.PI/2.6;t1.castShadow=true;group.add(t1);
    const t2=t1.clone();t2.rotation.x=Math.PI/2.6;t2.position.y=1;group.add(t2);
    makeSleepbag(group,tx,tz,ck+':tent'+i,ta+Math.PI/2);
  }
  for(let i=0;i<2;i++)if(rng()<.8)makeContainer(group,colliders,containers,fireX+(rng()-.5)*10,fireZ+(rng()-.5)*10,rng()<.5?'crate':'shelf',rng()*3,6+Math.floor(rng()*4),ck+':sc'+i);
  const nB=4+Math.floor(rng()*4);
  for(let i=0;i<nB;i++){
    const a=i/nB*Math.PI*2+rng()*.4;
    const bx2=fireX+Math.cos(a)*(7+rng()*4),bz2=fireZ+Math.sin(a)*(7+rng()*4);
    const bar=addRBox(group,colliders,bx2,.75,bz2,.22,1.5,2.2,MAT.wood2,true,.06);
    bar.rotation.y=a+Math.PI/2;
  }
  const nS=2+Math.floor(rng()*2);
  for(let i=0;i<nS;i++){
    const sv=new Survivor(new THREE.Vector3(fireX+(rng()-.5)*7,0,fireZ+(rng()-.5)*7),names[Math.floor(rng()*names.length)]);
    sv.chunk=ck;survivors.push(sv);
  }
  spawns.push(new THREE.Vector3(fireX+8,0,fireZ+8));
}

function genBlock(bx,bz){
  const ck=bx+','+bz;
  const rng=rngFor(world.seed,'blk:'+ck);
  const group=new THREE.Group();
  const colliders=[],containers=[],spawns=[],breakables=[],houses=[],fires=[];
  const ox=bx*B,oz=bz*B;
  const inner=B-ROADHALF*2;
  const cx=ox+B/2,cz=oz+B/2;
  for(let i=0;i<10;i++){
    const dx=ox+4+i*4.2;
    const d1=new THREE.Mesh(new THREE.PlaneGeometry(.35,2.6),MAT.dash);
    d1.rotation.x=-Math.PI/2;d1.position.set(dx,.02,oz);
    group.add(d1);
    const d2=new THREE.Mesh(new THREE.PlaneGeometry(2.6,.35),MAT.dash);
    d2.rotation.x=-Math.PI/2;d2.position.set(ox,.02,dx);
    group.add(d2);
  }
  for(let i=0;i<2;i++){
    const atCorner=i===0;
    const lx=atCorner?ox+ROADHALF+1.5:ox+B-ROADHALF-1.5;
    const lz=atCorner?oz+ROADHALF+1.5:oz+B-ROADHALF-1.5;
    addCyl(group,null,lx,0,lz,.09,4.8,MAT.metal,false);
    const arm=addBox(group,null,lx,4.55,lz-1,.1,.1,1.9,MAT.metal,false);
    if(!atCorner)arm.rotation.y=Math.PI;
    const lamp=addBox(group,null,lx,4.35,lz-1.8,.5,.12,.3,MAT.lampGlow,false);
    lamp.rotation.y=0;
  }
  const dist=districtAt(bx,bz);
  if(dist.type==='park'){
    genPark(group,colliders,containers,spawns,breakables,cx,cz,inner,rng,ck);
  } else {
    addBox(group,colliders,cx,-.02,cz,inner+.4,.12,inner+.4,MAT.sidewalk);
    if(dist.type==='industrial'){
      genIndustrial(group,colliders,containers,spawns,breakables,cx,cz,inner,ox,oz,rng,ck);
    } else if(dist.type==='downtown'){
      genDowntown(group,colliders,containers,spawns,breakables,cx,cz,inner,rng,ck);
    } else {
    const r=rng();
    if(r<.36){
      const w=14+rng()*11,d=13+rng()*9;
      const hx=cx+(rng()-.5)*(inner-w-6)*.5,hz=cz+(rng()-.5)*(inner-d-6)*.5;
      buildHouse(group,colliders,containers,breakables,spawns,houses,hx,hz,w,d,1+Math.floor(rng()*10),rng,ck,'1',rng()<.16);
    } else if(r<.48){
      const w1=9+rng()*4,d1=11+rng()*6,w2=9+rng()*4,d2=11+rng()*6;
      buildHouse(group,colliders,containers,breakables,spawns,houses,cx-inner*.22,cz+(rng()-.5)*4,w1,d1,1+Math.floor(rng()*10),rng,ck,'1',rng()<.16);
      buildHouse(group,colliders,containers,breakables,spawns,houses,cx+inner*.22,cz+(rng()-.5)*4,w2,d2,1+Math.floor(rng()*10),rng,ck,'2',rng()<.16);
    } else if(r<.57){
      genParking(group,colliders,containers,spawns,breakables,cx,cz,inner,rng,ck);
    } else if(r<.66){
      genGasStation(group,colliders,containers,spawns,breakables,cx,cz,inner,rng,ck);
    } else if(r<.75){
      genPlayground(group,colliders,containers,spawns,breakables,cx,cz,inner,rng,ck);
    } else if(r<.84){
      genConstruction(group,colliders,containers,spawns,breakables,cx,cz,inner,rng,ck);
    } else if(r<.93){
      const n=2+Math.floor(rng()*3);
      for(let i=0;i<n;i++){
        const rw=8+rng()*10,rd=8+rng()*10;
        const rx=cx+(rng()-.5)*(inner-rw),rz=cz+(rng()-.5)*(inner-rd);
        const rh=3+rng()*8;
        addBox(group,colliders,rx,0,rz,rw,rh,rd,randMat([MAT.concrete2,MAT.brick2]));
        makeRubble(group,colliders,breakables,rx+rw/2+2,rz,rng,ck+':r'+i);
      }
      if(rng()<.6)makeCar(group,colliders,cx+(rng()-.5)*20,oz+ROADHALF+3,rng()*6.28);
      if(rng()<.7)makeDeadTree(group,colliders,cx+(rng()-.5)*inner*.6,cz+(rng()-.5)*inner*.6,rng);
      spawns.push(new THREE.Vector3(cx,0,cz));
    } else if(r<.965){
      const nc=1+Math.floor(rng()*3);
      for(let i=0;i<nc;i++)makeCar(group,colliders,cx+(rng()-.5)*(inner-8),cz+(rng()-.5)*(inner-8),rng()*6.28);
      makeRubble(group,colliders,breakables,cx+(rng()-.5)*10,cz+(rng()-.5)*10,rng,ck+':r0');
      if(rng()<.5)makeRubble(group,colliders,breakables,cx+(rng()-.5)*14,cz+(rng()-.5)*14,rng,ck+':r1');
      if(rng()<.4)makeContainer(group,colliders,containers,cx+(rng()-.5)*12,cz+(rng()-.5)*12,'crate',rng()*3,1+Math.floor(rng()*4),ck+':c0');
      for(let i=0;i<2;i++)if(rng()<.6)makeDeadTree(group,colliders,cx+(rng()-.5)*inner*.7,cz+(rng()-.5)*inner*.7,rng);
      spawns.push(new THREE.Vector3(cx+(rng()-.5)*10,0,cz+(rng()-.5)*10));
      if(rng()<.5){
        addCyl(group,colliders,cx+6,0,cz+6,.12,3.4,MAT.wood);
        addBox(group,null,cx+6,3.4,cz+6,3.4,.15,.5,MAT.wood2,false);
      }
    } else {
      genSettlement(group,colliders,containers,spawns,breakables,fires,cx,cz,inner,ox,oz,rng,ck);
    }
    }
  }
  for(const [id,blk] of placed){
    if(blk.ck===ck){
      const m=addRBox(group,colliders,blk.x,blk.y,blk.z,1,1,1,MAT.brick,true,.07);
      m.userData.breakable={hp:2,item:'brick',id:'p:'+id};
      breakables.push(m);
    }
  }
  for(const c of containers){if(looted.has(c.id)){c.looted=true;c.mesh.material=MAT.lootOpen}}
  for(const br of breakables){
    if(broken.has(br.userData.breakable.id)){
      br.visible=false;
      if(br.userData.collider){const i2=colliders.indexOf(br.userData.collider);if(i2>=0)colliders.splice(i2,1)}
    }
  }
  scene.add(group);
  return {group,colliders,containers,spawns,breakables,houses};
}

function disposeGroup(g){
  g.traverse(o=>{if(o.geometry)o.geometry.dispose()});
}

function updateChunks(){
  const pbx=Math.floor(player.pos.x/B),pbz=Math.floor(player.pos.z/B);
  for(let dx=-VIEW;dx<=VIEW;dx++)for(let dz=-VIEW;dz<=VIEW;dz++){
    const bx=pbx+dx,bz=pbz+dz,k=bx+','+bz;
    if(!chunks.has(k))chunks.set(k,genBlock(bx,bz));
  }
  for(const [k,c] of chunks){
    const [x,z]=k.split(',').map(Number);
    if(Math.abs(x-pbx)>VIEW+1||Math.abs(z-pbz)>VIEW+1){
      scene.remove(c.group);disposeGroup(c.group);chunks.delete(k);
      survivors=survivors.filter(s=>{if(s.chunk===k){scene.remove(s.group);return false}return true});
    }
  }
}

function nearColliders(){
  const out=[];
  const pbx=Math.floor(player.pos.x/B),pbz=Math.floor(player.pos.z/B);
  for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
    const c=chunks.get((pbx+dx)+','+(pbz+dz));
    if(c)out.push(...c.colliders);
  }
  return out;
}

const PR=.35,PH=1.75,EYE=1.62;
function moveAxis(pos,vel,delta,axis,colliders){
  pos[axis]+=delta;
  for(const c of colliders){
    if(pos.x-PR<c.max.x&&pos.x+PR>c.min.x&&pos.y<c.max.y&&pos.y+PH>c.min.y&&pos.z-PR<c.max.z&&pos.z+PR>c.min.z){
      if(axis==='x'){
        const step=c.max.y-pos.y;
        if(step>0&&step<=.38&&vel.y<=.01){pos.y=c.max.y;player.onGround=true;continue}
        pos.x=delta>0?c.min.x-PR-.001:c.max.x+PR+.001;
      }
      else if(axis==='z'){
        const step=c.max.y-pos.y;
        if(step>0&&step<=.38&&vel.y<=.01){pos.y=c.max.y;player.onGround=true;continue}
        pos.z=delta>0?c.min.z-PR-.001:c.max.z+PR+.001;
      }
      else{
        if(delta<=0){pos.y=c.max.y;vel.y=0;player.onGround=true}
        else{pos.y=c.min.y-PH-.001;vel.y=0}
      }
    }
  }
}

function updatePlayer(dt){
  if(player.dead)return;
  const sprint=keys['ShiftLeft']||keys['ShiftRight'];
  const speed=(sprint?7.2:4.4)*(player.hunger<15?.65:1);
  const fwd=new THREE.Vector3(-Math.sin(player.yaw),0,-Math.cos(player.yaw));
  const right=new THREE.Vector3(-fwd.z,0,fwd.x);
  const move=new THREE.Vector3();
  if(keys['KeyW'])move.add(fwd);
  if(keys['KeyS'])move.sub(fwd);
  if(keys['KeyD'])move.add(right);
  if(keys['KeyA'])move.sub(right);
  if(move.lengthSq()>0)move.normalize().multiplyScalar(speed);
  const acc=player.onGround?14:4;
  player.vel.x+=(move.x-player.vel.x)*Math.min(1,acc*dt);
  player.vel.z+=(move.z-player.vel.z)*Math.min(1,acc*dt);
  player.vel.y-=GRAV*dt;
  if(keys['Space']&&player.onGround){player.vel.y=JUMP;player.onGround=false}
  const colliders=nearColliders();
  const prevY=player.vel.y;
  player.onGround=false;
  moveAxis(player.pos,player.vel,player.vel.x*dt,'x',colliders);
  moveAxis(player.pos,player.vel,player.vel.z*dt,'z',colliders);
  moveAxis(player.pos,player.vel,player.vel.y*dt,'y',colliders);
  const gh=groundH(player.pos.x,player.pos.z);
  if(player.pos.y<=gh){player.pos.y=gh;player.vel.y=0;player.onGround=true}
  if(player.vel.y===0&&prevY<-13&&world.mode!=='freeroam'&&world.mode!=='sandbox'){
    const dmg=Math.floor((-prevY-13)*4);
    if(dmg>0)damagePlayer(dmg,'the fall');
  }
  const hspeed=Math.hypot(player.vel.x,player.vel.z);
  if(player.onGround&&hspeed>.5)walkCycle+=dt*hspeed*1.6;
  const moving=move.lengthSq()>0&&sprint;
  const targetFov=moving?83:75;
  camera.fov+=(targetFov-camera.fov)*Math.min(1,dt*7);
  camera.updateProjectionMatrix();
  const nowMs=performance.now();
  camera.position.set(player.pos.x,player.pos.y+EYE+Math.sin(walkCycle*2)*.035*Math.min(1,hspeed/4)+Math.sin(nowMs/850)*.008,player.pos.z);
  camera.rotation.set(0,0,0);
  camera.rotateY(player.yaw+Math.sin(nowMs/1300)*.0011);
  camera.rotateX(player.pitch+Math.sin(nowMs/1050)*.0009);
  if(bodyGroup){
    bodyGroup.visible=true;
    bodyGroup.position.set(player.pos.x,player.pos.y+Math.sin(walkCycle*2)*.02*Math.min(1,hspeed/4),player.pos.z);
    bodyGroup.rotation.y=player.yaw;
    const lamp2=Math.min(1,hspeed/4)*.55;
    if(player.onGround){pLegL.rotation.x=Math.sin(walkCycle*2)*lamp2;pLegR.rotation.x=-Math.sin(walkCycle*2)*lamp2}
    else{pLegL.rotation.x=.45;pLegR.rotation.x=-.25}
  }
  if(player.onGround&&hspeed>.8)stepAcc+=hspeed*dt;
  if(player.onGround&&stepAcc>2.1){
    stepAcc=0;
    sfx('step',{grass:groundH(player.pos.x,player.pos.z)>.05});
  }
  if(inHouse){
    const inside=player.pos.x>inHouse.min.x&&player.pos.x<inHouse.max.x&&player.pos.z>inHouse.min.z&&player.pos.z<inHouse.max.z&&player.pos.y<inHouse.max.y;
    $('livpop').style.display=inside?'block':'none';
    if(inside){
      const lv=$('livpop').querySelector('.lv');
      lv.textContent=inHouse.liv+' / 10';
      lv.style.color=inHouse.liv>=7?'#7ac04a':inHouse.liv>=4?'#d8a04a':'#c04a30';
    }
  } else $('livpop').style.display='none';
}

function damagePlayer(d,src){
  if(player.dead)return;
  if(world.mode==='freeroam'||world.mode==='sandbox'){flashDmg(.25);return}
  player.hp-=d;
  flashDmg(.7);
  sfx('hurt');
  if(player.hp<=0){
    player.hp=0;player.dead=true;
    if(world.mode==='hardcore'){
      world.dead=true;
      const w=worlds.find(w2=>w2.id===world.id);if(w)w.dead=true;saveWorlds();
      $('deathTitle').textContent='YOU DIED — PERMANENTLY';
      $('deathSub').textContent='Hardcore world lost. '+world.name+' can never be played again.';
      $('btnRespawn').style.display='none';
    } else {
      $('deathTitle').textContent='YOU DIED';
      $('deathSub').textContent='Killed by '+src+'.';
      $('btnRespawn').style.display='block';
    }
    showScreen('deathScreen');
    document.exitPointerLock();
  }
}
function flashDmg(o){const d=$('dmgflash');d.style.opacity=o;setTimeout(()=>d.style.opacity=0,120)}

function buildPlayerBody(){
  if(bodyGroup)return;
  bodyGroup=new THREE.Group();
  const pants=std({color:0x3a3d44,roughness:.92});
  const shirt=std({color:0x5c4a38,roughness:.92});
  const skin=std({color:0xb98a63,roughness:.65});
  pLegL=new THREE.Mesh(new THREE.CapsuleGeometry(.09,.6,4,8),pants);
  pLegL.position.set(-.1,.42,0);pLegL.castShadow=true;bodyGroup.add(pLegL);
  pLegR=new THREE.Mesh(new THREE.CapsuleGeometry(.09,.6,4,8),pants);
  pLegR.position.set(.1,.42,0);pLegR.castShadow=true;bodyGroup.add(pLegR);
  const hips=new THREE.Mesh(new RoundedBoxGeometry(.34,.2,.23,2,.05),pants);
  hips.position.y=.9;hips.castShadow=true;bodyGroup.add(hips);
  const torso=new THREE.Mesh(new RoundedBoxGeometry(.37,.52,.25,2,.06),shirt);
  torso.position.y=1.24;torso.castShadow=true;bodyGroup.add(torso);
  const neck=new THREE.Mesh(new THREE.CylinderGeometry(.05,.055,.09,8),skin);
  neck.position.y=1.55;bodyGroup.add(neck);
  bodyGroup.visible=false;
  scene.add(bodyGroup);
}

class Zombie{
  constructor(pos,runner){
    this.runner=runner;
    this.hp=runner?55:80;
    this.speed=runner?3.6:1.9;
    this.dead=false;this.deadT=0;this.atkCd=0;this.wanderT=0;this.stagger=0;this.windup=0;this.groanT=2+Math.random()*8;
    this.target=pos.clone();
    const g=new THREE.Group();
    const skin=std({color:new THREE.Color().setHSL(.08+Math.random()*.06,.32,.3+Math.random()*.12),roughness:.7});
    const cloth=std({color:new THREE.Color().setHSL(Math.random(),.2,.16+Math.random()*.1),roughness:.9});
    this.skinMat=skin;
    const torso=new THREE.Mesh(new THREE.CapsuleGeometry(.23,.5,4,10),cloth);
    torso.position.y=1.16;torso.castShadow=true;g.add(torso);
    torso.rotation.x=.16;
    const head=new THREE.Mesh(new THREE.SphereGeometry(.17,12,10),skin);
    head.position.y=1.72;head.scale.y=1.12;head.position.z=.05;head.castShadow=true;g.add(head);
    const eyeM=new THREE.MeshStandardMaterial({color:0x1a0805,emissive:0xff5a20,emissiveIntensity:1.5,roughness:.4});
    for(const ex of [-.062,.062]){
      const e=new THREE.Mesh(new THREE.SphereGeometry(.023,6,5),eyeM);
      e.position.set(ex,.03,.145);head.add(e);
    }
    const jaw=new THREE.Mesh(new RoundedBoxGeometry(.1,.032,.07,1,.01),skin);
    jaw.position.set(0,-.115,.07);head.add(jaw);
    this.jaw=jaw;
    const stain=new THREE.Mesh(new THREE.BoxGeometry(.22,.2,.02),MAT.blood);
    stain.position.set((Math.random()-.5)*.18,1.05+Math.random()*.25,.225);g.add(stain);
    this.armL=new THREE.Mesh(new THREE.CapsuleGeometry(.055,.46,3,8),skin);
    this.armL.position.set(-.3,1.32,-.1);this.armL.rotation.x=-1.25;this.armL.castShadow=true;g.add(this.armL);
    this.armR=new THREE.Mesh(new THREE.CapsuleGeometry(.055,.46,3,8),skin);
    this.armR.position.set(.3,1.32,-.1);this.armR.rotation.x=-1.25;this.armR.castShadow=true;g.add(this.armR);
    this.legL=new THREE.Mesh(new THREE.CapsuleGeometry(.075,.55,3,8),cloth);
    this.legL.position.set(-.12,.5,0);this.legL.castShadow=true;g.add(this.legL);
    this.legR=new THREE.Mesh(new THREE.CapsuleGeometry(.075,.55,3,8),cloth);
    this.legR.position.set(.12,.5,0);this.legR.castShadow=true;g.add(this.legR);
    torso.userData.part='torso';head.userData.part='head';
    for(const m of [torso,head,this.armL,this.armR,this.legL,this.legR])m.userData.zombie=this;
    g.position.copy(pos);g.rotation.y=Math.random()*6.28;
    g.rotation.z=(Math.random()-.5)*.06;
    g.scale.setScalar(.93+Math.random()*.15);
    this.group=g;this.head=head;this.baseSkin=skin.color.clone();
    scene.add(g);
  }
  hurt(d,from,dir,head){
    if(this.dead)return;
    this.hp-=d;
    this.stagger=.3;
    this.skinMat.color.setRGB(.5,.12,.09);
    setTimeout(()=>{if(!this.dead)this.skinMat.color.copy(this.baseSkin)},120);
    const kb=from.clone().sub(this.group.position).setY(0).normalize().multiplyScalar(head?1.1:.55);
    this.group.position.sub(kb);
    spawnBlood(this.group.position.clone().add(new THREE.Vector3(0,head?1.68:1.2,0)),dir?dir.clone():new THREE.Vector3((Math.random()-.5),.5,(Math.random()-.5)),head?15:8);
    hitMark(head?'#ff9438':'#ffffff');
    dmgNum(Math.round(d),head);
    sfx('flesh');
    if(this.hp<=0)this.die();
  }
  die(){
    this.dead=true;this.deadT=0;
    this.group.rotation.x=-1.4;
    sfx('gurgle',{vol:.9});
    spawnBlood(this.group.position.clone().add(new THREE.Vector3(0,.8,0)),new THREE.Vector3((Math.random()-.5)*1.4,2.4,(Math.random()-.5)*1.4),16);
    bloodDecal(this.group.position.x,this.group.position.z,.7+Math.random()*.5);
    if(Math.random()<.55){
      const rolls=[['ammo',2,5],['scrap',1,3],['canned',1,1],['bandage',1,1]];
      const r=rolls[Math.floor(Math.random()*rolls.length)];
      const n=r[1]+Math.floor(Math.random()*(r[2]-r[1]+1));
      if(n>0){addItem(r[0],n);toast('Zombie dropped '+ITEMS[r[0]].name+' ×'+n)}
    }
  }
  update(dt){
    if(this.dead){
      this.deadT+=dt;
      if(this.deadT>6){scene.remove(this.group);return false}
      return true;
    }
    const pp=player.pos,dist=this.group.position.distanceTo(pp);
    this.atkCd-=dt;
    this.groanT-=dt;
    if(this.groanT<=0){
      this.groanT=3.5+Math.random()*7;
      const d3=this.group.position.distanceTo(camera.position);
      if(d3<32){
        const rel=this.group.position.clone().sub(camera.position).setY(0).normalize();
        const right=new THREE.Vector3(1,0,0).applyQuaternion(camera.quaternion);
        sfx('groan',{vol:clamp(1.2-d3/32,.12,1),pan:rel.dot(right)});
      }
    }
    if(this.stagger>0){
      this.stagger-=dt;
      this.group.rotation.z=Math.sin(performance.now()/28)*.09;
      this.legL.rotation.x=.3;this.legR.rotation.x=-.3;
      return true;
    }
    let mv=new THREE.Vector3();
    if(dist<26&&!player.dead){
      mv.copy(pp).sub(this.group.position).setY(0).normalize();
      this.group.rotation.y=Math.atan2(mv.x,mv.z);
      if(this.windup>0){
        this.windup-=dt;
        mv.multiplyScalar(.2);
        if(this.windup<=0){
          this.windup=0;
          this.armL.rotation.x=-1.25;this.armR.rotation.x=-1.25;
          this.jaw.rotation.x=0;
          if(this.group.position.distanceTo(pp)<2.3)damagePlayer(this.runner?12:8,'a zombie');
        }
      } else if(dist<1.9&&this.atkCd<=0){
        this.windup=.38;this.atkCd=1.3;
        this.armL.rotation.x=-2.5;this.armR.rotation.x=-2.5;
        this.jaw.rotation.x=.55;
      }
      this.chasing=true;
    } else {
      this.windup=0;
      this.chasing=false;
      this.wanderT-=dt;
      if(this.wanderT<=0){
        this.wanderT=2+Math.random()*4;
        this.target=this.group.position.clone().add(new THREE.Vector3((Math.random()-.5)*10,0,(Math.random()-.5)*10));
      }
      mv.copy(this.target).sub(this.group.position).setY(0);
      if(mv.length()>.5){mv.normalize();this.group.rotation.y=Math.atan2(mv.x,mv.z)}
      else mv.set(0,0,0);
    }
    const sp=this.chasing?this.speed:this.speed*.35;
    const colliders=nearColliders();
    const p=this.group.position;
    const tryMove=(ax,dl)=>{
      p[ax]+=dl;
      for(const c of colliders){
        if(p.x-.3<c.max.x&&p.x+.3>c.min.x&&p.y<c.max.y&&p.y+1.8>c.min.y&&p.z-.3<c.max.z&&p.z+.3>c.min.z){
          p[ax]=dl>0?c.min[ax]-.31:c.max[ax]+.31;
          if(c.max.y-p.y<.5&&c.max.y-p.y>0)p.y=c.max.y;
        }
      }
    };
    tryMove('x',mv.x*sp*dt);
    tryMove('z',mv.z*sp*dt);
    p.y-=GRAV*dt*.6;
    const zg=groundH(p.x,p.z);
    if(p.y<zg)p.y=zg;
    const t=performance.now()/1000*(this.chasing?8:3);
    this.legL.rotation.x=Math.sin(t)*.55;
    this.legR.rotation.x=-Math.sin(t)*.55;
    this.group.rotation.z=Math.sin(t*.5)*.04;
    return true;
  }
}

const SURV_LINES=['Stay by the fire, it\'s safer.','They come out after dark. Watch yourself.','You look half-starved, friend.','We barricaded what we could.','The city ain\'t what it was.','Keep your blade close.'];
class Survivor{
  constructor(pos,name){
    this.name=name;this.home=pos.clone();this.target=pos.clone();this.wanderT=1+Math.random()*3;this.tradeCd=0;this.chunk=null;
    const g=new THREE.Group();
    const skin=std({color:new THREE.Color().setHSL(.07,.45,.42+Math.random()*.14),roughness:.65});
    const jacket=std({color:new THREE.Color().setHSL(Math.random(),.28,.26+Math.random()*.14),roughness:.9});
    const pants=std({color:new THREE.Color().setHSL(Math.random(),.12,.18+Math.random()*.08),roughness:.95});
    const torso=new THREE.Mesh(new THREE.CapsuleGeometry(.21,.48,4,10),jacket);
    torso.position.y=1.18;torso.castShadow=true;g.add(torso);
    const pack=new THREE.Mesh(new RoundedBoxGeometry(.3,.36,.16,1,.04),pants);
    pack.position.set(0,1.26,-.22);pack.castShadow=true;g.add(pack);
    const head=new THREE.Mesh(new THREE.SphereGeometry(.155,12,10),skin);
    head.position.y=1.68;head.castShadow=true;g.add(head);
    const hat=new THREE.Mesh(new THREE.CylinderGeometry(.19,.21,.05,10),pants);
    hat.position.y=.1;head.add(hat);
    const armL=new THREE.Mesh(new THREE.CapsuleGeometry(.055,.44,3,8),jacket);
    armL.position.set(-.28,1.2,0);armL.rotation.x=.25;armL.castShadow=true;g.add(armL);
    const armR=armL.clone();armR.position.x=.28;g.add(armR);
    this.legL=new THREE.Mesh(new THREE.CapsuleGeometry(.072,.52,3,8),pants);
    this.legL.position.set(-.11,.48,0);this.legL.castShadow=true;g.add(this.legL);
    this.legR=this.legL.clone();this.legR.position.x=.11;g.add(this.legR);
    g.position.copy(pos);g.rotation.y=Math.random()*6.28;
    this.group=g;scene.add(g);
  }
  talk(){
    const d=this.group.position.distanceTo(player.pos);
    if(d>3){return}
    this.group.lookAt(player.pos.x,this.group.position.y,player.pos.z);
    if(this.tradeCd>0){toast(this.name+': '+SURV_LINES[Math.floor(Math.random()*SURV_LINES.length)]);return}
    let have=0;
    for(const s of inv)if(s&&s.id==='scrap')have+=s.count;
    if(have>=4){
      consume('scrap',4);
      const gifts=[['ammo',8],['bandage',2],['canned',2],['cloth',3],['metal',2],['water',2]];
      const pick=Math.random()<.22?['knife','axe','shovel','flashlight'][Math.floor(Math.random()*4)]:null;
      if(pick){addItem(pick,1);toast(this.name+': "Good scrap. Take this '+ITEMS[pick].name+'."')}
      else{const g2=gifts[Math.floor(Math.random()*gifts.length)];addItem(g2[0],g2[1]);toast(this.name+': "Fair trade." +'+ITEMS[g2[0]].name+' ×'+g2[1])}
      this.tradeCd=25;
      sfx('loot');
    } else {
      toast(this.name+': "Bring me 4 scrap metal and I\'ll trade you."');
      sfx('hit');
    }
  }
  update(dt){
    this.tradeCd=Math.max(0,this.tradeCd-dt);
    const d=this.group.position.distanceTo(player.pos);
    const tgt=new THREE.Vector3();
    if(d<5){
      tgt.copy(player.pos).setY(0);
      this.group.lookAt(player.pos.x,this.group.position.y,player.pos.z);
    } else {
      this.wanderT-=dt;
      if(this.wanderT<=0){
        this.wanderT=3+Math.random()*5;
        this.target.set(this.home.x+(Math.random()-.5)*8,0,this.home.z+(Math.random()-.5)*8);
      }
      tgt.copy(this.target);
      const to=tgt.clone().sub(this.group.position).setY(0);
      if(to.length()>.4){
        to.normalize();
        this.group.position.addScaledVector(to,dt*1.15);
        const ang=Math.atan2(-to.x,-to.z);
        this.group.rotation.y+=(ang-this.group.rotation.y)*Math.min(1,dt*5);
        const t=performance.now()/1000*3;
        this.legL.rotation.x=Math.sin(t)*.4;
        this.legR.rotation.x=-Math.sin(t)*.4;
      } else {this.legL.rotation.x=0;this.legR.rotation.x=0}
    }
    const gh=groundH(this.group.position.x,this.group.position.z);
    if(this.group.position.y<gh)this.group.position.y=gh;
    return true;
  }
}

function spawnTick(dt){
  spawnTimer-=dt;
  if(spawnTimer>0)return;
  spawnTimer=4;
  if(zombies.length>=6)return;
  if(Math.random()>.4)return;
  const night=timeOfDay<.24||timeOfDay>.78;
  if(!night&&Math.random()>.55)return;
  const list=[];
  for(const c of chunks.values())for(const s of c.spawns){
    const d=s.distanceTo(player.pos);
    if(d>14&&d<55)list.push(s);
  }
  if(!list.length)return;
  const p=list[Math.floor(Math.random()*list.length)];
  zombies.push(new Zombie(p.clone().add(new THREE.Vector3((Math.random()-.5)*4,0,(Math.random()-.5)*4)),Math.random()<.25));
}

function rollLoot(kind,liv,rand){
  const out={};
  const n=3+Math.floor(rand()*3);
  let table=[
    ['scrap',5,1,4],['wood',4,1,3],['ammo',2+liv*.4,3,8],['canned',3,1,2],['water',3,1,2],
    ['cloth',3+liv*.25,1,3],
    ['bandage',2,1,2],['metal',2,1,2],['brick',1,2,4],['flashlight',.8,1,1],
    ['knife',1.2,1,1],['axe',.8+liv*.1,1,1],['pickaxe',.7,1,1],['shovel',.7,1,1],
    ['sword',.5+liv*.1,1,1],['pistol',liv>=5?.25+liv*.07:.02,1,1]
  ];
  if(kind==='fridge')table=table.map(t=>t[0]==='canned'||t[0]==='water'?[t[0],t[1]*3,t[2],t[3]+1]:t);
  if(kind==='toolbox')table=table.map(t=>['axe','pickaxe','shovel','metal','scrap'].includes(t[0])?[t[0],t[1]*2.5,t[2],t[3]]:t);
  if(kind==='safe')table=table.map(t=>['pistol','ammo','sword','bandage','metal'].includes(t[0])?[t[0],t[1]*3,t[2],t[3]+2]:t);
  if(kind==='wardrobe'||kind==='shelf')table=table.map(t=>t[0]==='cloth'?[t[0],t[1]*3.5,t[2],t[3]+2]:t);
  for(let i=0;i<n;i++){
    let tot=0;for(const t of table)tot+=t[1];
    let r=rand()*tot,pick=table[0];
    for(const t of table){r-=t[1];if(r<=0){pick=t;break}}
    const amt=pick[2]+Math.floor(rand()*(pick[3]-pick[2]+1));
    if(amt>0)out[pick[0]]=(out[pick[0]]||0)+amt;
  }
  if(liv>=8&&rand()<.3)out.pistol=1;
  return out;
}

function raycastAll(maxDist){
  const rc=new THREE.Raycaster();
  rc.setFromCamera(new THREE.Vector2(0,0),camera);
  rc.far=maxDist;
  const objs=[];
  for(const c of chunks.values())objs.push(c.group);
  for(const z of zombies)if(!z.dead)objs.push(z.group);
  const hits=rc.intersectObjects(objs,true);
  return hits.length?hits[0]:null;
}

function lootContainer(cont){
  if(cont.looted){toast('Already emptied');return}
  cont.looted=true;looted.add(cont.id);
  cont.mesh.material=MAT.lootOpen;
  const got=rollLoot(cont.kind,cont.liv,Math.random);
  const names=[];
  for(const [id,n] of Object.entries(got)){addItem(id,n);names.push(ITEMS[id].name+' ×'+n)}
  toast(names.length?'Found: '+names.join(', '):'Empty…');
  sfx('loot');
}

function breakObj(br,mesh){
  const slot=inv[hotIdx];
  const it=slot?ITEMS[slot.id]:null;
  const pow=it&&it.pow?it.pow:(world.mode==='sandbox'?4:1);
  br.hp-=pow;
  mesh.rotation.z+=(Math.random()-.5)*.1;
  sfx('hit');
  if(br.hp<=0){
    mesh.visible=false;
    broken.add(br.id);
    if(mesh.userData.collider){
      const cols=mesh.userData.collider;
      for(const c of chunks.values()){
        const i=c.colliders.indexOf(cols);
        if(i>=0)c.colliders.splice(i,1);
      }
    }
    addItem(br.item,1);
    toast('+1 '+ITEMS[br.item].name);
  }
}

function tryInteract(){
  for(const s of survivors){
    if(s.group.position.distanceTo(player.pos)<3){s.talk();return}
  }
  const hit=raycastAll(3.4);
  if(!hit)return;
  let o=hit.object;
  while(o){
    if(o.userData.container){lootContainer(o.userData.container);return}
    if(o.userData.breakable){breakObj(o.userData.breakable,o);return}
    if(o.userData.sleep){trySleep();return}
    o=o.parent;
  }
}

function trySleep(){
  if(sleepBusy)return;
  const night=timeOfDay<.24||timeOfDay>.76;
  if(!night){toast('You can only sleep at night');return}
  for(const z of zombies){
    if(!z.dead&&z.group.position.distanceTo(player.pos)<14){toast('Too dangerous — zombies nearby');return}
  }
  sleepBusy=true;
  const fade=$('sleepfade');
  fade.style.opacity=1;
  sfx('reload');
  setTimeout(()=>{
    timeOfDay=.27;world.day++;
    player.hp=Math.min(player.maxhp,player.hp+25);
    player.hunger=Math.max(0,player.hunger-8);
    for(const z of zombies){scene.remove(z.group)}
    zombies=[];
    saveGame();
    toast('You slept until morning — Day '+world.day);
    fade.style.opacity=0;
    setTimeout(()=>{sleepBusy=false},1200);
  },1200);
}

function reloadGun(){
  const slot=inv[hotIdx];
  if(!slot||slot.id!=='pistol')return;
  if((slot.mag||0)>=12)return;
  let have=0;
  for(const s of inv)if(s&&s.id==='ammo')have+=s.count;
  if(have<=0){toast('No ammo in inventory');return}
  const take=Math.min(12-(slot.mag||0),have);
  consume('ammo',take);
  slot.mag=(slot.mag||0)+take;
  toast('Reloaded ('+slot.mag+'/12)');
  sfx('reload');
  renderHotbar();
}

function attack(){
  if(gunCd>0||invOpen||sbOpen||player.dead)return;
  const slot=inv[hotIdx];
  const it=slot?ITEMS[slot.id]:null;
  const use=it?it.use:'melee';
  if(use==='gun'){
    if(!slot.mag||slot.mag<=0){toast('Press R to reload');gunCd=.3;return}
    slot.mag--;
    gunCd=it.rate;
    swingT=0;
    sfx('shot');
    muzzle();
    gunKick=1;
    player.pitch=clamp(player.pitch+.011+Math.random()*.007,-1.53,1.53);
    player.yaw+=(Math.random()-.5)*.007;
    const dir=new THREE.Vector3();camera.getWorldDirection(dir);
    const hit=raycastAll(it.range);
    let end=null;
    if(hit){
      end=hit.point.clone();
      let o=hit.object,z=null;
      while(o){if(o.userData.zombie){z=o.userData.zombie;break}o=o.parent}
      if(z){
        const headshot=hit.object.userData.part==='head';
        z.hurt(it.dmg*(headshot?2:1),camera.position,dir,headshot);
        if(headshot)toast('Headshot!');
      } else {
        burst(hit.point,hit.face?hit.face.normal.clone().transformDirection(hit.object.matrixWorld):dir.clone().negate(),7,0x9a9488,.05,.45);
      }
    } else {
      end=camera.position.clone().addScaledVector(dir,it.range);
    }
    const from=viewWeaponFlash?viewWeaponFlash.getWorldPosition(new THREE.Vector3()):camera.position.clone().add(new THREE.Vector3(0,-.1,0));
    tracer(from,end);
    renderHotbar();
    return;
  }
  const dmg=it?it.dmg:8,range=it?it.range:2.3;
  gunCd=it?it.rate:.42;
  swingT=0;
  sfx('swing');
  const fwd=new THREE.Vector3(-Math.sin(player.yaw),0,-Math.cos(player.yaw));
  const hit=raycastAll(range+.4);
  if(hit){
    let o=hit.object;
    while(o){
      if(o.userData.breakable){breakObj(o.userData.breakable,o);break}
      o=o.parent;
    }
  }
  for(const z of zombies){
    if(z.dead)continue;
    const to=z.group.position.clone().setY(0).sub(player.pos.clone().setY(0));
    const d2=to.length();
    if(d2>range+.7)continue;
    to.normalize();
    if(fwd.dot(to)<.5)continue;
    if(hit&&hit.object.userData.collider&&d2>hit.distance+.6)continue;
    z.hurt(dmg,player.pos,to.clone(),false);
  }
}

let muzzleLight=null,muzzleT=0;
function muzzle(){
  if(!muzzleLight){
    muzzleLight=new THREE.PointLight(0xffc060,0,9);
    camera.add(muzzleLight);muzzleLight.position.set(.3,-.2,-.8);
  }
  muzzleLight.intensity=3.4;muzzleT=.07;
  if(viewWeaponFlash){
    viewWeaponFlash.visible=true;
    viewWeaponFlash.material.rotation=Math.random()*6.28;
    const sc=.24+Math.random()*.14;
    viewWeaponFlash.scale.set(sc,sc,1);
  }
}

function burst(pos,dir,n,color,size,ttl){
  const g=new THREE.BufferGeometry();
  const P=new Float32Array(n*3),V=[];
  for(let i=0;i<n;i++){
    P[i*3]=pos.x;P[i*3+1]=pos.y;P[i*3+2]=pos.z;
    V.push(new THREE.Vector3((Math.random()-.5)*2.4,Math.random()*2.4,(Math.random()-.5)*2.4).addScaledVector(dir,1.6+Math.random()*2.6));
  }
  g.setAttribute('position',new THREE.BufferAttribute(P,3));
  const m=new THREE.Points(g,new THREE.PointsMaterial({color,size,transparent:true,opacity:.95}));
  scene.add(m);
  bloodParts.push({m,V,ttl,ttl0:ttl});
  return m;
}
function spawnBlood(pos,dir,n){burst(pos,dir,n,0x9c130c,.075,.7)}
function bloodDecal(x,z,size){
  const m=new THREE.Mesh(new THREE.CircleGeometry(size,10),new THREE.MeshBasicMaterial({color:0x4f0c07,transparent:true,opacity:.72,depthWrite:false}));
  m.rotation.x=-Math.PI/2;m.rotation.z=Math.random()*6.28;
  m.position.set(x,groundH(x,z)+.012+decals.length*.0004,z);
  m.scale.set(.75+Math.random()*.5,.75+Math.random()*.5,1);
  scene.add(m);
  decals.push({m,ttl:45});
  while(decals.length>40){const o=decals.shift();scene.remove(o.m);o.m.geometry.dispose();o.m.material.dispose()}
}
function tracer(from,end){
  const g=new THREE.BufferGeometry().setFromPoints([from,end]);
  const l=new THREE.Line(g,new THREE.LineBasicMaterial({color:0xffd9a0,transparent:true,opacity:.8,blending:THREE.AdditiveBlending,depthWrite:false}));
  scene.add(l);
  tracers.push({l,ttl:.09});
}
function updateFX(dt){
  for(let i=bloodParts.length-1;i>=0;i--){
    const b=bloodParts[i];b.ttl-=dt;
    const p=b.m.geometry.attributes.position;
    for(let j=0;j<b.V.length;j++){
      const v=b.V[j];v.y-=12*dt;
      p.array[j*3]+=v.x*dt;p.array[j*3+1]+=v.y*dt;p.array[j*3+2]+=v.z*dt;
    }
    p.needsUpdate=true;
    b.m.material.opacity=Math.max(0,b.ttl/b.ttl0)*.95;
    if(b.ttl<=0){scene.remove(b.m);b.m.geometry.dispose();b.m.material.dispose();bloodParts.splice(i,1)}
  }
  for(let i=tracers.length-1;i>=0;i--){
    const t=tracers[i];t.ttl-=dt;
    t.l.material.opacity=Math.max(0,t.ttl/.09)*.8;
    if(t.ttl<=0){scene.remove(t.l);t.l.geometry.dispose();t.l.material.dispose();tracers.splice(i,1)}
  }
  for(let i=decals.length-1;i>=0;i--){
    const d=decals[i];d.ttl-=dt;
    if(d.ttl<10)d.m.material.opacity=Math.max(0,d.ttl/10)*.72;
    if(d.ttl<=0){scene.remove(d.m);d.m.geometry.dispose();d.m.material.dispose();decals.splice(i,1)}
  }
  if(viewWeaponFlash&&muzzleT<=0)viewWeaponFlash.visible=false;
}
function hitMark(col){
  const h=$('hitmark');
  h.style.color=col||'#ffffff';
  h.classList.remove('show');void h.offsetWidth;h.classList.add('show');
}
function dmgNum(v,head){
  const d=document.createElement('div');
  d.className='dmgnum'+(head?' head':'');
  d.textContent=v;
  d.style.left='calc(50% + '+((Math.random()-.5)*76)+'px)';
  d.style.top='calc(46% + '+((Math.random()-.5)*26)+'px)';
  $('hud').appendChild(d);
  setTimeout(()=>d.remove(),800);
}


function buildViewWeapon(){
  if(viewWeapon){camera.remove(viewWeapon);viewWeapon=null}
  viewWeaponFlash=null;
  const slot=inv[hotIdx];
  const it=slot?ITEMS[slot.id]:null;
  if(it&&!it.use)return;
  const g=new THREE.Group();
  const gunmetal=MAT.gunmetal,steel=MAT.steel,gripm=MAT.grip,leather=MAT.leather,wood=MAT.wood;
  const edgeMat=std({color:0xd9dde3,roughness:.1,metalness:.95});
  if(!it){
    const skin=std({color:0xb98a63,roughness:.65});
    const sleeve=std({color:0x4a4438,roughness:.95});
    const arm=new THREE.Mesh(new RoundedBoxGeometry(.09,.09,.3,2,.03),sleeve);arm.position.set(0,-.02,.06);g.add(arm);
    const fist=new THREE.Mesh(new RoundedBoxGeometry(.085,.075,.11,2,.03),skin);fist.position.set(0,0,-.1);g.add(fist);
    for(let i=0;i<3;i++){
      const kn=new THREE.Mesh(new THREE.SphereGeometry(.015,6,5),skin);
      kn.position.set(-.024+i*.024,.033,-.142);g.add(kn);
    }
    g.position.set(.32,-.32,-.5);
    g.rotation.y=-.15;
    viewWeapon=g;
    camera.add(g);
    return;
  }
  if(it.use==='gun'){
    const frame=new THREE.Mesh(new RoundedBoxGeometry(.06,.065,.4,2,.014),gunmetal);frame.position.set(0,.01,-.2);g.add(frame);
    const slide=new THREE.Mesh(new RoundedBoxGeometry(.064,.05,.46,2,.012),steel);slide.position.set(0,.058,-.23);g.add(slide);
    for(let i=0;i<5;i++){
      const ser=new THREE.Mesh(new THREE.BoxGeometry(.068,.03,.006),gripm);
      ser.position.set(0,.058,.005+i*.02);g.add(ser);
    }
    const barrel=new THREE.Mesh(new THREE.CylinderGeometry(.015,.015,.1,12),steel);barrel.rotation.x=Math.PI/2;barrel.position.set(0,.058,-.5);g.add(barrel);
    const gm=new THREE.Mesh(new RoundedBoxGeometry(.052,.17,.085,2,.02),gripm);gm.position.set(0,-.07,-.015);gm.rotation.x=.32;g.add(gm);
    const mag=new THREE.Mesh(new RoundedBoxGeometry(.058,.024,.09,1,.01),gunmetal);mag.position.set(0,-.158,.008);mag.rotation.x=.32;g.add(mag);
    const tg=new THREE.Mesh(new THREE.TorusGeometry(.03,.007,6,14,Math.PI*1.3),gunmetal);tg.rotation.y=Math.PI/2;tg.rotation.z=Math.PI/2;tg.position.set(0,-.035,-.13);g.add(tg);
    const trig=new THREE.Mesh(new THREE.BoxGeometry(.011,.028,.007),steel);trig.position.set(0,-.028,-.125);trig.rotation.x=.25;g.add(trig);
    const fs=new THREE.Mesh(new THREE.BoxGeometry(.008,.016,.012),steel);fs.position.set(0,.092,-.44);g.add(fs);
    const rs=new THREE.Mesh(new THREE.BoxGeometry(.034,.014,.012),steel);rs.position.set(0,.09,0);g.add(rs);
    const fm=new THREE.Sprite(new THREE.SpriteMaterial({map:TEX.flash,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false}));
    fm.scale.set(.3,.3,1);fm.position.set(0,.058,-.58);fm.visible=false;g.add(fm);
    viewWeaponFlash=fm;
  } else if(slot.id==='knife'){
    const bl=new THREE.Mesh(new RoundedBoxGeometry(.028,.008,.28,1,.004),steel);bl.position.set(0,.02,-.27);bl.rotation.z=.03;g.add(bl);
    const edge=new THREE.Mesh(new THREE.BoxGeometry(.012,.005,.28),edgeMat);edge.position.set(.014,.015,-.27);edge.rotation.z=.03;g.add(edge);
    const guard=new THREE.Mesh(new RoundedBoxGeometry(.066,.018,.018,1,.005),gunmetal);guard.position.set(0,.012,-.125);g.add(guard);
    const h=new THREE.Mesh(new THREE.CylinderGeometry(.017,.02,.11,8),gripm);h.rotation.x=Math.PI/2;h.position.set(0,.008,-.06);g.add(h);
    for(let i=0;i<3;i++){
      const wr=new THREE.Mesh(new THREE.TorusGeometry(.02,.003,5,10),leather);
      wr.rotation.y=Math.PI/2;wr.position.set(0,.008,-.03-i*.028);g.add(wr);
    }
    const pom=new THREE.Mesh(new THREE.SphereGeometry(.013,8,6),steel);pom.position.set(0,.006,.002);g.add(pom);
  } else if(slot.id==='sword'){
    const len=.62;
    const bl=new THREE.Mesh(new RoundedBoxGeometry(.04,.011,len,1,.005),steel);bl.position.set(0,.02,-.14-len/2);bl.rotation.z=.04;g.add(bl);
    const fu=new THREE.Mesh(new THREE.BoxGeometry(.013,.012,len*.72),gripm);fu.position.set(0,.021,-.14-len/2);fu.rotation.z=.04;g.add(fu);
    for(let i=0;i<2;i++){
      const nick=new THREE.Mesh(new THREE.BoxGeometry(.016,.006,.03),gunmetal);
      nick.position.set(.012-i*.032,.027,-.16-len*.55-i*.11);nick.rotation.z=(i?-1:1)*.5;g.add(nick);
    }
    const guard=new THREE.Mesh(new RoundedBoxGeometry(.15,.024,.03,1,.008),gunmetal);guard.position.set(0,.005,-.12);g.add(guard);
    const h=new THREE.Mesh(new THREE.CylinderGeometry(.016,.02,.17,8),leather);h.rotation.x=Math.PI/2;h.position.set(0,0,-.02);g.add(h);
    for(let i=0;i<3;i++){
      const wr=new THREE.Mesh(new THREE.TorusGeometry(.019,.003,5,10),gunmetal);
      wr.rotation.y=Math.PI/2;wr.position.set(0,0,-.07+i*.032);g.add(wr);
    }
    const pom=new THREE.Mesh(new THREE.SphereGeometry(.02,8,6),steel);pom.position.set(0,0,.075);g.add(pom);
  } else if(slot.id==='flashlight'){
    const b=new THREE.Mesh(new THREE.CylinderGeometry(.042,.046,.26,12),gripm);b.rotation.x=Math.PI/2;b.position.set(0,0,-.2);g.add(b);
    const l=new THREE.Mesh(new THREE.CylinderGeometry(.055,.045,.05,12),steel);l.rotation.x=Math.PI/2;l.position.set(0,0,-.34);g.add(l);
    const lens=new THREE.Mesh(new THREE.CylinderGeometry(.048,.048,.008,12),MAT.lens);lens.rotation.x=Math.PI/2;lens.position.set(0,0,-.368);g.add(lens);
  } else {
    const haft=new THREE.Mesh(new THREE.CylinderGeometry(.021,.027,.62,8),wood);haft.rotation.x=Math.PI/2.35;haft.position.set(0,.01,-.24);g.add(haft);
    const wr=new THREE.Mesh(new THREE.CylinderGeometry(.026,.026,.1,8),leather);wr.rotation.x=Math.PI/2.35;wr.position.set(0,-.035,.03);g.add(wr);
    if(slot.id==='axe'){
      const head=new THREE.Mesh(new RoundedBoxGeometry(.15,.05,.11,2,.02),steel);head.position.set(.02,.14,-.42);g.add(head);
      const bladeEdge=new THREE.Mesh(new THREE.BoxGeometry(.045,.062,.02),edgeMat);bladeEdge.position.set(.1,.14,-.44);g.add(bladeEdge);
      const spike=new THREE.Mesh(new THREE.BoxGeometry(.05,.04,.06),gunmetal);spike.position.set(-.07,.14,-.4);g.add(spike);
    } else if(slot.id==='pickaxe'){
      const p1=new THREE.Mesh(new THREE.CylinderGeometry(.006,.02,.24,6),steel);
      p1.rotation.z=1.25;p1.position.set(.1,.16,-.42);g.add(p1);
      const p2=new THREE.Mesh(new THREE.CylinderGeometry(.006,.02,.24,6),steel);
      p2.rotation.z=-1.25;p2.position.set(-.1,.16,-.42);g.add(p2);
    } else {
      const blade=new THREE.Mesh(new RoundedBoxGeometry(.15,.02,.2,1,.02),steel);
      blade.position.set(0,.07,-.5);blade.rotation.x=.3;g.add(blade);
      const socket=new THREE.Mesh(new THREE.CylinderGeometry(.012,.012,.08,8),steel);
      socket.position.set(0,.1,-.42);socket.rotation.x=Math.PI/2.35;g.add(socket);
      const tgrip=new THREE.Mesh(new THREE.BoxGeometry(.11,.018,.018),wood);
      tgrip.position.set(0,-.052,.05);tgrip.rotation.x=Math.PI/2.35-Math.PI/2;g.add(tgrip);
    }
  }
  const armSkin=std({color:0xb98a63,roughness:.65});
  const sleeve=std({color:0x4a4438,roughness:.95});
  const forearm=new THREE.Mesh(new THREE.CylinderGeometry(.028,.034,.28,8),sleeve);
  forearm.position.set(.05,-.1,.1);forearm.rotation.x=1.15;forearm.rotation.z=-.1;g.add(forearm);
  const hand=new THREE.Mesh(new THREE.SphereGeometry(.032,8,6),armSkin);
  hand.position.set(.01,-.045,-.02);g.add(hand);
  g.position.set(.34,-.3,-.55);
  g.rotation.y=-.12;
  viewWeapon=g;
  camera.add(g);
}

function updateViewWeapon(dt){
  if(!viewWeapon)return;
  swingT=Math.min(1,swingT+dt*3.2);
  gunCd=Math.max(0,gunCd-dt);
  gunKick=Math.max(0,gunKick-dt*7);
  swayX+=(0-swayX)*Math.min(1,dt*6);
  swayY+=(0-swayY)*Math.min(1,dt*6);
  const s=Math.sin(swingT*Math.PI);
  const hspeed=Math.hypot(player.vel.x,player.vel.z);
  const bob=Math.sin(walkCycle*2)*.012*Math.min(1,hspeed/4);
  viewWeapon.position.set(.34-s*.12-swayX*.6,-.3-s*.1+bob-swayY*.4,-.55-s*.22+gunKick*.07);
  viewWeapon.rotation.x=-s*1.1+gunKick*.14+swayY*1.4;
  viewWeapon.rotation.y=-.12+swayX*1.6;
}

function addItem(id,n){
  const def=ITEMS[id];
  let left=n;
  if(def.stack>1){
    for(let i=0;i<36&&left>0;i++){
      const s=inv[i];
      if(s&&s.id===id&&s.count<def.stack){const add=Math.min(def.stack-s.count,left);s.count+=add;left-=add}
    }
  }
  for(let i=0;i<36&&left>0;i++){
    if(!inv[i]){
      const put=Math.min(def.stack,left);
      inv[i]={id,count:put};
      if(def.use==='gun')inv[i].mag=0;
      left-=put;
    }
  }
  if(id==='pistol'&&left>0){
    for(let i=0;i<36;i++){if(inv[i]&&inv[i].id==='pistol'){inv[i].mag=(inv[i].mag||0)+left;left=0;break}}
  }
  if(left>0)toast('Inventory full');
  renderHotbar();
  if(invOpen)renderInv();
}

function consume(id,n){
  let left=n;
  for(let i=35;i>=0&&left>0;i--){
    const s=inv[i];
    if(s&&s.id===id){const take=Math.min(s.count,left);s.count-=take;left-=take;if(s.count<=0)inv[i]=null}
  }
  renderHotbar();
}

function renderHotbar(){
  const hb=$('hotbar');
  if(!hb.dataset.built){hb.dataset.built=1;for(let i=0;i<9;i++){const d=document.createElement('div');d.className='hslot';d.innerHTML='<span class="key"></span><span class="ic"></span><span class="cnt"></span>';hb.appendChild(d)}}
  for(let i=0;i<9;i++){
    const el=hb.children[i],s=inv[i];
    el.classList.toggle('sel',i===hotIdx);
    el.children[0].textContent=i+1;
    el.children[1].textContent=s?ITEMS[s.id].icon:'';
    let cnt=s&&s.count>1?s.count:'';
    if(s&&s.id==='pistol')cnt=s.mag||0;
    el.children[2].textContent=cnt;
  }
  buildViewWeapon();
}

function mkSlot(i){const d=document.createElement('div');d.className='islot';d.dataset.i=i;d.innerHTML='<span class="ic"></span><span class="cnt"></span>';d.addEventListener('mousedown',e=>{e.preventDefault();slotClick(+d.dataset.i)});d.addEventListener('mouseenter',()=>{const s=inv[i];if(s)d.title=ITEMS[s.id].name});return d}
function fillSlot(el,s){
  el.children[0].textContent=s?ITEMS[s.id].icon:'';
  el.children[1].textContent=s&&s.count>1?s.count:'';
}
function renderInv(){
  const grid=$('invgrid'),hot=$('invhot');
  if(!grid.dataset.built){
    grid.dataset.built=1;hot.dataset.built=1;
    for(let i=9;i<36;i++)grid.appendChild(mkSlot(i));
    for(let i=0;i<9;i++)hot.appendChild(mkSlot(i));
  }
  for(let j=0;j<grid.children.length;j++)fillSlot(grid.children[j],inv[9+j]);
  for(let j=0;j<9;j++)fillSlot(hot.children[j],inv[j]);
  renderCraft();
}

function countItem(id){
  let n=0;for(const s of inv)if(s&&s.id===id)n+=s.count;
  return n;
}
function canCraft(r){
  for(const id in r.req)if(countItem(id)<r.req[id])return false;
  return true;
}
function renderCraft(){
  const list=$('craftList');
  if(!list.dataset.built){
    list.dataset.built=1;
    for(const r of RECIPES){
      const d=document.createElement('div');
      d.className='recipe';
      d.addEventListener('click',()=>craftItem(r));
      list.appendChild(d);
    }
  }
  RECIPES.forEach((r,i)=>{
    const d=list.children[i];
    const ok=canCraft(r);
    d.classList.toggle('no',!ok);
    const req=Object.entries(r.req).map(([id,n])=>{
      const have=countItem(id);
      return '<span class="'+(have>=n?'ok':'')+'" style="'+(have>=n?'color:#7a9a5a':'color:#a05a48')+'">'+ITEMS[id].icon+' '+have+'/'+n+'</span>';
    }).join(' + ');
    d.innerHTML='<div>'+ITEMS[r.out].icon+' <b>'+ITEMS[r.out].name+(r.n>1?' ×'+r.n:'')+'</b></div><div class="rq">'+req+'</div>';
  });
}
function craftItem(r){
  if(!canCraft(r)){toast('Not enough materials');return}
  for(const id in r.req)consume(id,r.req[id]);
  addItem(r.out,r.n);
  toast('Crafted '+ITEMS[r.out].name+(r.n>1?' ×'+r.n:''));
  sfx('reload');
  renderInv();
}
function slotClick(i){
  const s=inv[i];
  if(cursorStack&&s&&s.id===cursorStack.id&&ITEMS[s.id].stack>1){
    const def=ITEMS[s.id],add=Math.min(def.stack-s.count,cursorStack.count);
    s.count+=add;cursorStack.count-=add;
    if(cursorStack.count<=0)cursorStack=null;
  } else {inv[i]=cursorStack;cursorStack=s||null}
  const ci=$('cursorItem');
  if(cursorStack){ci.style.display='block';ci.querySelector('.ic').textContent=ITEMS[cursorStack.id].icon;ci.querySelector('.cnt').textContent=cursorStack.count>1?cursorStack.count:''}
  else ci.style.display='none';
  renderInv();renderHotbar();
}
addEventListener('mousemove',e=>{
  const ci=$('cursorItem');
  if(ci.style.display==='block'){ci.style.left=e.clientX-14+'px';ci.style.top=e.clientY-14+'px'}
});

function renderSandbox(){
  const g=$('sbgrid');
  if(g.dataset.built)return;
  g.dataset.built=1;
  for(const id of SB_ITEMS){
    const d=document.createElement('div');d.className='sbitem';
    d.innerHTML='<span class="ic">'+ITEMS[id].icon+'</span>'+ITEMS[id].name;
    d.addEventListener('click',()=>{
      addItem(id,ITEMS[id].stack>1?ITEMS[id].stack:1);
      if(ITEMS[id].use==='gun'){for(const s of inv)if(s&&s.id==='pistol')s.mag=60}
      toast('+'+ITEMS[id].name);
    });
    g.appendChild(d);
  }
}

function toast(msg){
  const t=$('toast'),d=document.createElement('div');
  d.className='toastmsg';d.textContent=msg;
  t.appendChild(d);
  setTimeout(()=>d.remove(),3000);
  while(t.children.length>4)t.firstChild.remove();
}

function showScreen(id){
  for(const s of document.querySelectorAll('.screen'))s.classList.add('hidden');
  if(id)$(id).classList.remove('hidden');
  $('overlay').style.display=(id&&id!=='titleScreen'&&id!=='worldScreen'&&id!=='createScreen'&&id!=='howScreen')?'block':'none';
}

function useSelected(){
  const s=inv[hotIdx];
  if(!s)return;
  const def=ITEMS[s.id];
  if(def.cat==='food'){
    if((world.mode==='sandbox'||world.mode==='freeroam')&&def.hunger){toast('No need to eat in this mode');return}
    if(def.heal){
      if(player.hp>=player.maxhp){toast('Health already full');return}
      player.hp=Math.min(player.maxhp,player.hp+def.heal);
    }
    if(def.hunger)player.hunger=Math.min(100,player.hunger+def.hunger);
    consume(s.id,1);
    toast('Used '+def.name);
    sfx('loot');
  } else if(def.place&&world.mode==='sandbox'){
    const hit=raycastAll(5);
    if(hit&&hit.face){
      const p=hit.point.clone().addScaledVector(hit.face.normal,.5);
      p.x=Math.floor(p.x)+.5;p.y=Math.round(p.y-.5);p.z=Math.floor(p.z)+.5;
      if(p.distanceTo(player.pos.clone().add(new THREE.Vector3(0,.9,0)))<1.2)return;
      const key=p.x+','+p.y+','+p.z;
      if(placed.has(key))return;
      const ck=Math.floor(p.x/B)+','+Math.floor(p.z/B);
      placed.set(key,{x:p.x,y:p.y,z:p.z,ck});
      const c=chunks.get(ck);
      if(c){
        const m=addRBox(c.group,c.colliders,p.x,p.y,p.z,1,1,1,MAT.brick,true,.07);
        m.userData.breakable={hp:2,item:'brick',id:'p:'+key};
        c.breakables.push(m);
      }
      sfx('hit');
    }
  }
}

function toggleInv(force){
  invOpen=force!==undefined?force:!invOpen;
  if(sbOpen&&invOpen){sbOpen=false;$('sandbox').style.display='none'}
  $('inv').style.display=invOpen?'block':'none';
  $('overlay').style.display=invOpen||sbOpen?'block':'none';
  if(invOpen){renderInv();document.exitPointerLock()}
  else if(!sbOpen&&running&&!paused)renderer.domElement.requestPointerLock();
}
function toggleSandbox(force){
  if(world.mode!=='sandbox')return;
  sbOpen=force!==undefined?force:!sbOpen;
  $('sandbox').style.display=sbOpen?'block':'none';
  $('overlay').style.display=sbOpen||invOpen?'block':'none';
  if(sbOpen){renderSandbox();document.exitPointerLock()}
  else if(!invOpen&&running&&!paused)renderer.domElement.requestPointerLock();
}

function updateHUD(){
  $('hpfill').style.width=(player.hp/player.maxhp*100)+'%';
  if(world.mode==='survival'||world.mode==='hardcore'){
    $('hgrow').style.display='block';
    $('hgfill').style.width=player.hunger+'%';
  } else $('hgrow').style.display='none';
  const hrs=Math.floor(timeOfDay*24),min=Math.floor((timeOfDay*24%1)*60);
  let near=false;
  for(const z of zombies)if(!z.dead&&z.group.position.distanceTo(player.pos)<16)near=true;
  $('zwarn').style.display=near?'block':'none';
  $('topinfo').innerHTML='<span class="gm">'+world.mode.toUpperCase()+'</span> · '+world.name+'<br>Day '+world.day+' · '+String(hrs).padStart(2,'0')+':'+String(min).padStart(2,'0')+' · HP '+Math.ceil(player.hp);
}

function saveGame(){
  if(!world||world.dead)return;
  world.player={x:player.pos.x,y:player.pos.y,z:player.pos.z,yaw:player.yaw,pitch:player.pitch,hp:player.hp,hunger:player.hunger,day:world.day};
  world.inv=JSON.parse(JSON.stringify(inv));
  const w=worlds.find(w2=>w2.id===world.id);
  if(w){Object.assign(w,{player:world.player,inv:world.inv,hotIdx,time:timeOfDay,looted:[...looted],broken:[...broken],placed:[...placed.entries()],day:world.day})}
  saveWorlds();
}

function startWorld(w){
  world=JSON.parse(JSON.stringify(w));
  looted=new Set(world.looted||[]);
  broken=new Set(world.broken||[]);
  placed=new Map(world.placed||[]);
  timeOfDay=world.time!==undefined?world.time:.28;
  distCache.clear();
  inv=new Array(36).fill(null);
  if(world.inv)inv=world.inv;
  hotIdx=world.hotIdx||0;
  player.maxhp=world.mode==='hardcore'?70:100;
  if(world.player){
    player.pos.set(world.player.x,world.player.y,world.player.z);
    player.yaw=world.player.yaw;player.pitch=world.player.pitch;
    player.hp=world.player.hp;player.hunger=world.player.hunger;
    world.day=world.player.day||1;
  } else {
    player.pos.set(0,0,0);player.yaw=0;player.pitch=0;
    player.hp=player.maxhp;player.hunger=100;world.day=1;
  }
  player.dead=false;player.vel.set(0,0,0);
  for(const z of zombies)scene.remove(z.group);
  zombies=[];
  for(const s of survivors)scene.remove(s.group);
  survivors=[];
  for(const d of decals)scene.remove(d.m);
  for(const b of bloodParts)scene.remove(b.m);
  for(const t of tracers)scene.remove(t.l);
  decals=[];bloodParts=[];tracers=[];
  for(const c of chunks.values()){scene.remove(c.group);disposeGroup(c.group)}
  chunks.clear();
  showScreen(null);
  $('hud').classList.remove('hidden');
  running=true;paused=false;invOpen=false;sbOpen=false;
  $('inv').style.display='none';$('sandbox').style.display='none';$('overlay').style.display='none';
  renderHotbar();updateChunks();
  renderer.domElement.requestPointerLock();
  toast(world.mode==='hardcore'?'Hardcore: you have nothing, and death is permanent.':'You have nothing. Search the houses for supplies — your fists can break walls…');
}

function quitToTitle(){
  saveGame();
  running=false;paused=false;
  if(bodyGroup)bodyGroup.visible=false;
  document.exitPointerLock();
  $('hud').classList.add('hidden');
  $('inv').style.display='none';$('sandbox').style.display='none';$('overlay').style.display='none';
  renderWorldList();
  showScreen('worldScreen');
}

function renderWorldList(){
  const list=$('worldList');
  list.innerHTML='';
  if(!worlds.length){list.innerHTML='<div class="emptymsg">No worlds yet. Create your first one.</div>';return}
  for(const w of worlds.slice().reverse()){
    const d=document.createElement('div');
    d.className='worldrow'+(w.dead?' wdead':'');
    const modeNames={survival:'Survival',freeroam:'Free Roam',sandbox:'Sandbox',hardcore:'Hardcore'};
    d.innerHTML='<div><div class="wname">'+w.name.replace(/</g,'&lt;')+'</div><div class="wmeta">'+modeNames[w.mode]+' · Seed: '+(w.seed||'random')+' · Day '+(w.day||1)+(w.dead?' · LOST FOREVER':'')+'</div></div><div class="btn small danger" style="display:inline-block">✕</div>';
    d.querySelector('.btn').addEventListener('click',e=>{
      e.stopPropagation();
      worlds=worlds.filter(x=>x.id!==w.id);saveWorlds();renderWorldList();
    });
    if(!w.dead)d.addEventListener('click',()=>startWorld(w));
    list.appendChild(d);
  }
}

function animate(){
  requestAnimationFrame(animate);
  const dt=Math.min(.05,clock?clock.getDelta():.016);
  if(gradePass)gradePass.uniforms.time.value+=dt;
  if(skyU)skyU.time.value+=dt;
  if(dust)dust.rotation.y+=dt*.005;
  if(ground){
    ground.position.set(Math.round(player.pos.x/B)*B,0,Math.round(player.pos.z/B)*B);
  }
  if(skyMesh)skyMesh.position.copy(camera.position);
  if(running&&!paused&&!player.dead){
    timeOfDay+=dt/600;
    if(timeOfDay>=1){timeOfDay-=1;world.day++}
    updatePlayer(dt);
    updateChunks();
    spawnTick(dt);
    zombies=zombies.filter(z=>z.update(dt));
    survivors=survivors.filter(s=>s.update(dt));
    for(const c of chunks.values())for(const f of c.fires||[]){
      const n=performance.now()/1000;
      f.light.intensity=2.1+Math.sin(n*9+f.phase)*.5+Math.sin(n*23+f.phase*2)*.35;
      f.ember.scale.setScalar(1+Math.sin(n*11+f.phase)*.12);
    }
    updateViewWeapon(dt);
    updateFX(dt);
    if(muzzleT>0){muzzleT-=dt;if(muzzleT<=0)muzzleLight.intensity=0}
    const flashOn=inv[hotIdx]&&inv[hotIdx].id==='flashlight'&&keys['KeyF'];
    if(flash)flash.intensity=flashOn?5:0;
    MAT.lens.emissiveIntensity=flashOn?2.5:0;
    if(world.mode==='survival'||world.mode==='hardcore'){
      player.hunger=Math.max(0,player.hunger-dt*(1/9));
      if(player.hunger<=0)damagePlayer(dt*2.2,'starvation');
      else if(player.hunger>60&&player.hp<player.maxhp)player.hp=Math.min(player.maxhp,player.hp+dt*1.1);
    }
    saveTimer+=dt;
    if(saveTimer>20){saveTimer=0;saveGame()}
    updateHUD();
    const hit=raycastAll(3.4);
    const inter=$('interact');
    let svLabel=null;
    for(const s of survivors)if(s.group.position.distanceTo(player.pos)<3){svLabel='<b>E</b> — Talk to '+s.name+' (4 scrap = trade)';break}
    if(hit&&!invOpen&&!sbOpen){
      let o=hit.object,label=svLabel;
      while(o){
        if(o.userData.container){
          const c=o.userData.container;
          if(!label)label='<b>E</b> — Search '+(c.kind==='fridge'?'refrigerator':c.kind)+(c.looted?' (empty)':'')+' · livability '+c.liv+'/10';
          break;
        }
        if(o.userData.breakable){if(!label)label='<b>E</b> — Break '+(o.userData.breakable.label||'debris');break}
        if(o.userData.sleep){
          const night=timeOfDay<.24||timeOfDay>.76;
          if(!label)label='<b>E</b> — Sleep'+(night?'':' (night only)');
          break;
        }
        o=o.parent;
      }
      if(label){inter.innerHTML=label;inter.style.display='block'}
      else inter.style.display='none';
    } else if(svLabel){inter.innerHTML=svLabel;inter.style.display='block'}
    else inter.style.display='none';
    let inH=null;
    for(const c of chunks.values())for(const h of c.houses){
      if(player.pos.x>h.min.x&&player.pos.x<h.max.x&&player.pos.z>h.min.z&&player.pos.z<h.max.z&&player.pos.y<h.max.y){inH=h;break}
    }
    inHouse=inH;
  }
  if(running)skyUpdate();
  if(renderer&&scene&&camera&&composer)composer.render();
}

document.addEventListener('pointerlockchange',()=>{
  if(running&&!paused&&!document.pointerLockElement&&!invOpen&&!sbOpen&&!player.dead){
    paused=true;showScreen('pauseScreen');
  }
});
addEventListener('mousemove',e=>{
  if(document.pointerLockElement){
    player.yaw-=e.movementX*.0022;
    player.pitch=clamp(player.pitch-e.movementY*.0022,-1.53,1.53);
    swayX=clamp(swayX+e.movementX*.00045,-.05,.05);
    swayY=clamp(swayY+e.movementY*.00045,-.04,.04);
  }
});
addEventListener('mousedown',e=>{
  if(!running||paused||invOpen||sbOpen)return;
  if(!document.pointerLockElement){renderer.domElement.requestPointerLock();return}
  if(e.button===0)attack();
  if(e.button===2)useSelected();
});
addEventListener('contextmenu',e=>e.preventDefault());
addEventListener('wheel',e=>{
  if(!running||invOpen||sbOpen||paused)return;
  hotIdx=(hotIdx+(e.deltaY>0?1:8))%9;
  renderHotbar();
});
addEventListener('keydown',e=>{
  keys[e.code]=true;
  if(!running)return;
  if(e.code==='Tab'){e.preventDefault();toggleInv()}
  if(e.code==='KeyB')toggleSandbox();
  if(e.code==='KeyE')tryInteract();
  if(e.code==='KeyR')reloadGun();
  if(e.code.startsWith('Digit')){
    const n=+e.code.slice(5);
    if(n>=1&&n<=9){hotIdx=n-1;renderHotbar()}
  }
});
addEventListener('keyup',e=>{keys[e.code]=false});
addEventListener('beforeunload',()=>{if(running)saveGame()});

$('btnPlay').addEventListener('click',()=>{renderWorldList();showScreen('worldScreen')});
$('btnHow').addEventListener('click',()=>showScreen('howScreen'));
$('btnHowBack').addEventListener('click',()=>showScreen('titleScreen'));
$('btnWorldBack').addEventListener('click',()=>showScreen('titleScreen'));
$('btnNewWorld').addEventListener('click',()=>{
  $('wname').value='';$('wseed').value='';
  document.querySelectorAll('.mode').forEach(m=>m.classList.toggle('sel',m.dataset.m==='survival'));
  showScreen('createScreen');
});
$('btnCreateBack').addEventListener('click',()=>{renderWorldList();showScreen('worldScreen')});
document.querySelectorAll('.mode').forEach(m=>m.addEventListener('click',()=>{
  document.querySelectorAll('.mode').forEach(x=>x.classList.remove('sel'));
  m.classList.add('sel');
}));
$('btnCreateGo').addEventListener('click',()=>{
  const name=$('wname').value.trim()||'Unnamed World';
  let seed=$('wseed').value.trim();
  if(!seed)seed=Math.floor(Math.random()*99999999).toString(36)+Math.floor(Math.random()*99999).toString(36);
  const mode=document.querySelector('.mode.sel').dataset.m;
  const w={id:Date.now().toString(36)+Math.floor(Math.random()*1e5),name,seed,mode,created:Date.now(),day:1};
  worlds.push(w);saveWorlds();
  startWorld(w);
});
$('btnResume').addEventListener('click',()=>{
  paused=false;showScreen(null);
  renderer.domElement.requestPointerLock();
});
$('btnSaveQuit').addEventListener('click',quitToTitle);
$('btnRespawn').addEventListener('click',()=>{
  player.dead=false;
  player.hp=player.maxhp;player.hunger=80;
  player.pos.set(0,0,0);player.vel.set(0,0,0);
  for(const z of zombies)scene.remove(z.group);
  zombies=[];
  for(const s of survivors)scene.remove(s.group);
  survivors=[];
  showScreen(null);
  renderer.domElement.requestPointerLock();
  toast('You wake up at the crossroads…');
});
$('btnDeathQuit').addEventListener('click',()=>{
  if(world.mode!=='hardcore'){player.dead=false;player.hp=player.maxhp;player.hunger=80;player.pos.set(0,0,0)}
  quitToTitle();
});

try{
  initThree();
}catch(err){
  $('loadmsg').textContent='WebGL failed to start: '+err.message;
  $('loadmsg').style.display='block';
  $('loadmsg').style.animation='none';
}
