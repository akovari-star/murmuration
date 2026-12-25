import * as T from '../../vendor/three.module.min.js'
import {landscape,height} from './land.js'
import {Atmosphere,target} from './atmosphere.js'
import {Clouds} from './clouds.js'
import {Post} from './post.js'
import {lighting} from './light.js'

const skyFS=lighting+`
uniform sampler2D cloudMap,domeMap,weather;
uniform vec3 sunHigh,sunCloud;
uniform vec4 drift;
uniform sampler2D openMap;
varying vec3 ray;
varying vec2 screen;
/* background */
void main(){
 vec3 d=normalize(ray);
 if(mirrorPass>.5){
  if(d.y<.007){gl_FragColor=vec4(irradiance(vec3(0.,1.,0.))*.008,1.);return;}
  vec2 uv=vec2(atan(d.x,-d.z)*.15915494+.5,sqrt(max(0.,asin(clamp(d.y,0.,1.))*.63661977)));
  gl_FragColor=vec4(textureGrad(domeMap,uv,dFdx(d.xz)*.2,dFdy(d.xz)*.2).rgb,1.);
  return;
 }
 vec4 c=texture2D(cloudMap,screen);
 vec3 sky=background(d);
 // The disk itself: half a degree wide, dimmer at the limb.
 float r=acos(clamp(dot(d,sun),-1.,1.))/.00505;
 float edge=fwidth(r)+.02;
 float disk=1.-smoothstep(1.-edge,1.+edge,r);
 sky+=min(sunLow*(.4+.6*sqrt(max(0.,1.-r*r)))/6.8e-5,vec3(24000.))*disk*smoothstep(-.012,.004,d.y);
 gl_FragColor=vec4(sky*c.a+c.rgb,1.);
}`
const lakeFS=lighting+`
varying vec3 p;
varying vec4 proj;
uniform sampler2D mirror,waveMap,depthField;
vec2 ripples(vec2 uv){return texture2D(waveMap,uv).rg-.502;}
void main(){
 vec3 eye=normalize(cameraPosition-p);
 float dist=distance(cameraPosition,p);
 vec2 uv=proj.xy/proj.w*.5+.5;
 float t=clockTime*(.35+.95*wind);
 vec2 s=p.xz;
 float bed=texture2D(depthField,s/768.+.5).r;
 float openWater=smoothstep(.017,.39,bed);
 // Cat's paws: patches where the breeze roughens an otherwise calm surface.
 float gust=ns(s*.043+vec2(-.094*t,0.))*.61+ns(s*.134+.023*t)*.39;
 float exposure=(.22+1.15*wind)*(.25+1.6*smoothstep(.25,.8,gust))*(.25+.75*openWater);
 mat2 rot=mat2(.859,.512,-.512,.859);
 vec2 n0=ripples(s*.054+vec2(-.038,.017)*t);
 vec2 n1=ripples(rot*s*.128+vec2(-.041,-.067)*t);
 vec2 n2=ripples(s*.37+vec2(.14,-.132)*t);
 vec2 n3=ripples(rot*s*1.13+vec2(.21,.17)*t);
 vec2 slope=(n0*.075+n1*.075+n2*.085+n3*.075)*exposure;
 vec3 norm=normalize(vec3(slope.x,1.,slope.y));
 float facing=max(.012,dot(eye,norm));
 float fresnel=.02+.98*pow(1.-facing,5.);
 vec3 wr=reflect(-eye,norm),plane=vec3(-eye.x,eye.y,-eye.z);
 vec3 shift=mat3(viewMatrix)*(wr-plane);
 // Steep waves tilt the reflection upwards, never below the far shore.
 vec2 move=vec2(shift.x,-abs(shift.y)*.6-shift.y*.4)*vec2(.62,.62)*smoothstep(.0,.05,eye.y);
 vec2 st=clamp(uv+move,.002,.998);
 vec2 blur=vec2(.0006,.0022)*(.3+exposure*1.3);
 vec3 ref=texture2D(mirror,st).rgb*.4+(texture2D(mirror,clamp(st+blur,.002,.998)).rgb+texture2D(mirror,clamp(st-blur,.002,.998)).rgb)*.3;
 // Peaty lake water: little light returns from below the surface.
 vec3 down=irradiance(vec3(0.,1.,0.));
 float lit=sunlight(p,.3);
 vec3 body=(down+sunLow*lit*max(0.,sun.y))/PI*mix(vec3(.036,.03,.018),vec3(.0022,.0052,.0056),openWater);
 vec3 color=mix(body,ref,fresnel);
 // Sun glitter from the distribution of slopes too small to draw (Cox-Munk).
 vec3 H=normalize(sun+eye);
 vec2 m=H.xz/max(.02,H.y)-slope*1.35;
 float rough=.00012+.0013*exposure*(.4+wind)+.0000032*dist;
 float D=exp(-dot(m,m)/(2.*rough))/(6.2832*rough);
 float glint=D/(4.*max(.03,eye.y)*pow(max(.02,H.y),4.));
 float F=.02+.98*pow(1.-max(0.,dot(eye,H)),5.);
 // Individual facets flash at about the size of a pixel, near and far.
 vec2 foot=max(fwidth(s),vec2(.004))*2.2,level=floor(log2(foot)),part=fract(log2(foot));
 vec2 cell=s/exp2(level);
 float a=ns(cell+floor(t*9.)*vec2(7.,3.)),b=ns(cell*.5+floor(t*9.+.5)*vec2(5.,11.));
 float flash=mix(a,b,.5*(part.x+part.y));
 flash=mix(.22,1.,smoothstep(.45,.95,flash)*3.2);
 color+=min(sunLow*lit*F*glint*max(0.,sun.y)*.4*flash,vec3(700.));
 gl_FragColor=vec4(mist(color,p),1.);
}`

