import * as T from '../../vendor/three.module.min.js'

// Fullscreen triangle shared by every offscreen pass.
const triangle=new T.BufferGeometry()
triangle.setAttribute('position',new T.BufferAttribute(new Float32Array([-1,-1,0,3,-1,0,-1,3,0]),3))
const flat=new T.OrthographicCamera(-1,1,1,-1,0,1)
export class Pass {
 constructor(fragmentShader,uniforms={},options={}){
  this.material=new T.ShaderMaterial({uniforms,fragmentShader,depthTest:false,depthWrite:false,...options,
   vertexShader:'varying vec2 uv0;void main(){uv0=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}'})
  this.uniforms=uniforms
  this.scene=new T.Scene()
  const mesh=new T.Mesh(triangle,this.material)
  mesh.frustumCulled=false
  this.scene.add(mesh)
 }
 render(renderer,target=null,layer=0){
  renderer.setRenderTarget(target,layer)
  renderer.render(this.scene,flat)
 }
}
export const target=(w,h,options={})=>new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,format:T.RGBAFormat,
 minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:false,generateMipmaps:false,...options})

// Earth's atmosphere in kilometres. Rayleigh and Mie scattering with an
// ozone layer, after Bruneton (2017) and Hillaire (2020).
const HAZE=1.9
const SUN=[14.74,18.5,19.12]
const physics=/* glsl */`
#define PI 3.14159265
const float RG=6360.,RT=6460.;
const vec3 BR=vec3(5.802,13.558,33.1)*1e-3;
const float BM=${(3.996e-3*HAZE).toExponential(5)},BA=${(.444e-3*HAZE).toExponential(5)};
const vec3 BO=vec3(.65,1.881,.085)*1e-3;
const vec3 SUN=vec3(${SUN});
vec3 medium(float h,out vec3 ray,out float mie){
 ray=BR*exp(-h/8.);
 float m=exp(-h/1.2);
 mie=BM*m;
 return ray+(BM+BA)*m+BO*max(0.,1.-abs(h-25.)/15.);
}
float toTop(float r,float mu){return -r*mu+sqrt(max(0.,r*r*(mu*mu-1.)+RT*RT));}
bool grounded(float r,float mu){return mu<0.&&r*r*(mu*mu-1.)+RG*RG>=0.;}
float toGround(float r,float mu){return -r*mu-sqrt(max(0.,r*r*(mu*mu-1.)+RG*RG));}
const float SPAN=1132.2544;
vec2 transUV(float r,float mu){
 float rho=sqrt(max(0.,r*r-RG*RG)),near=RT-r;
 return vec2((toTop(r,mu)-near)/(rho+SPAN-near),rho/SPAN);
}
float phaseR(float c){return .0596831*(1.+c*c);}
float hg(float c,float g){float k=1.+g*g-2.*g*c;return .0795775*(1.-g*g)/(k*sqrt(k));}
float phaseM(float c){return mix(hg(c,.79),hg(c,.93),.12);}
`
const lookup=/* glsl */`
uniform sampler2D transLUT;
vec3 sunThrough(float r,float mu){
 float limb=-sqrt(max(0.,1.-(RG/r)*(RG/r)));
 return texture2D(transLUT,transUV(r,max(mu,limb+.0005))).rgb*smoothstep(limb-.0047,limb+.0047,mu);
}`

// Colour of the clear sky in any direction, stored around the sun's azimuth
// with most of the texels spent beside the sun and along the horizon.
export const skyLookup=/* glsl */`
uniform sampler2D skyLUT;
vec3 clearSky(vec3 d,vec3 sun){
 float el=asin(clamp(d.y,-1.,1.));
 float v=.5+.5*sign(el)*sqrt(abs(el)*.63661977);
 float c=dot(d.xz,sun.xz)/max(1e-5,length(d.xz)*length(sun.xz));
 return texture2D(skyLUT,vec2(sqrt(acos(clamp(c,-1.,1.))*.31830989),clamp(v,.004,.996))).rgb;
}`

