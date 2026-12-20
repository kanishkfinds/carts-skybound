import {powerBank,PowerUnit} from './assets/strada/sonic-power.js';

// Run Strada's six-cylinder exhaust model independently of rendering.
export class EngineVoice{
 constructor(rate){
  const sine=Float32Array.from({length:4096},(_,i)=>Math.sin(i*Math.PI/2048));
  this.motor=new PowerUnit(rate,{sine,cars:powerBank(rate)});
  this.state=new Float32Array(111);
  this.delta=new Float32Array(111);
  this.state[0]=940;
  this.state[10]=this.state[19]=1;
  this.rate=rate;
 }
 render(left,right,[rpm,gas,speed,gear,cut]){
  const x=this.state,d=this.delta,n=left.length;
  const blend=(1-Math.exp(-n/(this.rate*.046)))/n;
  d[0]=(rpm-x[0])*blend;
  d[1]=(gas-x[1])*blend;
  d[2]=(.09+.89*gas-x[2])*blend;
  d[3]=(speed/65-x[3])*blend;
  d[9]=(cut-x[9])*blend*2;
  x[82]=gear;
  this.motor.process(left,right,x,d);
  for(let i=0;i<=9;i++)x[i]+=d[i]*n;
 }
}
if(typeof AudioWorkletProcessor!=='undefined'){
 class Motor extends AudioWorkletProcessor{
  constructor(){
   super();
   this.voice=new EngineVoice(sampleRate);
   this.params=null;
   this.port.onmessage=e=>this.params=e.data;
  }
  process(_,outputs){
   if(this.params)this.voice.render(outputs[0][0],outputs[0][1],this.params);
   return true;
  }
 }
 registerProcessor('corsa-six',Motor);
}
