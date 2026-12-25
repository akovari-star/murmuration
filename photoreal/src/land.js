import * as T from '../../vendor/three.module.min.js'
import {farms} from './farms.js'
import {relief} from './relief.js'

let seed=172
const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
const {min,max,sin,cos,abs,exp,floor,hypot}=Math
const TAU=Math.PI*2
const n=new Float32Array(65536)
for(let i=0;i<n.length;i++)n[i]=rand()
const value=(x,y)=>n[(x&255)+((y&255)<<8)]
const smooth=t=>t*t*(3-2*t)
const sat=v=>min(1,max(0,v))
const step=(a,b,t)=>smooth(sat((t-a)/(b-a)))
const mix=(a,b,t)=>a+(b-a)*t
function noise(x,z){
 const i=floor(x),j=floor(z),a=smooth(x-i),b=smooth(z-j)
 return mix(mix(value(i,j),value(i+1,j),a),mix(value(i,j+1),value(i+1,j+1),a),b)
}
function shore(x,z){
 return hypot(x*1.14,z)-295+65*(noise(x*.012,z*.014)-.5)+15*(noise(x*.052,z*.052)-.5)+
 172*exp(-(((x+97)/62)**2+((z-151)/104)**2))
}
export function height(x,z){
 const d=shore(x,z),r=hypot(x,z)
 if(d<-20)return -3
 const meadow=noise(x*.004,z*.005)*.75+.25*noise(x*.014,z*.014)
 const micro=.54*(noise(.05*x,.05*z)-.5)+.19*noise(.17*x,.17*z)
 const edge=mix(d*(.084),(5+43*meadow*meadow)*step(0,200,d)+1.2,step(4,42,d))+micro
 if(r<480)return edge
 const h=noise(x*.0014,z*.0014)*.69+.22*noise(x*.004,z*.004)+.09*noise(x*.012,z*.012)
 const gap=step(.02,.53,abs((x+.32*z)/r))
 let y=edge+step(480,1040,r)*(1-step(1000,1480,r))*(32+119*h*h)*(.36+.66*gap)
 if(r>910){
  // Separate watersheds. Each projects a different eroded profile into the
  // sunset, with a low pass between two exposed ridgelines.
  const a=x/r,b=z/r
  const ridge=(d,w,offset,roughness)=>{
   let q=a*2.8+offset,s=b*2.8,v=0,t=.52
   const fall=abs(r-d+268*(noise(q*1.6,s*1.6)-.5))/w
   if(fall>=1.)return 0
   for(let k=0;k<8;k++){
    const c=noise(q+.83*fall,s+.42*fall)
    v+=t*(.82*c+.18*(1-abs(c*2-1)));t*=.553;q*=2.12;s*=2.12
   }
   return (1-smooth(fall))*(.51+gap*.64)*d*(.099+roughness*(v-.52))
  }
  const mass=ridge(1480,448,2,.085)+ridge(2280,598,13,.128)+ridge(3460,920,36,.156)
  y=mix(y,mass+24*h,step(910,1350,r))
 }
 return y

}
function grid(low=false){
 const pts=[],indices=[],M=low?288:720
 let r=0
 for(let j=0;j<=(low?158:330);j++){
  for(let i=0;i<M;i++){
   const a=TAU*i/M, x=r*sin(a), z=r*cos(a)
   pts.push(x,height(x,z),z)
   const k=j*M+i,l=j*M+(i+1)%M
   if(j)indices.push(k-M,k,l,l,l-M,k-M)
  }
  r+=(low?2.16:1)*(r<115?12:r<355?2:r<740?5:r<1240?11:38)
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pts,3))
 g.setIndex(indices);g.computeVertexNormals()
 // Tight bounds per angular wedge and depth band let both cameras reject
 // offscreen hills independently. All wedges share the same vertex buffer.
 const tiles=[],stride=M/12,groups=low?[0,52,94,123,158]:[0,112,203,266,330]
 const p=new T.Vector3(),box=new T.Box3()
 for(let band=0;band<groups.length-1;band++)for(let side=0;side<12;side++){
  const tile=new T.BufferGeometry(),ix=[]
  tile.attributes=g.attributes
  box.makeEmpty()
  for(let j=groups[band];j<groups[band+1];j++){
   const k=(j*M+side*stride)*6
   for(let q=k;q<k+stride*6;q++)ix.push(indices[q])
   for(let i=side*stride;i<=(side+1)*stride;i++){
    box.expandByPoint(p.fromArray(pts,3*(j*M+(i%M))))
    if(j===groups[band+1]-1)box.expandByPoint(p.fromArray(pts,3*((j+1)*M+(i%M))))
   }
  }
  tile.setIndex(ix)
  tile.boundingSphere=box.getBoundingSphere(new T.Sphere())
  tiles.push(tile)
 }
 return tiles
}
function canvas(w,h){
 const c=document.createElement('canvas')
 c.width=w;c.height=h
 const tex=new T.CanvasTexture(c)
 tex.anisotropy=4
 return [c.getContext('2d'),tex]
}
// Each atlas cell is a separately grown, lit crown. Red stores diffuse,
// green stores the warm, translucent leaf edges and blue the bark mask.
function treeAtlas(){
 const [g,map]=canvas(2048,2048)
 const brush=(x,y,u,v,r,t)=>{
  const a=Math.atan2(u-x,y-v),dx=cos(a),dy=sin(a)
  g.fillStyle='rgb(48,18,202)'
  g.beginPath();g.moveTo(x-r*dx,y-r*dy);g.lineTo(u-t*dx,v-t*dy)
  g.lineTo(u+t*dx,v+t*dy);g.lineTo(x+r*dx,y+r*dy);g.fill()
 }
 // Grow a spray on an ellipsoidal crown, then break its silhouette into
 // individual leaves. Clumps on the top and the sun-facing side catch light.
 function spray(x,y,r,light,pine){
  for(let j=0;j<20;j++){
   const a=rand()*TAU,d=Math.sqrt(rand()),dx=sin(a)*d,dy=cos(a)*d
   const xx=x+dx*r,yy=y+dy*r*(pine?.52:.83)
   const f=sat(.11+light*.61+.18*rand()-.25*dy+.125*dx)
   g.fillStyle='rgb('+floor(240*f)+','+floor(255*(f**2))+',0)'
   g.beginPath()
   g.ellipse(xx,yy,r*.215,r*.167,a,0,TAU)
   for(let m=0;m<10;m++){
    const q=rand()*TAU,rr=rand()*r*.49
    const px=xx+sin(q)*rr,py=yy+cos(q)*rr*.74
    g.moveTo(px,py)
    g.ellipse(px,py,1+rand()*1.9,1.8+rand()*3.5,pine?.48*sin(a):q,0,TAU)
   }
   g.fill()
  }
 }
 for(let i=0;i<16;i++){
  g.save();g.translate((i%4)*512,floor(i/4)*512)
  g.beginPath();g.rect(1,1,510,510);g.clip()
  const pine=i>=11,slim=i>=8&&!pine
  const bend=(rand()-.5)*(pine?13:56)
  const trunk=y=>256+bend*(1.-y/512)+sin(y*.036+i)*3
  for(let j=0;j<16;j++){
   const y=514-j*30
   brush(trunk(y),y,trunk(y-32),y-32,y*.021+1,y*.021)
  }
  const buds=[]
  if(pine){
   for(let j=0;j<108;j++){
    const h=(j+.5)/108,y=19+h*364
    const a=2.4*j,x=trunk(y),d=(.73+.26*rand())*h**.79*204+6
    const dy=(rand()-.18)*60+28*h
    brush(x,y,x+d*sin(a),y+dy,1.5+3*h,.8)
    for(let k=1;k<=5;k++){
     const t=k*.2
     buds.push([x+d*sin(a)*t,y+dy*t+14*sin(Math.PI*t)+rand()*13,9+(7+rand()*9)*h,.18+.38*t-.14*h+rand()*.21,cos(a)*t])
    }
   }
   buds.push([trunk(26),26,14,.91,.01])
  }else{
   const width=slim?.43:.77+.22*rand(),base=300+rand()*90
   for(let j=0;j<28;j++){
    const h=(j+rand())/28,a=2.4*j
    let x=trunk(base-h*211),y=base-h*211
    const spread=width*(slim?.94:Math.sqrt(1-(h-.24)**2))*(148+rand()*40)
    const tx=256+sin(a)*spread+bend*h,ty=base-62-233*h+rand()*31
    for(let k=1;k<=3;k++){
     const u=mix(x,tx,1/(4-k))+rand()*16-8,v=mix(y,ty,1/(4-k))+rand()*14-7
     brush(x,y,u,v,5-k,4-k)
     if(k>1)for(let l=0;l<4;l++){
      const X=max(48,min(463,u+(rand()-.5)*68*width))
      const Y=max(47+rand()*28,v-38*rand())
      brush(u,v,X,Y,1.5,.4)
      buds.push([X,Y,17+rand()*18,.01+.38*h+.16*(k-2)+.32*rand(),cos(a)*k+rand()])
     }
     x=u;y=v
    }
   }
  }
  buds.sort((a,b)=>a[4]-b[4])
  for(const [x,y,r,l] of buds)spray(x,y,r,l,pine)
  g.restore()
 }
 return map
}
// Partition by ground location. The same geometry can be visible in the
// viewfinder and outside the reflected camera, or vice versa.
function grove(mesh,base,records,vs,fs,size,margin){
 const boxes=new Map()
 for(let i=0;i<records.origin[1].length/4;i++){
  const [x,y,z]=records.origin[1].slice(i*4,i*4+3)
  const id=floor(x/size)*1000+floor(z/size)
  if(!boxes.has(id)){
   const items={}
   for(const name in records)items[name]=[records[name][0],[]]
   boxes.set(id,{box:new T.Box3(),items})
  }
  const {box,items}=boxes.get(id)
  box.expandByPoint(new T.Vector3(x,y,z))
  for(const name in records){
   const [k,attr]=records[name]
   for(let j=0;j<k;j++)items[name][1].push(attr[i*k+j])
  }
 }
 const list=[]
 for(const {box,items} of boxes.values()){
  const g=instances(base,items)
  g.boundingSphere=box.getBoundingSphere(new T.Sphere())
  g.boundingSphere.radius+=margin
  list.push(mesh(g,vs,fs))
 }
 return list
}
function instances(base,items){
 const g=new T.InstancedBufferGeometry()
 g.index=base.index
 g.attributes={...base.attributes}
 for(const [name,[k,data]] of Object.entries(items)){
  g.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(data),k))
  g.instanceCount=data.length/k
 }
 return g
}
const groundVS=`
 varying vec3 p,n;
 void main(){p=position;n=normal;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`
