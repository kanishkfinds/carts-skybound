const assert = require('node:assert/strict');
const test = require('node:test');
const C = require('../dist/engine.js');
const run=(game, max=60*400, input=()=>({}))=>{for(let i=0;i<max&&game.phase!=='finished';i++)C.step(game,[input(game)],1/60);return game;};
test('four bots finish five attempts and score on the shared target',()=>{
 const s=run(C.create('ffa',5,['A','B','C','D'],[true,true,true,true]));
 assert.equal(s.phase,'finished');
 for(const p of s.players){assert.equal(p.history.length,5);assert.ok(p.history.every(x=>x>=0&&x<=5));assert.equal(p.total,p.history.reduce((a,b)=>a+b,0));}
 assert.ok(s.players.reduce((n,p)=>n+p.total,0)>0);
 assert.equal(C.standings(s).length,4);
});
test('2v2 teammates share team colors and scores',()=>{
 const s=run(C.create('team',3,['A','B','C','D'],[true,true,true,true]));
 const rows=C.standings(s);assert.equal(rows.length,2);assert.equal(s.players[0].color,s.players[2].color);assert.equal(s.players[1].color,s.players[3].color);
 assert.deepEqual(rows.map(r=>r.total),[s.players[0].total+s.players[2].total,s.players[1].total+s.players[3].total].sort((a,b)=>b-a));
});
test('driver can launch from ramp and deploy canopy; missed landing scores zero',()=>{
 let s=C.create('ffa',3);s.phase='active';let launch=false,chute=false;for(let i=0;i<2500;i++){let p=s.players[0];C.step(s,[p.stage==='ramp'?{up:true}:p.stage==='air'?{chute:true,right:true}:{}],1/60);launch ||= p.stage==='air';chute ||= p.chute;if(p.stage==='out')break}assert.ok(launch&&chute);assert.equal(s.players[0].stage,'out');assert.equal(s.players[0].points,0);
});
test('exact ring boundaries score from 5 to 1 on every axis',()=>{
 for(const [d,points] of [[0,5],[1.5,5],[1.501,4],[3.25,4],[3.26,3],[5.25,3],[5.26,2],[7.25,2],[7.26,1],[9.5,1],[9.51,0]]){
  for(const [x,z] of [[d,0],[-d,0],[0,d],[0,-d]])assert.equal(C.padAt(x,z)?.score||0,points);
 }
});
test('two drivers per ramp, reflected paths, shared center reachable from both directions',()=>{
 for(let i=0;i<4;i++){
  const s=C.create('team',3,[],[false,false,false,false]);s.phase='active';
  const p=s.players[i];s.wind=-Math.sign(p.x)*.1;assert.equal(p.dir,1-2*(i%2));
  assert.equal(p.z,-p.dir*(C.END+C.GAP));assert.equal(p.y,C.roadY(0));
  for(let frame=0;frame<2300&&p.stage!=='out';frame++){
   const input=[];input[i]={up:p.stage==='ramp',chute:p.launch>=.2,down:p.stage==='landed'};C.step(s,input,1/60);
  }
  assert.equal(p.stage,'landed');assert.equal(p.points,5);assert.equal(p.y,C.TOP);
 }
});
test('collision across the rim cancels points and prevents a second landing',()=>{
 const s=C.create();s.phase='active';
 s.players.forEach((p,i)=>Object.assign(p,{stage:i>=2?'out':'landed',x:9.3-2.1*i,y:C.TOP,z:0,vx:i===1?13:0,bot:false}));
 for(let i=0;i<240;i++)C.step(s,[{chute:true}],1/60);
 assert.equal(s.players[0].stage,'out');assert.equal(s.players[0].points,0);assert.equal(s.players[0].chute,false);
});
test('last positions decide round scores and a crash gets zero',()=>{
 const s=C.create();s.phase='active';s.time=41.999;
 s.players.forEach((p,i)=>Object.assign(p,{stage:i===3?'air':'landed',x:[0,2.5,6.25,-2.25][i],y:C.TOP+.001,z:0,vy:-15,bot:false}));
 C.step(s,[],1/60);assert.deepEqual(s.players.map(p=>p.total),[5,4,2,0]);assert.ok(s.players[3].crash);
});
test('four human input streams can run all selectable match lengths in either mode',()=>{
 for(const rounds of [3,5,7])for(const mode of ['team','ffa']){
  const s=C.create(mode,rounds,[],[false,false,false,false]);
  for(let i=0;i<28000&&s.phase!=='finished';i++){
   C.step(s,s.players.map(p=>({up:p.stage==='ramp',chute:p.launch>.16+p.id*.09})),1/60);
  }
  assert.equal(s.phase,'finished');assert.ok(s.players.every(p=>p.history.length===rounds&&p.total>0&&p.total<=5*rounds));
 }
});
