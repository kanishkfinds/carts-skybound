// Static-site Socket.IO client. Does not depend on the simulation, renderer or DOM.
(function(root){
 'use strict';
 const normalize=s=>String(s||'').trim().toUpperCase();
 const valid=s=>/^[A-Z0-9]{4}$/.test(s);
 function endpoint(raw){
  if(!raw)throw Error('Online rooms are offline until the game server is configured. Play with bots is available.');
  const url=new URL(raw);
  if(url.protocol!=='https:'&&!(url.protocol==='http:'&&root.location.protocol==='http:'&&url.hostname===root.location.hostname))
   throw Error('Online matches require an HTTPS server.');
  if(url.pathname!=='/'||url.search||url.hash||url.username||url.password)throw Error('Invalid server origin.');
  return url.origin;
 }
 function saved(key){
  try{return JSON.parse(root.sessionStorage.getItem(key))}catch{return null}
 }
 function connect({url,key,request,onStatus,onLobby,onSnapshot,onEnd}){
  const origin=endpoint(url);
  let session=request.action==='resume'?saved(key):null;
  if(request.action==='resume'&&session?.origin!==origin)throw Error('Session expired.');
  // Polling works through restrictive proxies. Upgrade in place when possible.
  const socket=root.io(origin,{autoConnect:false,forceNew:true,transports:['polling','websocket'],
   tryAllTransports:true,upgrade:true,reconnection:true,reconnectionDelay:600,reconnectionDelayMax:4000,
   randomizationFactor:.4,timeout:25000});
  let closed=false,active=false,match=0,seq=-1,timeout;
  function store(data){
   try{if(data)root.sessionStorage.setItem(key,JSON.stringify(data));else root.sessionStorage.removeItem(key)}catch{}
  }
  function close(leave=true){
   if(closed)return;
   closed=true;clearTimeout(timeout);
   store(null);
   active=false;
   // A polling POST may still be in flight. Give the server time to
   // acknowledge an intentional departure before tearing down transport.
   if(leave&&socket.connected&&session){
    socket.io.reconnection(false);
    socket.timeout(3000).emit('leave',()=>socket.disconnect());
   }else socket.disconnect();
  }
  function fail(reason){
   if(closed)return;
   close(false);onEnd(reason);
  }
  function waiting(){
   active=false;
   onStatus(session?'Reconnecting…':'Connecting… The server may be waking up.');
   if(!timeout)timeout=setTimeout(()=>fail('Connection timed out. Try again.'),session?70000:120000);
  }
  socket.on('connect',()=>{
   socket.emit('enter',session?{protocol:1,action:'resume',code:session.code,token:session.token}:{...request,protocol:1});
  });
  socket.on('admitted',data=>{
   if(closed)return;
   clearTimeout(timeout);timeout=null;
   session={...data,origin};store(session);
   active=true;onStatus('Connected');
  });
  socket.on('lobby',info=>{if(active)onLobby(info,session.id)});
  socket.on('snapshot',packet=>{
   if(!active||packet.match<match||(packet.match===match&&packet.seq<=seq))return;
   const fresh=packet.match!==match;
   match=packet.match;seq=packet.seq;
   onSnapshot(packet.state,fresh);
  });
  socket.on('ended',fail);
  socket.on('disconnect',reason=>{
   if(closed)return;
   if(reason==='io server disconnect')fail('Server closed the connection.');
   else waiting();
  });
  socket.on('connect_error',()=>{if(!closed)waiting()});
  waiting();socket.connect();
  return {
   close,
   ready(){if(active&&socket.connected)socket.emit('ready')},
   input(round,buttons,changed){
    if(!active||!socket.connected||!match)return;
    (changed?socket:socket.volatile).emit('input',{match,round,buttons});
   },
   get transport(){return socket.io.engine?.transport.name}
  };
 }
 root.MatchNetwork={connect,normalize,valid,saved};
})(window);
