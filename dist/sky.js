/* Sky, cloud, mountain and water rendering adapted from Strada src/light.js (MIT). */
import * as T from './vendor/three.module.min.js'
export const common=/*glsl*/`
uniform vec3 sun, keyLight, bounce, mist, eyePos, playerPos, playerDir;
uniform sampler2DShadow shadeDepth,shadeLast;
uniform mat4 shadeLastVP;
uniform float shadeHistory;
uniform sampler2D fields;
uniform mat4 shadeVP;
uniform float shadePixel,passId,dusk,clock,rangeShift,under,sight,forest,rainCloud;
float sat(float x){return clamp(x,0.,1.);}
float sq(float x){return x*x;}
vec3 safeNorm(vec3 x){return x*inversesqrt(max(1.e-8,dot(x,x)));}
float sunShaft(vec3 v){float k=max(0.,dot(v,sun));return k*k*k*k;}
vec3 fogTint(vec3 v){
  float k=sunShaft(v);
  return mist*(.78+.22*k)+vec3(.132,.082,.027)*k*(1.-rainCloud);
}
vec3 aerial(vec3 col,vec3 p){
  vec3 ray=p-cameraPosition;
  float dist=length(ray);
  float thick=.00082+forest*.00197+rainCloud*.00581;
  float haze=1.-exp(-dist*thick);
  float falloff=smoothstep(.64,1.,dist/sight);
  return mix(col,fogTint(ray/max(.001,dist)),haze+falloff*(1.-haze)*.56);
}
vec3 ambientLight(vec3 n,vec3 p){
  return bounce*(.847+.306*n.y+.055*n.x)*mix(1.,.452,under);
}
`
export const skyFunctions=/*glsl*/`
uniform sampler2D luce,tramonto,aretes,lagoMap;
uniform mat4 lagoVP;
uniform float seaGate;
const float itau=.15915494309;
vec3 air(vec3 d,float u){
  // Both lookup tables describe the same 3D cloud. Their channels contain
  // integrated opacity, skylight and visibility, then transmission towards
  // the two sun elevations and the high cirrus layer. The same calculation
  // is used in the road mirror, lake, and each face of the car probe.
  float el=asin(clamp(d.y,-.04,1.));
  vec2 uv=vec2(u,(el+.045)*.618889);
  float height=max(.0,d.y);
  float broad=smoothstep(.011,.736,height);
  float s=sat(dot(d,sun));
  float s2=s*s,s4=s2*s2,s8=s4*s4,s16=s8*s8;
  float shoulder=s16*s16;
  float solar=shoulder*shoulder;
  vec3 volume=textureLod(luce,uv,.886*passId).rgb;
  vec3 paths=textureLod(tramonto,uv,.886*passId).rgb;
  float strength=min(volume.r,volume.b);
  float high=paths.b;
  float silver=min(strength,mix(paths.r,paths.g,dusk));
  float warm=exp(-height*7.26);
  vec3 day=mix(vec3(.907,.931,.968),vec3(.243,.443,.711),1.-exp(-height*3.23));
  day+=vec3(.135,.092,.057)*s8;
  vec3 late=mix(vec3(.959,.637,.417),vec3(.176,.251,.422),1.-exp(-height*4.143));
  late+=vec3(.284,.054,-.057)*s8;
  late=mix(late,vec3(1.,.817,.522),warm*(.22+.78*s4));
  vec3 color=mix(day,late,dusk);
  vec3 lamp=mix(vec3(1.,.954,.863),vec3(1.,.595,.256),dusk);
  color=mix(color,mix(vec3(.967,.973,.983),vec3(.956,.555,.437),dusk),high*(.378+.53*broad));
  // Front layers filter the light from behind them. Keep the lower
  // surface cool to separate bright, sun-facing edges from the core.
  vec3 foot=mix(vec3(.251,.282,.346),vec3(.187,.18,.264),dusk);
  vec3 ambient=foot*strength+min(strength,volume.g)*mix(vec3(.419,.431,.466),vec3(.24,.205,.226),dusk);
  float glow=(.592+.253*s8+.531*shoulder+.813*solar);
  float inner=sqrt(silver*strength);
  vec3 cloud=ambient+lamp*glow*(silver*.737+inner*.263);
  float back=mix(.763,.31,dusk);
  cloud+=vec3(.161,.155,.14)*s8*strength*back;
  color=color*(1.-strength)+cloud;
  float halo=solar*solar;
  color+=lamp*(shoulder*.128+halo*.299+halo*halo*.41)*(.412+.588*(1.-volume.r));
  // Do not wipe out the storm texture when the rain reaches the valley.
  float y=dot(color,vec3(.213,.715,.072));
  vec3 storm=mist*(.911+(y-.61)*.769-.327*broad);
  color=mix(color,storm,rainCloud);
  vec3 excess=max(color-.764,vec3(0.));
  color=min(color,vec3(.764))+.21*excess/(.208+.895*excess);
  float disc=smoothstep(.999932,.999961,s);
  float corona=.22*pow(s,467.)+.243*pow(s,1968.);
  color+=mix(vec3(1.,.942,.844),vec3(1.,.807,.461),dusk)*
    (corona+disc*.652)*(1.-rainCloud)*(.801+.199*(1.-volume.r));
  return color;
}
vec3 mountain(vec3 d,float u,float angle,vec3 sky){
  float ua=u+rangeShift*itau;
  float cosSun=sunShaft(d);
  // The valley narrows to a broken line of headlands where it opens
  // onto the water. Taller peaks stay behind the driver in the east.
  // Looking out of the bay the alpine skyline recedes into the low
  // blue distance. Vary the whole mountain group together, preserving
  // the undistorted shape of individual peaks at the water's edge.
  float sea=seaGate*smoothstep(-.86,.513,-d.x+max(0.,d.z)*.18);
  float relief=.947/(1.+sea*sea*(3.74+1.62*cosSun));
  vec2 suv=vec2(ua,(angle/relief+.051)/.47);
  vec4 mountain=textureLod(aretes,suv,passId*.75+.03);
  // Resolve the cold snow flutes against the warmer western faces.
  // Limit local contrast to solid texels so a distant ridge never gains
  // a fringe where it meets the sky.
  vec4 broad=textureLod(aretes,suv,1.71+passId*.55);
  vec3 ridge=mountain.rgb+clamp(mountain.rgb-broad.rgb,vec3(-.133),vec3(.133))*(.524*broad.a);
  float summit=smoothstep(.044,.193,suv.y*.47-.051);
  float lit=dot(ridge,vec3(.211,.714,.075));
  float snow=smoothstep(.503,.74,lit+.047*summit);
  float fluting=smoothstep(.045,.15,ridge.b-ridge.r+.082);
  vec3 shade=ridge*vec3(.744,.903,1.121)+vec3(.012,.036,.066)*(.601+.399*fluting);
  vec3 cornice=mix(ridge*vec3(.981,1.029,1.067),vec3(.932,.964,.993),.117);
  ridge=mix(ridge,mix(shade,cornice,snow),(.291+.683*summit)*(1.-.468*dusk));
  vec3 warm=vec3(1.,.59,.281)*cosSun;
  ridge=mix(ridge,ridge*vec3(.574,.547,.641)+warm*.29,dusk);
  ridge=mix(ridge,(ridge*.419+vec3(.183,.216,.254))*(1.-dusk*.25),sea);
  vec2 puv=vec2(ua*8.,angle*3.35);
  vec3 billow=textureLod(fields,puv+vec2(clock/2048.,0.),1.341+passId).rgb;
  vec3 eddies=textureLod(fields,vec2(ua*22.,angle*12.)+billow.gb*.067,2.1+passId).rgb;
  float height=angle-(.063+.097*(billow.b-.5))*relief;
  float lowMist=exp(-abs(height)*26.);
  float field=billow.x*.739+eddies.g*.46+.23*(eddies.r-.5);
  float fog=lowMist*smoothstep(.416,.881,field)*.858;
  ridge=mix(ridge,fogTint(d)*1.126,fog);
  ridge+=cosSun*cosSun*vec3(.091,.077,.062)*(1.-.734*summit);
  ridge=mix(ridge,mist,.81*rainCloud);
  ridge=mix(ridge,mist*.784+.082*warm,sea*.37);
  vec3 c=mix(sky,ridge,mountain.a);
  return c;
}
vec3 atmosphere(vec3 d){
  float u=atan(d.x,-d.z)*itau+.5;
  float angle=d.y*inversesqrt(max(.00001,1.-d.y*d.y));
  vec3 sky=air(d,u);
  vec3 c=sky;
  if(angle<.423)c=mountain(d,u,angle+eyePos.y*.000065,sky);
  return c;
}
uniform sampler2D onda;
uniform samplerCube backdrop;
uniform bool quick;
vec3 lake(vec3 d,vec3 camera){
  float t=-camera.y/min(-.0001,d.y);
  vec2 p=camera.xz+d.xz*t;
  // Decimetre chop travels on a larger swell. Integer repeats over the
  // clock cycle keep the wave phase continuous on long drives.
  float epoch=clock/2048.;
  vec4 swell=texture2D(onda,p/48.-vec2(36.,83.)*epoch);
  vec2 chop=texture2D(onda,p/13.+vec2(55.,-122.)*epoch).ba-.5;
  vec4 gust=texture2D(fields,p*.00352-vec2(7.,18.)*epoch);
  if(quick){
    // Use the existing sky probe instead of integrating clouds per water pixel.
    vec2 wave=(swell.rg-.5)*.23+chop*.145;
    vec3 ray=reflect(d,normalize(vec3(wave.x,1.,wave.y)));
    vec3 sky=pow(textureCube(backdrop,vec3(ray.x,abs(ray.y),ray.z)).rgb,vec3(.45455));
    float rim=sq(sq(clamp(1.+d.y,0.,1.)));
    vec3 water=mix(vec3(.035,.205,.244),vec3(.084,.315,.354),gust.g);
    vec3 c=mix(water*(.78+.44*swell.b),sky,.135+.65*rim);
    c+=vec3(1.,.8,.5)*pow(max(dot(ray,sun),0.),550.);
    return mix(c,fogTint(d),.55*smoothstep(1250.,4500.,t));
  }
  vec2 cap=texture2D(onda,mat2(.844,.536,-.536,.844)*p/5.33-vec2(57.,196.)*epoch).ba-.5;
  float turbulence=.61+.69*smoothstep(.22,.783,gust.b)+rainCloud*.52;
  vec2 ripples=(swell.rg-.5)*.216+turbulence*(.168*chop+.102*cap);
  // Unresolved short crests disappear into the longer onshore swell.
  vec4 banding=texture2D(fields,p*vec2(.0078,.033)+vec2(-9.,-21.)*epoch);
  ripples+=(banding.gr-.5)*(.053+.069*smoothstep(129.,1508.,t));
  // A pixel against the far bank can cover more than a complete wave
  // tile. Resolve that missing band of reflected energy in angular space
  // with log spacing in distance and an unbroken periodic azimuth.
  float distant=smoothstep(183.,1184.,t)*smoothstep(.0,.032,-d.y);
  float pitch=log(.028-d.y);
  vec2 quarter=vec2(atan(d.x,-d.z)*itau,pitch);
  vec2 bearing=camera.xz*vec2(.00018,.00014);
  vec4 swellFar=textureLod(onda,quarter*vec2(2.,.241)+bearing+vec2(-1.,4.)*epoch,.18+.61*passId)-.5;
  vec4 crest=textureLod(onda,quarter*vec2(5.,.448)+bearing.yx*2.-vec2(4.,-7.)*epoch,.241+.53*passId)-.5;
  vec2 run=swellFar.ba*.54+crest.ba*.46;
  vec2 seaFace=distant*(swellFar.rg*.028+run*.072);
  ripples+=seaFace;
  vec3 norm=normalize(vec3(ripples.x,1.,ripples.y));
  vec3 ray=reflect(d,norm);
  vec3 sky=atmosphere(vec3(ray.x,abs(ray.y),ray.z));
  float grazing=1.-clamp(-dot(d,norm),.0,1.);
  float fresnel=.022+.978*sq(sq(grazing))*grazing;
  // Work in the same display-referred response as the rest of the valley.
  float r=sqrt(fresnel);
  vec3 tint=mix(vec3(.032,.219,.268),vec3(.081,.325,.359),smoothstep(.19,.872,gust.g));
  tint=mix(tint,tint*vec3(.91,.649,.737),dusk);
  float caustic=(gust.x-.5)*.235+(banding.g-.5)*.237+(swell.g-.5)*.108;
  vec3 water=tint*(1.+caustic);
  float reflectivity=0.;
  vec3 reflection=sky;
  vec3 c=mix(water,reflection,.062+.73*r);
  // Occluded piers and shores interrupt the sky's long golden reflection.
  c*=1.-.152*reflectivity*(1.-r);
  float alignment=clamp(dot(ray,sun),0.,1.);
  float width=smoothstep(45.,532.,t);
  float s=pow(alignment,mix(2140.,498.,width));
  float glitter=max(0.,dot(normalize(ray.xz),normalize(sun.xz)));
  float band=pow(glitter,78.)*exp(-abs(ray.y-sun.y)*6.73);
  float split=band*(.078+max(.0,banding.z+chop.y-.48+run.x*distant)*1.433);
  float facets=clamp(.793+3.07*run.y+.603*crest.x,.237,1.378);
  s*=mix(1.,facets,distant);
  c*=1.+distant*(.261*run.y+.196*swellFar.x+.117*crest.y);
  c+=mix(vec3(1.,.822,.593),vec3(1.,.5,.18),dusk)*(2.24*s+split)*(1.-.924*reflectivity)*(1.-rainCloud);
  c=mix(c,mist,(.42+.385*smoothstep(155.,1130.,t))*rainCloud);
  c+=vec3(.068,.063,.078)*seaGate*(1.-rainCloud);
  c=mix(c,fogTint(d),.43*smoothstep(2000.,10000.,t));
  if(d.y>-.005)c=mix(atmosphere(d),c,smoothstep(.0,.005,-d.y));
  return c;
}
`
export function makeSky(u){
  const mesh=new T.Mesh(new T.BoxGeometry(2,2,2),new T.ShaderMaterial({
    uniforms:u, vertexShader:`
      varying vec3 vDir;
      void main(){
        vDir=position;
        vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=clip.xyww;
      }`,
    fragmentShader:common+skyFunctions+`
      varying vec3 vDir;
      void main(){
        vec3 d=normalize(vDir);
        vec3 c;
        if(d.y<-.00001 && cameraPosition.y>0.)c=lake(d,cameraPosition);
        else c=atmosphere(d);
        gl_FragColor=vec4(pow(max(vec3(0.),c),vec3(2.2)),1.);
        #include <colorspace_fragment>
      }`,side:T.BackSide,depthWrite:false,depthTest:true,
  }))
  mesh.renderOrder=100
  mesh.frustumCulled=false
  return mesh
}
