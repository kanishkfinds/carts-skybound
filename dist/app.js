'use strict';
const $=id=>document.getElementById(id);
let mode='ffa',rounds=5,game=null,playing=false,me=0,cam=0,role='solo',lastTick=performance.now(),acc=0,lastNet=0,lastPhase='',lastStage='',audioOn=true,audioCtx=null,impactRound=0;
const inputs=[{},{},{},{}];const own={up:false,down:false,left:false,right:false,chute:false};
const safeName=v=>String(v||'Driver').trim().slice(0,16)||'Driver';
const toast=s=>{$('toast').textContent=s;$('toast').style.display='block';clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('toast').style.display='none',2800)};
function syncMode(){
 const two=mode==='duel';
 $('drivers').textContent=two?'2 DRIVERS':'4 DRIVERS';
 $('online').innerHTML='MULTIPLAYER ROOM <span>＋</span>';
 $('practice').innerHTML=two?'PRACTICE VS BOT <span>▶</span>':'PLAY WITH BOTS <span>▶</span>';
 $('modeHint').textContent=two?'Create a code or join a friend on another device.':'Race against three bots or invite friends to a room.';
 document.querySelectorAll('[data-mode]').forEach(b=>b.classList.toggle('active',b.dataset.mode===mode));document.querySelectorAll('[data-rounds]').forEach(b=>b.classList.toggle('active',+b.dataset.rounds===rounds))}
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.mode;syncMode()});
document.querySelectorAll('[data-rounds]').forEach(b=>b.onclick=()=>{rounds=+b.dataset.rounds;syncMode()});
$('overview').onclick=()=>{
 const on=document.body.classList.toggle('overview');
 $('overview').innerHTML=on?'← Back to setup':'<span>◎</span> View arena';
 Arena.snap=true;
};
const show=(id,v=true)=>$(id).hidden=!v;
let queuedChute=false,scoreKey='';
function press(key){
 if(key==='chute'&&!own.chute)queuedChute=true;
 own[key]=true;
}
function resetKeys(){queuedChute=false;for(const key of Object.keys(own))own[key]=false}
const mapping={KeyW:'up',ArrowUp:'up',KeyS:'down',ArrowDown:'down',KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',Space:'chute'};
document.addEventListener('keydown',e=>{
 if(!playing||['INPUT','TEXTAREA'].includes(document.activeElement?.tagName))return;
 if(mapping[e.code]){e.preventDefault();press(mapping[e.code])}
 if(e.code==='KeyC'&&!e.repeat){cam=1-cam;Arena.snap=true}
 if(e.code==='Escape'){e.preventDefault();leaveMatch()}
});
document.addEventListener('keyup',e=>{if(mapping[e.code])own[mapping[e.code]]=false});
window.addEventListener('blur',resetKeys);
document.querySelectorAll('[data-key]').forEach(b=>{const key=b.dataset.key; b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);press(key)};b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>own[key]=false});
function initAudio(){
 if(!audioOn)return;
 try{
  audioCtx ||= new (window.AudioContext||window.webkitAudioContext)();
  audioCtx.resume();window.Effects?.init(audioCtx);
 }catch{}
}
function beep(freq=540,dur=.13){if(!audioOn||!audioCtx)return;let o=audioCtx.createOscillator(),g=audioCtx.createGain();o.type='sine';o.frequency.value=freq;g.gain.setValueAtTime(.075,audioCtx.currentTime);g.gain.exponentialRampToValueAtTime(.001,audioCtx.currentTime+dur);o.connect(g);g.connect(audioCtx.destination);o.start();o.stop(audioCtx.currentTime+dur)}
$('soundBtn').onclick=()=>{audioOn=!audioOn;window.Effects?.mute(!audioOn);$('soundBtn').textContent=audioOn?'♫':'×';$('soundBtn').setAttribute('aria-label',audioOn?'Mute sound':'Enable sound');if(audioOn)initAudio();toast(audioOn?'Sound on':'Sound off')};
$('fullBtn').onclick=()=>{if(document.fullscreenElement)document.exitFullscreen?.();else document.documentElement.requestFullscreen?.().catch(()=>toast('Fullscreen is unavailable here'))};
$('helpBtn').onclick=()=>show('help');
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>{show(b.dataset.close,false);if(b.dataset.close==='duelRoom'&&!playing)closeNetwork()});
let duel=null,roster=[],roomLocal=false;
const duelStatus=msg=>$('duelStatus').textContent=msg;
const modeName=m=>({duel:'Duel',ffa:'Free-for-all',team:'Teams'})[m];
function closeNetwork(){
 const old=duel;duel=null;old?.close();role='solo';me=0;roster=[];
 for(let i=0;i<4;i++)inputs[i]={};
}
function showDuelMenu(message){
 closeNetwork();
 show('duelRoom');show('duelMenu');show('duelWaiting',false);
 $('duelCode').value='';$('hostCode').value='';
 $('roomName').value=$('name').value;
 $('duelTitle').textContent='Multiplayer';
 show('createDuel');show('localOption');
 $('createDuel').textContent='CREATE ROOM · '+modeName(mode).toUpperCase();
 $('startDuel').disabled=true;
 duelStatus(message||'Create a room or enter a friend’s four-character code.');
}
function showRoster(players,id,kind,count){
 me=id;roster=players;
 const n=players.filter(Boolean).length;
 $('duelTitle').textContent=modeName(kind)+' · '+n+'/'+players.length;
 const list=$('duelPlayers');list.replaceChildren();show('duelPlayers');
 players.forEach((player,i)=>{
  const row=document.createElement('div'),label=document.createElement('b'),tag=document.createElement('small');
  label.textContent=player||'Open seat';
  label.style.color=player?Carts.COLORS[kind==='team'?i%2:i]:'#97aeb6';
  tag.textContent=[i===0?'HOST':'',i===id?'YOU':'',kind==='team'?(i%2?'AMBER':'TEAL'):''].filter(Boolean).join(' · ');
  row.append(label,tag);list.append(row);
 });
 $('startDuel').disabled=id!==0||n<2;
 $('startDuel').textContent=n<2?'WAITING FOR A FRIEND':'START MATCH ▶';
 duelStatus(count+' attempts · '+(id?'Connected. Waiting for host.':n===1?'Share the code or invite link.':n<players.length?'Bots fill empty seats if you start now.':'Room full. Ready to start.'));
}
function openDuel(host){
 if(duel)return;
 const code=CartsDuel.normalize($('duelCode').value);
 if(!host&&!CartsDuel.valid(code)){duelStatus('Enter a four-character code, like K7M2.');return}
 roomLocal=!!$('sameBrowser').checked;
 if(!roomLocal&&!window.RTCPeerConnection){duelStatus('WebRTC is unavailable in this browser.');return}
 closeNetwork();initAudio();
 role=host?'host':'guest';
 const name=safeName($('roomName').value||$('name').value);
 $('name').value=name;
 show('duelMenu',false);show('duelWaiting');show('shareDuel',false);show('copyFallback',false);
 show('startDuel',host);show('duelPlayers',false);$('startDuel').disabled=true;
 $('startDuel').textContent='WAITING FOR A FRIEND';
 duelStatus(host?'Creating room…':'Joining '+code+'…');
 try{
  duel=CartsDuel.open({
   Peer:window.Peer,host,local:roomLocal,code,name,rounds,mode,
   onCode(value){$('hostCode').value=value;show('shareDuel')},
   onRoster:showRoster,
   onLeave(id){
    roster[id]=null;inputs[id]={};
    if(game?.players[id]){
     game.players[id].bot=true;
     toast(game.players[id].name+' left. A bot took over.');
    }
   },
   onData(msg,id){if(host)onHostMessage(id,msg);else handleGuestMessage(msg)},
   onExit(reason){if(playing)forfeit(reason);else showDuelMenu(reason)}
  });
 }catch(error){showDuelMenu(error.message)}
}
$('createDuel').onclick=()=>openDuel(true);
$('joinForm').onsubmit=e=>{e.preventDefault();openDuel(false)};
$('cancelDuel').onclick=()=>showDuelMenu();
async function shareRoom(link){
 const code=$('hostCode').value;
 if(!code)return;
 const url=new URL(location.href);
 url.search='';url.hash='room='+code+(roomLocal?'&local=1':'');
 const value=link?url.href:code;
 show('copyFallback',false);
 try{
  await navigator.clipboard.writeText(value);
  toast(link?'Invite link copied':'Code copied');
 }catch{
  const box=$('copyFallback');box.value=value;show('copyFallback');box.focus();box.select();
  duelStatus('Copy the selected '+(link?'link':'code')+' to share it.');
 }
}
$('copyDuel').onclick=()=>shareRoom(false);
$('copyLink').onclick=()=>shareRoom(true);
$('hostCode').onclick=()=>$('hostCode').select();
$('startDuel').onclick=()=>{if(role==='host'&&duel?.ready&&!playing)startMatch()};
const invite=new URLSearchParams(window.location?.hash?.slice(1)||'');
const inviteCode=CartsDuel.normalize(invite.get('room')||'');
if(CartsDuel.valid(inviteCode)){
 showDuelMenu('Invite ready. Check your name and tap Join.');
 show('createDuel',false);show('localOption',false);
 $('duelTitle').textContent='Join room';
 $('sameBrowser').checked=invite.get('local')==='1';
 $('duelCode').value=inviteCode;
 history.replaceState(null,'',location.pathname+location.search);
}
$('online').onclick=()=>{$('sameBrowser').checked=false;showDuelMenu()};
$('practice').onclick=()=>{closeNetwork();me=0;role='solo';startMatch();};
$('camera').onclick=()=>{cam=1-cam;Arena.snap=true};
$('exit').onclick=leaveMatch;$('backLobby').onclick=leaveMatch;
$('rematch').onclick=()=>{if(role==='guest')return;startMatch()};
function enterGame(s){document.activeElement?.blur?.();show('duelRoom',false);acc=0;impactRound=0;game=s;playing=true;
 frames=Carts.motion();lastTick=performance.now();lastButtons=-1;lastNet=lastHUD=0;scoreKey='';
 for(let i=0;i<inputs.length;i++)inputs[i]={};
 show('results',false);show('lobby',false);show('hud');document.body.classList.add('playing');resetKeys();Arena.snap=true;cam=0;lastPhase='';lastStage='';initAudio()}
