/* CARTS: Skybound — original simulation, independent of rendering and networking. */
(function(root){
'use strict';
const COLORS=['#2ce3c5','#f7a64b','#a996ff','#f07196'];
const NAMES=['YOU','MILO','NOVA','AXEL'];
const RINGS=[
 {r:1.5,score:5,color:'#ffcb32'}, {r:3.25,score:4,color:'#ed3844'},
 {r:5.25,score:3,color:'#3267d3'}, {r:7.25,score:2,color:'#21283b'}, {r:9.5,score:1,color:'#f5efe1'}
];
const RADIUS=RINGS.at(-1).r;
// Distances in metres, seconds, and radians. The launch tangents and surface
// come from the same integrated slope, including the last fraction of a step.
const END=300, GAP=602, TOP=10, GRAV=9.81, MAX=62, EDGE=7.45;
const HALF_WIDTH=9, APRON=10, LIP=151.8, STEP=1/120, OPEN_TIME=.78;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const approach=(a,b,k)=>a+(b-a)*(1-Math.exp(-k));
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x)};
const slope=t=>-.12-.54*smooth(t/72)+.845*smooth((t-174)/126);
function integral(t,length){
 const u=clamp(t/length,0,1);
 return length*u*u*u*(1-.5*u)+Math.max(0,t-length);
}
const rise=t=>-.12*t-.54*integral(t,72)+.845*integral(t-174,126);
const baseHeight=LIP-rise(END);
const roadY=t=>baseHeight+rise(t);
const padAt=(x,z)=>RINGS.find(r=>Math.hypot(x,z)<=r.r);
function makeRacer(i,name=NAMES[i],bot=i>0) {
 const dir=i%2?-1:1;
 return {id:i,name,bot,color:COLORS[i],total:0,history:[],dir,run:0,x:dir*(i<2?-3:3),y:roadY(0),z:-dir*(GAP+END),heading:dir===1?0:Math.PI,vx:0,vz:0,vy:0,speed:0,flip:0,flipRate:0,pitch:Math.atan(slope(0)),roll:0,steer:0,spin:0,armed:false,airBrake:0,inflate:0,compression:0,springSpeed:0,chute:false,stage:'ramp',points:0,settled:0,launch:0,hit:0};
}
// Only the server (or solo simulation) draws wind, once per attempt.
function crosswind(random=Math.random){
 const direction=random()<.5?-1:1;
 return direction*(6+Math.floor(random()*11))/100;
}
function create(mode='ffa',rounds=5,names=NAMES,bots=[false,true,true,true]){
 return {mode,rounds,round:1,phase:'countdown',timer:3,time:0,wind:crosswind(),players:Array.from({length:mode==='duel'?2:4},(_,i)=>({...makeRacer(i,names[i]||NAMES[i],bots[i]??true),color:COLORS[mode==='team'?i%2:i]})),finishDelay:0};
}
function startRound(s){
 s.phase='countdown';s.timer=3;s.time=0;s.finishDelay=0;
 s.wind=crosswind();
 s.players=s.players.map((p,i)=>({...makeRacer(i,p.name,p.bot),color:p.color,total:p.total,history:p.history}));
}
function scoreAt(p){return p.stage==='landed'?(padAt(p.x,p.z)?.score||0):0;}
function botInput(p,s){
 if(p.stage==='ramp')return {up:true};
 if(p.stage==='landed')return {down:true};
 if(p.stage!=='air')return {};
 const n=(p.id*3+s.round*7)%11;
 const dx=(p.id<2?-1:1)*p.dir*(1+n*.28)-p.x;
 const dz=p.dir*(n%4-7)-p.z;
 const h=Math.max(0,p.y-TOP),d=Math.hypot(dx,dz);
 const delta=wrap(Math.atan2(dx-s.wind*h/6.2,dz)-p.heading);
 const steer=delta-.09*p.steer;
 return {chute:p.launch>.68+n*.061,left:d>8&&steer<-.006,right:d>8&&steer>.006,
 up:p.inflate===1&&d>h*3.39+10,down:p.inflate===1&&(d<h*3.38+2||d<3)};
}
function fall(p){
 p.stage='fall';p.chute=p.armed=false;p.inflate=0;p.points=p.settled=0;
 // A car sliding off the edge starts falling from rest.
 p.vy=Math.min(p.vy,0);
}
function coast(p,brake,dt){
 const k=brake?2.3:1.05;
 const drag=Math.exp(-k*dt);
 p.x+=p.vx*(1-drag)/k;p.z+=p.vz*(1-drag)/k;
 p.vx*=drag;p.vz*=drag;
 p.speed=Math.hypot(p.vx,p.vz);
 p.settled=p.speed<.55?p.settled+dt:0;
 p.pitch+=wrap(-p.pitch)*(1-Math.exp(-dt*12));p.roll*=Math.exp(-dt*10);
 // A critically damped suspension takes up the landing impulse. Only the
 // sprung body moves. Tyres stay on the scoring plane throughout the slide.
 const q=p.springSpeed+16*p.compression,decay=Math.exp(-16*dt);
 p.compression=(p.compression+q*dt)*decay;
 p.springSpeed=(p.springSpeed-16*q*dt)*decay;
 p.spin+=p.speed*dt;
}
function drive(p,input,dt){
 const base=p.dir===1?0:Math.PI;
 const grade=slope(p.run),cosGrade=1/Math.hypot(1,grade);
 const oldSpeed=p.speed;
 const gas=input.up&&!input.down;
 const gravity=oldSpeed>0||gas?-GRAV*grade*cosGrade:0;
 const power=gas?14.5/(1+oldSpeed*.012):0;
 const resistance=.9+.00248*oldSpeed*oldSpeed;
 p.speed=clamp(oldSpeed+(gravity+power-resistance-(input.down?23:0))*dt,0,MAX);
 // Limit lateral acceleration at speed. A glancing wall touch removes lateral
 // momentum once instead of multiplying the car's speed down on every tick.
 const limit=.34/(1+p.speed*.024);
 let angle=approach(p.heading-base,limit*p.steer,dt*6);
 const v=.5*(oldSpeed+p.speed);
 const forward=v*Math.cos(angle)*cosGrade;
 const used=forward>0?Math.min(dt,(END-p.run)/forward):dt;
 p.x+=p.dir*Math.sin(angle)*v*used;
 if(Math.abs(p.x)>EDGE){
  if(p.hit===0){p.speed*=1-.55*Math.abs(angle);p.hit=.18}
  p.x=clamp(p.x,-EDGE,EDGE);angle=0;
 }
 p.run=Math.min(END,p.run+forward*used);
 if(END-p.run<1e-8)p.run=END;
 p.heading=base+angle;
 p.z=-p.dir*(GAP+END-p.run);p.y=roadY(p.run);
 const g=slope(p.run);
 p.pitch=Math.atan(g*Math.cos(angle));
 p.roll=approach(p.roll,-.045*p.steer*p.speed/MAX,dt*7);
 p.vx=p.dir*Math.sin(angle)*p.speed;
 p.vz=p.dir*Math.cos(angle)*p.speed/Math.hypot(1,g);
 p.vy=p.dir*p.vz*g;p.spin+=used*v;
 if(input.chute&&p.run>=END-15)p.armed=true;
 if(p.run===END){
  p.stage='air';p.launch=0;
  return dt-used;
 }
 return 0;
}
function fly(p,input,dt,wind){
 const air=p.stage==='air';
 p.launch+=dt;
 if(air&&input.chute)p.armed=true;
 // An early tap queues the canopy for the arc's apex. Until then the car is
 // ballistic. Rigging tension builds with fabric area over the opening time.
 if(p.armed&&p.vy<=0)p.chute=true;
 if(p.chute)p.inflate=Math.min(1,p.inflate+dt/OPEN_TIME);
 const lift=smooth(p.inflate);
 const command=Number(!!input.up)-Number(p.chute&&!!input.down);
 // Ramp the requested speed down over four seconds. Keep the normal
 // canopy drag and steering response independent of the brake pedal.
 p.airBrake=clamp(p.airBrake+(command<0?dt/4:-dt*2),0,1);
 const trim=command<0?command*.25:command;
 const free=1-lift;
 const vx=p.vx,vy=p.vy,vz=p.vz;
 const flow=Math.hypot(vx-wind,vy,vz);
 const drag=.00083*flow;
 if(air){
  p.heading=wrap(p.heading+p.steer*(.78*free+.98*lift)*dt);
  // Banked air control bends the path without rotating the entire velocity.
  const bank=free*p.steer*8;
  p.vx+=bank*Math.cos(p.heading)*dt;
  p.vz-=bank*Math.sin(p.heading)*dt;
 }
 p.vx-=(vx-wind)*drag*free*dt;
 p.vz-=vz*drag*free*dt;
 p.vy-=(GRAV+vy*drag+(air?1.15*trim:0))*free*dt;
 if(lift>0){
  const v=trim>0?30:21-(21-50/3.6)*p.airBrake;
  const sink=6.2+trim*(trim<0?2:.9)+.56*p.steer*p.steer;
  p.vx=approach(p.vx,Math.sin(p.heading)*v+wind,dt*2.25*lift);
  p.vz=approach(p.vz,Math.cos(p.heading)*v,dt*2.25*lift);
  p.vy=approach(p.vy,-sink,dt*2.8*lift);
 }
 p.speed=Math.hypot(p.vx,p.vz);
 const angle=Math.atan2(p.vy,Math.max(p.speed,4));
 // Pitch freely around the axle. Line tension rights the car on opening.
 if(air&&!p.chute){
  p.flipRate=approach(p.flipRate,-trim*2.15,dt*6);
  p.flip+=p.flipRate*dt;
 }else{
  p.flipRate=0;
  p.flip+=wrap(-p.flip)*(1-Math.exp(-dt*6));
 }
 const pitch=free*clamp(angle,-1.16,.45)+lift*(-.05-.31*trim)+p.flip;
 p.pitch=approach(p.pitch,pitch,dt*4.8);
 p.roll=approach(p.roll,-p.steer*(.39*free+.24*lift),dt*5.6);
 p.spin+=p.speed*Math.exp(-.45*p.launch)*dt;
 const dy=.5*(vy+p.vy)*dt;
 const crosses=air&&dy<0&&p.y+dy<=TOP;
 const fraction=crosses?clamp((p.y-TOP)/-dy,0,1):1;
 const dx=.5*(vx+p.vx)*dt,dz=.5*(vz+p.vz)*dt;
 p.x+=dx*fraction;p.y+=dy*fraction;p.z+=dz*fraction;
 if(crosses){
  if(padAt(p.x,p.z)){
   p.y=TOP;p.touchdown=true;
   if(!p.chute||p.vy< -10||lift<.65){
    p.stage='out';p.chute=p.armed=false;p.crash=true;p.speed=0;return;
   }
   p.stage='landed';p.springSpeed=-p.vy*.62;p.vy=0;p.vx*=.55;p.vz*=.55;
   p.chute=p.armed=false;p.inflate=0;p.settled=0;
   coast(p,input.down,dt*(1-fraction));
   p.points=scoreAt(p);
  }else{
   fall(p);
   p.x+=dx*(1-fraction);p.z+=dz*(1-fraction);p.y+=dy*(1-fraction);
  }
 }
 if(p.y<=0){p.stage='out';p.y=p.speed=0;}
}
function stepPlayer(p,input,dt,s){
 p.hit=Math.max(0,p.hit-dt);if(p.stage==='out')return;
 const raw=Number(!!input.right)-Number(!!input.left);
 p.steer=approach(p.steer,raw,dt*(raw?12:17));
 if(p.stage==='ramp')dt=drive(p,input,dt);
 if(dt<=0)return;
 if(p.stage==='landed')coast(p,input.down,dt);
 else fly(p,input,dt,s.wind);
}
// Preview a hands-off glide and two stopping points. Run only for the local
// HUD. A copy keeps steering, scoring and collisions authoritative.
function landingGuide(driver,wind){
 if(driver.stage!=='air'||driver.inflate!==1)return null;
 const p={...driver},env={wind},neutral={};
 for(let i=0;i<1600&&p.stage==='air';i++){
  stepPlayer(p,neutral,p.y-TOP>12?1/30:STEP,env);
 }
 if(p.stage!=='landed')return null;
 const stop=down=>{
  const end={...p};
  coast(end,down,12);
  return {x:end.x,z:end.z,safe:!!padAt(end.x,end.z)};
 };
 return {x:p.x,z:p.z,brake:stop(true),coast:stop(false)};
}
function collide(s){
 for(let i=0;i<s.players.length;i++)for(let j=i+1;j<s.players.length;j++){
  let a=s.players[i],b=s.players[j];
  if(a.stage==='out'||b.stage==='out'||a.stage==='fall'||b.stage==='fall'||a.stage==='ramp'||b.stage==='ramp'||Math.abs(a.y-b.y)>1.5)continue;
  let dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz);
  if(d>4.6)continue;
  let nx=d>.001?dx/d:1,nz=d>.001?dz/d:0;
  // A nose-to-nose hit contacts earlier than a scrape along the doors.
  const reach=p=>1.02+1.19*(nx*Math.sin(p.heading)+nz*Math.cos(p.heading))**2;
  const overlap=reach(a)+reach(b)-d;
  if(overlap>.0001){const move=overlap*.501;
   a.x-=nx*move;a.z-=nz*move;b.x+=nx*move;b.z+=nz*move;
   let rel=(a.vx-b.vx)*nx+(a.vz-b.vz)*nz;
   if(rel>0){let m=rel*.63;a.vx-=nx*m;a.vz-=nz*m;b.vx+=nx*m;b.vz+=nz*m;}
   a.settled=0;b.settled=0;a.hit=b.hit=.35;
  }
 }
}
function step(s,inputs,dt){
 if(s.phase==='finished')return;
 if(s.phase==='countdown'){s.timer-=dt;if(s.timer<=0){s.phase='active';s.timer=42;}return;}
 if(s.phase==='intermission'){s.timer-=dt;if(s.timer<=0){if(s.round>=s.rounds){s.phase='finished';s.timer=0;}else{s.round++;startRound(s);}}return;}
 s.time+=dt;s.timer=Math.max(0,42-s.time);
 s.players.forEach(p=>stepPlayer(p,p.bot?botInput(p,s):inputs[p.id]||{},dt,s));
 collide(s);
 for(const p of s.players)if(p.stage==='landed'){
  p.points=scoreAt(p);
  if(!p.points)fall(p);
 }
 const all=s.players.every(p=>p.stage==='out'||(p.stage==='landed'&&p.settled>1.3));
 s.finishDelay=all?s.finishDelay+dt:0;
 if(s.finishDelay>1.5||s.timer<=0){
  s.players.forEach(p=>{let points=scoreAt(p);p.points=points;p.total+=points;p.history.push(points);});
  s.phase='intermission';s.timer=4;
 }
}
function standings(s){
 const rows=s.mode==='team'?[{name:'TEAL TEAM',color:COLORS[0],ids:[0,2],total:s.players[0].total+s.players[2].total},{name:'AMBER TEAM',color:COLORS[1],ids:[1,3],total:s.players[1].total+s.players[3].total}]:s.players.map(p=>({name:p.name,color:p.color,ids:[p.id],total:p.total}));
 return rows.sort((a,b)=>b.total-a.total);
}
// Draw interpolated poses without feeding visual smoothing back into scoring.
// Solo retains one physics step. Online clients buffer server snapshots to
// cover network jitter, then play through them at nearly real-time speed.
const poseFields=['run','x','y','z','speed','pitch','roll','spin','steer','inflate','launch','compression'];
function motion(){
 const previous={players:[]},view={players:[]},queue=[];
 let cursor=0,interval=1/30;
 function copy(out,s){
  const players=out.players;
  Object.assign(out,s);out.players=players;
  players.length=s.players.length;
  for(let i=0;i<players.length;i++)players[i]=Object.assign(players[i]||{},s.players[i]);
 }
 function between(a,b,t){
  if(!a||a.round!==b.round||a.phase!=='active'||b.phase!=='active'||t>=1)return b;
  copy(view,b);
  view.time=a.time+(b.time-a.time)*t;
  for(let i=0;i<b.players.length;i++){
   const from=a.players[i],to=b.players[i],p=view.players[i];
   if(from.stage==='out'||to.stage==='out')continue;
   for(const k of poseFields)p[k]=from[k]+(to[k]-from[k])*t;
   p.heading=from.heading+wrap(to.heading-from.heading)*t;
  }
  return view;
 }
 function push(s){
  const last=queue.at(-1);
  if(s.phase!=='active'||!last||s.round!==last.round||s.time-last.time>.3){
   queue.length=0;interval=1/30;cursor=s.time-.05;
  }else{
   if(s.time<=last.time)return;
   interval=clamp(.8*interval+.2*(s.time-last.time),.015,.11);
  }
  if(s.phase==='active')queue.push(s);
  if(queue.length>10)queue.shift();
 }
 function play(s,dt){
  if(s.phase!=='active'||!queue.length)return s;
  const latest=queue.at(-1).time;
  const error=latest-cursor-dt-Math.max(.042,interval*1.45);
  cursor=Math.min(latest,cursor+dt*clamp(1+error*3,.89,1.15));
  while(queue.length>1&&queue[1].time<=cursor)queue.shift();
  const [a,b]=queue;
  return !b||cursor<=a.time?a:between(a,b,(cursor-a.time)/(b.time-a.time));
 }
 return {save:s=>copy(previous,s),sample:(s,t)=>between(previous,s,t),push,play};
}
const api={crosswind,landingGuide,RADIUS,motion,STEP,HALF_WIDTH,APRON,LIP,OPEN_TIME,COLORS,NAMES,RINGS,GAP,EDGE,slope,END,TOP,MAX,clamp,roadY,padAt,create,step,standings,startRound};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.Carts=api;
})(typeof globalThis!=='undefined'?globalThis:this);
