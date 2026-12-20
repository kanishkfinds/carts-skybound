const {test}=require('node:test');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {setTimeout:delay}=require('node:timers/promises');
const {io}=require('socket.io-client');
const {createServer}=require('../index');
const origin='https://kanishkfinds.github.io';
const create={action:'create',name:'Host',mode:'duel',rounds:3};
function next(s,event,match=()=>true){
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{s.off(event,receive);reject(Error('Timeout: '+event))},3500);
  function receive(x){
   if(!match(x))return;
   clearTimeout(timer);s.off(event,receive);resolve(x);
  }
  s.on(event,receive);
 });
}
async function setup(t,options={}){
 const app=createServer({origins:[origin],...options});
 const clients=[];
 t.after(async()=>{clients.forEach(c=>c.disconnect());await app.close()});
 app.httpServer.listen(0,'127.0.0.1');
 await once(app.httpServer,'listening');
 const url='http://127.0.0.1:'+app.httpServer.address().port;
 function client(transport,site=origin){
  const s=io(url,{forceNew:true,transports:[transport],upgrade:false,reconnection:false,extraHeaders:{Origin:site}});
  clients.push(s);return s;
 }
 async function enter(transport,data,event='admitted'){
  const s=client(transport);
  const answer=next(s,event);
  s.emit('enter',{protocol:1,...data});
  return [s,await answer];
 }
 return {...app,url,enter,client};
}
for(const transport of ['websocket','polling']){
 test(transport+' admission, authoritative movement, recovery and rematch',async t=>{
  const {enter,rooms}=await setup(t);
  const [a,{code,id}]=await enter(transport,create);
  assert.match(code,/^[A-Z0-9]{4}$/);assert.equal(id,0);
  const join={action:'join',name:'Guest',code};
  const [b,seat]=await enter(transport,join);
  assert.equal(seat.id,1);
  assert.match((await enter(transport,join,'ended'))[1],/full/);
  const room=rooms.get(code);
  const ready=next(b,'lobby',l=>l.players[0].ready);
  a.emit('ready');await ready;assert.ok(!room.game);
  const both=Promise.all([a,b].map(s=>next(s,'snapshot')));
  b.emit('ready');
  const [one,two]=await both;
  assert.deepEqual(one,two);
  assert.equal(one.state.phase,'countdown');
  assert.equal(one.state.players.length,2);
  room.game.timer=.01;
  await next(b,'snapshot',x=>x.state.phase==='active');
  b.emit('input',{match:1,round:1,buttons:999});
  b.emit('snapshot',{state:{phase:'finished'}});
  b.emit('input',{match:1,round:1,buttons:1,total:999,id:0});
  const moved=await next(a,'snapshot',x=>x.state.players[1].speed>0);
  assert.equal(moved.state.players[1].total,0);
  assert.equal(moved.state.players[0].speed,0);
  const offline=next(a,'lobby',l=>!l.players[1].connected);
  b.disconnect();await offline;
  const paused=room.game.time;
  await delay(90);assert.equal(room.game.time,paused);
  const resume={action:'resume',code,token:seat.token};
  assert.match((await enter(transport,{...resume,token:'bad'},'ended'))[1],/expired/);
  const [c,recovered]=await enter(transport,resume);
  assert.deepEqual(recovered,seat);
  await next(c,'snapshot',x=>x.state.time>paused);
  // Skip the remaining attempts in memory without a public test API.
  const final=next(c,'snapshot',x=>x.state.phase==='finished');
  Object.assign(room.game,{phase:'intermission',round:3,timer:.01});
  await final;
  const rematch=Promise.all([a,c].map(s=>next(s,'snapshot',x=>x.match===2)));
  c.emit('ready');a.emit('ready');
  const [x,y]=await rematch;
  assert.deepEqual(x,y);assert.equal(x.state.round,1);
  const ended=next(a,'ended');c.emit('leave');await ended;
  assert.equal(rooms.size,0);
 });
 test(transport+' blocks unlisted origins',async t=>{
  const {client}=await setup(t);
  await next(client(transport,'https://example.org'),'connect_error');
 });
}
test('health, validation, capacity, abandoned seats and idle rooms',async t=>{
 const {url,enter,rooms}=await setup(t,{graceMs:80,idleMs:500,limit:1});
 const health=await fetch(url+'/health',{headers:{Origin:origin}});
 assert.equal(health.headers.get('access-control-allow-origin'),origin);
 assert.equal((await health.json()).ok,true);
 const ws='websocket';
 assert.match((await enter(ws,{...create,rounds:99},'ended'))[1],/Invalid/);
 const [a,{code}]=await enter(ws,create);
 assert.match((await enter(ws,create,'ended'))[1],/busy/);
 const [b]=await enter(ws,{action:'join',code,name:'Guest'});
 const reopened=next(a,'lobby',l=>l.players.length===1);
 b.disconnect();await reopened;
 await next(a,'ended');assert.equal(rooms.size,0);
});
