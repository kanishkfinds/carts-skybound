import {makeContacts} from './assets/strada/sonic-foley.js';
import {EngineVoice} from './motor-worklet.js';
const clamp=x=>Math.min(1,Math.max(0,x));
const gears=[16,26,38,51,66];
export function driveTone(speed,throttle){
 const gear=gears.findIndex(v=>speed<v);
 const i=gear<0?4:gear;
 return [Math.min(7820,Math.max(throttle?2400:940,speed/gears[i]*7800)),+throttle,speed,i+1];
}
export function airRush(p){
 if(!p)return 0;
 if(p.stage==='ramp')return .55*clamp((p.speed-26)/34)**1.6;
 if(p.stage!=='air'&&p.stage!=='fall')return 0;
 return clamp(.14+Math.hypot(p.speed,p.vy)/66)*(1-.47*p.inflate);
}
function sound(ac){
 const master=ac.createGain(),motor=ac.createGain(),wind=ac.createGain();
 master.gain.value=.74;motor.gain.value=wind.gain.value=0;
 const limiter=ac.createDynamicsCompressor();
 limiter.threshold.value=-10;limiter.ratio.value=6;
 motor.connect(master);wind.connect(master);master.connect(limiter);limiter.connect(ac.destination);
 const contacts=makeContacts(ac);
 function play(name,volume,delay=0,rate=1){
  const sample=ac.createBufferSource(),level=ac.createGain();
  sample.buffer=contacts[name];sample.playbackRate.value=rate;
  level.gain.value=volume;sample.connect(level);level.connect(master);
  sample.start(ac.currentTime+delay);
 }
 const noise=ac.createBuffer(1,ac.sampleRate*2,ac.sampleRate);
 const data=noise.getChannelData(0);
 for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
 const source=ac.createBufferSource(),filter=ac.createBiquadFilter();
 source.buffer=noise;source.loop=true;filter.type='lowpass';filter.Q.value=-3;
 source.connect(filter);filter.connect(wind);source.start();
 let node,params=null,gear=1,shift=0,active=false;
 async function load(){
  try{
   await ac.audioWorklet.addModule(new URL('./motor-worklet.js',import.meta.url));
   node=new AudioWorkletNode(ac,'corsa-six',{numberOfInputs:0,outputChannelCount:[2]});
  }catch{
   // Older or non-secure local browsers still use the same motor model.
   const synth=new EngineVoice(ac.sampleRate);
   node=ac.createScriptProcessor(1024,0,2);
   node.onaudioprocess=({outputBuffer:b})=>{
    if(params)synth.render(b.getChannelData(0),b.getChannelData(1),params);
   };
  }
  node.connect(motor);
 }
 load();
 const fade=(param,value,time=.05)=>param.setTargetAtTime(value,ac.currentTime,time);
 return {
  mute(off){fade(master.gain,off?0:.74,.012)},
  impact(){
   play('thud',.97,0,.81);play('fold',.66,.009,.92);
   play('skin',.46,.042,1.04);play('joint',.31,.098,.78);
  },
  update(p,throttle,rush){
   if(!p&&!active)return;
   active=!!p;
   const driving=p?.stage==='ramp',jump=p?.stage==='air'&&p.launch<.8;
   if(driving||jump){
    const tone=driveTone(p.speed,driving&&throttle);
    if(driving&&tone[3]>gear){shift=ac.currentTime+.092;play('engage',.23)}
    gear=tone[3];
    if(jump)tone[0]=1100+6100*Math.exp(-p.launch*4);
    params=[...tone,Number(ac.currentTime<shift)];
    fade(motor.gain,driving?(throttle ? .86 : .39):.48*Math.exp(-p.launch*4));
   }else{
    gear=1;params=null;fade(motor.gain,0);
   }
   node?.port?.postMessage(params);
   fade(filter.frequency,320+2300*rush);
   fade(wind.gain,rush*(.56+.07*Math.sin(ac.currentTime*12)));
  }
 };
}
// Draw tapered streaks in screen space, leaving the car and target unobstructed.
const layer=document.createElement('canvas'),ctx=layer.getContext('2d');
layer.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none';
layer.setAttribute('aria-hidden','true');
document.getElementById('scene').after(layer);
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
function streaks(p,rush,time){
 layer.hidden=reduce.matches||rush<.055;
 if(layer.hidden)return;
 const scale=Math.min(1,1200/innerWidth,900/innerHeight);
 const w=Math.round(innerWidth*scale),h=Math.round(innerHeight*scale);
 if(layer.width!==w||layer.height!==h){layer.width=w;layer.height=h}
 ctx.clearRect(0,0,w,h);
 const x=w*(.5+.085*p.steer),y=h*(.46+.08*clamp(-p.vy/32));
 for(let i=0;i<155;i++){
  const a=i*2.399963,dx=Math.cos(a)*w,dy=Math.sin(a)*h;
  const t=(i*.618034+time*(1.28+.19*(i%7)))%1;
  const d=.235+.51*t*t+.09*(1-rush);
  const len=(.04+.036*(i%6))*rush;
  const width=(i%8===0?4.8:1.65)*rush;
  ctx.fillStyle=i%5?'white':'#79ebff';
  ctx.globalAlpha=rush*(i%8===0 ? .94 : .71)*Math.sin(Math.PI*t);
  ctx.beginPath();
  ctx.moveTo(x+dx*d,y+dy*d);
  ctx.lineTo(x+dx*(d+len)-Math.sin(a)*width,y+dy*(d+len)+Math.cos(a)*width);
  ctx.lineTo(x+dx*(d+len)+Math.sin(a)*width,y+dy*(d+len)-Math.cos(a)*width);
  ctx.fill();
 }
}
let audio;
window.Effects={
 init(ac){audio??=sound(ac)},
 mute(off){audio?.mute(off)},
 update(p,throttle,cam,time,impact){
  const rush=airRush(p);
  audio?.update(p,throttle,rush);
  if(impact)audio?.impact();
  streaks(p,cam?0:rush,time);
 }
};