const groundFS=`
 varying vec3 p,n;
 void main(){
  if(p.y<0.) discard;
  float hill=length(p.xz),dist=distance(p,cameraPosition);
  vec2 s=p.xz;
  float meadow=(ns(s*.024)+.34*ns(s*.077)+.19*ns(s*.27))/1.53;
  float near=1.-smoothstep(60.,420.,dist);
  float blade=mix(.5,ns(s*2.7+clockTime*.032)*.7+.3*ns(s*15.),near);
  vec3 lush=vec3(.031,.056,.016),dry=vec3(.118,.101,.055),earth=vec3(.052,.039,.027);
  vec3 albedo=mix(lush,dry,smoothstep(.3,.86,meadow+.2*(ns(s*.6)-.5)));
  albedo=mix(earth*(.35+.65*smoothstep(0.,.5,p.y)),albedo,smoothstep(.04,1.6,p.y));
  // Parcels of mown hay among the woodland.
  vec2 field=mat2(.91,.42,-.42,.91)*s+22.*ns(.003*s);
  float rows=sin(field.x*1.86+sin(field.y*.07))*(1.-smoothstep(.3,1.6,fwidth(field.x*1.86)));
  float parcel=smoothstep(.28,.65,ns(floor(field/123.)*17.));
  float farm=smoothstep(220.,370.,hill)*(1.-smoothstep(680.,950.,hill));
  albedo=mix(albedo,mix(albedo*.8,vec3(.176,.14,.071),parcel),.55*farm)*(1.+.13*rows*farm);
  albedo*=.52+.62*blade+.34*ns(s*.6);
  // Continuous forest beyond the last individual tree.
  float woods=smoothstep(560.,1180.,hill);
  float crowns=ns(s*.115)*.6+ns(s*.31)*.4;
  albedo=mix(albedo,mix(vec3(.017,.023,.014),vec3(.034,.037,.021),ns(s*.021))*(.35+1.1*crowns),woods);
  vec2 e=vec2(.35,0.);
  float w=.115;
  vec3 bump=vec3(ns((s+vec2(3.,0.))*w)-ns((s-vec2(3.,0.))*w),0.,ns((s+vec2(0.,3.))*w)-ns((s-vec2(0.,3.))*w));
  vec3 N=normalize(normalize(n)-bump*mix(.16,1.15,woods));
  vec4 h=skyline(s);
  float shut=1.-.78*sat(h.a*1.5)*(1.-woods);
  // Grass stands upright, so grazing light catches it better than bare soil.
  float wrap=.2*(1.-woods),facing=max(0.,(dot(N,sun)+wrap)/(1.+wrap));
  vec3 view=normalize(p-cameraPosition);
  float through=pow(max(0.,dot(view,sun)),4.)*.26*(1.-woods);
  vec3 light=irradiance(N)*shut+sunLow*sunlight(p,.4)*(facing+through);
  gl_FragColor=vec4(mist(albedo*light/PI,p),1.);
 }`
