'use strict';
const http=require('node:http');
const {randomBytes,randomInt}=require('node:crypto');
const {Server}=require('socket.io');
const C=require('../dist/engine.js');

const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const cleanName=s=>typeof s==='string'&&s.trim().length<=16&&!/[\x00-\x1F\x7F]/.test(s)&&s.trim();
const modes=new Set(['duel','ffa','team']);
const keys=['up','down','left','right','chute'];
const validCode=s=>typeof s==='string'&&/^[A-Z0-9]{4}$/.test(s);
function createServer({
 origins=(process.env.ALLOWED_ORIGINS||'https://kanishkfinds.github.io').split(',').map(s=>s.trim()),
 graceMs=45000,idleMs=600000,limit=100
}={}){
 const allowed=new Set(origins.map(s=>new URL(s).origin));
 const rooms=new Map(),budgets=new Map();
 // Bound both connection attempts and room churn. Do not trust forwarded IPs
 // unless the service is behind a known, explicitly configured reverse proxy.
 function consume(req,kind,max){
  const chain=String(req.headers['x-forwarded-for']||'').split(',');
  const hops=Number(process.env.PROXY_HOPS||0);
  const key=kind+':'+(hops>0&&chain.at(-hops)?.trim()||req.socket.remoteAddress);
  let b=budgets.get(key);
  if(!b||Date.now()>=b.until){
   if(!b&&budgets.size>=10000)return false;
   budgets.set(key,b={count:0,until:Date.now()+60000});
  }
  return ++b.count<=max;
 }
 const httpServer=http.createServer((req,res)=>{
  const origin=req.headers.origin;
  if(allowed.has(origin))res.setHeader('Access-Control-Allow-Origin',origin);
  res.setHeader('Vary','Origin');
  res.setHeader('Cache-Control','no-store');
  if(req.method==='GET'&&req.url==='/health'){
   res.writeHead(200,{'Content-Type':'application/json'});res.end('{"ok":true,"protocol":1}');
  }else{res.writeHead(404);res.end()}
 });
 const io=new Server(httpServer,{
  serveClient:false,transports:['polling','websocket'],maxHttpBufferSize:4096,
  cors:{origin:[...allowed],methods:['GET','POST']},
  allowRequest:(req,done)=>done(null,allowed.has(req.headers.origin)&&consume(req,'connect',120)),
  pingInterval:8000,pingTimeout:10000
 });
 function makeCode(){
  for(let i=0;i<32;i++){
   const code=Array.from({length:4},()=>alphabet[randomInt(alphabet.length)]).join('');
   if(!rooms.has(code))return code;
  }
 }
 function each(room,fn){for(const seat of room.seats)if(seat.socket)fn(seat.socket)}
 function full(room){return room.seats.length===2&&room.seats.every(p=>p.socket)}
 function lobby(room){
  const info={code:room.code,mode:room.mode,rounds:room.rounds,phase:room.game?.phase||'waiting',
   players:room.seats.map(p=>({name:p.name,connected:!!p.socket,ready:p.ready}))};
  each(room,s=>s.emit('lobby',info));
 }
 function end(room,reason){
  rooms.delete(room.code);
  each(room,s=>{s.data.member=null;s.emit('ended',reason)});
 }
 function remove(room,p){
  if(!rooms.has(room.code))return;
  if(room.game||room.seats[0]===p){end(room,'Opponent left the room.');return}
  room.seats.pop();room.seats[0].ready=false;lobby(room);
 }
 function resetInputs(room){
  for(const p of room.seats){p.input={};p.pulse=false;p.lastInput=0}
 }
 function snapshot(room,required=false){
  // Round only the wire copy, never the authoritative simulation.
  const state=JSON.parse(JSON.stringify(room.game,(_,v)=>typeof v==='number'?Math.round(v*10000)/10000:v));
  const packet={match:room.match,seq:++room.seq,state};
  each(room,s=>(required?s:s.volatile).emit('snapshot',packet));
 }
 function begin(room){
  const names=room.seats.map(p=>p.name);
  room.game=C.create(room.mode,room.rounds,[...names,'Nova • BOT','Axel • BOT'],[false,false,true,true]);
  room.match++;room.seq=0;room.acc=0;room.last=performance.now();room.next=room.last+50;
  for(const p of room.seats)p.ready=false;
  resetInputs(room);lobby(room);snapshot(room,true);
 }
 function enter(socket,data){
  if(socket.data.member||!data||data.protocol!==1)return 'Invalid connection settings. Refresh the game.';
  if(!consume(socket.request,'room',60))return 'Too many requests. Wait a minute.';
  const {action,code,mode,rounds,token}=data;
  const name=cleanName(data.name);
  let room,p;
  if(action==='resume'){
   if(!validCode(code)||typeof token!=='string')return 'Invalid session.';
   room=rooms.get(code);
   p=room?.seats.find(x=>x.token===token);
   if(!p||p.expires<=Date.now())return 'Session expired. Create or join another room.';
   if(p.socket){
    const old=p.socket;old.data.member=null;
    old.emit('ended','Session resumed in another tab.');old.disconnect(true);
   }
  }else{
   if(!name)return 'Enter a name of up to 16 characters.';
   if(action==='create'){
    if(!modes.has(mode)||![3,5,7].includes(rounds))return 'Invalid match settings.';
    const id=makeCode();
    if(rooms.size>=limit||!id)return 'Server busy. Try again later.';
    room={code:id,mode,rounds,seats:[],match:0};rooms.set(id,room);
   }else if(action==='join'&&validCode(code)){
    room=rooms.get(code);
    if(!room)return 'Room not found. Check the code.';
    if(room.game||room.seats.length>=2)return 'Room full. Both seats are taken.';
   }else return 'Invalid room code.';
   p={name,token:randomBytes(32).toString('base64url'),ready:false};
   room.seats.push(p);
  }
  socket.data.member={room,p};p.socket=socket;p.expires=Infinity;
  room.touched=Date.now();room.last=performance.now();
  socket.emit('admitted',{id:room.seats.indexOf(p),code:room.code,token:p.token});
  lobby(room);
  if(room.game)snapshot(room,true);
 }
 io.on('connection',socket=>{
  let count=0,until=0;
  const detach=setTimeout(()=>{if(!socket.data.member)socket.disconnect(true)},15000);
  function listen(event,fn){
   socket.on(event,data=>{
    try{
     if(Date.now()>=until){until=Date.now()+1000;count=0}
     if(++count>80){socket.disconnect(true);return}
     if(event==='enter'){
      const error=enter(socket,data);
      if(error)socket.emit('ended',error);else clearTimeout(detach);
      return;
     }
     const member=socket.data.member;
     if(member&&member.p.socket===socket)fn(member.room,member.p,data);
     if(event==='leave'&&typeof data==='function')data();
    }catch(err){console.error('Room event failed',event,err.message);socket.disconnect(true)}
   });
  }
  listen('enter');
  listen('ready',(room,p)=>{
   if(!full(room)||(room.game&&room.game.phase!=='finished')||p.ready)return;
   p.ready=true;room.touched=Date.now();
   if(room.seats.every(x=>x.ready))begin(room);else lobby(room);
  });
  listen('input',(room,p,data)=>{
   if(!room.game||!full(room)||data?.match!==room.match||data.round!==room.game.round||
      !Number.isInteger(data.buttons)||data.buttons<0||data.buttons>31)return;
   p.input=Object.fromEntries(keys.map((k,i)=>[k,!!(data.buttons&(1<<i))]));
   p.pulse||=p.input.chute;p.lastInput=performance.now();
  });
  listen('leave',(room,p)=>{socket.data.member=null;p.socket=null;remove(room,p)});
  socket.on('disconnect',()=>{
   clearTimeout(detach);
   const {room,p}=socket.data.member||{};
   if(!p||p.socket!==socket)return;
   p.socket=null;p.expires=Date.now()+graceMs;
   resetInputs(room);lobby(room);
  });
 });
 function advance(room,now){
  const g=room.game;
  if(!g||g.phase==='finished'||!full(room))return;
  room.acc+=Math.min(.25,(now-room.last)/1000);room.last=now;
  if(room.acc<C.STEP)return;
  const inputs=room.seats.map(p=>now-p.lastInput>650?{}:{...p.input,chute:p.pulse||p.input.chute});
  const phase=g.phase;
  while(room.acc>=C.STEP){C.step(g,inputs,C.STEP);room.acc-=C.STEP}
  for(const p of room.seats)p.pulse=false;
  if(phase!==g.phase){
   if(g.phase==='finished'){room.touched=Date.now();lobby(room)}
   if(g.phase==='countdown')resetInputs(room);
   snapshot(room,true);room.next=now+50;
  }else if(now>=room.next){
   snapshot(room);room.next+=50;
   if(room.next<now)room.next=now+50;
  }
 }
 const tick=setInterval(()=>{
  const now=performance.now();
  for(const room of rooms.values()){
   try{advance(room,now)}catch(err){console.error('Simulation failed',err.message);end(room,'Match interrupted. Please try again.')}
  }
 },1000/60);
 const sweep=setInterval(()=>{
  const now=Date.now();
  for(const room of rooms.values()){
   const missing=room.seats.find(p=>p.expires<=now);
   if(missing)remove(room,missing);
   else if((!room.game||room.game.phase==='finished')&&now-room.touched>idleMs)end(room,'Inactive room closed.');
  }
  for(const [key,b] of budgets)if(b.until<=now)budgets.delete(key);
 },Math.min(1000,graceMs,idleMs));
 function close(){clearInterval(tick);clearInterval(sweep);return io.close()}
 return {httpServer,close,rooms,connections:()=>io.engine.clientsCount};
}
module.exports={createServer};
if(require.main===module){
 const app=createServer();
 const port=Number(process.env.PORT||3000);
 app.httpServer.listen(port,process.env.BIND_ADDRESS||'0.0.0.0',()=>console.log('CARTS listening on port',port));
 if(process.env.CARTS_MONITOR==='1'){
  let previous='';
  setInterval(()=>{
   const current=app.connections()+' connections, '+app.rooms.size+' rooms';
   if(current!==previous)console.log(current);
   previous=current;
  },3000).unref();
 }
 process.once('SIGTERM',()=>app.close());
}
