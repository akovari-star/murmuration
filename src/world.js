import * as T from '../vendor/three.module.min.js'
import {landscape,height} from './land.js'
import { Lens } from './lens.js'
import panorama from '../assets/sky.jpg'

const varying = `
uniform float clockTime,day,wind;
uniform vec3 sun;
uniform sampler2D randomMap;
float ns(vec2 uv){return texture2D(randomMap,uv/256.).x;}
float grain(){return fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;}
float sat(float x){return clamp(x,0.,1.);}
float sq(float x){return x*x;}
vec3 mist(vec3 c,vec3 p){
 vec3 d=p-cameraPosition;
 float dist=length(d),mu=max(0.,dot(normalize(d),sun));
 float warm=pow(mu,5.);
 float alt=max(0.,p.y);
 // Extinction on slopes, then a shallow inversion layer with wisps of mist
 // rising off the lake. Wisps advect at a fraction of the cloud speed.
 vec2 q=p.xz*vec2(.008,.022)-vec2(.014,.003)*clockTime*(.4+wind);
 float banks=ns(q)*.65+ns(q*2.4+.12)*.35;
 float altitudeFalloff=exp(-alt*.0077);
 float depth=dist*(.00039+.000118*altitudeFalloff);
 float low=exp(-max(0.,alt-3.)*.085)*(.12+.88*smoothstep(.22,.91,banks));
 float val=low*min(.58,dist*.00117);
 float b=exp(-max(0.,alt-17.)*.015)*smoothstep(260.,1590.,dist);
 val+=b*(.19+.44*banks);
 float fog=1.-exp(-depth-val);
 vec3 haze=mix(vec3(.319,.392,.55),mix(vec3(.524,.617,.751),vec3(.947,.648,.49),warm*warm*.81),day);
 c=mix(c,haze,fog);
 float aureole=exp(-distance(normalize(d),sun)*6.2);
 c+=vec3(.54,.235,.073)*day*aureole*(1.-exp(-dist*.0025));
 return c+grain()*.007;
}
`
const vertex=varying.replace("gl_FragCoord.xy","vec2(0.)")
const skyFS=`
uniform sampler2D clouds;
varying vec3 ray;
vec2 skyUV(vec3 d){
 return vec2(atan(d.x,-d.z)*.15915494+.5,sqrt(max(0.,asin(clamp(d.y,0.,1.))*.63661977)));
}
void main(){
 vec3 d=normalize(ray);
 float drift=clockTime*(.0006+.0024*wind);
 // Move the weather laterally while keeping the zenith stable on long runs.
 vec3 dir=normalize(d+vec3(-1.,0.,.26)*d.y*1.35*sin(.75*drift));
 vec2 uv=skyUV(dir);
 uv.x-=drift*.019;
 vec2 high=dir.xz/max(.055,dir.y)*vec2(16.,32.);
 float tendril=ns(high*.73)+.5*ns(high*1.63)+.25*ns(high*3.23)-.875;
 uv+=vec2(.00068,.00231)*tendril;
 vec3 field=texture2D(clouds,uv).rgb;
 float h=max(0.,d.y);
 float r=distance(d,sun);
 float halo=exp(-r*3.1);
 float warm=pow(max(0.,dot(d,sun)),3.);
 float air=exp(-h*4.8);
 float sunset=1.-smoothstep(.085,.344,h);
 // A cool zenith, peach belt and forward-scattered amber near the disk.
 vec3 sky=mix(vec3(.047,.154,.288),vec3(.817,.738,.719),exp(-h*2.81));
 sky=mix(sky,mix(vec3(.977,.606,.449),vec3(1.18,.647,.32),warm),sunset*.92);
 sky+=vec3(.42,.227,.072)*halo;
 vec3 twilight=mix(vec3(.045,.103,.238),vec3(.42,.475,.657),exp(-h*2.9));
 twilight=mix(twilight,vec3(1.14,.531,.365),warm*exp(-h*7.));
 sky=mix(twilight,sky,day);
 vec2 highUV=skyUV(d)+vec2(-.031*drift,.008*sin(drift));
 float wisps=texture2D(clouds,highUV).b;
 float w=smoothstep(.19,.89,wisps+.11*tendril);
 vec3 pink=mix(vec3(.56,.36,.484),vec3(.968,.687,.554),day);
 sky=mix(sky,pink,.62*w*smoothstep(.08,.38,h));
 float alpha=field.r*smoothstep(.019,.22,h)*(1.-.29*air);
 float scatter=sat((field.g+.001)/max(.03,field.r));
 vec3 shadow=mix(vec3(.105,.138,.26),mix(vec3(.131,.181,.261),vec3(.537,.275,.298),sat(air+.09*warm)),day);
 vec3 lit=mix(vec3(.5,.368,.528),mix(vec3(.938,.826,.809),vec3(1.32,.725,.432),warm),day);
 vec3 cloud=mix(shadow,lit,sat(scatter*1.16+.077*wisps+.094*tendril));
 cloud+=vec3(.52,.205,.048)*warm*day*pow(1.-field.r,2.);
 sky=mix(sky,cloud,alpha);
 sky+=vec3(.68,.337,.108)*exp(-r*6.8)*day;
 // Hold the amber glow below paper white while the centre of the disk
 // still reads as a much brighter light source.
 sky=min(sky,vec3(.76))+.24*(1.-exp(-max(vec3(0.),sky-.76)*4.17));
 sky+=vec3(.42,.124,.224)*exp(-r*19.)*day;
 float disk=1.-smoothstep(.0165,.0187,r);
 sky=mix(sky,vec3(1.2,1.09,.921),disk*smoothstep(.32,.59,day));
 gl_FragColor=vec4(sky+.007*grain(),1.);
}`
const lakeFS=`
varying vec3 p;
varying vec4 proj;
uniform sampler2D mirror,waveMap,depthField;
vec2 ripples(vec2 uv){return texture2D(waveMap,uv).rg-.5;}
void main(){
 vec3 eye=normalize(cameraPosition-p);
 float dist=distance(cameraPosition,p);
 vec2 uv=proj.xy/proj.w*.5+.5;
 float t=clockTime*(.35+.95*wind);
 vec2 s=p.xz;
 float bed=texture2D(depthField,s/768.+.5).r;
 float openWater=smoothstep(.017,.39,bed);
 float gust=ns(s*.043+vec2(-.094*t,0.))*.61+ns(s*.134+.023*t)*.39;
 float exposure=(.48+wind)*(.37+1.48*gust);
 // Superpose three nonparallel wave trains. Small capillaries run ahead
 // of the longer swells. Filter the distant, subpixel slopes into roughness.
 mat2 rot=mat2(.859,.512,-.512,.859);
 vec2 n0=ripples(s*.054+vec2(-.038,.017)*t);
 vec2 n1=ripples(rot*s*.128+vec2(-.041,-.067)*t);
 vec2 n2=ripples(s*.37+vec2(.14,-.132)*t);
 vec2 slope=(n0*.089+n1*.061+n2*.044)*exposure;
 vec2 fetch=vec2(dot(s,vec2(.951,.304)),dist);
 vec2 chop=vec2(ns(fetch*vec2(.42,.087)+t*.16),ns(fetch*vec2(.31,.22)-t*.14))-.5;
 float edge=smoothstep(.002,.026,eye.y);
 slope+=chop*.033*exposure;
 vec3 norm=normalize(vec3(slope.x,1.,slope.y));
 vec3 wr=reflect(-eye,norm),planeRay=vec3(-eye.x,eye.y,-eye.z);
 vec3 shift=mat3(viewMatrix)*(wr-planeRay);
 float grazing=smoothstep(.0,.06,eye.y);
 vec2 displacement=vec2(shift.x,-shift.y)*vec2(.59,.43)*grazing*openWater;
 vec2 st=clamp(uv+displacement,.002,.998);
 vec3 ref=texture2D(mirror,st).rgb;
 vec2 blur=vec2(.0007,.00135)*(.44+exposure);
 ref=ref*.62+(texture2D(mirror,st+blur).rgb+texture2D(mirror,st-blur).rgb)*.19;
 float fresnel=.22+.76*pow(1.-max(0.,dot(eye,norm)),2.9);
 vec3 body=mix(vec3(.044,.075,.132),vec3(.08,.175,.196),day);
 float skyLight=sq(max(0.,dot(planeRay,sun)));
 body+=vec3(.128,.093,.076)*day*skyLight;
 vec3 color=mix(body,ref*vec3(.978,.896,.88),fresnel);
 vec3 halfV=normalize(sun+eye);
 float m=sq(halfV.x-norm.x)+sq(halfV.z-norm.z);
 float crossSun=dot(planeRay.xz,normalize(vec2(-sun.z,sun.x)));
 float envelope=exp(-sq(crossSun)/.0019);
 float speckle=smoothstep(.08,.45,abs(n0.y+.8*n1.x+chop.y*.39)*exposure);
 float streak=envelope*exp(-19.*abs(eye.y-sun.y));
 float rough=.00018+.00021*wind+.00084*smoothstep(42.,231.,dist);
 float glitter=(exp(-m/rough)*(.48+gust)+.22*exp(-m/.008))*edge;
 glitter+=streak*(.047+speckle*1.12);
 float glow=exp(-7.7*length(planeRay-sun))*.214;
 color+=vec3(1.,.573,.196)*smoothstep(.28,.71,day)*(glitter+glow);
 color+=vec3(.088,.169,.193)*(.65+.35*day)*(.35+.56*gust+.84*n0.y)*eye.y;
 vec3 shallows=mix(vec3(.064,.103,.155),vec3(.132,.156,.124),day)+day*skyLight*vec3(.16,.095,.019);
 color=mix(shallows,color,.42+.58*openWater);
 gl_FragColor=vec4(color+grain()*.008,1.);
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
 tex.anisotropy=4;tex.needsUpdate=true
 return tex
}

export function makeWorld(scene){
 const data=new Uint8Array(256*256)
 let seed=7
 for(let i=0;i<data.length;i++) data[i]=(seed=(1664525*seed+1013904223)>>>0)>>>24
 const noise=new T.DataTexture(data,256,256,T.RedFormat)
 noise.magFilter=T.LinearFilter; noise.minFilter=T.LinearMipmapLinearFilter; noise.generateMipmaps=true
 noise.wrapS=noise.wrapT=T.RepeatWrapping; noise.needsUpdate=true
 const clouds=new T.TextureLoader().load(panorama)
 clouds.wrapS=T.RepeatWrapping;clouds.anisotropy=4
 const mirror=new T.WebGLRenderTarget(960,540)
 const virtual=new T.PerspectiveCamera()
 const u={waveMap:{value:waveMap()},clockTime:{value:0},wind:{value:.3},sun:{value:new T.Vector3()},day:{value:1},randomMap:{value:noise},
  clouds:{value:clouds},mirror:{value:mirror.texture},reflection:{value:new T.Matrix4()},blastAge:{value:999}}
 function mesh(geo,vs,fs,opt={}){
  const obj=new T.Mesh(geo,new T.ShaderMaterial({vertexShader:vertex+vs,fragmentShader:varying+fs,uniforms:u,side:T.DoubleSide,...opt}))
  scene.add(obj)
  return obj
 }
 const sky=mesh(new T.PlaneGeometry(2,2),`
 varying vec3 ray;
 void main(){
  vec3 v=vec3((position.xy+projectionMatrix[2].xy)/vec2(projectionMatrix[0].x,projectionMatrix[1].y),-1.);
  ray=v*mat3(viewMatrix);
  gl_Position=vec4(position.xy,1.,1.);
 }`,skyFS,{depthWrite:false})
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
 const land=landscape(mesh,u)
 const look=new T.Vector3()
 const lens=new Lens()
 const smoke=new T.BufferGeometry(), pts=[]
 for(let i=0;i<60;i++)pts.push(Math.sin(i*37),Math.cos(i*8),Math.sin(i*19))
 smoke.setAttribute('position',new T.Float32BufferAttribute(pts,3))
 const puff=new T.Points(smoke,new T.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,
  vertexShader:vertex+`uniform float blastAge;
  void main(){
   vec3 w=vec3(-75.,2.,130.)+position*(.3+blastAge*.67)+vec3(blastAge*wind*4.,blastAge*1.45,0.);
   vec4 v=viewMatrix*vec4(w,1.); gl_Position=projectionMatrix*v;
   gl_PointSize=clamp(2000.*(.47+blastAge*.48)/-v.z,1.,190.);
  }`,fragmentShader:`uniform float blastAge;
  void main(){gl_FragColor=vec4(.8,.765,.69,.14*(1.-smoothstep(.05,.5,length(gl_PointCoord-.5)))*exp(-blastAge*.56));}`}))
 puff.frustumCulled=false
 scene.add(puff)
 return {height,render(renderer,camera,time,day,wind,age,quality,focus){
  u.clockTime.value=time;u.day.value=day;u.wind.value=wind;u.blastAge.value=age
  u.sun.value.set(.32,.18*day-.073,-1).normalize()
  puff.visible=age>=0&&age<9
  camera.updateMatrixWorld()
  land(camera,quality)
  if(camera.getWorldDirection(look).y<Math.sin(camera.fov*.0095)+.07){
   virtual.copy(camera)
   virtual.position.y*=-1
   virtual.quaternion.x*=-1; virtual.quaternion.z*=-1
   virtual.updateMatrixWorld()
   u.reflection.value.multiplyMatrices(virtual.projectionMatrix,virtual.matrixWorldInverse)
   const w=Math.min([480,880,1400][quality],renderer.domElement.width)
   mirror.setSize(w,Math.max(1,Math.floor(w/camera.aspect)))
   lake.visible=false
   renderer.setRenderTarget(mirror);renderer.render(scene,virtual);renderer.setRenderTarget(null)
   lake.visible=true
  }
  if(quality>0&&(focus||camera.position.y<5.6))lens.draw(renderer,scene,camera,focus||-1)
  else renderer.render(scene,camera)
 }}
}
