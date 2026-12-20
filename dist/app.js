'use strict';
const $=id=>document.getElementById(id);
let mode='ffa',rounds=5,game=null,playing=false,me=0,cam=0,role='solo',peers=new Map(),pending=null,guestPC=null,guestChannel=null,localBC=null,localId='',localHost='',localSlots=new Map(),lastTick=performance.now(),acc=0,lastNet=0,lastPhase='',lastStage='',audioOn=true,audioCtx=null,impactRound=0;
const inputs=[{},{},{},{}];const own={up:false,down:false,left:false,right:false,chute:false};
const safeName=v=>String(v||'Driver').trim().slice(0,16)||'Driver';
const toast=s=>{$('toast').textContent=s;$('toast').style.display='block';clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('toast').style.display='none',2800)};
const status=s=>$('roomStatus').textContent=s;
const send=(channel,msg)=>{if(channel?.readyState==='open'&&!(msg.type==='state'&&channel.bufferedAmount>16384))try{channel.send(JSON.stringify(msg))}catch(e){}};
function syncMode(){
 const two=mode==='duel';
 $('drivers').textContent=two?'2 DRIVERS':'4 DRIVERS';
 $('online').innerHTML=two?'1V1 ROOM <span>→</span>':'MULTIPLAYER ROOM <span>＋</span>';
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
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>{show(b.dataset.close,false);if(['room','duelRoom'].includes(b.dataset.close)&&!playing)closeNetwork()});
let duel=null,opponent='';
const duelStatus=msg=>$('duelStatus').textContent=msg;
function showDuelMenu(message){
 closeNetwork();
 show('duelRoom');show('duelMenu');show('duelWaiting',false);
 $('duelCode').value='';$('hostCode').value='';
 $('startDuel').disabled=true;
 duelStatus(message||('Hosting a duel starts a '+rounds+'-attempt match.'));
}
function openDuel(host){
 const code=CartsDuel.normalize($('duelCode').value);
 if(!host&&!CartsDuel.valid(code)){duelStatus('Enter a six-character code, like ABC234.');return}
 if(!window.RTCPeerConnection){duelStatus('WebRTC is unavailable in this browser.');return}
 closeNetwork();initAudio();
 role=host?'host':'guest';me=host?0:1;
 const name=safeName($('name').value);
 show('duelMenu',false);show('duelWaiting');show('shareDuel',false);
 show('startDuel',host);show('duelPlayers',false);$('startDuel').disabled=true;
 duelStatus(host?'Creating a room…':'Looking for room '+code+'…');
 try{
  duel=CartsDuel.open({
   Peer:window.Peer,host,code,name,rounds,
   onCode(value){
    $('hostCode').value=value;show('shareDuel');
    duelStatus('Share the code with one friend. Waiting for your opponent…');
   },
   onReady(other,count){
    opponent=safeName(other);
    show('shareDuel',false);show('duelPlayers');
    $('driverOne').textContent=host?name+' · You':opponent;
    $('driverTwo').textContent=host?opponent:name+' · You';
    $('startDuel').disabled=!host;
    duelStatus(count+' attempts · '+(host?'Both drivers connected. Start when ready.':'Connected. Waiting for the host to start.'));
   },
   onData(msg){if(host)onHostMessage(1,msg);else handleGuestMessage(msg)},
   onExit(reason){if(playing)forfeit(reason);else showDuelMenu(reason)}
  });
 }catch(error){showDuelMenu(error.message)}
}
$('createDuel').onclick=()=>openDuel(true);
$('joinForm').onsubmit=e=>{e.preventDefault();openDuel(false)};
$('cancelDuel').onclick=()=>showDuelMenu();
$('copyDuel').onclick=()=>copy('hostCode');
$('hostCode').onclick=()=>$('hostCode').select();
$('copyLink').onclick=async()=>{
 const url=new URL(location.href);
 url.search='';url.hash='duel='+$('hostCode').value;
 try{await navigator.clipboard.writeText(url.href);toast('Invite link copied')}
 catch{duelStatus('Clipboard unavailable. Share the six-character code above.')}
};
$('startDuel').onclick=()=>{if(role==='host'&&duel?.ready&&!playing)startMatch()};
const inviteCode=new URLSearchParams(window.location?.hash?.slice(1)||'').get('duel');
if(inviteCode&&CartsDuel.valid(CartsDuel.normalize(inviteCode))){
 mode='duel';syncMode();showDuelMenu('Your room code is ready. Select Join to connect.');
 $('duelCode').value=CartsDuel.normalize(inviteCode);
 history.replaceState(null,'',location.pathname+location.search);
}

