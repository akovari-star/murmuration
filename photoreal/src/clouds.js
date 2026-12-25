import * as T from '../../vendor/three.module.min.js'
import {Pass,target,skyLookup,physics} from './atmosphere.js'

const hash=/* glsl */`
uvec3 pcg(uvec3 v){
 v=v*1664525u+1013904223u;
 v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;
 v^=v>>16u;
 v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;
 return v;
}
vec3 h3(vec3 p,float n){return vec3(pcg(uvec3(mod(p,n)+.5)))/4294967295.;}
float gradient(vec3 p,float n){
 vec3 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.);
 float r[8];
 for(int k=0;k<8;k++){
  vec3 c=vec3(k&1,(k>>1)&1,(k>>2)&1);
  r[k]=dot(h3(i+c,n)*2.-1.,f-c);
 }
 return mix(mix(mix(r[0],r[1],u.x),mix(r[2],r[3],u.x),u.y),mix(mix(r[4],r[5],u.x),mix(r[6],r[7],u.x),u.y),u.z);
}
float worley(vec3 p,float n){
 vec3 i=floor(p),f=p-i;
 float d=1e4;
 for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){
  vec3 c=vec3(x,y,z),q=h3(i+c,n)+c-f;
  d=min(d,dot(q,q));
 }
 return 1.-min(1.,d);
}
float remap(float x,float a,float b,float c,float d){return c+(x-a)/(b-a)*(d-c);}
float billow(vec3 p,float n){return worley(p*n,n)*.625+worley(p*n*2.,n*2.)*.25+worley(p*n*4.,n*4.)*.125;}
float turbulence(vec3 p,float n,int count){
 float v=0.,a=1.;
 for(int i=0;i<count;i++){v+=a*gradient(p*n,n);n*=2.;a*=.52;}
 return v;
}`

