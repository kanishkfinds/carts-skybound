import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import C from '../dist/engine.js';
import {vehicle,car,viaduct,mountains,windMap} from '../dist/models.js';
import {makeSky} from '../dist/sky.js';
import {course} from '../dist/course.js';
import * as T from '../dist/vendor/three.module.min.js';
const file=n=>readFileSync(new URL('../dist/assets/strada/'+n+'.bin',import.meta.url)).buffer;
function check(g){
 g.computeBoundingBox();
 const pos=g.attributes.position;
 assert.ok(pos.array.every(Number.isFinite));assert.ok(g.index.array.every(i=>i<pos.count));assert.ok(!g.boundingBox.isEmpty());
}
test('both Strada Corsa 6S variants have four wheels, valid topology, complete paint groups',()=>{
 for(const name of ['corsa','corsa-lite']){
  const d=vehicle(file(name)),m=car(d,0x44ffaa);assert.equal(m.wheels.length,4);
  for(const g of [d.body,d.wheel]){
   check(g);assert.equal(g.groups.reduce((n,g)=>n+g.count,0),g.index.count);
   assert.ok(g.attributes.color.array.every(Number.isFinite));
  }
  assert.ok(d.body.boundingBox.max.z>2&&d.body.boundingBox.min.z< -2);
  for(const w of m.wheels)assert.ok(Math.abs(w.position.y-w.scale.y*d.radius)<.01);
 }
});
test('real Strada survey and wave data decode correctly',()=>{
 const v=viaduct(file('viaduct'),C),h=mountains(file('crinale'));
 check(h);check(v);assert.equal(v.attributes.position.count,18054);
 assert.equal(v.boundingBox.min.z,C.GAP);assert.ok(v.boundingBox.max.z>C.GAP+C.END);
 assert.ok(h.boundingBox.max.y>100);assert.equal(windMap(file('onda')).image.width,512);
 assert.ok(makeSky({}).material.fragmentShader.includes('vec3 lake'));
});
test('rendered launch surfaces match physics on both sides with exactly one scoring disc',()=>{
 const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}})},{get:(t,k)=>t[k]||(()=>{})});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 const scene=new T.Scene();
 course(scene,C,{bridges:new T.Texture(),chip:new T.Texture()},{viaduct:file('viaduct')});
 delete globalThis.document;scene.updateMatrixWorld();
 const targets=scene.children.filter(o=>o.geometry?.type==='CircleGeometry');
 assert.equal(targets.length,1);assert.equal(targets[0].geometry.parameters.radius,9.5);assert.equal(targets[0].position.y,C.TOP);
 const ramps=scene.children.filter(o=>o.isGroup);assert.equal(ramps.length,2);
 for(const [i,group] of ramps.entries()){
  const road=group.children[1],v=road.geometry.attributes.position;
  road.geometry.computeBoundingBox();
  const box=road.geometry.boundingBox;
  assert.equal(box.max.z-box.min.z-C.APRON,300);
  assert.equal(box.max.x-box.min.x,2*C.HALF_WIDTH);
  const spans=group.children.filter(x=>x.userData.station);
  assert.equal(spans.length,3);
  let end=C.END+C.GAP+C.APRON;
  for(const span of spans){
   check(span.geometry);
   assert.ok(Math.abs(span.geometry.boundingBox.max.z-end)<.001);
   end=span.geometry.boundingBox.min.z;
  }
  assert.equal(end,C.GAP);
  for(let j=0;j<v.count;j++){
   const p=new T.Vector3().fromBufferAttribute(v,j).applyMatrix4(road.matrixWorld);
   const t=C.END+C.GAP-Math.abs(p.z);
   assert.equal(Math.sign(p.z),i?-1:1);assert.ok(Math.abs(p.y-C.roadY(t))<.00002);
  }
 }
});
