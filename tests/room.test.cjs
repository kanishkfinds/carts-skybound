const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/../dist/index.html','utf8');
const app=fs.readFileSync(__dirname+'/../dist/app.js','utf8');
const engine=require('../dist/engine.js');
test('four tab controllers join a room, transmit input, start, disconnect and exit',async()=>{
 const joined=new Set();
 class Channel{
  constructor(name){this.name=name;joined.add(this)}
  close(){joined.delete(this)}
  postMessage(data){for(const peer of joined)if(peer!==this&&peer.name===this.name)peer.onmessage({data:structuredClone(data)})}
 }
 function driver(i){
  const ids=Object.fromEntries([...html.matchAll(/ id="([^"]+)"/g)].map(m=>[m[1],{id:m[1],style:{},append(){},replaceChildren(){}}]));
  ids.name.value='Test '+i;ids.sameBrowser.checked=true;
  const doc={getElementById:id=>{assert.ok(ids[id],id);return ids[id]},addEventListener(){},querySelectorAll:()=>[],createElement:()=>({style:{},append(){}}),body:{classList:{add(){},remove(){}}}};
  const context=vm.createContext({document:doc,Carts:engine,URLSearchParams,window:{BroadcastChannel:Channel,addEventListener(){}},queueMicrotask,crypto,BroadcastChannel:Channel,performance,requestAnimationFrame(){},clearTimeout(){},setTimeout(){},confirm:()=>true,Arena:{available:true}});
  const read=code=>vm.runInContext(code,context);read(fs.readFileSync(__dirname+'/../dist/duel.js','utf8'));read(app);return {ids,read};
 }
 const [host,...guests]=Array.from({length:4},(_,i)=>driver(i));
 host.read("mode='team'");host.ids.online.onclick();host.ids.sameBrowser.checked=true;host.ids.createDuel.onclick();await Promise.resolve();
 for(const guest of guests){
  guest.ids.online.onclick();guest.ids.sameBrowser.checked=true;guest.ids.duelCode.value=host.ids.hostCode.value;
  guest.ids.joinForm.onsubmit({preventDefault(){}});
 }
 host.ids.startDuel.onclick();
 assert.deepEqual(host.read('game.players').map(p=>p.bot),[false,false,false,false]);
 guests.forEach((g,i)=>{assert.equal(g.read('me'),i+1);assert.equal(g.read('game.mode'),'team');assert.equal(g.read('playing'),true)});
 guests[1].read("duel.send({type:'input',input:{up:true}})");
 assert.equal(host.read('inputs[2].up'),true);
 guests[0].ids.exit.onclick();assert.equal(host.read('game.players[1].bot'),true);
 host.ids.exit.onclick();for(const g of guests)assert.equal(g.read('playing'),false);
});
