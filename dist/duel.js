// Two-person rendezvous for static hosting. Only open a signaling connection on demand.
(function(root){
 'use strict';
 const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
 const normalize=text=>String(text).trim().toUpperCase().replace(/[\s-]/g,'');
 const valid=text=>text.length===6&&[...text].every(c=>alphabet.includes(c));
 const generate=()=>Array.from(crypto.getRandomValues(new Uint8Array(6)),n=>alphabet[n%32]).join('');
 const prefix='carts-skybound-v3-';
 const errors={
  'peer-unavailable':'Room not found. Check the code and ask the host to keep the room open.',
  'unavailable-id':'That code is busy. Create another room.',
  'browser-incompatible':'WebRTC is unavailable. Try another browser.',
  'network':'The room service is unreachable. Check your connection and retry.',
  'webrtc':'The two browsers could not connect. Try a different network.'
 };
 function open({Peer,host,code,name,rounds,onCode,onReady,onData,onExit}){
  if(!host&&!valid(code))throw Error('Enter the six characters from the host.');
  if(!Peer)throw Error('Room service unavailable. Refresh the page.');
  let peer,link,timer,closed=false,ready=false,retries=0;
  function close(){
   if(closed)return;
   closed=true;clearTimeout(timer);
   link?.close();peer?.destroy();
  }
  function fail(reason){
   if(closed)return;
   close();onExit(reason);
  }
  function timeout(){clearTimeout(timer);timer=setTimeout(()=>fail('Connection timed out. Check your code or try another network.'),22000)}
  function send(message){
   if(!closed&&link?.open){
    // Avoid building a queue of old frames on congested connections.
    if(['state','input'].includes(message.type)&&link.dataChannel?.bufferedAmount>65536)return;
    link.send(message);
   }
  }
  function attach(conn){
   if(closed||!conn)return;
   if(link||(!host&&conn.peer!==prefix+code)){
    conn.on('open',()=>{conn.send({type:'full'});setTimeout(()=>conn.close(),350)});
    conn.on('error',()=>conn.close());
    return;
   }
   link=conn;timeout();
   conn.on('open',()=>{if(!host)send({type:'hello',name})});
   conn.on('data',msg=>{
    if(closed||!msg||typeof msg!=='object')return;
    if(!ready){
     if(!host&&msg.type==='full')return fail('That room already has two drivers.');
     if(msg.type!==(host?'hello':'welcome')||typeof msg.name!=='string')return;
     if(!host&&![3,5,7].includes(msg.rounds))return fail('Incompatible match settings.');
     clearTimeout(timer);ready=true;
     if(host)send({type:'welcome',name,rounds});
     onReady(msg.name.slice(0,16),host?rounds:msg.rounds);
     return;
    }
    if(msg.type==='end')return fail('Your opponent left the duel.');
    if(host&&msg.type==='input')onData(msg);
    if(!host&&['start','state'].includes(msg.type)){
     const s=msg.state;
     if(s?.mode==='duel'&&s.players?.length===2&&s.players.every((p,i)=>p?.id===i&&!p.bot&&Array.isArray(p.history)))onData(msg);
    }
   });
   conn.on('close',()=>fail('Your opponent disconnected.'));
   conn.on('error',()=>fail('Connection lost. Create a new room to retry.'));
  }
  function start(){
   if(host)code=generate();
   const current=peer=new Peer(host?prefix+code:undefined,{secure:true,debug:0});
   timeout();
   current.on('open',()=>{
    if(closed||peer!==current)return;
    if(host){clearTimeout(timer);onCode(code)}
    else attach(current.connect(prefix+code,{reliable:true,serialization:'json'}));
   });
   current.on('connection',conn=>{
    if(closed||peer!==current||!host){conn.close();return}
    attach(conn);
   });
   current.on('error',e=>{
    if(closed||peer!==current||ready)return;
    if(host&&e.type==='unavailable-id'&&retries++<3){peer=null;current.destroy();start();return}
    fail(errors[e.type]||'Room connection failed. Try again.');
   });
   current.on('disconnected',()=>{
    if(peer!==current||closed||ready)return;
    // PeerJS may emit disconnected immediately before a detailed error.
    setTimeout(()=>{if(peer===current&&!ready)fail('Lost the room service. Please reconnect.')},400);
   });
   current.on('close',()=>{if(peer===current)fail('Room closed.')});
  }
  start();
  return {send,close,get ready(){return ready&&!closed&&!!link?.open}};
 }
 root.CartsDuel={open,normalize,valid,generate};
})(globalThis);
