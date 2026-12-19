import * as T from './vendor/three.module.min.js';
import {vehicle,car} from './models.js';
import {environment,course} from './course.js';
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
  const col=new T.Color(i%6<3?paint:'#e5eddb');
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
function init({maps,data},renderer){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(57,1,.09,3000);
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
 const update=environment(scene,renderer,maps,data);
 course(scene,C,maps,data);
 const high=vehicle(data.corsa),low=vehicle(data['corsa-lite']);
 const actors=[];
 function rebuild(me,mode){
  for(const a of actors){
   scene.remove(a.group);
   const mats=new Set();
   a.group.traverse(x=>{if(x.material)for(const m of [x.material].flat())mats.add(m)});
   for(const m of mats)m.dispose();
   a.chute.children.forEach(ch=>ch.geometry.dispose());
  }
  actors.length=0;
  for(let i=0;i<(mode==='duel'?2:4);i++){
   const color=C.COLORS[mode==='team'?i%2:i];
   const model=car(i===me?high:low,color);
   const group=new T.Group(),chute=canopy(color);
   group.add(model.root,chute);scene.add(group);actors.push({...model,group,chute});
  }
 }
 const demo=C.create(),hero=demo.players[0];
 hero.run=56;hero.z=hero.run-C.GAP-C.END;hero.y=C.roadY(hero.run);
 let last=0,slot=-1,kind='',width=0,height=0;
 const eye=V(),aim=V(),look=V(),focus=V();
 function draw(state,me,cam,playing,time){
  const game=state||demo,overview=!playing&&document.body.classList.contains('overview');
  if(!playing)me=0;
  const mobile=innerWidth<=620;
  if(width!==innerWidth||height!==innerHeight){
   width=innerWidth;height=innerHeight;
   renderer.setPixelRatio(Math.min(devicePixelRatio,1.6,Math.sqrt(2450000/(width*height))));
   renderer.setSize(width,height,false);camera.aspect=width/height;
  }
  if(me!==slot||kind!==game.mode){slot=me;kind=game.mode;rebuild(me,kind)}
  const dt=Math.min(.1,time-last);last=time;
  if(game.phase==='countdown'&&game.timer>2.88)window.Arena.snap=true;
  for(const p of game.players){
   const a=actors[p.id];
   a.group.visible=p.stage!=='out'&&(playing||overview||p.id===0);
   if(!a.group.visible)continue;
   a.group.position.set(p.x,p.y,-p.z);a.group.rotation.y=-p.heading;
   const slope=Math.atan(C.slope(p.run));
   a.root.rotation.x=p.stage==='ramp'?slope:p.stage==='air'?C.clamp(p.vy*.018,-.45,.15):p.stage==='fall'?-.5:0;
   a.root.rotation.z=p.hit*.06*Math.sin(53*time);
   for(const wheel of a.wheels)wheel.rotation.x-=p.speed*dt/.35*Math.sign(wheel.scale.x);
   a.chute.visible=p.chute;
   a.open=p.chute?Math.min(1,(a.open||0)+dt*3.3):0;
   a.chute.scale.setScalar(Math.max(.02,a.open));a.chute.rotation.z=.033*Math.sin(time*2+p.id);
  }
  const p=game.players[me],dir=p.dir;
  const px=p.x,py=p.y,pz=-p.z;
  focus.set(px,py,pz);
  camera.clearViewOffset();camera.fov=56;
  if(!playing){
   if(overview){
    const portrait=width/height<1.2;
    camera.fov=portrait?57:49;
    eye.set(...portrait?[70,500,496]:[400,243,60]);aim.set(0,50,0);
    if(!portrait)eye.multiplyScalar(Math.max(1,1.68*height/width));
   }else{
    camera.fov=mobile?67:(width/height<1.5?57:49);
    eye.set(px+(mobile?1.12:2.35)+.11*Math.sin(time*.18),py+4.44,pz+6.1);
    aim.set(px-(mobile ? .14 : .47),py+1.85,pz-1.42);
   }
   const shift=mobile||overview?0:Math.min(.155,210/width);
   camera.setViewOffset(width,height,shift*width,mobile&&!overview?height*.27:0,width,height);
  }else if(p.stage==='out'||game.phase==='intermission'||game.phase==='finished'){
   eye.set(15*dir,76,44*dir);aim.set(0,10,0);focus.set(0,10,0);camera.fov=64;
  }else if(cam){
   eye.set(px,py+40,pz+dir*7);aim.set(px,py,pz-dir*6);camera.fov=68;
  }else if(p.stage==='ramp'){
   const pitch=C.slope(p.run);
   eye.set(px,py+2.55-pitch*7,pz+dir*7);
   aim.set(px,py+1.42+pitch*2.6,pz-dir*2.6);
   camera.fov=57+p.speed*.16;
  }else if(p.stage==='landed'){
   eye.set(px,py+10,pz+dir*10);aim.set(px*.82,py,pz*.82);
  }else{
   const sx=Math.sin(p.heading),cz=Math.cos(p.heading);
   const lift=1-C.clamp((py-10)/32,0,1);
   eye.set(px-sx*15,py+8+lift*11,pz+cz*15);
   aim.set(px+sx*4,py+1.5,pz-cz*4);camera.fov=64;
  }
  const rate=window.Arena.snap?1:1-Math.exp(-dt*(playing?9:4));
  window.Arena.snap=false;
  camera.position.lerp(eye,rate);look.lerp(aim,rate);
  camera.lookAt(look);camera.updateProjectionMatrix();
  update(camera,focus,time);renderer.render(scene,camera);
 }
 return {draw,snap:true,available:true};
}
try{
 const canvas=document.getElementById('scene');
 const context=canvas.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'high-performance'});
 if(!context)throw Error('WebGL 2 is required. Enable hardware acceleration or try another browser.');
 const renderer=new T.WebGLRenderer({canvas,context,antialias:true});
 let shaderError=false;
 renderer.debug.onShaderError=(gl,program,vs,fs)=>{shaderError=true;console.error(gl.getShaderInfoLog(vs),gl.getShaderInfoLog(fs),gl.getProgramInfoLog(program))};
 const limit=Math.min(renderer.capabilities.maxTextureSize,innerWidth<850?3072:8192);
 window.Arena=init(await resources(limit),renderer);
 window.Arena.draw(null,0,0,false,performance.now()/1000);
 if(shaderError)throw Error('Could not compile the arena shaders on this device.');
 await import('./app.js');
 loading.hidden=true;
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();loading.hidden=false;loading.textContent='Graphics interrupted. Restoring the arena…'});
 canvas.addEventListener('webglcontextrestored',()=>location.reload());
}catch(e){
 console.error(e);loading.hidden=false;
 loading.textContent=e.message||'Arena download interrupted.';
 const button=document.createElement('button');button.textContent='RETRY';button.onclick=()=>location.reload();loading.append(button);
}
