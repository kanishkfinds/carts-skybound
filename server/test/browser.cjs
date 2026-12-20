// Run separately with Playwright installed. The renderer is stubbed to run without a GPU.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createServer}=require('../index');
const dist=path.resolve(__dirname,'../../dist');
const base='http://127.0.0.1:8080/';
const home=process.env.TEST_PC?'#host=pc.example.ts.net':'';
async function main(){
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
 const app=createServer({origins:[base]});
 try{
  await new Promise(resolve=>app.httpServer.listen(0,'127.0.0.1',resolve));
  const server='http://127.0.0.1:'+app.httpServer.address().port;
  const errors=[];
  async function open(url,blockWS){
   const ctx=await browser.newContext({permissions:['clipboard-read','clipboard-write'],viewport:{width:1280,height:860}});
   if(blockWS)await ctx.routeWebSocket('**/*',ws=>ws.close());
   await ctx.route(base+'**/*',async route=>{
    const file=new URL(route.request().url()).pathname.slice(1)||'index.html';
    const js=body=>route.fulfill({contentType:'text/javascript',body});
    if(file==='config.js')return js('window.CARTS_SERVER_URL='+JSON.stringify(server));
    // Assert the chosen Funnel origin, forwarding only in the test to the local backend.
    if(home&&file==='multiplayer.js')return js(fs.readFileSync(path.join(dist,file),'utf8')+
     '\nconst realIO=window.io;window.io=(url,opts)=>{if(url!=="https://pc.example.ts.net:8443")throw Error("Wrong PC");return realIO(window.CARTS_SERVER_URL,opts)};');
    if(file==='render.js')return js("window.Arena={available:true,draw(){}};document.getElementById('loading').hidden=true;await import('./app.js')");
    if(file==='app.js')return js(fs.readFileSync(path.join(dist,file),'utf8')+"\nwindow.qa=()=>({game,me,paused,transport:room?.transport});");
    if(!fs.existsSync(path.join(dist,file)))return route.fulfill({status:404});
    return route.fulfill({path:path.join(dist,file)});
   });
   const p=await ctx.newPage();p.setDefaultTimeout(30000);
   p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
   await p.goto(url);await p.waitForFunction(()=>window.qa);return p;
  }
  const host=await open(base+home,false);
  await host.click('[data-mode="duel"]');await host.click('#online');await host.click('#createDuel');
  await host.waitForFunction(()=>qa().transport==='websocket'&&document.querySelector('#hostCode').value);
  const code=await host.inputValue('#hostCode');
  await host.click('#copyLink');
  const url=await host.evaluate(()=>navigator.clipboard.readText());
  assert.equal(url,base+(home?home+'&':'#')+'room='+code);
  const guest=await open(url,true);
  assert.equal(await guest.inputValue('#duelCode'),code);
  await guest.click('#joinDuel');
  const both=fn=>Promise.all([host,guest].map(fn));
  await both(p=>p.click('#startDuel'));
  await both(p=>p.waitForFunction(()=>qa().game?.phase==='active'));
  assert.equal(await guest.evaluate(()=>qa().transport),'polling');
  await guest.keyboard.down('w');
  await both(p=>p.waitForFunction(()=>qa().game.players[1].speed>0));
  await guest.keyboard.up('w');
  console.log('Invite, ready, synchronized movement over WebSocket and blocked-WebSocket polling passed');
  const room=app.rooms.get(code);
  await host.context().setOffline(true);room.seats[0].socket?.conn.transport.socket.terminate();
  await guest.waitForFunction(()=>qa().paused);
  await host.context().setOffline(false);
  await both(p=>p.waitForFunction(()=>!qa().paused));
  await guest.reload();await guest.waitForFunction(()=>window.qa&&qa().me===1&&qa().game?.phase==='active');
  console.log('Network recovery and reload passed');
  Object.assign(room.game,{phase:'intermission',round:room.rounds,timer:.05});
  await both(p=>p.click('#rematch'));console.log('Both voted');
  await both(p=>p.waitForFunction(()=>qa().game.phase==='countdown'&&qa().game.round===1));
  console.log('Rematch started');guest.on('dialog',d=>d.accept());await guest.click('#exit');console.log('Left room');
  await host.waitForFunction(()=>!qa().game);
  assert.deepEqual(errors,[]);console.log('Rematch and leave passed');
 }finally{await app.close();await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