// Periodic, signed slope atlas, summed from a spectrum of oblique wavelets.
function waveMap(){
 const side=256,bytes=new Uint8Array(side*side*4)
 const x=new Float32Array(side*side),y=new Float32Array(x.length)
 for(let i=1;i<=38;i++){
  const angle=i*2.39996,mag=5+i*1.15
  const dx=Math.round(Math.cos(angle)*mag*.65),dz=Math.round(Math.sin(angle)*mag)
  const scale=1/Math.pow(mag,1.29),sin=new Float32Array(side)
  for(let k=0;k<side;k++)sin[k]=Math.sin(k*2*Math.PI/side+17*i)*scale
  for(let j=0;j<side;j++)for(let k=0;k<side;k++){
   const h=sin[(j*dz+k*dx)&255],q=j*side+k
   x[q]+=dx*h;y[q]+=dz*h
  }
 }
 for(let i=0;i<x.length;i++){
  bytes[4*i]=Math.max(0,Math.min(255,128+37*x[i]))
  bytes[4*i+1]=Math.max(0,Math.min(255,128+37*y[i]))
  bytes[4*i+3]=255
 }
 const tex=new T.DataTexture(bytes,side,side)
 tex.wrapS=tex.wrapT=T.RepeatWrapping
 tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;tex.generateMipmaps=true
 tex.anisotropy=8;tex.needsUpdate=true
 return tex
}