const treeVS=`
 attribute vec4 origin;
 attribute vec3 kind;
 varying vec3 p,right,axis;
 varying vec2 coord,q;
 varying float shade,above;
 void main(){
  p=origin.xyz;
  vec3 look=normalize(cameraPosition-p);
  right=normalize(vec3(look.z,0.,-look.x));
  axis=normalize(mix(vec3(0.,1.,0.),cross(look,right),smoothstep(.58,1.,look.y)));
  p+=origin.w*(right*position.x*kind.y+axis*(position.y+.5));
  p.x+=sin(clockTime*1.62+origin.x*.27+origin.z)*wind*.2*uv.y;
  above=max(0.,p.y-origin.y);q=vec2(position.x*sign(kind.y),position.y)*2.;right*=sign(kind.y);
  coord=(vec2(uv.x,uv.y)+vec2(mod(kind.x,4.),3.-floor(kind.x*.25)))/4.;
  shade=kind.z;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
 }`
const treeFS=`
 uniform sampler2D atlas;
 varying vec2 coord,q;
 varying vec3 p,right,axis;
 varying float shade,above;
 void main(){
  vec4 a=texture2D(atlas,coord);
  if(a.a<.5||p.y<0.)discard;
  vec3 v=normalize(p-cameraPosition);
  // A rounded crown behind the flat card, roughened by its clumps of leaves.
  vec2 r=vec2(q.x*1.05,(q.y-.25)*1.05);
  vec3 n=normalize(right*r.x+axis*(r.y+.25)-v*sqrt(max(.06,1.-dot(r,r)))+(a.r-.45)*vec3(0.,1.1,0.));
  float fill=ns(p.xz*.06),open=.28+.95*a.r;
  vec3 leaf=mix(vec3(.026,.039,.014),vec3(.062,.061,.021),fill*.8)*(.5+.62*shade);
  leaf=mix(leaf,vec3(.05,.036,.026),a.b);
  float under=mix(.34,1.,smoothstep(0.,7.,above));
  float lit=sunlight(p,above,.15);
  float direct=max(0.,dot(n,sun)*.8+.2)*(.25+1.05*a.r);
  float glow=pow(max(0.,dot(v,sun)),5.)*(1.-a.b);
  vec3 c=leaf*(irradiance(n)*open*under+sunLow*lit*direct)/PI;
  c+=vec3(.105,.092,.014)*sunLow*lit*glow*(.12+a.g)*.34;
  gl_FragColor=vec4(mist(c,p),1.);
 }`
