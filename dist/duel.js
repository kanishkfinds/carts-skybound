// One authoritative host. Each connection owns one slot, never a client-supplied ID.
(function(root){
 'use strict';
 const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
 const normalize=text=>String(text).trim().toUpperCase();
 const valid=text=>/^[A-Z0-9]{4}$/.test(text);
 const generate=()=>Array.from(crypto.getRandomValues(new Uint8Array(4)),n=>alphabet[n%32]).join('');
 const prefix='carts-skybound-v8-';
 const clean=s=>String(s||'Driver').trim().slice(0,16)||'Driver';
 function open({Peer,host,local,code,name,rounds,mode,onCode,onRoster,onData,onExit,onLeave}){
  if(!host&&!valid(code))throw Error('Enter a four-character code.');
  if(!local&&!Peer)throw Error('Room service unavailable. Refresh the page.');
  const seats=new Map(),pending=new Set();
  let capacity=mode==='duel'?2:4,peer,server,timer,channel,id=0,closed=false,started=false,retries=0;
  const token=local?crypto.randomUUID():null;
  function sendOne(link,msg){
   if(!link?.open||closed)return;
   if(msg.type==='state'&&link.dataChannel?.bufferedAmount>16384)return;
   try{link.send(msg)}catch{link.close()}
  }
  function send(msg){
   if(host){
    if(msg.type==='start')started=true;
    for(const link of seats.values())sendOne(link,msg);
   }else sendOne(server,msg);
  }
  function close(){
   if(closed)return;
   if(local)send({type:'end'});
   closed=true;clearTimeout(timer);
   for(const link of [...pending,...seats.values(),server])link?.close();
   channel?.close();peer?.destroy();
  }
  function fail(reason){if(!closed){close();onExit(reason)}}
  function timeout(){
   clearTimeout(timer);
   timer=setTimeout(()=>fail('Connection timed out. Check the code and try again.'),22000);
  }
  function roster(){
   const players=Array.from({length:capacity},(_,i)=>i?seats.get(i)?.name||null:name);
   onRoster(players,0,mode,rounds);
   for(const [slot,link] of seats)sendOne(link,{type:'roster',players,slot,mode,rounds});
  }
  function drop(link){
   pending.delete(link);
   if(closed)return;
   if(!host)return fail('Host disconnected. The room closed.');
   if(seats.get(link.slot)!==link)return;
   seats.delete(link.slot);
   if(started&&capacity===2)return fail('Your opponent left the duel.');
   onLeave(link.slot);
   if(!started)roster();
  }
  function receive(link,msg){
   if(closed||!msg||typeof msg!=='object')return;
   if(msg.type==='end'){drop(link);link.close();return}
   if(host){
    if(seats.get(link.slot)===link){
     if(started&&msg.type==='input')onData(msg,link.slot);
     return;
    }
    if(!pending.has(link)||msg.type!=='hello')return;
    pending.delete(link);
    let slot=1;
    while(seats.has(slot))slot++;
    if(started||slot>=capacity){
     sendOne(link,{type:started?'started':'full',capacity});
     setTimeout(()=>link.close(),500);return;
    }
    link.slot=slot;link.name=clean(msg.name);seats.set(slot,link);roster();return;
   }
   if(link!==server)return;
   if(msg.type==='full')return fail(msg.capacity===2?'That room already has two drivers.':'Room full. All four seats are taken.');
   if(msg.type==='started')return fail('This match has already started.');
   if(msg.type==='roster'&&!started){
    const size=msg.mode==='duel'?2:4;
    if(!['duel','team','ffa'].includes(msg.mode)||![3,5,7].includes(msg.rounds)||
       !Number.isInteger(msg.slot)||msg.slot<1||msg.slot>=size||
       !Array.isArray(msg.players)||msg.players.length!==size)return fail('Invalid room settings.');
    clearTimeout(timer);
    id=msg.slot;capacity=size;mode=msg.mode;rounds=msg.rounds;
    onRoster(msg.players.map(n=>n?clean(n):null),id,mode,rounds);
   }
   if(id&&(msg.type==='start'||msg.type==='state')){
    const s=msg.state;
    if(s?.mode!==mode||!Array.isArray(s.players)||s.players.length!==capacity||
       !s.players.every((p,i)=>p?.id===i&&Array.isArray(p.history)))return;
    if(msg.type==='start')started=true;
    if(started)onData(msg);
   }
  }
  function attach(link){
   if(!link)return;
   if(host){
    pending.add(link);
    setTimeout(()=>{if(pending.delete(link))link.close()},15000);
   }else server=link;
   link.on('open',()=>{if(!host)send({type:'hello',name})});
   link.on('data',msg=>receive(link,msg));
   link.on('close',()=>drop(link));
   link.on('error',()=>{drop(link);link.close()});
  }
  function start(){
   if(host)code=generate();
   const current=peer=new Peer(host?prefix+code:undefined,{secure:true,debug:0});
   timeout();
   current.on('open',()=>{
    if(closed||peer!==current)return;
    if(host){clearTimeout(timer);onCode(code);roster()}
    else if(!server)attach(current.connect(prefix+code,{reliable:true,serialization:'json'}));
   });
   current.on('connection',link=>{
    if(closed||peer!==current||!host){link.close();return}
    attach(link);
   });
   current.on('error',e=>{
    if(closed||peer!==current||started||id)return;
    if(host&&e.type==='unavailable-id'&&retries++<5){
     peer=null;current.destroy();start();return;
    }
    if(host&&['webrtc','peer-unavailable'].includes(e.type))return;
    fail(e.type==='peer-unavailable'?'Room not found. Check the code and ask the host to keep the room open.':'Could not connect. Check your network and try again.');
   });
   current.on('disconnected',()=>{
    if(peer!==current||closed||started||id)return;
    setTimeout(()=>{if(peer===current&&!closed&&!started&&!id&&current.disconnected)current.reconnect()},500);
   });
   current.on('close',()=>{if(peer===current)fail('Room closed.')});
  }
  // Offline tabs share admission, roster, input and match logic with online rooms.
  function sameBrowser(){
   if(host)code=generate();
   channel=new BroadcastChannel(prefix+code);
   const links=new Map();
   function endpoint(to){
    const link={open:true,send(msg){channel.postMessage({from:token,to,msg})},
     close(){link.open=false;links.delete(to)}};
    links.set(to,link);return link;
   }
   channel.onmessage=({data})=>{
    if(closed||!data||data.to!==(host?'host':token))return;
    if(host){
     let link=links.get(data.from);
     if(!link&&data.msg?.type==='hello'){link=endpoint(data.from);pending.add(link)}
     if(link)receive(link,data.msg);
    }else receive(server,data.msg);
   };
   if(host)queueMicrotask(()=>{if(!closed){onCode(code);roster()}});
   else{server=endpoint('host');timeout();send({type:'hello',name})}
  }
  if(local)sameBrowser();else start();
  return {send,close,get ready(){return !closed&&(host?seats.size>0:!!id)}};
 }
 root.CartsDuel={open,normalize,valid,generate};
})(globalThis);