import {volume} from './clouds.js'
import {physics} from './atmosphere.js'
const background=volume.slice(volume.indexOf('float shell('),volume.indexOf('float altitude('))+
 physics.match(/float hg\([^\n]+\n/)[0]+volume.slice(volume.indexOf('vec3 background(')).replace('irradiance(vec3(0.,1.,0.))','texture2D(openMap,vec2(.5,.98)).rgb')

export function makeWorld(scene,renderer){
 if(!renderer.extensions.has('EXT_color_buffer_float'))throw Error('This edition needs floating-point rendering.')
 renderer.extensions.has('EXT_float_blend')
 const data=new Uint8Array(256*256)
 let seed=7
 for(let i=0;i<data.length;i++) data[i]=(seed=(1664525*seed+1013904223)>>>0)>>>24
 const noise=new T.DataTexture(data,256,256,T.RedFormat)
 noise.magFilter=T.LinearFilter; noise.minFilter=T.LinearMipmapLinearFilter; noise.generateMipmaps=true
 noise.wrapS=noise.wrapT=T.RepeatWrapping; noise.needsUpdate=true
 const mirror=target(960,540,{depthBuffer:true})
 const virtual=new T.PerspectiveCamera()
 const u={waveMap:{value:waveMap()},clockTime:{value:0},wind:{value:.3},sun:{value:new T.Vector3(.32,.077,-1).normalize()},day:{value:1},randomMap:{value:noise},
  mirror:{value:mirror.texture},reflection:{value:new T.Matrix4()},blastAge:{value:999},mirrorPass:{value:0}}
 const atmosphere=new Atmosphere(renderer,u)
 atmosphere.update()
 const clouds=new Clouds(renderer,u),post=new Post(renderer)
 function mesh(geo,vs,fs,opt={}){
  const obj=new T.Mesh(geo,new T.ShaderMaterial({vertexShader:'uniform float clockTime,day,wind;\n'+vs,
   fragmentShader:fs.startsWith(lighting)?fs:lighting+fs.replace(/uniform float (clockTime|day|wind);/g,''),uniforms:u,side:T.DoubleSide,...opt}))
  scene.add(obj)
  return obj
 }
 const sky=mesh(new T.PlaneGeometry(2,2),`
 varying vec3 ray;
 varying vec2 screen;
 void main(){
  vec3 v=vec3((position.xy+projectionMatrix[2].xy)/vec2(projectionMatrix[0].x,projectionMatrix[1].y),-1.);
  ray=v*mat3(viewMatrix);screen=position.xy*.5+.5;
  gl_Position=vec4(position.xy,1.,1.);
 }`,skyFS.replace('/* background */',()=>'const float EARTH=6.36e6;\n'+background),{depthWrite:false})
 sky.frustumCulled=false;sky.renderOrder=10
 const lake=mesh(new T.PlaneGeometry(1050,1050).rotateX(-Math.PI/2),`
 varying vec3 p;
 varying vec4 proj;
 uniform mat4 reflection;
 void main(){
  p=position;
  proj=reflection*vec4(position,1.);
  gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
 }`,lakeFS)
 lake.renderOrder=5
 const land=landscape(mesh,u,renderer)
 const look=new T.Vector3(),size=new T.Vector2()
 const smoke=new T.BufferGeometry(), pts=[]
 for(let i=0;i<60;i++)pts.push(Math.sin(i*37),Math.cos(i*8),Math.sin(i*19))
 smoke.setAttribute('position',new T.Float32BufferAttribute(pts,3))
 const puff=new T.Points(smoke,new T.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,
  vertexShader:`uniform float blastAge,wind;varying vec3 p;
  void main(){
   p=vec3(-75.,2.,130.)+position*(.3+blastAge*.67)+vec3(blastAge*wind*4.,blastAge*1.45,0.);
   vec4 v=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v;
   gl_PointSize=clamp(2000.*(.47+blastAge*.48)/-v.z,1.,190.);
  }`,fragmentShader:lighting+`uniform float blastAge;varying vec3 p;
  void main(){
   float c=dot(normalize(p-cameraPosition),sun);
   vec3 l=(irradiance(vec3(0.,1.,0.))*.5+sunLow*sunlight(p,4.)*(.16+.6*pow(max(0.,c),6.)))*.75/PI;
   gl_FragColor=vec4(l,.14*(1.-smoothstep(.05,.5,length(gl_PointCoord-.5)))*exp(-blastAge*.56));
  }`}))
 puff.frustumCulled=false
 puff.renderOrder=20
 scene.add(puff)
 return {height,uniforms:u,render(renderer,camera,time,day,wind,age,quality,focus,dt,settle){
  u.clockTime.value=time;u.day.value=day;u.wind.value=wind;u.blastAge.value=age
  u.sun.value.set(.32,.155*day-.078,-1).normalize()
  puff.visible=age>=0&&age<9
  camera.updateMatrixWorld()
  const changed=atmosphere.update()
  clouds.update(camera,time,wind,quality,changed,settle)
  land(camera,quality)
  if(camera.getWorldDirection(look).y<Math.sin(camera.fov*.0095)+.07){
   virtual.copy(camera)
   virtual.position.y*=-1
   virtual.quaternion.x*=-1; virtual.quaternion.z*=-1
   virtual.updateMatrixWorld()
   u.reflection.value.multiplyMatrices(virtual.projectionMatrix,virtual.matrixWorldInverse)
   const w=Math.min([480,880,1400][quality],renderer.domElement.width)
   mirror.setSize(w,Math.max(1,Math.floor(w/camera.aspect)))
   lake.visible=false;u.mirrorPass.value=1
   renderer.setRenderTarget(mirror);renderer.render(scene,virtual)
   lake.visible=true;u.mirrorPass.value=0
  }
  renderer.getDrawingBufferSize(size)
  post.resize(size.x,size.y)
  renderer.setRenderTarget(post.scene);renderer.render(scene,camera)
  this.triangles=renderer.info.render.triangles
  const lens=quality>0&&(focus||camera.position.y<5.6)?focus||-1:0
  post.finish(camera,lens,dt,1-T.MathUtils.smoothstep(day,.05,.5),settle)
 }}
}