export function landscape(mesh,u,renderer){
 // Local water depth. One world metre per texel and bilinear filtering
 // allow the ripple slope and glints to fade at the water's edge.
 const bed=new Uint8Array(768*768)
 for(let z=0;z<768;z++)for(let x=0;x<768;x++){
  const d=shore(x-383.5,z-383.5)
  bed[x+768*z]=d<-24?255:d>8?0:255*sat(-height(x-383.5,z-383.5)*.81)
 }
 const bathymetry=new T.DataTexture(bed,768,768,T.RedFormat)
 bathymetry.magFilter=bathymetry.minFilter=T.LinearFilter
 bathymetry.needsUpdate=true
 u.depthField={value:bathymetry}
 const trees=[],kinds=[]
 for(let i=0;i<65000;i++){
  let a=rand()*TAU,r=193+rand()*985,x=sin(a)*r,z=cos(a)*r,y=height(x,z)
  if(y<.46||((x-225)**2+(z+285)**2<1900)||((x+120)**2+(z+385)**2<1500)||((x+309)**2+(z-127)**2<1950))continue
  if(z>175&&abs(x)<83)continue
  let cover=noise(x*.008,z*.008)*.66+.34*noise(z*.027,x*.027)
  if(cover<.493-r*.000125&&rand()>.025)continue
  let h=(6+rand()*11)*(.65+.67*cover),evergreen=rand()<.04+step(300,820,r)*.69
  trees.push(x,y-.55,z,h)
  kinds.push(evergreen?11+floor(rand()*5):floor(rand()*11),(rand()<.5?-1:1)*(evergreen?.45+.27*rand():.74+.49*rand()),.62+rand()*.69)
 }
 u.atlas={value:treeAtlas()}
 const full=grid(),lite=grid(true),terrain=full.map(geometry=>mesh(geometry,groundVS,groundFS))
 const wood=grove(mesh,new T.PlaneGeometry(1,1),{origin:[4,trees],kind:[3,kinds]},treeVS,treeFS,380,28)
 const built=farms(mesh,height)
 relief(renderer,u,lite,{origin:trees,kind:kinds},built)
 u.plumes={value:plumes()}
 const grass=meadows(mesh)
 wetlands(mesh,u)
 return (camera,quality)=>{
  for(let j=0;j<terrain.length;j++)terrain[j].geometry=quality===0?lite[j]:full[j]
  for(const g of wood)g.geometry.instanceCount=floor(g.geometry.attributes.origin.count*[.34,.83,1][quality])
  for(const [g,x,z] of grass){
   const d=(camera.position.x-x)**2+(camera.position.z-z)**2
   g.visible=d<[52,96,135][quality]**2
   if(g.visible)g.geometry.instanceCount=floor(g.geometry.attributes.origin.count*mix(1,.21,step(25,92,Math.sqrt(d))))
  }
 }
}

