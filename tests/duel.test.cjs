const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {EventEmitter}=require('node:events');
const Carts=require('../dist/engine.js');
const load=name=>fs.readFileSync(__dirname+'/../dist/'+name,'utf8');
const html=load('index.html'),duel=load('duel.js'),app=load('app.js');
const service=new Map();
const settle=()=>new Promise(r=>setImmediate(r));
class Link extends EventEmitter{
 constructor(peer){super();this.peer=peer}
 send(data){const wire=JSON.stringify(data);queueMicrotask(()=>this.other.emit('data',JSON.parse(wire)))}
 close(){
  if(!this.open)return;
  this.open=this.other.open=false;
  queueMicrotask(()=>{this.emit('close');this.other.emit('close')});
 }
}
class Peer extends EventEmitter{
 constructor(id){
  super();this.id=id||crypto.randomUUID();
  queueMicrotask(()=>{
   if(service.has(this.id))this.emit('error',{type:'unavailable-id'});
   else if(!this.dead){service.set(this.id,this);this.emit('open',this.id)}
  });
 }
 connect(id,options){
  assert.equal(options.serialization,'json');
  const other=service.get(id);
  if(!other){queueMicrotask(()=>this.emit('error',{type:'peer-unavailable'}));return null}
  const a=new Link(id),b=new Link(this.id);
  a.other=b;b.other=a;
  queueMicrotask(()=>{other.emit('connection',b);a.open=b.open=true;b.emit('open');a.emit('open')});
  return a;
 }
 destroy(){this.dead=true;if(service.get(this.id)===this)service.delete(this.id);this.emit('close')}
}
function driver(name,hash=''){
 const ids=Object.fromEntries([...html.matchAll(/ id="([^"]+)"/g)].map(m=>[m[1],{value:'',hidden:false,style:{},append(){},replaceChildren(){}}]));
 const document={getElementById:id=>{assert.ok(ids[id],id);return ids[id]},addEventListener(){},querySelectorAll:()=>[],createElement:()=>({style:{},append(){}}),body:{classList:{add(){},remove(){}}}};
 const location={hash,href:'https://example.org/carts-skybound/',pathname:'/carts-skybound/',search:''};
 const ctx=vm.createContext({document,Carts,URLSearchParams,URL,location,history:{replaceState(){}},window:{Peer,RTCPeerConnection:class{},location,addEventListener(){}},crypto,performance,requestAnimationFrame(){},clearTimeout,setTimeout:(f,ms)=>setTimeout(f,ms).unref(),confirm:()=>true,Arena:{available:true}});
 const read=js=>vm.runInContext(js,ctx);
 read(duel);read(app);ids.name.value=name;
 return {read,ids,join(code){ids.duelCode.value=code;ids.joinForm.onsubmit({preventDefault(){}})}};
}
test('room code, guest admission, host start, input, state, rematch and disconnect',async()=>{
 const host=driver('Sam'),guest=driver('Kai'),late=driver('Lee');
 host.read('rounds=3');host.read("mode='duel';syncMode()");host.ids.online.onclick();host.ids.createDuel.onclick();await settle();
 const code=host.ids.hostCode.value;
 assert.match(code,/^[A-HJ-NP-Z2-9]{4}$/);assert.equal(host.ids.startDuel.disabled,true);
 host.ids.startDuel.onclick();assert.equal(host.read('playing'),false);
 guest.join(code.toLowerCase());await settle();
 assert.equal(guest.read('me'),1);assert.equal(guest.ids.startDuel.hidden,true);
 assert.match(guest.ids.duelStatus.textContent,/3 attempts/);
 assert.equal(host.ids.startDuel.disabled,false);
 late.join(code);await settle();assert.match(late.ids.duelStatus.textContent,/two drivers/);
 assert.equal(late.read('duel'),null);
 host.ids.startDuel.onclick();await settle();
 for(const d of [host,guest]){
  const s=d.read('game');assert.equal(s.mode,'duel');assert.equal(s.rounds,3);
  assert.equal(s.players.length,2);assert.equal(s.players[0].z,-s.players[1].z);
  assert.ok(s.players.every(p=>!p.bot));assert.equal(s.players[1].name,'Kai');
 }
 guest.read("duel.send({type:'input',input:{up:true,left:true}})");await settle();
 assert.equal(host.read('inputs[1].up'),true);
 host.read("game.phase='active'; Carts.step(game,inputs,1/60);broadcast({type:'state',state:game})");await settle();
 assert.ok(guest.read('game.players[1].speed')>0);
 host.ids.rematch.onclick();await settle();
 assert.equal(guest.read('game.phase'),'countdown');
 guest.ids.exit.onclick();await settle();
 for(const d of [host,guest])assert.equal(d.read('playing'),false);
 assert.equal(service.size,0);
});
test('invalid codes stay local, expired codes allow retry, links prefill without connecting',async()=>{
 const g=driver('Jo','#room=AB23');
 assert.equal(g.ids.duelCode.value,'AB23');assert.equal(g.ids.createDuel.hidden,true);assert.equal(g.read('duel'),null);
 g.join('123');assert.match(g.ids.duelStatus.textContent,/four-character/);
 g.join('AB23');await settle();
 assert.match(g.ids.duelStatus.textContent,/not found/);assert.equal(g.ids.duelMenu.hidden,false);
 g.ids.createDuel.onclick();await settle();g.ids.cancelDuel.onclick();assert.equal(service.size,0);
});
test('duels last 3, 5 and 7 attempts, without computer drivers or hidden scores',()=>{
 for(const rounds of [3,5,7]){
  const s=Carts.create('duel',rounds,['A','B'],[false,false]);
  for(let i=0;i<26000&&s.phase!=='finished';i++){
   Carts.step(s,s.players.map(p=>({up:p.stage==='ramp',chute:p.launch>.2})),1/60);
  }
  assert.equal(s.phase,'finished');assert.equal(Carts.standings(s).length,2);
  for(const p of s.players){assert.equal(p.history.length,rounds);assert.ok(p.total>0&&!p.bot)}
 }
});
test('a guest tap between host frames survives the release packet and clears on rematch',async()=>{
 const host=driver('Sam'),guest=driver('Kai');
 host.read("mode='duel';syncMode()");host.ids.online.onclick();host.ids.createDuel.onclick();await settle();
 guest.join(host.ids.hostCode.value);await settle();host.ids.startDuel.onclick();await settle();
 host.read("game.phase='active';inputs[1]={up:true};for(let i=0;i<990;i++)Carts.step(game,inputs,Carts.STEP)");
 assert.equal(host.read('game.players[1].stage'),'air');
 guest.read("press('chute');own.chute=false;sendControls(120);sendControls(128)");await settle();
 assert.equal(host.read('inputs[1].chute'),false);
 host.read('for(let i=0;i<130;i++)Carts.step(game,inputs,Carts.STEP)');
 assert.equal(host.read('game.players[1].chute'),true);
 host.ids.rematch.onclick();await settle();
 assert.equal(host.read('game.players[1].armed'),false);
 host.ids.exit.onclick();await settle();
});
test('variable frame times and 30, 60 and 144 Hz displays produce the same run and flight',()=>{
 const run=pattern=>{
  const d=driver('Test');
  d.ids.practice.onclick();
  return d.read(`
   renderHUD=()=>{};Arena.draw=()=>{};lastTick=0;game.wind=.1;game.phase='active';
   own.up=true;own.chute=true;
   const pattern=${JSON.stringify(pattern)};
   for(let i=0,t=0;t<11301;i++){
    t=Math.min(11301,t+pattern[i%pattern.length]);tick(t);
   }
   game.players[0];
  `);
 };
 const a=run([1000/60]);
 assert.ok(a.chute&&a.launch>3);
 for(const intervals of [[1000/30],[1000/144],[5,73,17,125,240,12,8]]){
  assert.deepEqual(run(intervals),a);
 }
});
test('Play with bots starts a four-driver free-for-all by default',()=>{
 const d=driver('Sky');
 d.ids.practice.onclick();
 assert.equal(d.read('game.mode'),'ffa');
 assert.deepEqual(d.read('game.players').map(p=>p.bot),[false,true,true,true]);
 assert.equal(d.read('role'),'solo');
});
for(const kind of ['ffa','team'])test(kind+' accepts three guests on one code, replaces a leaver and routes all inputs',async()=>{
 const h=driver('host'),guests=['A','B','C'].map(n=>driver(n)),extra=driver('D');
 h.read("mode='"+kind+"'");h.ids.online.onclick();h.ids.createDuel.onclick();await settle();
 const code=h.ids.hostCode.value;
 assert.match(code,/^[A-Z0-9]{4}$/);
 for(const g of guests)g.join(code);
 await settle();
 for(const p of [h,...guests])assert.equal(p.read('roster.join(",")'),'host,A,B,C');
 extra.join(code);await settle();assert.match(extra.ids.duelStatus.textContent,/Room full/);
 guests[1].ids.cancelDuel.onclick();await settle();
 extra.join(code);await settle();guests[1]=extra;
 assert.equal(h.read('roster.join(",")'),'host,A,D,C');
 h.ids.startDuel.onclick();await settle();
 for(const [i,g] of guests.entries()){
  assert.equal(g.read('me'),i+1);assert.equal(g.read('game.mode'),kind);
  assert.equal(g.read('game.wind'),h.read('game.wind'));
  assert.equal(g.read('game.players.some(p=>p.bot)'),false);
  g.read("duel.send({type:'input',input:{"+['left','up','right'][i]+":true}})");
 }
 await settle();assert.ok(h.read('inputs[1].left&&inputs[2].up&&inputs[3].right'));
 guests[1].ids.exit.onclick();await settle();
 assert.ok(h.read('game.players[2].bot&&playing'));
 const late=driver('late');late.join(code);await settle();
 assert.match(late.ids.duelStatus.textContent,/already started/);
 h.ids.rematch.onclick();await settle();
 assert.ok(guests[0].read('game.players[2].bot'));
 h.ids.exit.onclick();await settle();
 assert.equal(service.size,0);
});
test('online invite copies a shareable URL, falls back to selection, and starts with two bots',async()=>{
 const host=driver('Anna');
 host.ids.online.onclick();host.ids.createDuel.onclick();await settle();
 const code=host.ids.hostCode.value;
 host.read('globalThis.navigator={clipboard:{writeText:async value=>globalThis.clip=value}}');
 await host.ids.copyDuel.onclick();assert.equal(host.read('clip'),code);
 await host.ids.copyLink.onclick();
 const link=new URL(host.read('clip'));
 assert.equal(link.href,'https://example.org/carts-skybound/#room='+code);
 host.read('navigator.clipboard.writeText=async()=>{throw Error("denied")}');
 let selected=false;
 host.ids.copyFallback.focus=()=>{};
 host.ids.copyFallback.select=()=>selected=true;
 await host.ids.copyLink.onclick();
 assert.ok(selected);assert.equal(host.ids.copyFallback.value,link.href);
 const guest=driver('Guest',link.hash);
 guest.ids.roomName.value='Chris';
 guest.ids.joinForm.onsubmit({preventDefault(){}});await settle();
 host.ids.startDuel.onclick();await settle();
 assert.deepEqual(host.read('game.players.map(p=>p.bot)'),[false,false,true,true]);
 assert.equal(guest.read('game.players[1].name'),'Chris');
 host.ids.exit.onclick();await settle();
 assert.equal(service.size,0);
});
