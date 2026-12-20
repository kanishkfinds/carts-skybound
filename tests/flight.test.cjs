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
 for(let i=0;i<900&&p.stage!=='out';i++){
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
 for(const delay of [.2,2.9])for(const side of [0,1]){
  const s=launch(),p=s.players[side];
  // Isolate the two approaches so opposing cars cannot collide.
  s.players[1-side].stage='out';s.wind=p.dir*.1;
  advance(s,{},Math.ceil(delay/C.STEP));advance(s,{chute:true});
  for(let i=0;i<3600;i++)advance(s,{down:p.stage==='landed'});
  assert.equal(p.stage,'landed');assert.equal(p.points,5);
  assert.ok(p.touchdown);assert.equal(p.y,C.TOP);assert.ok(Math.abs(p.z)<1);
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
 for(let i=0;i<3400&&p.stage==='air';i++)advance(s,{});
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
test('the course has a 602 m gap on each side and a 19 m board',()=>{
 assert.equal(C.GAP,602);assert.equal(2*C.RADIUS,19);
 const s=launch();
 for(const p of s.players)near(Math.abs(p.z)+p.speed*p.launch,602,.001);
});
test('S has no effect in free fall and still slows the open chute',()=>{
 const neutral=launch(),braking=structuredClone(neutral);
 advance(neutral,{},300);advance(braking,{down:true},300);
 assert.deepEqual(braking,neutral);
 advance(neutral,{chute:true},150);advance(braking,{chute:true},150);
 advance(neutral,{},60);advance(braking,{down:true},60);
 assert.ok(braking.players[0].speed<neutral.players[0].speed);
 advance(neutral,{},960);advance(braking,{down:true},960);
 near(neutral.players[0].speed,21);
 near(braking.players[0].speed*3.6,50,.01);
 near(braking.players[0].vy,-(6.2-(6.2-4.2)/4));
});
test('W completes a forward flip and canopy tension levels the car',()=>{
 const s=launch(),p=s.players[0];
 advance(s,{up:true},420);
 assert.ok(p.pitch< -2*Math.PI);
 advance(s,{chute:true},240);
 assert.ok(Math.abs(Math.sin(p.pitch))<.06);
});
test('left and right bend the trajectory symmetrically',()=>{
 const a=launch(),b=launch();
 advance(a,{left:true},140);advance(b,{right:true},140);
 const l=a.players[0],r=b.players[0];
 assert.ok(l.vx<0&&r.vx>0);near(l.vx,-r.vx);near(l.heading,-r.heading);
});
test('a center touchdown skids over the edge without braking and stays on with braking',()=>{
 const s=launch(),p=s.players[0];
 s.wind=.1;s.players[1].stage='out';
 advance(s,{},156);advance(s,{chute:true},500);
 const before=structuredClone(p),guide=C.landingGuide(p,s.wind);
 assert.deepEqual(before,p);assert.ok(guide.brake.safe&&!guide.coast.safe);
 for(let i=0;i<3300&&p.stage==='air';i++)advance(s,{});
 assert.ok(p.touchdown&&p.points===5);
 const coast=structuredClone(s);
 advance(s,{down:true},600);advance(coast,{},600);
 assert.equal(p.stage,'landed');near(p.z,guide.brake.z,.15);
 assert.equal(coast.players[0].stage,'out');assert.equal(coast.players[0].points,0);
});
test('both braking and coasting travel twice the previous distance',()=>{
 for(const down of [false,true]){
  const s=duel(),p=s.players[0];
  Object.assign(p,{stage:'landed',vx:0,vz:6,x:0,z:0,y:C.TOP});
  advance(s,{down},1200);
  near(p.z,2*6/(down?4.6:2.1),.001);
 }
});

test('holding S during a steady glide slows gradually to 50 km/h and releasing recovers speed',()=>{
 const s=launch(true),p=s.players[0];
 advance(s,{},900);
 near(p.speed*3.6,75.6,.01);
 for(let i=1;i<=840;i++){
  const last=p.speed;
  advance(s,{down:true});
  assert.ok(p.speed<=last+1e-7&&last-p.speed<=1.8*C.STEP);
  if(i===180)assert.ok(p.speed*3.6>67&&p.speed*3.6<71);
 }
 near(p.speed*3.6,50,.02);
 advance(s,{},480);
 near(p.speed*3.6,75.6,.02);
});
test('wind draws both compass directions and all eleven strengths within bounds',()=>{
 for(const sign of [-1,1])for(let i=0;i<11;i++){
  const values=[sign<0?0:.999,(i+.5)/11];
  assert.equal(C.crosswind(()=>values.shift()),sign*(6+i)/100);
 }
});
test('the same crosswind moves cars on opposite ramps in the same world direction',()=>{
 for(const speed of [.06,.11,.16])for(const direction of [-1,1]){
  const s=duel();s.wind=speed*direction;
  const starts=s.players.map(p=>p.x);
  for(let i=0;i<36*C.STEP**-1;i++){
   C.step(s,s.players.map(p=>({up:p.stage==='ramp',chute:p.launch>.2,down:p.stage==='landed'})),C.STEP);
  }
  assert.equal(s.wind,speed*direction);
  for(const p of s.players){
   assert.equal(p.stage,'landed');
   const drift=direction*(p.x-starts[p.id]);
   assert.ok(drift>speed*23&&drift<speed*26);
  }
 }
});