// Each reed head has a flexible rachis and many lateral panicles. A small
// atlas keeps the thin, backlit fibers visible during low tracking shots.
function plumes(){
 const [g,map]=canvas(1024,512)
 for(let i=0;i<8;i++){
  const ox=(i%4)*256,oy=floor(i/4)*256
  const side=(rand()-.5)*68
  const axis=h=>128+side*h*h
  function strand(x,y,u,v,s,w){
   g.beginPath();g.strokeStyle='rgb('+floor(s*255)+',126,77)'
   g.lineWidth=w
   g.moveTo(ox+x,oy+y);g.quadraticCurveTo(ox+(x+u)*.5,oy+(y+v)*.5-3,ox+u,oy+v);g.stroke()
  }
  for(let k=0;k<70;k++){
   const h=k/70,x=axis(h),y=256-h*236
   strand(x,y,axis(h+1/70),y-4,.21,4.4-3.9*h)
   const d=(1.-h)**.61
   const u=x+cos(2.4*k)*(16+58*rand())*d+side*.117,v=y-(8+rand()*74)*d
   strand(x,y,u,v,.38,1.3)
   for(let j=0;j<20;j++){
    const a=rand(),px=mix(x,u,a),py=mix(y,v,a)
    strand(px,py,px+(u-x)*.12+(rand()-.5)*25*d,py-4-rand()*19,.29+.39*rand()+a*.23,1.2+rand()*2.9)
   }
  }
 }
 return map
}

