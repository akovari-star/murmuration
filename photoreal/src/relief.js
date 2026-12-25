import * as T from '../../vendor/three.module.min.js'
import {Pass,target} from './atmosphere.js'

// The sun sets along one bearing, so a single number per point settles its
// shadow at every hour: the slope of the skyline in that direction.
export function relief(renderer,u,terrain,trees,farms){
 const camera=new T.OrthographicCamera(-1,1,1,-1,0,1)
 const near=2400,far=9200
 const options={type:T.HalfFloatType,format:T.RGBAFormat}
 const ground=target(2048,2048,options),wide=target(1024,1024,options),crowns=target(2048,2048,options)
 const vs=`uniform float extent;varying float y;void main(){y=position.y;gl_Position=vec4(position.xz/extent*2.,0.,1.);gl_Position.y*=1.;}`
 const fs=`varying float y;void main(){gl_FragColor=vec4(y);}`
 const flat=extent=>new T.ShaderMaterial({uniforms:{extent:{value:extent}},vertexShader:vs,fragmentShader:fs,side:T.DoubleSide,
  depthTest:false,depthWrite:false,blending:T.CustomBlending,blendEquation:T.MaxEquation,blendSrc:T.OneFactor,blendDst:T.OneFactor,transparent:true})
 const draw=(list,rt,extent,keep)=>{
  const scene=new T.Scene(),material=flat(extent)
  for(const g of list){const m=new T.Mesh(g,material);m.frustumCulled=false;scene.add(m)}
  render(scene,rt,keep)
  material.dispose()
 }
 const color=new T.Color(),alpha=renderer.getClearAlpha();renderer.getClearColor(color)
 const render=(scene,rt,keep)=>{
  renderer.setRenderTarget(rt)
  if(!keep){renderer.setClearColor(0,0);renderer.clear()}
  const auto=renderer.autoClear;renderer.autoClear=false
  renderer.render(scene,camera)
  renderer.autoClear=auto
 }
 draw(terrain,ground,near)
 draw(terrain,wide,far)
 draw([...terrain,...farms],crowns,near)
 const g=new T.InstancedBufferGeometry(),plane=new T.PlaneGeometry(2,2)
 g.index=plane.index;g.attributes={...plane.attributes}
 g.setAttribute('origin',new T.InstancedBufferAttribute(new Float32Array(trees.origin),4))
 g.setAttribute('kind',new T.InstancedBufferAttribute(new Float32Array(trees.kind),3))
 g.instanceCount=trees.origin.length/4
 const blobs=new T.Mesh(g,new T.ShaderMaterial({depthTest:false,depthWrite:false,transparent:true,
  blending:T.CustomBlending,blendEquation:T.MaxEquation,blendSrc:T.OneFactor,blendDst:T.OneFactor,side:T.DoubleSide,
  vertexShader:`attribute vec4 origin;attribute vec3 kind;varying vec2 q;varying float base,tall;
  void main(){q=position.xy;base=origin.y;tall=origin.w;gl_Position=vec4((origin.xz+position.xy*origin.w*abs(kind.y)*.4)/1200.,0.,1.);}`,
  fragmentShader:`varying vec2 q;varying float base,tall;
  void main(){float r=dot(q,q);if(r>1.)discard;gl_FragColor=vec4(base+tall*(.42+.5*sqrt(1.-r)));}`}))
 blobs.frustumCulled=false
 const scene=new T.Scene();scene.add(blobs)
 render(scene,crowns,true)
 renderer.setClearColor(color,alpha)

 const trace=`
 varying vec2 uv0;
 uniform sampler2D ground,wide,crowns;
 uniform vec2 toward;
 uniform float extent;
 float height(vec2 p){
  float e=max(abs(p.x),abs(p.y));
  return e<1195.?texture2D(ground,p/2400.+.5).r:e<4590.?texture2D(wide,p/9200.+.5).r:0.;
 }
 float canopy(vec2 p){
  float e=max(abs(p.x),abs(p.y));
  return e<1195.?texture2D(crowns,p/2400.+.5).r:height(p);
 }
 void main(){
  vec2 p=(uv0-.5)*extent;
  float y=max(0.,height(p)),bare=0.,low=0.,high=0.,t=extent>5000.?14.:2.6;
  for(int i=0;i<190;i++){
   vec2 q=p+toward*t;
   float h=max(0.,height(q)),c=canopy(q);
   bare=max(bare,(h-y-.6)/t);
   low=max(low,(c-y-.5)/t);
   if(t>7.)high=max(high,(c-y-8.)/t);
   t+=max(extent>5000.?9.:1.15,t*.026);
   if(t>6500.)break;
  }
  // Share of the sky hidden by nearby crowns.
  float hidden=0.;
  for(int i=0;i<24;i++){
   float a=2.3999632*float(i),r=1.5+13.*sqrt((float(i)+.5)/24.);
   hidden+=clamp((canopy(p+r*vec2(cos(a),sin(a)))-y-.4)/(r*.9+2.),0.,1.)/24.;
  }
  gl_FragColor=vec4(bare,low,high,hidden);
 }`
 const bake=(size,extent)=>{
  const rt=target(size,size)
  const s=u.sun.value,l=Math.hypot(s.x,s.z)
  const pass=new Pass(trace,{ground:{value:ground.texture},wide:{value:wide.texture},crowns:{value:crowns.texture},
   toward:{value:new T.Vector2(s.x/l,s.z/l)},extent:{value:extent}})
  pass.render(renderer,rt)
  pass.material.dispose()
  return rt
 }
 u.horizonNear={value:bake(2048,near).texture}
 u.horizonFar={value:bake(1024,far).texture}
 ground.dispose();wide.dispose();crowns.dispose()
}
