const {test}=require('node:test');
const assert=require('node:assert/strict');
const C=require('../dist/engine.js');
const near=(a,b,tolerance=1e-6)=>assert.ok(Math.abs(a-b)<tolerance,`${a} vs ${b}`);
function duel(){
 const s=C.create('duel',1,[],[false,false]);
 s.phase='active';s.wind=0;
 return s;
}
function advance(s,input,n=1){
 for(let i=0;i<n;i++)C.step(s,[input,input],C.STEP);
}
function launch(arm=false){
 const s=duel(),p=s.players[0];
 for(let i=0;i<1200&&p.stage==='ramp';i++){
  advance(s,{up:true,chute:arm&&p.run>287&&!p.armed});
 }
 assert.equal(p.stage,'air');
 return s;
}
test('the 300 m run descends smoothly and the launch carries its velocity through the lip',()=>{
 assert.equal(C.STEP,1/120);assert.equal(C.END,300);
 assert.ok(C.roadY(0)>180);near(C.roadY(C.END),C.LIP);
 for(let i=1;i<C.END;i++)near((C.roadY(i+.01)-C.roadY(i-.01))/.02,C.slope(i));
 const s=launch(),[p,q]=s.players;
 assert.ok(s.time>8&&s.time<8.3);
 assert.ok(p.speed>58&&p.speed<60);
 near(p.vy/p.vz,C.slope(C.END),.002);
 near(p.z,-C.GAP+p.vz*p.launch,.001);
 near(p.y,C.LIP+p.vy*p.launch,.001);
 near(p.vz,-q.vz);near(p.vy,q.vy);
});
test('free fall has an unbroken arc, progressive drag, and no uncommanded canopy',()=>{
 const s=launch(),p=s.players[0];
 let peak=p.y,peakTime=p.launch;
 for(let i=0;i<620&&p.stage!=='out';i++){
  const {z,y,vy,vz}=p;
  advance(s,{});
  assert.ok(!p.chute&&p.vy<vy&&p.vz<vz);
  near(p.z-z,(vz+p.vz)*C.STEP/2);
  if(p.stage!=='out')near(p.y-y,(vy+p.vy)*C.STEP/2);
  if(p.y>peak){peak=p.y;peakTime=p.launch}
 }
 assert.ok(peakTime>1&&peakTime<1.2&&peak>C.LIP+5);
 assert.equal(p.stage,'out');assert.equal(p.points,0);assert.ok(!p.touchdown);
});
test('a tap just before launch waits for the apex and tension builds over 0.78 s',()=>{
 const s=launch(true),p=s.players[0];
 assert.ok(p.armed&&!p.chute);
 advance(s,{},120);assert.ok(p.vy>0&&!p.chute);
 advance(s,{},11);assert.ok(p.chute&&p.vy<0&&p.inflate<.03);
 const v=p.speed;
 advance(s,{},45);assert.ok(p.inflate>.45&&p.inflate<.55&&p.speed<v&&p.speed>35);
 advance(s,{},50);assert.equal(p.inflate,1);assert.ok(p.speed<35);
});
test('both directions can score five with an early tap or a delayed free fall',()=>{
 for(const delay of [.2,2.9]){
  const s=launch(),p=s.players[0];
  advance(s,{},Math.ceil(delay/C.STEP));advance(s,{chute:true});advance(s,{},1440);
  for(const r of s.players){
   assert.equal(r.stage,'landed');assert.equal(r.points,5);assert.ok(r.touchdown);assert.equal(r.y,C.TOP);
  }
  near(p.z,-s.players[1].z);
 }
});
test('air steering banks progressively without rotating momentum instantly',()=>{
 const s=launch(),p=s.players[0];
 advance(s,{right:true},12);
 assert.ok(p.heading>0&&p.vx>0&&p.vx<.4&&p.roll<0);
 const bank=p.roll;
 advance(s,{},120);
 assert.ok(Math.abs(p.roll)<Math.abs(bank)*.1&&p.vx>0);
});
test('braking shortens the slide and suspension recovers without moving the wheels below the surface',()=>{
 const s=launch(true),p=s.players[0];
 for(let i=0;i<1400&&p.stage==='air';i++)advance(s,{});
 assert.equal(p.stage,'landed');const z=p.z,clone=structuredClone(s);
 advance(s,{down:true},7);
 assert.ok(p.compression>.04&&p.compression<.13);
 advance(s,{down:true},240);advance(clone,{},247);
 assert.equal(p.y,C.TOP);near(p.compression,0);
 assert.ok(p.z>z&&p.z-z<(clone.players[0].z-z)*.55);
});
test('pose interpolation takes the short path through pi and leaves scoring state untouched',()=>{
 const s=duel(),p=s.players[0],frames=C.motion();
 p.heading=Math.PI-.02;frames.save(s);
 p.heading=-Math.PI+.04;p.x+=1;p.spin=2;
 const saved=structuredClone(s),drawn=frames.sample(s,.5).players[0];
 near(drawn.x,p.x-.5);near(drawn.heading,Math.PI+.01);near(drawn.spin,1);
 assert.deepEqual(s,saved);
 s.round++;assert.equal(frames.sample(s,.5),s);
});
test('guest playback fills irregular host intervals, drops old poses and resets between attempts',()=>{
 const m=C.motion();
 let state,lastX=-1,changes=0;
 for(let i=0;i<120;i++){
  if(i%4===0||i%4===3){
   state=duel();state.time=i/60;state.players[0].x=state.time;
   m.push(state);
  }
  const x=m.play(state,1/60).players[0].x;
  assert.ok(x>=lastX&&x<=state.time);
  if(x>lastX)changes++;
  lastX=x;
 }
 assert.ok(changes>110);
 const next=duel();next.round++;next.phase='countdown';m.push(next);
 assert.equal(m.play(next,1/60),next);
});
