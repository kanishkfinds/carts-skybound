import * as T from './vendor/three.module.min.js';
import {common,makeSky} from './sky.js?v=4';
import {windMap,mountains,viaduct} from './models.js?v=6';
const V=(...a)=>new T.Vector3(...a);
const mesh=(parent,g,m)=>{const obj=new T.Mesh(g,m);obj.receiveShadow=true;parent.add(obj);return obj};
const uni=value=>({value});
export function environment(scene,renderer,maps,data){
 const sun=V(-.58,.395,-.72).normalize();
 const u={quick:{value:false},backdrop:{value:null},sun:uni(sun),passId:uni(0),rainCloud:uni(0),rangeShift:uni(.74),seaGate:uni(0),dusk:uni(.26),clock:uni(0),mist:uni(V(.85,.87,.9)),eyePos:uni(V()),onda:uni(windMap(data.onda))};
 for(const [key,value] of Object.entries(maps))u[key]=uni(value);
 const sky=makeSky(u);scene.add(sky);
 scene.fog=new T.FogExp2(0xc4d3de,.00106);
 // Strada's alpine cover uses the rock, forest and field channels in survey space.
 const ground=new T.ShaderMaterial({side:T.DoubleSide,uniforms:u,vertexShader:`
 varying vec3 P,N;
 void main(){P=position;N=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:common+`
 varying vec3 P,N;
 uniform sampler2D groves,schist;
 void main(){
  if(P.y<0.)discard;
  vec3 n=normalize(N); if(n.y<0.)n=-n;
  vec3 patchColor=texture2D(fields,P.xz*.00564).rgb;
  vec3 pine=texture2D(groves,vec2(-P.z+P.x*.362,P.y-P.x*.797)*.003).rgb;
  vec3 rock=texture2D(schist,vec2((P.z+P.x)*.012,P.y*.02)).rgb;
  vec3 forestColor=mix(vec3(.10,.17,.145),vec3(.37,.41,.16),pine.g*patchColor.r);
  forestColor*=.32+pine.r*.62+pine.b*.51+.27*patchColor.g;
  float stone=smoothstep(.13,.52,1.-n.y+.34*(patchColor.b-.5));
  vec3 c=mix(forestColor,vec3(.44,.41,.38)*(.27+1.27*rock.b),stone);
  c=mix(vec3(.44,.414,.375)*(.41+rock.b),c,smoothstep(.3,6.+5.*patchColor.r,P.y));
  c*=vec3(.67,.73,.84)+max(dot(n,sun),0.)*vec3(1.12,.99,.76);
  c=mix(c,fogTint(normalize(P-cameraPosition)),1.-exp(-distance(cameraPosition,P)*.00071));
  gl_FragColor=vec4(pow(c,vec3(2.2)),1.);
  #include <colorspace_fragment>
 }`});
 mesh(scene,mountains(data.crinale),ground);
 const light=new T.DirectionalLight(0xffe4c2,2.85);
 light.castShadow=true;Object.assign(light.shadow.camera,{left:-20,right:20,bottom:-20,top:20,near:.1,far:190});
 light.shadow.camera.updateProjectionMatrix();
 light.shadow.mapSize.set(768,768);light.shadow.bias=-.0003;light.shadow.normalBias=.026;
 scene.add(light,light.target,new T.HemisphereLight(0xd8ecff,0x9f907a,1.13));
 // Bake the actual sky and ridges to the paint and glass reflection probe.
 const cube=new T.WebGLCubeRenderTarget(128,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
 const probe=new T.CubeCamera(.5,3000,cube);probe.position.set(0,46,110);
 probe.update(renderer,scene);scene.environment=cube.texture;scene.environmentIntensity=.94;
 u.backdrop.value=cube.texture;
 return (camera,focus,time,quick)=>{
  u.quick.value=quick;light.shadow.intensity=quick?0:1;
  u.eyePos.value.copy(camera.position);u.clock.value=time%2048;
  light.target.position.copy(focus);light.position.copy(focus).addScaledVector(sun,90);
 };
}
function markings(size,paint,width=size){
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=size;
 const ctx=canvas.getContext('2d');paint(ctx,size);
 const t=new T.CanvasTexture(canvas);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t;
}
function road(C){
 const positions=[],uv=[],idx=[];
 const length=C.END+C.APRON;
 for(let i=0;i<=length*2;i++){
  const t=i*.5-C.APRON;
  for(const side of [-1,1]){
   positions.push(C.HALF_WIDTH*side,C.roadY(t),C.END+C.GAP-t);uv.push((side+1)/2,(t+C.APRON)/length);
  }
  if(i){const j=2*i;idx.push(j-2,j-1,j,j,j-1,j+1)}
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g;
}
function paintLane(c,n,C){
 const length=C.END+C.APRON;
 c.fillStyle='#54565d';c.fillRect(0,0,1024,n);
 c.scale(1024/14.32,n/length);c.translate(7.16,0);
 c.fillStyle='#f4f0e0';
 for(const s of [-1,1]){
  c.fillRect(s*6.47-.077,0,.154,length);
  for(let j=0;j<length;j+=2){c.fillStyle=j%4?'#f2eee2':'#ee5527';c.fillRect(s*6.91-.24,j,.48,2)}
  for(let j=10;j<length;j+=10){
   c.save();c.translate(s*5.76,j);c.scale(.01,.01);c.rotate(-Math.PI/2);
   c.fillStyle='#eae6df';c.font='bold 68px sans-serif';c.fillText(String(j),0,0);c.restore();
  }
  for(const y of [2,5,8,11,14]){
   c.beginPath();c.moveTo(s*3-2.2,y+1.3);c.lineTo(s*3,y);c.lineTo(s*3+2.2,y+1.3);
   c.lineWidth=.58;c.strokeStyle=y<9?'#ffad27':'#fff8e5';c.stroke();
  }
  for(const x of [2.15,3.85]){
   const grad=c.createLinearGradient(s*x-.54,0,s*x+.54,0);
   grad.addColorStop(0,'#12161900');grad.addColorStop(.5,'#14181d4d');grad.addColorStop(1,'#12161900');
   c.fillStyle=grad;c.fillRect(s*x-.54,0,1.08,length);
  }
 }
 // Numbered gates and hazard paint are positioned by metres to the launch edge.
 for(let j=50;j<C.END;j+=50){
  c.fillStyle='#f7f3e6';c.fillRect(-6.42,j+.45,12.84,.14);
  c.save();c.translate(0,j-1.6);c.scale(.01,.018);
  c.font='italic 900 150px sans-serif';c.textAlign='center';c.fillText(j+' M',0,0);c.restore();
 }
 c.fillStyle='#faf7ed';for(let j=0;j<length;j+=6)c.fillRect(-.075,j,.15,3.4);
 for(let j=0;j<24;j++){c.fillRect(-6+j*.5,C.END-5+j%2*.5,.5,.5)}
}
function paintScore(c,n,C){
 c.translate(n/2,n/2);c.scale(n/(2*C.RADIUS),n/(2*C.RADIUS));
 for(const r of [...C.RINGS].reverse()){
  c.beginPath();c.arc(0,0,r.r,0,2*Math.PI);c.fillStyle=r.color;c.fill();
  c.strokeStyle='#fffbed';c.lineWidth=.0675;c.stroke();
 }
 c.textAlign='center';c.textBaseline='middle';
 for(let i=0;i<5;i++){
  const ring=C.RINGS[i],d=i?(ring.r+C.RINGS[i-1].r)/2:0,k=[1,8,12,16,20][i];
  c.fillStyle=i===0||i===4?'#141d2a':'#fff9ed';c.font='900 '+(i?1.2:2)+'px sans-serif';
  for(let j=0;j<k;j++){
   c.fillText(String(ring.score),0,d+.0625);
   c.rotate(2*Math.PI/k);
  }
 }
}
function asphalt(map,chip,x,y){
 const m=new T.MeshStandardMaterial({map,roughness:.69,metalness:.08});
 m.onBeforeCompile=s=>{
  s.uniforms.chipMap=uni(chip);s.uniforms.repeatUV=uni(new T.Vector2(x,y));
  s.fragmentShader='uniform sampler2D chipMap; uniform vec2 repeatUV;\n'+s.fragmentShader.replace('#include <map_fragment>',`
   #include <map_fragment>
   vec2 pavementUV=vMapUv*repeatUV;
   float aggregate=texture2D(chipMap,pavementUV*.359).b;
   float grain=texture2D(chipMap,pavementUV*.13+.418).b;
   diffuseColor.rgb*=clamp(.18+aggregate+grain*.64,.37,1.57);
  `);
 };return m;
}
export function course(scene,C,maps,data){
 const sections=3;
 const span=new T.Group();
 const masonry=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:.86,bumpMap:maps.bridges,bumpScale:.12});
 const lane=asphalt(markings(4096,(ctx,n)=>paintLane(ctx,n,C),1024),maps.chip,2*C.HALF_WIDTH,C.END+C.APRON);
 for(let i=0;i<sections;i++){
  const g=viaduct(data.viaduct,C,i,sections);
  const segment=mesh(span,g,masonry);
  segment.castShadow=true;
  // The Strada mesh stores the structural triangles first. Use the authored
  // short index range on distant spans in the mirrored course.
  const middle=(i+.5)*(C.END+C.APRON)/sections-C.APRON;
  segment.userData.station=C.GAP+C.END-middle;
  if(i===0)mesh(span,road(C),lane);
 }
 const other=span.clone();other.rotation.y=Math.PI;
 scene.add(span,other);
 const score=markings(2048,(c,n)=>paintScore(c,n,C));
 const top=mesh(scene,new T.CircleGeometry(C.RADIUS,192),asphalt(score,maps.chip,2*C.RADIUS,2*C.RADIUS));
 top.rotation.x=-Math.PI/2;top.position.y=C.TOP;
 // Use the bridge finish on the edge of the scoring surface and its support.
 const edge=maps.bridges.clone();edge.repeat.set(9,1);edge.needsUpdate=true;
 const skirting=new T.MeshStandardMaterial({color:0x465568,roughness:.8,map:edge});
 const band=(r1,r2,h,y,m)=>{const b=mesh(scene,new T.CylinderGeometry(r1/4,r2/4,h,160,1,true),m);b.position.y=y;return b};
 band(38,38,1.9,C.TOP-.95,skirting);
 band(38.04,38.04,.28,C.TOP-.39,new T.MeshStandardMaterial({color:0xff9623,emissive:0xb64904}));
 band(38,34,2,7.1,skirting);band(31,33,6.4,3,skirting);
 // Opposite spans share geometry. Select the higher of their two detail levels.
 const sectionsNear=span.children.filter(o=>o.userData.station);
 return (z,quick)=>{
  for(const seg of sectionsNear){
   const d=Math.abs(Math.abs(z)-seg.userData.station);
   const geo=seg.geometry;
   geo.setDrawRange(0,geo.userData.indexCounts[quick?(d<85?1:0):(d<93?2:d<157?1:0)]);
  }
 };
}
