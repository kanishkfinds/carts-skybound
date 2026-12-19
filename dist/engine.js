/* CARTS: Skybound — original simulation, independent of rendering and networking. */
(function(root){
'use strict';
const COLORS=['#2ce3c5','#f7a64b','#a996ff','#f07196'];
const NAMES=['YOU','MILO','NOVA','AXEL'];
const RINGS=[
 {r:6,score:5,color:'#ffcb32'}, {r:13,score:4,color:'#ed3844'},
 {r:21,score:3,color:'#3267d3'}, {r:29,score:2,color:'#21283b'}, {r:38,score:1,color:'#f5efe1'}
];
const END=100, GAP=170, TOP=10, GRAV=9.81, MAX=45, EDGE=5.65;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const approach=(a,b,k)=>a+(b-a)*Math.min(1,k);
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const roadY=t=>49+.48*(END-t)+.014*(Math.max(0,t-78)**2-484);
const slope=t=>-.48+.028*Math.max(0,t-78);
const padAt=(x,z)=>RINGS.find(r=>Math.hypot(x,z)<=r.r);
function makeRacer(i,name=NAMES[i],bot=i>0) {
 const dir=i%2?-1:1;
 return {id:i,name,bot,color:COLORS[i],total:0,history:[],dir,run:0,x:dir*(i<2?-3:3),y:roadY(0),z:-dir*(GAP+END),heading:dir===1?0:Math.PI,vx:0,vz:0,vy:0,speed:0,chute:false,stage:'ramp',points:0,settled:0,launch:0,hit:0};
}
function create(mode='ffa',rounds=5,names=NAMES,bots=[false,true,true,true]){
 return {mode,rounds,round:1,phase:'countdown',timer:3,time:0,wind:0.8,players:Array.from({length:mode==='duel'?2:4},(_,i)=>({...makeRacer(i,names[i]||NAMES[i],bots[i]??true),color:COLORS[mode==='team'?i%2:i]})),finishDelay:0};
}
function startRound(s){
 s.phase='countdown';s.timer=3;s.time=0;s.finishDelay=0;
 s.wind=[.8,-1.7,2.1,-.8,1.4][(s.round-1)%5];
 s.players=s.players.map((p,i)=>({...makeRacer(i,p.name,p.bot),color:p.color,total:p.total,history:p.history}));
}
function scoreAt(p){return p.stage==='landed'?(padAt(p.x,p.z)?.score||0):0;}
function botInput(p,s){
 if(p.stage==='ramp')return {up:true};
 if(p.stage!=='air')return {};
 const n=(p.id*3+s.round*7)%11;
 const dx=(p.id<2?-1:1)*p.dir*(1+n*.93)-p.x;
 const dz=p.dir*((n*5)%18-11)-p.z;
 const h=Math.max(0,p.y-TOP),d=Math.hypot(dx,dz);
 const delta=wrap(Math.atan2(dx-s.wind*h/5.6,dz)-p.heading);
 return {chute:p.launch>.17+n*.034,left:d>9&&delta<-.04,right:d>9&&delta>.04,
 up:d>h*3.28+7,down:d<h*2.88+4||d<7};
}
function fall(p){p.stage='fall';p.chute=false;p.points=0;p.settled=0}
function stepPlayer(p,input,dt,s){
 p.hit=Math.max(0,p.hit-dt); if(p.stage==='out')return;
 const steer=Number(!!input.right)-Number(!!input.left);
 if(p.stage==='ramp'){
  const base=p.dir===1?0:Math.PI;
  p.speed=clamp(p.speed+((input.up?22:0)-(input.down?34:0)-p.speed*.19)*dt,0,MAX);
  let angle=clamp(p.heading-base+steer*dt*1.05,-.32,.32);
  if(!steer)angle=approach(angle,0,dt*3);
  p.x+=Math.sin(angle)*p.dir*p.speed*dt;
  if(Math.abs(p.x)>EDGE){p.x=clamp(p.x,-EDGE,EDGE);angle*=-.32;p.speed*=.86;p.hit=.35}
  p.heading=base+angle;
  p.run=Math.min(END,p.run+Math.cos(angle)*p.speed*dt);
  p.z=-p.dir*(GAP+END-p.run);p.y=roadY(p.run);
  p.vx=Math.sin(p.heading)*p.speed;p.vz=Math.cos(p.heading)*p.speed;
  if(p.run===END){p.stage='air';p.vy=p.speed*slope(END);p.launch=0;}
  return;
 }
 if(p.stage==='air'||p.stage==='fall'){
  const air=p.stage==='air';
  p.launch+=dt;
  if(air&&input.chute)p.chute=true;
  if(air)p.heading=wrap(p.heading+steer*dt*(p.chute?1.32:.34));
  if(p.chute){
   const v=input.down?6:input.up?28:18;
   p.vx=approach(p.vx,Math.sin(p.heading)*v+s.wind,dt*2);
   p.vz=approach(p.vz,Math.cos(p.heading)*v,dt*2);
   p.vy=approach(p.vy,input.down?-3.8:input.up?-7:-5.6,dt*2);
  }else{p.vy-=GRAV*dt;p.vx+=s.wind*dt*.08;p.vz*=1-dt*.025}
  p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;p.speed=Math.hypot(p.vx,p.vz);
  if(air&&p.y<=TOP&&p.vy<0){
   if(padAt(p.x,p.z)){
    if(!p.chute||p.vy< -10){p.stage='out';p.chute=false;p.crash=true;return}
    p.stage='landed';p.y=TOP;p.vy=0;p.vx*=.55;p.vz*=.55;p.chute=false;p.settled=0;p.points=scoreAt(p);
   }else fall(p);
  }
  if(p.y<=0){p.stage='out';p.y=0;p.speed=0;}
  return;
 }
 if(p.stage==='landed'){
  const friction=Math.exp(-dt*(input.down?4.3:2.25));
  p.vx*=friction;p.vz*=friction;p.x+=p.vx*dt;p.z+=p.vz*dt;
  p.speed=Math.hypot(p.vx,p.vz);
  p.settled=p.speed<.55?p.settled+dt:0;
 }
}
function collide(s){
 for(let i=0;i<s.players.length;i++)for(let j=i+1;j<s.players.length;j++){
  let a=s.players[i],b=s.players[j];
  if(a.stage==='out'||b.stage==='out'||a.stage==='fall'||b.stage==='fall'||a.stage==='ramp'||b.stage==='ramp'||Math.abs(a.y-b.y)>1.5)continue;
  let dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz);
  if(d<3.1){let nx=d>.01?dx/d:1,nz=d>.01?dz/d:0,move=(3.1-d)*.54;
   a.x-=nx*move;a.z-=nz*move;b.x+=nx*move;b.z+=nz*move;
   let rel=(a.vx-b.vx)*nx+(a.vz-b.vz)*nz;
   if(rel>0){let m=Math.max(2,rel*.68);a.vx-=nx*m;a.vz-=nz*m;b.vx+=nx*m;b.vz+=nz*m;}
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
const api={COLORS,NAMES,RINGS,GAP,EDGE,slope,END,TOP,MAX,clamp,roadY,padAt,create,step,standings,startRound};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.Carts=api;
})(typeof globalThis!=='undefined'?globalThis:this);
