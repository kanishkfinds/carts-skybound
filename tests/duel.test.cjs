const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const Carts=require('../dist/engine.js');
const load=name=>fs.readFileSync(__dirname+'/../dist/'+name,'utf8');
const html=load('index.html'),duel=load('multiplayer.js'),app=load('app.js');
function driver(name,hash=''){
 const ids=Object.fromEntries([...html.matchAll(/ id="([^"]+)"/g)].map(m=>[m[1],{value:'',hidden:false,style:{},append(){},replaceChildren(){}}]));
 const document={getElementById:id=>{assert.ok(ids[id],id);return ids[id]},addEventListener(){},querySelectorAll:()=>[],createElement:()=>({style:{},append(){}}),body:{classList:{add(){},remove(){}}}};
 const location={hash,href:'https://example.org/carts-skybound/',pathname:'/carts-skybound/',search:''};
 const ctx=vm.createContext({document,Carts,URLSearchParams,URL,location,history:{replaceState(){}},window:{location,addEventListener(){}},crypto,performance,requestAnimationFrame(){},clearTimeout,setTimeout:(f,ms)=>setTimeout(f,ms).unref(),confirm:()=>true,Arena:{available:true}});
 const read=js=>vm.runInContext(js,ctx);
 read(duel);read(app);ids.name.value=name;
 return {read,ids,join(code){ids.duelCode.value=code;ids.joinForm.onsubmit({preventDefault(){}})}};
}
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
test('PC invites retain the selected server, reject other domains and isolate sessions',()=>{
 const a=driver('Guest','#host=cart-pc.sample.ts.net&room=K7M2');
 assert.equal(a.ids.duelCode.value,'K7M2');
 assert.equal(a.read('homeHash'),'#host=cart-pc.sample.ts.net');
 assert.notEqual(a.read('sessionKey'),driver('Solo').read('sessionKey'));
 for(const host of ['example.org','cart.home.ts.net.example.org','user@pc.home.ts.net','pc.home.ts.net:444']){
  const b=driver('Guest','#host='+host+'&room=K7M2');
  assert.equal(b.read('homeHost'),'');
  assert.match(b.ids.duelStatus.textContent,/Invalid/);
 }
});
