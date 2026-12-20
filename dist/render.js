import * as T from './vendor/three.module.min.js';
import {vehicle,car} from './models.js?v=6';
import {environment,course} from './course.js?v=6';
const C=window.Carts,asset='./assets/strada/',V=(...args)=>new T.Vector3(...args);
const loading=document.getElementById('loading'),bar=document.getElementById('progress');
const names=['corsa','corsa-lite','viaduct','crinale','onda'];
const textures=['chip.png','bridges.webp','fields.png','schist.png','groves.png','luce.webp','tramonto.webp','aretes.webp'];
async function resources(limit){
 const maps={},data={},loader=new T.TextureLoader();let count=0;
 const progress=()=>bar.value=++count/(names.length+textures.length+1);
 await Promise.all([
  ...names.map(async name=>{
   const r=await fetch(asset+name+'.bin');
   if(!r.ok)throw Error('Missing '+name);
   data[name]=await r.arrayBuffer();progress();
  }),
  ...textures.map(async f=>{
   const t=await loader.loadAsync(asset+f);
   // Preserve the independent transparency channel in the ridge atlas.
   const source=t.image;
   if(source.width>limit&&typeof createImageBitmap==='function'){
    try{
     t.image=await createImageBitmap(source,{resizeWidth:limit,resizeHeight:Math.round(source.height*limit/source.width),imageOrientation:'flipY',premultiplyAlpha:'none',colorSpaceConversion:'none',resizeQuality:'high'});
     t.flipY=false;
    }catch{ /* WebGLRenderer will clamp to the device limit. */ }
   }
   t.wrapS=T.RepeatWrapping;t.wrapT=/aretes|luce|tramonto/.test(f)?T.ClampToEdgeWrapping:T.RepeatWrapping;
   t.anisotropy=2;maps[f.split('.')[0]]=t;progress();
  })
 ]);
 return {maps,data};
}
// Existing CARTS ram-air canopy and suspension lines, ported to Three.
function canopy(paint){
 const root=new T.Group(),v=[],rgb=[],lines=[];
 const point=(a,t)=>[Math.sin(a)*6.4,5+Math.cos(a)*2.15+Math.sin(t*Math.PI)*.55,-2.1+4.2*t];
 for(let i=0;i<24;i++){
  const a=-Math.PI/2+i*Math.PI/24,b=a+Math.PI/24;
  const col=new T.Color(i%6<3?'#ffffff':'#56626d');
  for(let j=0;j<6;j++){
   const u=j/6,w=(j+1)/6;
   v.push(...point(a,u),...point(a,w),...point(b,u),...point(b,u),...point(a,w),...point(b,w));
   for(let k=0;k<6;k++)rgb.push(col.r,col.g,col.b);
  }
  if(i%3===0||i===23)for(const t of [.17,.83])lines.push(Math.sign(a)*.7,1,t-.5,...point(a,t));
 }
 const fabric=new T.BufferGeometry();fabric.setAttribute('position',new T.Float32BufferAttribute(v,3));fabric.setAttribute('color',new T.Float32BufferAttribute(rgb,3));fabric.computeVertexNormals();
 root.add(new T.Mesh(fabric,new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:1})));
 const ropes=new T.BufferGeometry();ropes.setAttribute('position',new T.Float32BufferAttribute(lines,3));
 root.add(new T.LineSegments(ropes,new T.LineBasicMaterial({color:0x222733})));return root;
}
// A soft contact patch keeps the tyres grounded even without a shadow pass.
function contact(){
 const m=new T.ShaderMaterial({
  transparent:true,depthWrite:false,uniforms:{fade:{value:1}},
  vertexShader:`varying vec2 xy;
   void main(){xy=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 xy; uniform float fade;
   void main(){vec2 q=xy*xy;float a=1.-smoothstep(.08,1.,dot(q,q));
    gl_FragColor=vec4(.012,.018,.027,a*fade);}`
 });
 const patch=new T.Mesh(new T.PlaneGeometry(3.6,6.1),m);
 patch.rotation.order='YXZ';
 return patch;
}
function graphics(renderer){
 const choices=['Auto','Fast','High'];
 const button=document.getElementById('graphics');
 let mode=0,level=0,count=0,elapsed=0,strong=0,previous=0,dirty=true;
 let w=0,h=0;
 try{mode=Math.max(0,choices.indexOf(localStorage.getItem('carts-graphics')))}catch{}
 function label(){
  button.textContent=choices[mode];
  button.title='Graphics: '+choices[mode]+' · switch to '+choices[(mode+1)%3];
  button.setAttribute('aria-label',button.title);
 }
 label();
 button.onclick=()=>{
  mode=(mode+1)%3;level=count=elapsed=strong=0;dirty=true;label();
  try{localStorage.setItem('carts-graphics',choices[mode])}catch{}
 };
 return (now,width,height)=>{
  const dt=now-previous;previous=now;
  // Ignore background tabs. Lower quality quickly under sustained pressure,
  // but require several seconds of headroom before raising it again.
  if(mode===0&&dt>0&&dt<2&&!document.hidden){
   elapsed+=dt;count++;
   if((count>=12&&elapsed>.52)||(count>=4&&elapsed>1)||elapsed>1.9){
    const average=elapsed/count;
    const old=level;
    if(average>.026){level=Math.min(3,level+(average>.07?2:1));strong=0}
    else if(average<.0185){
     strong+=elapsed;
     if(strong>5){level=Math.max(0,level-1);strong=0}
    }else strong=0;
    if(old!==level)dirty=true;
    count=elapsed=0;
   }
  }
  const tier=mode===1?3:mode===2?0:level;
  if(dirty||w!==width||h!==height){
   w=width;h=height;dirty=false;
   const max=mode===2?2450000:[1600000,1050000,650000,345000][tier];
   const ratio=Math.min(devicePixelRatio,mode===2?1.6:1.35,Math.sqrt(max/(w*h)));
   const scale=ratio*[1,.88,.76,.64][tier];
   renderer.setDrawingBufferSize(w,h,scale);
  }
  return tier;
 };
}
function init({maps,data},renderer){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(57,1,.09,3500);
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
 const update=environment(scene,renderer,maps,data);
 const updateSpans=course(scene,C,maps,data);
 const quality=graphics(renderer);
 const high=vehicle(data.corsa),low=vehicle(data['corsa-lite']);
 const actors=[];
 // Reuse the same material groups and GPU buffers across rematches. The
 // high-detail car is only required for close views of the local driver.
 for(let i=0;i<4;i++){
  const model=car(low,C.COLORS[i]);
  const group=new T.Group(),chute=canopy(C.COLORS[i]),patch=contact();
  const fabric=chute.children[0];
  fabric.material.transparent=true;
  group.add(model.root,chute);scene.add(group,patch);
  actors.push({...model,group,chute,patch,fabric});
 }
 const demo=C.create(),hero=demo.players[0];
 hero.run=205;hero.z=hero.run-C.GAP-C.END;hero.y=C.roadY(hero.run);
 let last=0,width=0,height=0,aspect=1,oldKind='',fov=56;
 const eye=V(),aim=V(),look=V(),focus=V(),offset=V(),anchor=V();
 function draw(state,me,cam,playing,time){
  const game=state||demo,overview=!playing&&document.body.classList.contains('overview');
  if(!playing)me=0;
  const mobile=innerWidth<=620;
  if(width!==innerWidth||height!==innerHeight){
   width=innerWidth;height=innerHeight;aspect=width/height;
   camera.aspect=aspect;window.Arena.snap=true;
  }
  const tier=quality(time,width,height);
  const dt=C.clamp(time-last,0,.25);last=time;
  if(playing&&game.phase==='countdown'&&game.timer>2.88)window.Arena.snap=true;
  const p=game.players[me],dir=p.dir;
  const watching=playing&&(p.stage==='out'||game.phase==='intermission'||game.phase==='finished');
  const quick=tier>=2;
  scene.fog.density=overview ? .00046:.00086;
  renderer.shadowMap.autoUpdate=!quick;
  for(let i=0;i<actors.length;i++){
   const a=actors[i],r=game.players[i];
   a.group.visible=!!r&&r.stage!=='out'&&(playing||overview||i===0);
   // At the far end of the course a car is smaller than a few pixels.
   // Its position remains available on the map.
   if(quick&&playing&&!watching&&r&&Math.abs(r.z-p.z)>440)a.group.visible=false;
   a.patch.visible=false;
   if(oldKind!==game.mode){
    const color=C.COLORS[game.mode==='team'?i%2:i];
    a.paint.set(color);a.fabric.material.color.set(color);
   }
   if(!a.group.visible)continue;
   const detailed=i===me&&!quick&&!overview&&!watching&&!cam&&
    (!playing||(r.stage==='ramp'&&tier===0&&r.speed<38));
   const model=detailed?high:low;
   a.root.children[0].geometry=model.body;
   a.root.children[0].position.y=-r.compression;
   a.group.position.set(r.x,r.y,-r.z);a.group.rotation.y=-r.heading;
   a.root.rotation.x=r.pitch;
   a.root.rotation.z=r.roll;
   for(const wheel of a.wheels){
    wheel.rotation.order='YXZ';
    wheel.rotation.y=wheel.position.z<0&&r.stage==='ramp' ? -r.steer*.16 : 0;
    wheel.geometry=model.wheel;
    wheel.rotation.x=-r.spin/wheel.position.y*Math.sign(wheel.scale.x);
   }
   const slope=r.stage==='ramp'?Math.atan(C.slope(r.run)):0;
   const above=r.stage==='ramp'||r.stage==='landed'||(r.stage==='air'&&C.padAt(r.x,r.z));
   if(above){
    a.patch.visible=true;
    a.patch.position.set(r.x,(r.stage==='ramp'?r.y:C.TOP)+.036,-r.z);
    a.patch.rotation.set(slope-Math.PI/2,dirFor(r),0);
    a.patch.material.uniforms.fade.value=r.stage==='air' ? .31 : quick ? .57 : .39;
   }
   a.chute.visible=r.chute&&r.inflate>.015;
   if(a.chute.visible){
    const amount=r.inflate;
    a.chute.scale.set(.1+.9*amount,Math.min(1,.08+amount*1.65),.19+.81*amount);
    a.chute.rotation.z=r.roll*1.45+.022*Math.sin(time*2+i);
    a.chute.rotation.x=.065*Math.sin(amount*Math.PI);
    // Keep the center ring visible through the player's canopy on final.
    const visibility=C.clamp((r.y-C.TOP-18)/19,0,1);
    a.fabric.material.opacity=i!==me||watching ? 1 : cam ? .14 : .2+.8*visibility;
   }
  }
  oldKind=game.mode;
  const px=p.x,py=p.y,pz=-p.z;
  focus.set(px,py,pz);
  let desiredFov=56;
  if(!playing){
   if(overview){
    const portrait=aspect<1.25;
    desiredFov=portrait?57:49;
    const size=C.END+C.GAP+C.APRON;
    if(portrait)eye.set(.16,1.66,1.58).multiplyScalar(size);
    else eye.set(1.43,1.12,.23).multiplyScalar(size*Math.max(1,1.66/aspect));
    aim.set(0,85,0);
   }else{
    desiredFov=mobile?67:(aspect<1.5?57:49);
    eye.set(px+(mobile?1.12:2.18)+.11*Math.sin(time*.18),py+4.84,pz+6.1);
    aim.set(px-(mobile ? .14 : .47),py+1.78,pz-1.42);
   }
   const shift=mobile||overview?0:Math.min(.155,210/width);
   camera.setViewOffset(width,height,shift*width,mobile&&!overview?height*.315:0,width,height);
  }else if(watching){
   eye.set(6*dir,29,15*dir);aim.set(0,10,0);focus.set(0,10,0);desiredFov=64;
  }else if(cam){
   eye.set(px,py+21,pz+dir*4);aim.set(px,py,pz-dir*3);desiredFov=68;
  }else if(p.stage==='ramp'){
   const speed=p.speed/C.MAX;
   const follow=(mobile?9.4:7.1)+speed*1.75;
   const grade=C.slope(p.run);
   eye.set(px-p.dir*p.steer*.36,C.roadY(p.run-follow)+2.55+speed*.51,pz+dir*follow);
   aim.set(px+dir*p.steer*.44,py+(mobile ? .52 : 1.36)+grade*3.7,pz-dir*3.7);
   desiredFov=56+speed*11;
  }else if(p.stage==='landed'){
   eye.set(px-10*Math.sin(p.heading),py+12,pz+10*Math.cos(p.heading));
   aim.set(px*.9,py,pz*.9);desiredFov=59;
  }else{
   const sx=Math.sin(p.heading),cz=Math.cos(p.heading);
   const height=C.clamp((py-C.TOP)/38,0,1);
   const lift=1-height*height*(3-2*height);
   const pull=C.clamp(p.launch/1.15,0,1);
   const chase=9+pull*6;
   eye.set(px-sx*chase,py+1.9+pull*6.2+lift*10,pz+cz*chase);
   aim.set(px+sx*4,py+1.45-pull*1.9,pz-cz*4);
   desiredFov=67-5*p.inflate;
  }
  // Smooth the view in the car's moving frame. Lagging world coordinates
  // causes the car to surge ahead of its own camera at low frame rates.
  const snap=window.Arena.snap;
  const rate=snap?1:1-Math.exp(-dt*(playing?7:4));
  window.Arena.snap=false;
  if(!playing||watching){
   camera.position.lerp(eye,rate);look.lerp(aim,rate);
   offset.copy(camera.position).sub(focus);anchor.copy(look).sub(focus);
  }else{
   offset.lerp(eye.sub(focus),rate);anchor.lerp(aim.sub(focus),rate);
   camera.position.copy(offset).add(focus);look.copy(anchor).add(focus);
   if(camera.view?.enabled)camera.clearViewOffset();
  }
  fov+=(desiredFov-fov)*rate;
  camera.fov=fov;camera.lookAt(look);camera.updateProjectionMatrix();
  updateSpans(pz,quick);
  update(camera,focus,time,quick);renderer.render(scene,camera);
 }
 function dirFor(r){return r.stage==='ramp'?(r.dir===1?0:Math.PI):-r.heading}
 // Prepare the chute's materials on the loading screen, before a jump.
 renderer.compile(actors[0].chute,camera,scene);
 return {draw,snap:true,available:true};
}
try{
 const canvas=document.getElementById('scene');
 const context=canvas.getContext('webgl2',{antialias:false,alpha:false,powerPreference:'high-performance'});
 if(!context)throw Error('WebGL 2 is required. Enable hardware acceleration or try another browser.');
 const renderer=new T.WebGLRenderer({canvas,context,antialias:false});
 let shaderError=false;
 renderer.debug.onShaderError=(gl,program,vs,fs)=>{shaderError=true;console.error(gl.getShaderInfoLog(vs),gl.getShaderInfoLog(fs),gl.getProgramInfoLog(program))};
 const limit=Math.min(renderer.capabilities.maxTextureSize,innerWidth<850?3072:8192);
 window.Arena=init(await resources(limit),renderer);
 window.Arena.draw(null,0,0,false,performance.now()/1000);
 if(shaderError)throw Error('Could not compile the arena shaders on this device.');
 await import('./effects.js?v=5');
 await import('./app.js?v=7');
 loading.hidden=true;
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();loading.hidden=false;loading.textContent='Graphics interrupted. Restoring the arena…'});
 canvas.addEventListener('webglcontextrestored',()=>location.reload());
}catch(e){
 console.error(e);loading.hidden=false;
 loading.textContent=e.message||'Arena download interrupted.';
 const button=document.createElement('button');button.textContent='RETRY';button.onclick=()=>location.reload();loading.append(button);
}