// A broken stratocumulus deck, open towards the setting sun. Distances in
// metres. The layer follows the curve of the Earth down to the horizon.
const BASE=1350,THICK=1150
const volume=/* glsl */`
uniform highp sampler3D shapeMap,detailMap;
uniform sampler2D weather;
uniform vec3 sun,sunCloud,sunHigh;
uniform vec4 drift;
uniform sampler2D irrMap;
const float BASE=${BASE}.,THICK=${THICK}.,EARTH=6.36e6;
float sat(float x){return clamp(x,0.,1.);}
vec3 irradiance(vec3 n){
 return texture2D(irrMap,vec2(atan(n.x,-n.z)*.15915494+.5,asin(clamp(n.y,-1.,1.))*.31830989+.5)).rgb;
}
float shell(float y,float s,float H){
 float d=H-y;
 return 2.*d/(s+sqrt(max(0.,s*s+2.*(1.-s*s)*d/EARTH)));
}
float altitude(float y,float s,float t){return y+s*t+(1.-s*s)*t*t/(2.*EARTH);}
vec2 cover(vec2 p){
 vec2 q=p+drift.xy;
 vec4 w=textureLod(weather,q/41000.,0.);
 vec4 w2=textureLod(weather,q/15700.+.23,0.);
 // Ragged edges need structure at every scale, down to a few hundred metres.
 float ragged=textureLod(weather,q/5900.+w2.rg*.09,0.).r*.6+textureLod(weather,q.yx/2300.+.6,0.).r*.4-.5;
 float toward=dot(p,normalize(sun.xz));
 float open=smoothstep(2000.,11000.,toward)*(1.-.45*smoothstep(26000.,60000.,toward));
 float c=smoothstep(.4,.78,w.r*.56+w2.r*.46+ragged*.42-.055-.18*open);
 return vec2(c,w.g*.75+.25*w2.g);
}
float density(vec3 p,float h,bool fine){
 vec2 c=cover(p.xz);
 if(c.x<.01)return 0.;
 float tall=mix(.3,1.,c.y*c.x);
 float f=(h-BASE)/(THICK*tall);
 if(f<0.||f>1.)return 0.;
 vec3 q=vec3(p.x+drift.x,h,p.z+drift.y);
 vec4 big=textureLod(shapeMap,q/9100.,0.);
 q+=(big.gba-.45)*vec3(900.,300.,900.);
 float profile=smoothstep(0.,.17,f)*(1.-smoothstep(.35,1.,f));
 vec4 n=textureLod(shapeMap,q/4300.,0.);
 float mass=n.r*.62+(n.g*.5+n.b*.3+n.a*.2)*.46;
 float d=sat((mass*profile-(1.-c.x*.8))/(c.x*.8));
 if(d<=0.)return 0.;
 if(fine){
  // Curling wisps below, small billows above.
  vec3 k=q+vec3(drift.z,-drift.z*.4,0.);
  vec3 e=textureLod(detailMap,k/870.,0.).rgb;
  vec3 g=textureLod(detailMap,(k.zxy+e*170.)/310.,0.).rgb;
  float wisp=e.r*.42+e.g*.2+g.r*.24+g.g*.14;
  float cut=mix(wisp,1.-wisp,sat(f*4.-.2))*.8*(1.-d*.75);
  d=sat((d-cut*.62)/(1.-cut*.62));
 }
 return d*(.35+.65*d)*.062;
}
float toSun(vec3 p,float h,float jitter){
 float t=0.,dt=55.,sum=0.;
 for(int i=0;i<6;i++){
  float s=t+dt*(.35+.5*jitter);
  sum+=density(p+sun*s,h+max(-.006,sun.y)*s,i<2)*dt;
  t+=dt;dt*=1.95;
 }
 return sum;
}
// Inscattered light in rgb, remaining transmittance in alpha.
vec4 clouds(vec3 eye,vec3 d,int steps,float jitter){
 vec4 result=vec4(0.,0.,0.,1.);
 if(d.y<-.012)return result;
 float y=max(1.,eye.y);
 float from=shell(y,d.y,BASE),to=shell(y,d.y,BASE+THICK*.92);
 if(from>90000.)return result;
 // Step length grows with distance, so detail stays even on screen.
 float pace=1.+max(0.,44.-float(steps))*.03,dt=max(58.,from*.0105)*pace,t=from+dt*jitter;
 float c=dot(d,sun);
 // Diminishing octaves stand in for many scattering events inside the cloud.
 vec3 lobes=vec3(mix(hg(c,.82),hg(c,-.18),.26),mix(hg(c,.45),hg(c,-.1),.35)*.62,.0795775*.42);
 vec3 up=irradiance(vec3(0.,1.,0.))*.31831,down=irradiance(vec3(0.,-1.,0.))*.31831;
 vec3 low=irradiance(normalize(vec3(sun.x,.05,sun.z)))*.31831;
 float reach=0.,weight=0.;
 for(int i=0;i<steps*2;i++){
  if(t>to)break;
  dt=max(58.,t*.0105)*pace;
  vec3 p=eye+d*t;
  float h=altitude(y,d.y,t);
  float s=density(p,h,t<34000.);
  if(s>.00003){
   float depth=toSun(p,h,jitter),f=sat((h-BASE)/THICK);
   vec3 light=sunCloud*(lobes.x*exp(-depth)+lobes.y*exp(-depth*.33)+lobes.z*exp(-depth*.085));
   // Light from above fades under a thick part of the deck.
   float over=density(p+vec3(0.,130.,0.),h+130.,false)*170.+density(p+vec3(0.,360.,0.),h+360.,false)*300.;
   light+=(up*(.13+.87*exp(-over*.13))*.92+(down*.3+low*.22)*(1.-.6*f))*.66;
   float pass=exp(-s*dt);
   result.rgb+=result.a*(1.-pass)*light;
   float w=result.a*(1.-pass);
   reach+=w*t;weight+=w;
   result.a*=pass;
   if(result.a<.015){result.a=0.;break;}
  }
  else dt*=1.55;
  t+=dt;
 }
 if(weight>0.){
  // The clear air in front of a far cloud carries the colour of the sky.
  float far=reach/weight;
  vec3 air=exp(-far*(vec3(5.8,13.6,33.1)*.72e-6+vec3(9.5e-6)));
  result.rgb=result.rgb*air+clearSky(normalize(vec3(d.x,max(d.y,.012),d.z)),sun)*(1.-air)*(1.-result.a);
 }
 return result;
}
// Ice clouds far above. They keep the last light after the valley loses it.
vec3 background(vec3 d){
 vec3 sky=clearSky(d,sun);
 if(d.y<.0)return sky;
 float c=dot(d,sun);
 float t=shell(100.,d.y,8600.);
 vec2 p=(d.xz*t+drift.xy*2.1)/1000.;
 float fade=exp(-t/52000.)*smoothstep(.01,.11,d.y);
 vec2 warp=textureLod(weather,p/93.,0.).rg-.5;
 float veil=textureLod(weather,(p+vec2(p.y*.35,0.))*vec2(.011,.019)+warp*.075,0.).b;
 float fibre=textureLod(weather,(p+vec2(p.y*.35,0.))*vec2(.041,.057)+warp*.2,0.).b;
 float streaks=smoothstep(.45,.72,textureLod(weather,p/131.+.55,0.).r);
 float ice=smoothstep(.52,1.05,veil*.86+fibre*.26)*.21*streaks;
 float t2=shell(100.,d.y,5100.);
 vec2 q=(d.xz*t2+drift.xy*1.5)/1000.;
 vec2 side=normalize(sun.xz)*.11;
 float patchy=smoothstep(.49,.71,textureLod(weather,q/57.+.37,0.).r);
 float cell=textureLod(weather,q/11.3,0.).a,lit=textureLod(weather,(q+side)/11.3,0.).a;
 float puff=smoothstep(.42,.86,cell)*patchy*.5;
 vec3 amb=irradiance(vec3(0.,1.,0.))*.31831;
 float a=1.-exp(-ice/max(.3,d.y+.09));
 vec3 lightIce=sunHigh*(mix(hg(c,.74),.0795775,.4))*1.15+amb*.55;
 vec3 lightPuff=mix(sunCloud,sunHigh,.5)*(hg(c,.62)*.6+.05*sat(.6+(cell-lit)*3.4))+amb*.62;
 sky=mix(sky,lightIce,a*fade);
 float fade2=exp(-t2/36000.)*smoothstep(.01,.1,d.y);
 return mix(sky,lightPuff,puff*fade2);
}`
const domeDir=`
vec3 domeDir(vec2 uv){
 float el=uv.y*uv.y*1.5707963,az=(uv.x-.5)*6.2831853;
 return vec3(sin(az)*cos(el),sin(el),-cos(az)*cos(el));
}`