function startMatch(){
 const names=[safeName($('name').value),'Milo • BOT','Nova • BOT','Axel • BOT'],bots=[false,true,true,true];
 if(duel){
  if(role!=='host'||!duel.ready)return;
  roster.forEach((name,i)=>{if(name){names[i]=name;bots[i]=false}});
 }
 enterGame(Carts.create(mode,rounds,names,bots));broadcast({type:'start',state:game});
}
function leaveMatch(){if(playing && role!=='solo' && !confirm('Leave the current multiplayer match?'))return;broadcast({type:'end'});closeNetwork();playing=false;game=null;me=0;show('results',false);show('hud',false);show('lobby');document.body.classList.remove('playing');Arena.snap=true;resetKeys()}
function forfeit(reason){playing=false;game=null;show('results',false);show('hud',false);show('lobby');document.body.classList.remove('playing');closeNetwork();Arena.snap=true;toast(reason)}
function renderHUD(){
 const touch=window.matchMedia?.('(pointer: coarse), (max-width: 620px)').matches;
 const throttle=touch?'DRIVE':'W',brake=touch?'BRAKE':'S';
 const steer=touch?'◀ / ▶':'A / D',chute=touch?'CHUTE':'SPACE';
 if(!game)return;const p=game.players[me]||game.players[0];$('round').textContent=game.round+' / '+game.rounds;
 $('clock').textContent='00:'+Math.ceil(Math.max(0,game.timer)).toString().padStart(2,'0');
 $('wind').textContent='WIND '+Math.abs(game.wind).toFixed(1)+' m/s '+(game.wind*p.dir>=0?'→':'←');
 $('phaseText').textContent=game.phase==='countdown'?'GET READY':game.phase==='intermission'?'ATTEMPT COMPLETE':game.phase==='finished'?'MATCH COMPLETE':'IN PLAY';
 $('speed').textContent=Math.round(p.speed*3.6);$('speedFill').style.width=Math.min(100,p.speed/Carts.MAX*100)+'%';$('altitude').textContent=Math.max(0,Math.round(p.y-Carts.TOP))+' m';$('chute').textContent=p.chute?(p.inflate<1?'OPENING':'DEPLOYED'):p.armed?'ARMED':p.stage==='landed'?'RELEASED':'STOWED';$('chute').style.color=p.chute?'#54e6bd':'';
 const guide=Carts.landingGuide(p,game.wind);
 const key=game.players.map(r=>r.total).join(',');
 if(key!==scoreKey){
 scoreKey=key;
 const scores=$('scores');scores.replaceChildren();for(const row of Carts.standings(game)){const div=document.createElement('div');div.className='scoreline';const dot=document.createElement('i');dot.style.background=row.color;const name=document.createElement('span');name.textContent=row.name+(row.ids.includes(me)?' · YOU':'');const score=document.createElement('b');score.textContent=row.total;div.append(dot,name,score);scores.append(div)}
 }
 let title='',sub='',kicker='',big='',msg='';const pad=Carts.padAt(p.x,p.z);
 if(game.phase==='countdown'){kicker='PREPARE TO LAUNCH';big=Math.ceil(game.timer)||'GO';msg='Hold '+throttle+' when the countdown ends'}
 else if(game.phase==='intermission'){kicker='ATTEMPT '+game.round+' / '+game.rounds;big='+'+p.points+' PTS';msg=(game.round===game.rounds?'Results in ':'Next attempt in ')+Math.ceil(game.timer)+'s';}
 else if(game.phase==='active'){
  if(p.stage==='ramp'){title=Math.ceil(Carts.END-p.run)+' m to launch';sub=p.armed?'Armed · release '+throttle+' at launch':'Hold '+throttle+' to build speed'}
  if(p.stage==='air'&&!p.chute){title=p.armed?'Chute armed':p.vy>0?'Takeoff':'Free fall';sub=p.armed?'Opens at the top of the arc':p.vy>0?'Release '+throttle+' · tap '+chute:chute+' · open parachute';}
  if(p.chute&&p.inflate<1){title='Parachute opening';sub='Release '+throttle+' · '+steer+' to steer'}
  if(p.stage==='air'&&p.inflate===1){const dist=Math.hypot(p.x,p.z);
   const remain=Math.max(0,p.y-Carts.TOP);
   title=pad?'Above ring '+pad.score:Math.round(dist)+' m to center';
   const beyond=p.x*p.vx+p.z*p.vz>0;
   sub=beyond&&dist>1.5?'Turn toward the center':dist<remain*3.38+2?'Hold '+brake+' to slow down':dist>remain*3.39+10?'Hold '+throttle+' to extend glide':'Coast · '+steer+' to steer';}
  if(guide&&p.y-Carts.TOP<18){
   sub=!guide.brake.safe?'Steer toward the center':!guide.coast.safe?'Skid risk · '+brake+' on contact':brake+' on contact for a short stop';
  }
  if(p.stage==='landed'){title='+'+p.points+(p.points===1?' point':' points')+' · hold your ring';sub='Hold '+brake+' to stop the skid';}
  if(p.stage==='fall'){title='Off the target';sub='No points this attempt'}
  if(p.stage==='out'){title=p.crash?'Hard landing':'Missed the target';sub='0 points · waiting for other drivers'}
 }
 $('targetHint').classList.toggle('runup',p.stage==='ramp');
 $('centerKicker').textContent=kicker;$('centerText').textContent=big;$('centerSub').textContent=msg;show('centerMsg',Boolean(big));show('targetHint',Boolean(title));$('hintTitle').textContent=title;$('hintSub').textContent=sub;
 if(lastPhase!==game.phase){if(game.phase==='active')beep(740,.22);if(game.phase==='intermission')beep(430+p.points*90,.25);lastPhase=game.phase}
 if(lastStage!==p.stage){if(p.stage==='air')beep(380);if(p.stage==='out')beep(130,.25);lastStage=p.stage}
 if(game.phase==='finished'&&$('results').hidden)results();
 drawMap(guide)
}
function drawMap(guide){
 const c=$('map'),ctx=c.getContext('2d'),w=c.width,h=c.height;
 const player=game.players[me],dir=player.dir;
 const zoom=player.stage==='out'||guide?8:Math.min(8,85/Math.max(1,Math.hypot(player.x,player.z)));
 const x=a=>w/2+a*zoom*dir,y=a=>h/2-a*zoom*dir;
 const circle=(a,b,r,color)=>{ctx.beginPath();ctx.arc(a,b,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill()};
 ctx.fillStyle='#0d2732';ctx.fillRect(0,0,w,h);
 ctx.fillStyle='#637982';
 for(const sign of [-1,1])ctx.fillRect(x(-Carts.HALF_WIDTH*dir),y(sign*Carts.GAP),2*Carts.HALF_WIDTH*zoom,-sign*dir*zoom*Carts.END);
 for(const ring of [...Carts.RINGS].reverse())circle(x(0),y(0),ring.r*zoom,ring.color);
 if(guide){
  const dot=(p,color)=>{
   const a=Carts.clamp(x(p.x),7,w-7),b=Carts.clamp(y(p.z),7,h-7);
   circle(a,b,6,'#071b24');circle(a,b,4,color);
  };
  ctx.beginPath();ctx.moveTo(x(guide.x),y(guide.z));ctx.lineTo(x(guide.coast.x),y(guide.coast.z));
  ctx.lineWidth=3;ctx.strokeStyle='#0c2330';ctx.stroke();
  dot(guide,'#fff');dot(guide.coast,'#ff8736');dot(guide.brake,'#64ff85');
 }
 $('mapScale').textContent='▲ '+(dir===1?'N':'S');
 for(const p of game.players){
  if(p.stage==='out')continue;
  const px=x(p.x),py=y(p.z),own=p.id===me;
  circle(px,py,own?6:4.5,'#041116');circle(px,py,own?4.5:3,p.color);
  if(own){ctx.strokeStyle='white';ctx.lineWidth=1.6;ctx.stroke();ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(px+dir*Math.sin(p.heading)*14,py-dir*Math.cos(p.heading)*14);ctx.stroke()}
 }
}
function results(){const rows=Carts.standings(game),tie=rows.length>1&&rows[0].total===rows[1].total,win=rows[0].ids.includes(me);$('winner').textContent=tie?'Dead heat!':win?'You win!':rows[0].name+' wins';$('winnerSub').textContent=rows[0].total+' points after '+game.rounds+' attempts';$('resultList').replaceChildren();for(const row of rows){const d=document.createElement('div');d.className='resultrow';const i=document.createElement('i');i.style.background=row.color;const name=document.createElement('span');name.textContent=row.name;const detail=document.createElement('small');detail.textContent=row.ids.map(id=>game.players[id].history.join(' · ')).join(' / ');const score=document.createElement('strong');score.textContent=row.total;d.append(i,name,detail,score);$('resultList').append(d)}$('rematch').disabled=role==='guest';$('rematch').textContent=$('rematch').disabled?'WAITING FOR HOST':'PLAY AGAIN';show('results');beep(win?830:320,.4)}
function onHostMessage(id,msg){
 if(msg.type==='input'&&playing&&game){const p=game.players[id];
  if(!p)return;
  // Retain a short press if both packets arrive between host steps.
  if(msg.input?.chute&&(p.stage==='air'||(p.stage==='ramp'&&p.run>=Carts.END-15)))p.armed=true;
  for(const k of Object.keys(own))inputs[id][k]=!!msg.input?.[k]}
}
function handleGuestMessage(msg){
 if(msg.type==='start'){enterGame(msg.state)}
 if(msg.type==='state'&&game){if(msg.state.phase!=='finished'&&game.phase==='finished')show('results',false);game=msg.state;frames.push(game);}
 if(msg.type==='end')forfeit('The host ended the session.')
}
function broadcast(msg){duel?.send(msg)}
let lastHUD=0,lastButtons=-1,frames=Carts.motion();
function sendControls(now){
 const chute=own.chute||queuedChute;
 const buttons=own.up|(own.down<<1)|(own.left<<2)|(own.right<<3)|(chute<<4);
 if(buttons===lastButtons&&now-lastNet<33)return;
 const msg={type:'input',input:{...own,chute}};
 duel?.send(msg);
 queuedChute=false;lastNet=now;lastButtons=buttons;
}
function tick(now){
 // Keep the simulation independent of display refresh, even across a slow
 // render. Bound catch-up to 30 steps after a suspended tab resumes.
 const dt=Carts.clamp((now-lastTick)/1000,0,.25);
 lastTick=now;
 let view=game;
 if(playing&&game){
  if(role==='guest'){
   sendControls(now);view=frames.play(game,dt);
  }else{
   const step=Carts.STEP;
   acc+=dt;
   if(acc>=step){
    inputs[me]={...own,chute:own.chute||queuedChute};
    queuedChute=false;
    while(acc>=step){
     if(acc<2*step)frames.save(game);
     Carts.step(game,inputs,step);
     acc-=step;
    }
    if(role!=='solo'&&now-lastNet>=33){
     broadcast({type:'state',state:game});lastNet=now;
    }
   }
   view=frames.sample(game,acc/step);
  }
  if(now-lastHUD>=40||lastPhase!==game.phase||lastStage!==game.players[me].stage){
   renderHUD();lastHUD=now;
  }
 }
 const driver=playing&&game?.phase==='active'?game.players[me]:null;
 const impact=driver?.touchdown&&impactRound!==game.round;
 if(impact)impactRound=game.round;
 window.Effects?.update(driver,own.up&&!own.down,cam,now/1000,impact&&audioOn);
 Arena.draw(view,me,cam,playing,now/1000);
 requestAnimationFrame(tick);
}
window.addEventListener('pagehide',()=>{if(duel){duel.send({type:'end'});closeNetwork()}});
if(!Arena.available)toast('WebGL is disabled. Enable hardware acceleration for the 3D arena.');
requestAnimationFrame(tick);