function meadows(mesh){
 // Wind-bent tapered ribbons. Each reed bed is a culling tile.
 const tiles=[]
 const base=new T.PlaneGeometry(1,1,1,6)
 for(let x=-324;x<=324;x+=36)for(let z=-360;z<=360;z+=36){
  if(abs(shore(x,z))>100)continue
  const plants=[],shape=[]
  const thick=z>225&&abs(x)<118
  for(let i=0;i<(thick?1920:286);i++){
   const X=x+rand()*36-18,Z=z+rand()*36-18,Y=height(X,Z)
   if(Y<-.74||Y>7)continue
   const reed=Y<.81, patch=noise(X*.14,Z*.14)
   if(patch<(reed?.17:.19))continue
   const h=(reed?1.63:.78)*(.44+patch*.72)*(.76+rand()*.43)
   for(let j=0;j<5;j++){
    const a=rand()*TAU
    plants.push(X+.12*sin(a),Y-.09,Z+.12*cos(a),h*(j===0?1+.36*rand():.34+.84*rand()))
    shape.push(a,rand(),j===0&&reed&&rand()>.46?1+floor(8*rand()):0)
   }
  }
  if(!shape.length)continue
  const g=mesh(instances(base,{origin:[4,plants],kind:[3,shape]}),`
  attribute vec4 origin;
  attribute vec3 kind;
  varying vec3 p;
  varying float t,lit,head,s;
  void main(){
   t=uv.y;s=uv.x*2.-1.;p=origin.xyz;
   vec2 dir=vec2(sin(kind.x),cos(kind.x));
   float gust=sin(clockTime*2.+p.z*.5+p.x*.72)+.5*sin(p.z*2.7+clockTime*3.);
   float tip=min(kind.z,1.);
   float h=t*(1.-(1.-tip)*(.071+.43*kind.y)*t*t);
   p.y+=h*origin.w*smoothstep(1.06,2.64,distance(cameraPosition.xz,p.xz));
   p.xz+=dir*t*t*origin.w*(.075+.37*kind.y)*(1.-tip*.78)+vec2(.15+.124*gust,.036*gust)*t*t*wind*origin.w;
   float width=mix((1.-t*.96)*.032,.014+smoothstep(.49,.661,t)*origin.w*.145,tip);
   p.xz+=normalize(vec2(viewMatrix[0].x,viewMatrix[2].x))*position.x*width;
   lit=kind.y;head=kind.z;
   gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }`,`
  varying vec3 p;
  uniform sampler2D plumes;
  varying float t,lit,head,s;
  void main(){
   if(p.y<0.)discard;
   float scatter=pow(max(0.,dot(normalize(p-cameraPosition),sun)),6.);
   vec3 c=mix(vec3(.026,.043,.016),vec3(.118,.104,.055),lit*lit*.83);
   float clear=1.;
   float cell=max(0.,floor(head+.5)-1.);
    vec2 a=vec2(mod(cell,4.),1.-floor(cell*.25));
    vec4 cotton=texture2D(plumes,(a+vec2(.5+.5*s,clamp((t-.725)*3.636,.0,.998)))/vec2(4.,2.));
    if(head>.5){
    if(t<.725){
     float f=clamp(6.*(t-.5),0.,1.);
     if(abs(s)>.0165/(.014+f*.279))discard;
     c=vec3(.095,.066,.032)*(.6+lit*.58);
    }else{
     if(cotton.a<.265&&!(t<.82&&abs(s)<.054))discard;
     float f=cotton.r+.61*(1.-cotton.a);
     c=vec3(.118,.097,.076)*(.2+f*f);clear=1.;
    }
   }else{
    c*=.81+.22*s+.14*(1.-abs(s));
   }
   vec3 sunny=sunLow*sunlight(p,t*1.5);
   c=c*(irradiance(vec3(0.,1.,0.))*(.16+.6*sqrt(t))+sunny*(.17*t+scatter*clear*.42*t*t))/PI;
   gl_FragColor=vec4(mist(c,p),1.);
  }`)
  g.geometry.boundingSphere=new T.Sphere(new T.Vector3(x,4,z),28)
  tiles.push([g,x,z])
 }
 return tiles
}