export class Clouds {
 constructor(renderer,u){
  this.r=renderer;this.u=u
  const noise3=(size,shader)=>{
   const t=new T.WebGL3DRenderTarget(size,size,size,{depthBuffer:false})
   t.texture.format=T.RGBAFormat
   t.texture.minFilter=t.texture.magFilter=T.LinearFilter
   t.texture.wrapS=t.texture.wrapT=t.texture.wrapR=T.RepeatWrapping
   t.texture.generateMipmaps=false
   const z={value:0},p=new Pass(hash+'varying vec2 uv0;uniform float z;void main(){vec3 p=vec3(uv0,z);'+shader+'}',{z})
   for(let i=0;i<size;i++){z.value=(i+.5)/size;p.render(renderer,t,i)}
   p.material.dispose()
   return t.texture
  }
  u.shapeMap={value:noise3(128,`
   float perlin=sat3(turbulence(p,4.,5)*.62+.5),w=billow(p,4.);
   gl_FragColor=vec4(remap(perlin,0.,1.,w,1.)*.98,billow(p,8.),billow(p,16.),worley(p*28.,28.));`.replace('sat3(','clamp(').replace('*.62+.5)','*.62+.5,0.,1.)'))}
  u.detailMap={value:noise3(32,'gl_FragColor=vec4(billow(p,2.),billow(p,4.),billow(p,8.),1.);')}
  const sky=target(1024,1024,{type:T.UnsignedByteType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,wrapS:T.RepeatWrapping,wrapT:T.RepeatWrapping})
  new Pass(hash+`varying vec2 uv0;
  void main(){
   vec3 p=vec3(uv0,.37);
   float field=turbulence(p,5.,5)*.55+.5,lumps=billow(p+.31,7.);
   float cover=clamp(field*.72+lumps*.34-.03,0.,1.);
   float kind=clamp(.5+.95*turbulence(p+.17,4.,3),0.,1.);
   vec3 q=p+.045*vec3(gradient(p*9.,9.),gradient(p*9.+4.,9.),0.);
   float hair=1.-abs(turbulence(q+.61,6.,6));
   float cells=billow(p+.71,13.)*.8+.22*turbulence(p,17.,3);
   gl_FragColor=vec4(cover,kind,clamp(hair*hair*.82+.35*turbulence(p+.4,3.,3),0.,1.),clamp(cells,0.,1.));
  }`).render(renderer,sky)
  u.weather={value:sky.texture}
  u.drift={value:new T.Vector4()}

  // Two hemispheres: one on screen, one being repainted a strip at a time.
  const options={minFilter:T.LinearMipmapLinearFilter,generateMipmaps:true,wrapS:T.RepeatWrapping}
  this.domes=[0,1].map(()=>target(2048,512,options))
  this.strip=0
  u.domeMap={value:this.domes[0].texture}
  this.irr=[0,1].map(()=>target(32,16,{wrapS:T.RepeatWrapping}))
  u.irrMap={value:this.irr[0].texture}
  const shared={shapeMap:u.shapeMap,detailMap:u.detailMap,weather:u.weather,drift:u.drift,sun:u.sun,sunCloud:u.sunCloud,sunHigh:u.sunHigh,irrMap:{value:null},skyLUT:u.skyLUT}
  this.dome=new Pass(physics+skyLookup+volume+domeDir+`
  varying vec2 uv0;
  void main(){
   vec3 d=domeDir(uv0);
   float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
   vec4 c=clouds(vec3(0.,60.,0.),d,40,j);
   gl_FragColor=vec4(min(background(d)*c.a+c.rgb,vec3(600.)),1.);
  }`,shared)
  // Cosine-weighted light arriving on a surface facing each direction.
  this.gather=new Pass(domeDir+`
  varying vec2 uv0;
  uniform sampler2D domeMap,before;
  uniform vec3 sunLow,sun;
  void main(){
   float el=(uv0.y-.5)*3.14159265,az=(uv0.x-.5)*6.2831853;
   vec3 n=vec3(sin(az)*cos(el),sin(el),-cos(az)*cos(el));
   vec3 t=normalize(abs(n.y)<.9?cross(n,vec3(0.,1.,0.)):cross(n,vec3(1.,0.,0.))),b=cross(n,t),sum=vec3(0.);
   vec3 earth=(texture2D(before,vec2(.5,.98)).rgb+sunLow*max(0.,sun.y)*.5)*vec3(.055,.06,.035)*.31831;
   for(int i=0;i<160;i++){
    float u=(float(i)+.5)/160.,a=2.3999632*float(i),r=sqrt(u);
    vec3 d=t*r*cos(a)+b*r*sin(a)+n*sqrt(1.-u);
    vec2 uv=vec2(atan(d.x,-d.z)*.15915494+.5,sqrt(max(0.,asin(clamp(d.y,0.,1.))*.63661977)));
    sum+=d.y>0.?min(textureLod(domeMap,uv,5.).rgb,vec3(60.)):earth;
   }
   gl_FragColor=vec4(sum/160.*3.14159265,1.);
  }`,{domeMap:{value:null},before:{value:null},sunLow:u.sunLow,sun:u.sun})
  // Clouds are lit by the clear sky alone. Reading their own light back in
  // would leave the previous hour glowing after a jump in time.
  this.open=target(32,16,{wrapS:T.RepeatWrapping})
  this.gatherOpen=new Pass(skyLookup+`
  varying vec2 uv0;
  uniform vec3 sunLow,sun;
  void main(){
   float el=(uv0.y-.5)*3.14159265,az=(uv0.x-.5)*6.2831853;
   vec3 n=vec3(sin(az)*cos(el),sin(el),-cos(az)*cos(el));
   vec3 t=normalize(abs(n.y)<.9?cross(n,vec3(0.,1.,0.)):cross(n,vec3(1.,0.,0.))),b=cross(n,t),sum=vec3(0.);
   vec3 earth=(clearSky(vec3(0.,1.,0.),sun)*3.4+sunLow*max(0.,sun.y)*.5)*vec3(.05,.055,.04)*.31831;
   for(int i=0;i<128;i++){
    float u=(float(i)+.5)/128.,a=2.3999632*float(i),r=sqrt(u);
    vec3 d=t*r*cos(a)+b*r*sin(a)+n*sqrt(1.-u);
    sum+=d.y>0.?min(clearSky(d,sun),vec3(40.)):earth;
   }
   gl_FragColor=vec4(sum/128.*3.14159265,1.);
  }`,{skyLUT:u.skyLUT,sunLow:u.sunLow,sun:u.sun})
  shared.irrMap.value=this.open.texture
  u.openMap=shared.irrMap
  // Sunlight that reaches the ground between the clouds.
  this.cookie=target(128,128)
  u.cookie={value:this.cookie.texture}
  this.shade=new Pass(physics+skyLookup+volume+`
  varying vec2 uv0;
  void main(){
   vec3 p=vec3(uv0.x-.5,0.,uv0.y-.5)*14000.;
   float s=max(sun.y,.02),a=shell(0.,s,BASE),b=min(shell(0.,s,BASE+THICK),a+15000.);
   vec3 d=normalize(vec3(sun.x,s,sun.z));
   float sum=0.,dt=(b-a)/24.;
   for(int i=0;i<24;i++){
    float t=a+dt*(float(i)+.5);
    sum+=density(p+d*t,altitude(0.,s,t),false)*dt;
   }
   gl_FragColor=vec4(vec3(.05+.95*exp(-sum*.42)),1.);
  }`,shared)
  this.view={eye:{value:new T.Vector3()},toWorld:{value:new T.Matrix4()},lens:{value:new T.Vector4()},frame:{value:0},steps:{value:44}}
  this.march=new Pass(physics+skyLookup+volume+`
  varying vec2 uv0;
  uniform vec3 eye;uniform mat4 toWorld;uniform vec4 lens;uniform float frame;uniform int steps;
  void main(){
   vec3 d=normalize(mat3(toWorld)*vec3((uv0*2.-1.+lens.zw)*lens.xy,-1.));
   float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
   j=fract(j+frame*.61803399);
   gl_FragColor=min(clouds(eye,d,steps,j),vec4(600.,600.,600.,1.));
  }`,{...shared,...this.view})
  this.resolve=new Pass(`
  varying vec2 uv0;
  uniform sampler2D now,old;
  uniform vec3 eye;uniform mat4 toWorld,before;uniform vec4 lens;uniform float keep,settle;uniform vec2 texel;
  void main(){
   vec4 c=texture2D(now,uv0),m=vec4(0.),v=vec4(0.);
   for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){
    vec4 s=texture2D(now,uv0+vec2(x,y)*texel);m+=s;v+=s*s;
   }
   m/=9.;v=sqrt(max(vec4(0.),v/9.-m*m));
   vec3 d=normalize(mat3(toWorld)*vec3((uv0*2.-1.)*lens.xy,-1.));
   vec4 q=before*vec4(eye+d*min(60000.,${BASE+350}./max(.02,d.y)),1.);
   vec2 uv=q.xy/q.w*.5+.5;
   float k=keep;
   if(q.w<=0.||uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.)k=0.;
   vec4 h=texture2D(old,uv);
   if(settle<.5)h=clamp(h,m-v*1.6,m+v*1.6);
   gl_FragColor=mix(settle>.5?c:mix(c,m,.35),h,k);
  }`,{now:{value:null},old:{value:null},eye:this.view.eye,toWorld:this.view.toWorld,before:{value:new T.Matrix4()},lens:this.view.lens,keep:{value:0},settle:{value:0},texel:{value:new T.Vector2()}})
  this.now=target(1,1)
  this.history=[target(1,1),target(1,1)]
  u.cloudMap={value:null}
  this.count=0
  this.matrix=new T.Matrix4()
 }
 paint(strips,total=64){
  const {u,domes}=this
  for(let k=0;k<strips;k++){
   const next=domes[1],w=next.width/total
   next.scissorTest=true
   next.scissor.set(this.strip*w,0,w,next.height)
   next.texture.generateMipmaps=this.strip===total-1
   this.dome.render(this.r,next)
   if(++this.strip===total){
    this.strip=0
    domes.reverse()
    u.domeMap.value=domes[0].texture
    this.light()
   }
  }
 }
 light(){
  this.gather.uniforms.domeMap.value=this.domes[0].texture
  this.gather.uniforms.before.value=this.irr[0].texture
  this.gather.render(this.r,this.irr[1])
  this.irr.reverse()
  this.u.irrMap.value=this.irr[0].texture
 }
 update(camera,time,wind,quality,changed,settle){
  const {u,r}=this
  const w=time*(5+17*wind)
  u.drift.value.set(w*.93+9100,w*.36+2300,time*1.4,0)
  if(changed||!this.ready)this.gatherOpen.render(r,this.open)
  if(!this.ready){
   for(let i=0;i<2;i++){this.strip=0;this.paint(16,16)}
   this.shade.render(r,this.cookie)
   this.ready=true
  }else if(settle&&changed){
   for(let i=0;i<2;i++){this.strip=0;this.paint(16,16)}
   this.shade.render(r,this.cookie)
  }else{
   this.paint(changed?6:1)
   if(changed||this.count%12===0)this.shade.render(r,this.cookie)
  }
  const size=r.getDrawingBufferSize(new T.Vector2()),part=[.36,.5,.6][quality]
  const W=Math.max(2,Math.round(size.x*part)),H=Math.max(2,Math.round(size.y*part))
  const fresh=settle||this.now.width!==W||this.now.height!==H
  this.now.setSize(W,H)
  for(const t of this.history)t.setSize(W,H)
  const e=camera.projectionMatrix.elements
  this.view.eye.value.copy(camera.position)
  this.view.toWorld.value.copy(camera.matrixWorld)
  this.view.steps.value=[30,44,64][quality]
  const q=this.resolve.uniforms
  q.texel.value.set(1/W,1/H)
  const passes=fresh?16:1
  for(let i=0;i<passes;i++){
   this.count++
   this.view.frame.value=this.count
   const a=(this.count*.7548777)%1-.5,b=(this.count*.5698403)%1-.5
   this.view.lens.value.set(1/e[0],1/e[5],2*a/W,2*b/H)
   this.march.render(r,this.now)
   q.now.value=this.now.texture;q.old.value=this.history[0].texture
   q.before.value.copy(fresh&&i===0?this.matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse):this.matrix)
   q.keep.value=fresh?i/(i+1):.9
   q.settle.value=fresh?1:0
   this.resolve.render(r,this.history[1])
   this.history.reverse()
   this.matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
  }
  u.cloudMap.value=this.history[0].texture
 }
}
export {volume}
