import {clamp} from './config.js';
let actx=null,ambientOn=false;
function sfx(type,opts){
  try{
    opts=opts||{};
    const V=opts.vol!==undefined?opts.vol:1;
    if(V<=0)return;
    if(!actx)actx=new (window.AudioContext||window.webkitAudioContext)();
    if(!ambientOn){
      ambientOn=true;
      const ab=actx.createBuffer(1,actx.sampleRate*3,actx.sampleRate),ad=ab.getChannelData(0);
      for(let i=0;i<ad.length;i++)ad[i]=(Math.random()*2-1)*.5;
      const src=actx.createBufferSource();src.buffer=ab;src.loop=true;
      const f=actx.createBiquadFilter();f.type='lowpass';f.frequency.value=320;
      const ag=actx.createGain();ag.gain.value=.035;
      src.connect(f);f.connect(ag);ag.connect(actx.destination);
      src.start();
    }
    const t=actx.currentTime,g=actx.createGain();
    let out=g;
    if(actx.createStereoPanner&&opts.pan!==undefined){
      const p=actx.createStereoPanner();p.pan.value=clamp(opts.pan,-1,1);
      g.connect(p);p.connect(actx.destination);
    } else g.connect(actx.destination);
    if(type==='shot'){
      const b=actx.createBuffer(1,2205,44100),d=b.getChannelData(0);
      for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/d.length,2.2);
      const s=actx.createBufferSource();s.buffer=b;
      const f=actx.createBiquadFilter();f.type='lowpass';f.frequency.value=1400;
      s.connect(f);f.connect(g);
      g.gain.setValueAtTime(.4*V,t);g.gain.exponentialRampToValueAtTime(.001,t+.25);
      s.start();
    } else if(type==='swing'){
      g.gain.setValueAtTime(.08*V,t);g.gain.exponentialRampToValueAtTime(.001,t+.12);
      const o=actx.createOscillator();o.type='triangle';o.frequency.setValueAtTime(320,t);o.frequency.exponentialRampToValueAtTime(120,t+.12);
      o.connect(g);o.start(t);o.stop(t+.13);
    } else if(type==='flesh'){
      const b=actx.createBuffer(1,4410,44100),d=b.getChannelData(0);
      for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/d.length,1.6);
      const s=actx.createBufferSource();s.buffer=b;
      const f=actx.createBiquadFilter();f.type='lowpass';f.frequency.value=420;
      s.connect(f);f.connect(g);
      g.gain.setValueAtTime(.3*V,t);g.gain.exponentialRampToValueAtTime(.001,t+.16);
      s.start();
    } else if(type==='hit'||type==='loot'){
      g.gain.setValueAtTime(.15*V,t);g.gain.exponentialRampToValueAtTime(.001,t+.1);
      const o=actx.createOscillator();o.type='square';o.frequency.setValueAtTime(type==='hit'?90:520,t);
      o.connect(g);o.start(t);o.stop(t+.1);
    } else if(type==='step'){
      const b=actx.createBuffer(1,1470,44100),d=b.getChannelData(0);
      for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/d.length,3);
      const s=actx.createBufferSource();s.buffer=b;
      const f=actx.createBiquadFilter();f.type='lowpass';f.frequency.value=opts.grass?300:900;
      s.connect(f);f.connect(g);
      g.gain.setValueAtTime((opts.grass?.05:.075)*V,t);g.gain.exponentialRampToValueAtTime(.001,t+.09);
      s.start();
    } else if(type==='groan'){
      const dur=.9+Math.random()*.7;
      const o=actx.createOscillator();o.type='sawtooth';
      const f0=58+Math.random()*52;
      o.frequency.setValueAtTime(f0,t);
      o.frequency.linearRampToValueAtTime(f0*(.7+Math.random()*.45),t+dur);
      const lfo=actx.createOscillator();lfo.frequency.value=4.5+Math.random()*4;
      const lg=actx.createGain();lg.gain.value=11;
      lfo.connect(lg);lg.connect(o.frequency);
      const f=actx.createBiquadFilter();f.type='lowpass';f.frequency.value=260;f.Q.value=4;
      o.connect(f);f.connect(g);
      g.gain.setValueAtTime(.001,t);
      g.gain.linearRampToValueAtTime(.22*V,t+dur*.3);
      g.gain.exponentialRampToValueAtTime(.001,t+dur);
      o.start(t);o.stop(t+dur);lfo.start(t);lfo.stop(t+dur);
    } else if(type==='gurgle'){
      const b=actx.createBuffer(1,22050,44100),d=b.getChannelData(0);
      for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*(1-i/d.length);
      const s=actx.createBufferSource();s.buffer=b;
      const f=actx.createBiquadFilter();f.type='lowpass';
      f.frequency.setValueAtTime(620,t);f.frequency.exponentialRampToValueAtTime(110,t+.5);
      s.connect(f);f.connect(g);
      g.gain.setValueAtTime(.24*V,t);g.gain.exponentialRampToValueAtTime(.001,t+.55);
      s.start();
    } else if(type==='hurt'){
      const o=actx.createOscillator();o.type='sawtooth';
      o.frequency.setValueAtTime(140,t);o.frequency.exponentialRampToValueAtTime(58,t+.18);
      const f=actx.createBiquadFilter();f.type='lowpass';f.frequency.value=500;
      o.connect(f);f.connect(g);
      g.gain.setValueAtTime(.2*V,t);g.gain.exponentialRampToValueAtTime(.001,t+.2);
      o.start(t);o.stop(t+.21);
    } else if(type==='reload'){
      for(let i=0;i<2;i++){
        const o=actx.createOscillator();o.type='square';o.frequency.value=i?700:460;
        const g2=actx.createGain();g2.connect(out);
        g2.gain.setValueAtTime(.055*V,t+i*.14);g2.gain.exponentialRampToValueAtTime(.001,t+i*.14+.05);
        o.connect(g2);o.start(t+i*.14);o.stop(t+i*.14+.06);
      }
    }
  }catch(e){}
}
export {sfx};