// A second layer of small reed clumps continues past the individual blades.
// Draw its alpha atlas once. Individual stems have different lengths and bends.
function wetlands(mesh,u){
 const [g,map]=canvas(512,256)
 for(let i=0;i<495;i++){
  const x=55+rand()*402,h=(58+rand()*184)*(.51+.49*sin(x/512*Math.PI)),d=rand()*97-42
  g.strokeStyle='rgb('+floor(122+rand()*130)+',155,96)'
  g.lineWidth=1.1+rand()*2.7
  g.beginPath();g.moveTo(x,256);g.quadraticCurveTo(x-d*.25,259-h*.56,x+d,256-h);g.stroke()
  if(i%5===0){g.lineWidth=4;g.beginPath();g.moveTo(x+d,256-h);g.lineTo(x+d*1.07,244-h);g.stroke()}
 }
 u.reeds={value:map}
 const clusters=[]
 for(let i=0;i<24000;i++){
  const a=rand()*TAU,d=230+rand()*92,x=d*sin(a)/1.14,z=d*cos(a)
  const y=height(x,z)
  if(y<-1||y>.88||noise(x*.067,z*.067)<.37)continue
  clusters.push(x,y-.31,z,(.83+rand()*1.37)*(.58+.83*noise(x*.11,z*.11)))
 }
 // Interleave shorter meadow tussocks and the submerged rushes so the
 // shore has a continuous cover of grass between individual stems.
 for(let i=0;i<55000;i++){
  const a=rand()*TAU,d=235+rand()*188,x=d*sin(a)/1.14,z=d*cos(a)
  const y=height(x,z)
  if(y<.15||y>11||noise(x*.068,z*.068)<.28)continue
  clusters.push(x,y-.24,z,.54+rand()*.78)
 }
 grove(mesh,new T.PlaneGeometry(1,1,1,2),{origin:[4,clusters]},`
  attribute vec4 origin;
  varying vec2 coord;
  varying vec3 p;
  void main(){
   p=origin.xyz;
   vec3 right=vec3(viewMatrix[0].x,0.,viewMatrix[2].x);
   p+=right*position.x*origin.w*2.17;
   p.y+=uv.y*origin.w*smoothstep(1.6,6.,distance(p.xz,cameraPosition.xz))*(1.-smoothstep(117.,300.,distance(p.xz,cameraPosition.xz)));
   p.x+=sin(clockTime*2.+origin.z*.5+origin.x*.72)*wind*.21*uv.y*uv.y;
   coord=uv;
   gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }`,`
  uniform sampler2D reeds;
  varying vec2 coord;
  varying vec3 p;
  void main(){
   vec4 a=texture2D(reeds,coord);
   if(a.a<.32||p.y<0.)discard;
   float shine=pow(max(0.,dot(normalize(p-cameraPosition),sun)),6.);
   vec3 c=mix(vec3(.022,.034,.012),vec3(.1,.085,.045),coord.y*a.r)*(.55+.8*ns(p.xz*.072));
   vec3 sunny=sunLow*sunlight(p,coord.y*1.6);
   c=c*(irradiance(vec3(0.,1.,0.))*(.2+.55*coord.y)+sunny*(.17+shine*.5*(.3+.8*ns(p.xz*.19)))*coord.y)/PI;
   gl_FragColor=vec4(mist(c,p),1.);
  }`,139,4)
}