export class Atmosphere {
 constructor(renderer,u){
  this.r=renderer;this.u=u
  this.trans=target(256,64)
  this.multi=target(32,32)
  this.sky=target(256,256)
  u.transLUT={value:this.trans.texture}
  u.multiLUT={value:this.multi.texture}
  u.skyLUT={value:this.sky.texture}
  u.sunLow={value:new T.Vector3()};u.sunCloud={value:new T.Vector3()};u.sunHigh={value:new T.Vector3()}
  new Pass(physics+`
  varying vec2 uv0;
  void main(){
   float rho=SPAN*uv0.y,r=sqrt(rho*rho+RG*RG),near=RT-r;
   float d=near+uv0.x*(rho+SPAN-near);
   float mu=d<.001?1.:clamp((SPAN*SPAN-rho*rho-d*d)/(2.*r*d),-1.,1.);
   vec3 depth=vec3(0.),a;float b;
   float len=toTop(r,mu),dt=len/64.;
   for(int i=0;i<64;i++){
    float t=(float(i)+.5)*dt;
    depth+=medium(max(0.,sqrt(r*r+t*t+2.*r*mu*t)-RG),a,b)*dt;
   }
   gl_FragColor=vec4(exp(-depth),1.);
  }`).render(renderer,this.trans)
  new Pass(physics+lookup+`
  varying vec2 uv0;
  void main(){
   float mus=uv0.x*2.-1.,r=RG+.01+uv0.y*uv0.y*(RT-RG-.02);
   vec3 light=vec3(0.),again=vec3(0.);
   for(int i=0;i<64;i++){
    float y=1.-(float(i)+.5)/32.,a=2.3999632*float(i),q=sqrt(1.-y*y);
    vec3 d=vec3(q*cos(a),y,q*sin(a));
    bool ground=grounded(r,y);
    float len=ground?toGround(r,y):toTop(r,y),dt=len/20.;
    vec3 through=vec3(1.),l=vec3(0.),f=vec3(0.);
    for(int j=0;j<20;j++){
     float t=(float(j)+.3)*dt;
     float rr=sqrt(r*r+t*t+2.*r*y*t);
     float ms=(r*mus+t*(d.x*sqrt(1.-mus*mus)+y*mus))/rr;
     vec3 ray;float mie;
     vec3 ext=medium(max(0.,rr-RG),ray,mie),s=ray+mie;
     vec3 step=exp(-ext*dt),area=(1.-step)/ext;
     l+=through*area*s*sunThrough(rr,ms)*.0795775;
     f+=through*area*s;
     through*=step;
    }
    if(ground){
     float t=len,rr=RG;
     float ms=(r*mus+t*(d.x*sqrt(1.-mus*mus)+y*mus))/rr;
     l+=through*sunThrough(RG+.01,ms)*max(0.,ms)*.12*.31831;
    }
    light+=l/64.;again+=f/64.;
   }
   gl_FragColor=vec4(light/(1.-again),1.);
  }`,{transLUT:u.transLUT}).render(renderer,this.multi)
  this.pass=new Pass(physics+lookup+`
  varying vec2 uv0;
  uniform sampler2D multiLUT;
  uniform vec3 sun;
  void main(){
   float az=uv0.x*uv0.x*PI,v=uv0.y*2.-1.;
   float el=sign(v)*v*v*1.5707963;
   vec3 d=vec3(cos(el)*sin(az),sin(el),cos(el)*cos(az));
   vec3 s=vec3(0.,sun.y,sqrt(1.-sun.y*sun.y));
   float c=dot(d,s),r=RG+.12;
   bool ground=grounded(r,d.y);
   float len=ground?toGround(r,d.y):toTop(r,d.y);
   vec3 through=vec3(1.),l=vec3(0.);
   float pr=phaseR(c),pm=phaseM(c),last=0.;
   for(int i=0;i<56;i++){
    float f=(float(i)+1.)/56.,next=len*f*f,dt=next-last,t=last+dt*.4;
    last=next;
    float rr=sqrt(r*r+t*t+2.*r*d.y*t),ms=(r*s.y+t*c)/rr,h=max(0.,rr-RG);
    vec3 ray;float mie;
    vec3 ext=medium(h,ray,mie),step=exp(-ext*dt),area=through*(1.-step)/ext;
    vec3 many=texture2D(multiLUT,vec2(ms*.5+.5,sqrt(h/(RT-RG)))).rgb;
    l+=area*(sunThrough(rr,ms)*(ray*pr+mie*pm)+many*(ray+mie));
    through*=step;
   }
   gl_FragColor=vec4(l*SUN,1.);
  }`,{transLUT:u.transLUT,multiLUT:u.multiLUT,sun:u.sun})
 }
 // The same optical depth on the CPU gives the sun's colour at three heights.
 sunAt(h,mu){
  const r0=6360+h,limb=-Math.sqrt(1-(6360/r0)**2)
  const m=Math.max(mu,limb+.0005),len=-r0*m+Math.sqrt(r0*r0*(m*m-1)+6460**2)
  const depth=[0,0,0]
  for(let i=0;i<160;i++){
   const t=((i+.5)/160)**2*len,dt=2*((i+.5)/160)/160*len
   const y=Math.max(0,Math.sqrt(r0*r0+t*t+2*r0*m*t)-6360)
   const a=Math.exp(-y/8),b=Math.exp(-y/1.2)*4.44e-3*HAZE,o=Math.max(0,1-Math.abs(y-25)/15)
   for(let k=0;k<3;k++)depth[k]+=dt*(a*[5.802,13.558,33.1][k]*1e-3+b+o*[.65,1.881,.085][k]*1e-3)
  }
  const s=T.MathUtils.smoothstep(mu,limb-.0047,limb+.0047)
  return depth.map((d,k)=>SUN[k]*Math.exp(-d)*s)
 }
 update(){
  const y=this.u.sun.value.y
  if(y===this.last)return false
  this.last=y
  this.u.sunLow.value.fromArray(this.sunAt(.1,y))
  this.u.sunCloud.value.fromArray(this.sunAt(1.9,y))
  this.u.sunHigh.value.fromArray(this.sunAt(8.5,y))
  this.pass.render(this.r,this.sky)
  return true
 }
}
export {physics}
