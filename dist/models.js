/* Data layouts adapted from Strada motor.js, bridges.js, crinale.js and onda.js.
   See assets/strada/STRADA-LICENSE.txt for the upstream license. */
import * as T from './vendor/three.module.min.js';
const attr=(a,n,norm=false)=>new T.BufferAttribute(a,n,norm);
const geom=(v,idx)=>{
 const g=new T.BufferGeometry();
 g.setAttribute('position',attr(v,3));g.setIndex(attr(idx,1));return g;
};
export function vehicle(buf){
 if(new Uint32Array(buf,0,1)[0]!==0x31525453)throw Error('Invalid Strada vehicle');
 const [offset,radius,frontRadius,rear,front]=new Float32Array(buf,4,5);
 let p=28;
 function part(){
  const [n,count]=new Uint32Array(buf,p,2);p+=8;
  const data=new Int16Array(buf,p,8*n);p+=16*n;
  const index=new Uint32Array(buf,p,count);p+=4*count;
  const xyz=new Float32Array(3*n),normal=new Int16Array(3*n),tint=new Float32Array(3*n);
  const palette=[0xffffff,0x192a39,0x27292b,0x17191d,0xb9bdc6,0xe1d8c9,0x353537,0x9e0612,0xff0924,0xff1724,0xd0edff,0xf9f6ef,0x156bce,0xf89809,0x111619,0x656970,0xe44609,0x646361,0x504e4b].map(c=>new T.Color(c));
  // Keep the original baked ambient occlusion. Batch by finish to reduce draw calls.
  const finish=m=>m===0?0:m===1?1:[4,5,15,17].includes(m)?2:[8,9].includes(m)?3:4;
  for(let j=0;j<n;j++){
   const col=palette[data[8*j+6]],ao=data[8*j+7]/255;
   for(let k=0;k<3;k++){
    xyz[3*j+k]=data[j*8+k]/12000;normal[3*j+k]=data[j*8+3+k];
    tint[3*j+k]=col['rgb'[k]]*ao;
   }
  }
  const buckets=Array.from({length:5},()=>[]);
  for(let j=0;j<count;j+=3)buckets[finish(data[8*index[j]+6])].push(index[j],index[j+1],index[j+2]);
  const ids=new Uint32Array(count),g=geom(xyz,ids);
  let start=0;
  buckets.forEach((b,i)=>{if(b.length){ids.set(b,start);g.addGroup(start,b.length,i);start+=b.length}});
  g.setAttribute('normal',attr(normal,3,true));g.setAttribute('color',attr(tint,3));
  return g;
 }
 return {offset,radius,frontRadius,rear,front,body:part(),wheel:part()};
}
export function car(data,paint){
 const root=new T.Group();
 const finish=(metalness,roughness,extra={})=>new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,metalness,roughness,...extra});
 const materials=[
  new T.MeshPhysicalMaterial({color:paint,vertexColors:true,metalness:.46,roughness:.23,clearcoat:1,clearcoatRoughness:.1,side:T.DoubleSide}),
  finish(.59,.085,{envMapIntensity:1.36}),finish(.84,.28),finish(.25,.24,{emissive:0xd50009,emissiveIntensity:.87}),finish(.14,.62)
 ];
 const add=g=>{const mesh=new T.Mesh(g,materials);root.add(mesh);mesh.castShadow=true;mesh.receiveShadow=true;return mesh};
 add(data.body);
 const wheels=[];
 for(const z of [data.rear,data.front])for(const side of [-1,1]){
  const wheel=add(data.wheel),r=z>0?data.radius:data.frontRadius;
  wheel.position.set(side*data.offset,r,z);wheel.scale.set(side,r/data.radius,side*r/data.radius);
  wheels.push(wheel);
 }
 return {root,wheels,paint:materials[0].color};
}
function unpackPositions(packed,slots,ids){
  // The byte planes encode position deltas in 1/1024 m. A palette lets a
  // sharp edge carry several normals and finishes at a common position.
  const table=new Int32Array(slots*3)
  for(let axis=0;axis<3;axis++){
    let position=0
    const base=axis*4*slots
    for(let i=0;i<slots;i++){
      const a=base+i
      const delta=packed[a]|(packed[a+slots]<<8)|(packed[a+2*slots]<<16)|(packed[a+3*slots]<<24)
      position=(position+delta)|0
      table[i*3+axis]=position
    }
  }
  const position=new Float32Array(ids.length*3)
  for(let k=0,ptr=0;k<ids.length;k++){
    ptr=(ptr+ids[k])&65535
    const j=ptr*3
    position[k*3]=table[j]/1024
    position[k*3+1]=table[j+1]/1024
    position[k*3+2]=table[j+2]/1024
  }
  return position
}
function unpackIndices(deltas){
  const indices=new Uint16Array(deltas.length)
  for(let i=0,k=0;i<indices.length;i++)indices[i]=k=(k+deltas[i])&65535
  return indices
}
// Adapt Strada's 2896 m viaduct segment to the launch profile in local coordinates.
// The paired pavement edges establish the centerline and deck height at 4 m stations.
export function viaduct(buf,C,section=0,sections=1){
 const [n,count,slots]=new Uint32Array(buf,44,3);
 let off=60;
 const next=(Type,k)=>{let v=new Type(buf,off,k);off+=v.byteLength;return v};
 const packed=next(Uint8Array,12*slots),norm=next(Int8Array,4*n),col=next(Uint8Array,4*n);
 const pos=unpackPositions(packed,slots,next(Uint16Array,n));
 const g=geom(pos,unpackIndices(next(Uint16Array,count)));
 const center=[1.90,2.05,2.19,2.30,2.39,2.46,2.51,2.54,2.54,2.52,2.47,2.40,2.30,2.17,2.02,1.84,1.63,1.40,1.14,.85,.54,.20,-.17,-.56,-.97];
 const level=[-.435,-.546,-.667,-.799,-.942,-1.097,-1.264,-1.444,-1.636,-1.842,-2.061,-2.293,-2.537,-2.794,-3.062,-3.342,-3.631,-3.929,-4.235,-4.55,-4.872,-5.194,-5.517,-5.852,-6.18];
 const uv=new Float32Array(2*n),rgb=new Float32Array(3*n);
 for(let i=0;i<n;i++){
  const d=C.clamp((-pos[3*i+2]-44)/4,0,24),j=Math.min(23,Math.floor(d));
  const sample=a=>a[j]+(a[j+1]-a[j])*(d-j);
  const x=(pos[3*i]-sample(center))*1.61*C.HALF_WIDTH/7.16,h=pos[3*i+1]-sample(level);
  const t=(section+d/24)*(C.END+C.APRON)/sections-C.APRON,kind=norm[4*i+3]&31;
  const height=C.roadY(t);
  // Stretch only the piers below the fascia down to the lake bed.
  const scale=h<0?1+(height/32)*C.clamp((-h-4)/21,0,1):1;
  pos[3*i]=x;pos[3*i+1]=height+h*scale-.06;pos[3*i+2]=C.END+C.GAP-t;
  uv[i*2]=(t+x)/8;uv[i*2+1]=(pos[3*i+1]+x*.37)/8;
  for(let k=0;k<3;k++)rgb[3*i+k]=Math.pow((kind===3?[162,152,141][k]:col[i*4+k])/255,2.2);
 }
 g.userData.indexCounts=[...new Uint16Array(buf,56,2),count];
 g.setAttribute('uv',attr(uv,2));g.setAttribute('color',attr(rgb,3));g.computeVertexNormals();
 return g;
}
export function mountains(buf){
 const elevation=new Int16Array(buf);
 const offsets=[-182,-150.5,-121,-97,-79.7,-59.7,-46.6,-32,-20.64,-11.02,-4.54,4.54,11.02,16.58,25.9,32,46.6,66,88,121,167,202,331,468];
 const n=600,cols=offsets.length,positions=[],idx=[];
 // Wrap the surveyed highland strips around a lake. The first column is submerged.
 for(let i=0;i<=n;i++){
  const a=2*Math.PI*i/n;
  const row=480+Math.round(295*(1-Math.cos(a*2)) + 80*Math.sin(3*a));
  for(let j=0;j<cols;j++){
   const r=505+1.17*offsets[j]+90*Math.cos(a*2);
   const height=elevation[row*cols+j]/32;
   positions.push(Math.sin(a)*r,Math.min(j*31-10,height*.76-5),Math.cos(a)*r*1.68);
   if(i&&j){const q=i*cols+j;idx.push(q-cols-1,q-cols,q-1,q-1,q-cols,q)}
  }
 }
 const g=geom(new Float32Array(positions),new Uint16Array(idx));g.computeVertexNormals();return g;
}
export function windMap(buf){
 if(buf.byteLength!==1048584)throw Error('Invalid wave spectrum');
 const t=new T.DataTexture(new Uint8Array(buf,8),512,512);
 t.wrapS=t.wrapT=T.RepeatWrapping;t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.needsUpdate=true;return t;
}