$('online').onclick=()=>{if(mode==='duel')return showDuelMenu();closeNetwork();show('room');switchTab('host');status('Generate an invite for each friend you want to connect.');renderRoster();initAudio()};
$('practice').onclick=()=>{closeNetwork();me=0;role='solo';startMatch();};
$('camera').onclick=()=>{cam=1-cam;Arena.snap=true};
$('exit').onclick=leaveMatch;$('backLobby').onclick=leaveMatch;
$('rematch').onclick=()=>{if(role==='guest'||role==='localGuest')return;startMatch()};
function enterGame(s){document.activeElement?.blur?.();show('duelRoom',false);acc=0;impactRound=0;game=s;playing=true;
 frames=Carts.motion();lastTick=performance.now();lastButtons=-1;lastNet=lastHUD=0;scoreKey='';
 for(let i=0;i<inputs.length;i++)inputs[i]={};
 show('room',false);show('results',false);show('lobby',false);show('hud');document.body.classList.add('playing');resetKeys();Arena.snap=true;cam=0;lastPhase='';lastStage='';initAudio()}
function startMatch(){
 const names=[safeName($('name').value),'Milo • BOT','Nova • BOT','Axel • BOT'],bots=[false,true,true,true];
 if(duel){
  if(role!=='host'||!duel.ready)return;
  names[1]=opponent;bots[1]=false;
 }
 if(role==='host'){for(const [id,peer] of peers)if(peer.ch.readyState==='open'){names[id]=peer.name||'Driver '+(id+1);bots[id]=false;}}
 if(role==='localHost'){for(const [id,p] of localSlots){names[p.slot]=safeName(p.name);bots[p.slot]=false}}
 enterGame(Carts.create(mode,rounds,names,bots));broadcast({type:'start',state:game});
}
function leaveMatch(){if(playing && role!=='solo' && !confirm('Leave the current multiplayer match?'))return;broadcast({type:'end'});closeNetwork();playing=false;game=null;me=0;show('results',false);show('room',false);show('hud',false);show('lobby');document.body.classList.remove('playing');Arena.snap=true;resetKeys()}
function forfeit(reason){playing=false;game=null;show('results',false);show('hud',false);show('lobby');show('room',false);document.body.classList.remove('playing');closeNetwork();Arena.snap=true;toast(reason)}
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
function results(){const rows=Carts.standings(game),tie=rows.length>1&&rows[0].total===rows[1].total,win=rows[0].ids.includes(me);$('winner').textContent=tie?'Dead heat!':win?'You win!':rows[0].name+' wins';$('winnerSub').textContent=rows[0].total+' points after '+game.rounds+' attempts';$('resultList').replaceChildren();for(const row of rows){const d=document.createElement('div');d.className='resultrow';const i=document.createElement('i');i.style.background=row.color;const name=document.createElement('span');name.textContent=row.name;const detail=document.createElement('small');detail.textContent=row.ids.map(id=>game.players[id].history.join(' · ')).join(' / ');const score=document.createElement('strong');score.textContent=row.total;d.append(i,name,detail,score);$('resultList').append(d)}$('rematch').disabled=role==='guest'||role==='localGuest';$('rematch').textContent=$('rematch').disabled?'WAITING FOR HOST':'PLAY AGAIN';show('results');beep(win?830:320,.4)}
// Direct peer-to-peer signaling. Offers and answers contain ICE candidates, no backend required.
// Peers must use the same course coordinates and pose fields.
const wireVersion=6;
const rtcConfig={iceServers:[{urls:'stun:stun.l.google.com:19302'}]};
function encode(obj){return btoa(unescape(encodeURIComponent(JSON.stringify(obj))))}
function decode(str){return JSON.parse(decodeURIComponent(escape(atob(str.trim()))))}
function iceComplete(pc){return new Promise((resolve,reject)=>{if(pc.iceGatheringState==='complete')return resolve();let done=false;let timer=setTimeout(()=>finish(),9000);function finish(){if(done)return;done=true;clearTimeout(timer);pc.removeEventListener('icegatheringstatechange',change);resolve()}function change(){if(pc.iceGatheringState==='complete')finish()}pc.addEventListener('icegatheringstatechange',change)})}
function closeNetwork(){
 const old=duel;duel=null;old?.close();opponent="";
 for(const p of peers.values())try{p.pc.close()}catch(e){}peers.clear();
 try{pending?.pc.close();guestPC?.close();localBC?.close()}catch(e){}pending=null;guestPC=null;guestChannel=null;localBC=null;localSlots.clear();localId='';localHost='';role='solo';me=0;for(let i=0;i<4;i++)inputs[i]={};
}
function renderRoster(){
 const rows=[{name:safeName($('name').value)+' (host)',color:Carts.COLORS[0]}];
 for(let i=1;i<4;i++){let p=peers.get(i),local=[...localSlots.values()].find(x=>x.slot===i);rows.push({name:p?.ch.readyState==='open'?(p.name||'Friend '+i):local?local.name:pending?.id===i?'Connecting…':'Bot / open slot',color:Carts.COLORS[mode==='team'?i%2:i]})}
 for(const id of ['roster','localRoster']){const el=$(id);el.replaceChildren();for(const row of rows){const d=document.createElement('div');const dot=document.createElement('i');dot.style.background=row.color;const t=document.createElement('span');t.textContent=row.name;d.append(dot,t);el.append(d)}}
}
function switchTab(tab){if(!playing)closeNetwork();role=tab==='host'?'host':tab==='guest'?'guest':'solo';document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));show('hostPane',tab==='host');show('guestPane',tab==='guest');show('localPane',tab==='local');$('offer').value='';$('answerInput').value='';$('inviteInput').value='';$('response').value='';$('localStart').disabled=true;renderRoster();status(tab==='host'?'Create an invite and share it with a friend.':tab==='guest'?'Paste the invite you received from the host.':'Use the same room code in separate tabs.')}
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>switchTab(b.dataset.tab));
function onHostMessage(id,msg){
 if(msg.type==='hello'){let p=peers.get(id);if(p){p.name=safeName(msg.name);renderRoster();status(p.name+' joined.');}}
 if(msg.type==='input'&&playing&&game){const p=game.players[id];
  if(!p)return;
  // Retain a short press if both packets arrive between host steps.
  if(msg.input?.chute&&(p.stage==='air'||(p.stage==='ramp'&&p.run>=Carts.END-15)))p.armed=true;
  for(const k of Object.keys(own))inputs[id][k]=!!msg.input?.[k]}
}
function handleGuestMessage(msg){
 if(msg.type==='welcome'){me=msg.id;status('Connected! You are player '+(me+1)+'. Waiting for the host.');}
 if(msg.type==='start'){enterGame(msg.state)}
 if(msg.type==='state'&&game){if(msg.state.phase!=='finished'&&game.phase==='finished')show('results',false);game=msg.state;frames.push(game);}
 if(msg.type==='end')forfeit('The host ended the session.')
}
function bindHostChannel(id,pc,ch){
 ch.onopen=()=>{peers.set(id,{pc,ch,name:'Friend '+id});if(pending?.id===id)pending=null;send(ch,{type:'welcome',id});renderRoster();status('Player '+(id+1)+' connected.');$('offer').value='';$('answerInput').value='';$('makeOffer').disabled=false;};
 ch.onmessage=e=>{try{onHostMessage(id,JSON.parse(e.data))}catch(err){}};
 ch.onclose=()=>{const was=peers.get(id);if(was?.ch!==ch)return;peers.delete(id);inputs[id]={};if(game?.players[id])game.players[id].bot=true;renderRoster();status('Player disconnected; slot returns to a bot.')}
}
$('makeOffer').onclick=async()=>{
 if(pending){status('There is already an invite awaiting a response.');return;}
 let id=[1,2,3].find(i=>!peers.has(i));if(!id){status('All friend slots are full.');return}
 if(!window.RTCPeerConnection){status('WebRTC is unavailable in this browser. Try same-browser mode.');return}
 $('makeOffer').disabled=true;status('Generating invite…');try{role='host';const pc=new RTCPeerConnection(rtcConfig),ch=pc.createDataChannel('carts',{ordered:true});pending={id,pc,ch};bindHostChannel(id,pc,ch);await pc.setLocalDescription(await pc.createOffer());await iceComplete(pc);if(pending?.pc!==pc)return;$('offer').value=encode({type:'carts-offer',version:wireVersion,id,description:pc.localDescription.toJSON()});status('Copy this invitation and send it to one friend.');renderRoster()}catch(e){pending?.pc.close();pending=null;$('makeOffer').disabled=false;status('Could not create invite: '+e.message)}
};
$('answerOffer').onclick=async()=>{try{const invite=decode($('inviteInput').value);if(invite.type!=='carts-offer')throw Error('Not a CARTS invite');if(invite.version!==wireVersion)throw Error('Different game versions. Refresh both tabs and create a new invite.');guestPC?.close();role='guest';let pc=guestPC=new RTCPeerConnection(rtcConfig);me=invite.id;pc.ondatachannel=e=>{guestChannel=e.channel;guestChannel.onopen=()=>{send(guestChannel,{type:'hello',name:safeName($('name').value)});status('Connected. Waiting for the host.');};guestChannel.onmessage=e=>{try{handleGuestMessage(JSON.parse(e.data))}catch(err){}};guestChannel.onclose=()=>{if(playing&&role==='guest')forfeit('Connection to host lost.');else status('Disconnected from the host.')}};status('Preparing response…');await pc.setRemoteDescription(invite.description);await pc.setLocalDescription(await pc.createAnswer());await iceComplete(pc);$('response').value=encode({type:'carts-answer',version:wireVersion,id:invite.id,description:pc.localDescription.toJSON()});status('Send this response to the host. Keep this tab open.')}catch(e){status('Could not read the invitation: '+e.message)}};
$('acceptAnswer').onclick=async()=>{try{if(!pending)throw Error('Generate an invite first');const a=decode($('answerInput').value);if(a.type!=='carts-answer'||a.version!==wireVersion||a.id!==pending.id)throw Error('Response does not match this invite');let pc=pending.pc;await pc.setRemoteDescription(a.description);status('Connecting… If this fails, both players may need a direct network route.');setTimeout(()=>{if(pending?.pc===pc){pending.pc.close();pending=null;$('makeOffer').disabled=false;renderRoster();status('Connection timed out. Try again or use same-browser mode.')}},20000)}catch(e){status('Could not connect: '+e.message)}};
async function copy(id){if(!$(id).value)return toast('No code to copy yet');try{await navigator.clipboard.writeText($(id).value);toast('Code copied')}catch(e){$(id).focus();$(id).select();toast('Select and copy the code manually')}}
$('copyOffer').onclick=()=>copy('offer');$('copyResponse').onclick=()=>copy('response');$('hostStart').onclick=()=>{if(pending){pending.pc.close();pending=null;$('makeOffer').disabled=false}role='host';startMatch()};
// BroadcastChannel alternative for local testing (same browser and origin).
function localConnect(host){
 closeNetwork();let code=$('localCode').value.trim().toUpperCase().replace(/[^A-Z0-9-]/g,'');if(!code){status('Enter a room code');return}if(!window.BroadcastChannel){status('Same-browser rooms are not supported');return}
 localId=crypto.randomUUID?.()||String(Math.random());role=host?'localHost':'localGuest';localBC=new BroadcastChannel('carts-v6-'+code);localBC.onmessage=e=>{
 const m=e.data;if(m.from===localId)return;
 if(role==='localHost'){
  if(m.type==='join'&&!playing){let old=localSlots.get(m.from);let slot=old?.slot||[1,2,3].find(i=>![...localSlots.values()].some(p=>p.slot===i));if(slot){localSlots.set(m.from,{slot,name:safeName(m.name)});localBC.postMessage({type:'welcome',from:localId,to:m.from,id:slot});renderRoster();status('Friend joined. Start when ready.')}else localBC.postMessage({type:'full',from:localId,to:m.from});}
  if(m.type==='input'&&playing&&localSlots.has(m.from)){onHostMessage(localSlots.get(m.from).slot,m)}
  if(m.type==='leave'&&localSlots.has(m.from)){let slot=localSlots.get(m.from).slot;localSlots.delete(m.from);if(game)game.players[slot].bot=true;inputs[slot]={};renderRoster()}
 }else if(role==='localGuest'){
  if(m.type==='welcome'&&m.to===localId){localHost=m.from;handleGuestMessage(m)}
  else if(m.type==='full'&&m.to===localId)status('Room is full');
  else if(m.from===localHost&&['start','state','end'].includes(m.type))handleGuestMessage(m);
 }};
 if(host){me=0;$('localStart').disabled=false;renderRoster();status('Room '+code+' hosted. Join it from another tab.')}
 else {localBC.postMessage({type:'join',from:localId,name:safeName($('name').value)});status('Looking for the host…');setTimeout(()=>{if(role==='localGuest'&&!localHost)status('No host found. Make sure both tabs use the same code; then click JOIN again.')},2500)}
}
$('localHost').onclick=()=>localConnect(true);$('localJoin').onclick=()=>localConnect(false);$('localStart').onclick=()=>{if(role==='localHost')startMatch()};
function broadcast(msg){if(duel){duel.send(msg);return}if(role==='host')for(const p of peers.values())send(p.ch,msg);if(role==='localHost'&&localBC)localBC.postMessage({...msg,from:localId});if(role==='localGuest'&&msg.type==='end'&&localBC)localBC.postMessage({type:'leave',from:localId})}
let lastHUD=0,lastButtons=-1,frames=Carts.motion();
function sendControls(now){
 const chute=own.chute||queuedChute;
 const buttons=own.up|(own.down<<1)|(own.left<<2)|(own.right<<3)|(chute<<4);
 if(buttons===lastButtons&&now-lastNet<33)return;
 const msg={type:'input',input:{...own,chute}};
 if(duel)duel.send(msg);
 else if(role==='guest')send(guestChannel,msg);
 else localBC?.postMessage({...msg,from:localId});
 queuedChute=false;lastNet=now;lastButtons=buttons;
}
function tick(now){
 // Keep the simulation independent of display refresh, even across a slow
 // render. Bound catch-up to 30 steps after a suspended tab resumes.
 const dt=Carts.clamp((now-lastTick)/1000,0,.25);
 lastTick=now;
 let view=game;
 if(playing&&game){
  if(role==='guest'||role==='localGuest'){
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
