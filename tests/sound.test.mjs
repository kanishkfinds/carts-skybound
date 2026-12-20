import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EngineVoice} from '../dist/motor-worklet.js';
import {makeContacts} from '../dist/assets/strada/sonic-foley.js';

test('Corsa engine produces finite stereo audio at idle, during shifts and at full speed',()=>{
 for(const rate of [44100,48000]){
  const voice=new EngineVoice(rate);
  const l=new Float32Array(128),r=l.slice();
  for(const tone of [[940,0,0,1,0],[7300,1,15,1,0],[4900,1,16,2,1],[7250,1,61,5,0]]){
   for(let i=0;i<100;i++)voice.render(l,r,tone);
   for(const channel of [l,r]){
    assert.ok(channel.every(Number.isFinite));
    assert.ok(channel.some(x=>Math.abs(x)>.001));
   }
  }
 }
});
test('all landing and gearbox samples contain audio',()=>{
 const bank=makeContacts({createBuffer(_,n){
  const data=new Float32Array(n);
  return {getChannelData:()=>data};
 }});
 for(const name of ['thud','fold','skin','joint','engage']){
  const data=bank[name].getChannelData(0);
  assert.ok(data.every(Number.isFinite)&&data.some(x=>Math.abs(x)>.01));
 }
});
