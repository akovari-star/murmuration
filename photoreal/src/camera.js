import * as T from '../../vendor/three.module.min.js'
import {height} from './land.js'

const V=T.Vector3
const {min,max,sin,cos,exp,atan2}=Math
const mix=(a,b,t)=>a+(b-a)*t
const clamp=(v,a=0,b=1)=>max(a,min(v,b))
function step(a,b,t){const x=clamp((t-a)/(b-a));return x*x*(3-2*x)}
function ease(a,b,t){const x=clamp((t-a)/(b-a));return x*x*x*(10+x*(6*x-15))}
const sunset=-Math.atan(.32)
const pad=(a,b)=>.5*(a+b+Math.sqrt((a-b)**2+25))

export class Director {
 constructor(camera,canvas){
  this.camera=camera
  this.mode='documentary'
  this.elapsed=0
  this.opening=false
  this.focus=0
  this.pos=new V()
  this.aim=new V()
  this.filters={}
  this.xs=new Float32Array(320)
  this.ys=new Float32Array(320)
  this.keys=new Set()
  this.speed=new V()
  this.free=new V()
  this.transition=0
  this.timer=0
  this.heading=null
  this.zoom=this.zoomTarget=1
  this.drag=null
  this.touchFly=false
  window.addEventListener('keydown',e=>this.keys.add(e.code))
  window.addEventListener('keyup',e=>this.keys.delete(e.code))
  window.addEventListener('blur',()=>this.keys.clear())
  canvas.addEventListener('pointerdown',e=>{
   if(this.mode!=='free')return
   this.touchFly=e.pointerType==='touch'
   canvas.setPointerCapture(e.pointerId)
   this.drag=[e.clientX,e.clientY]
  })
  canvas.addEventListener('pointermove',e=>{
   if(!this.drag||this.mode!=='free')return
   this.yaw-=(e.clientX-this.drag[0])*.004
   this.pitch=clamp(this.pitch-(e.clientY-this.drag[1])*.004,-1.48,1.48)
   this.drag=[e.clientX,e.clientY]
  })
  canvas.addEventListener('lostpointercapture',()=>{this.drag=null;this.touchFly=false})
  canvas.addEventListener('wheel',e=>{
   if(this.mode==='free')this.speed.addScaledVector(camera.getWorldDirection(new V()),-clamp(e.deltaY,-80,80)*.52)
   else this.zoomTarget=clamp(this.zoomTarget*Math.exp(e.deltaY*.001),.46,1.7)
  },{passive:true})
 }
 set(mode,duration=2.6){
  const c=this.camera
  const offset=c.position.clone().sub(this.aim)
  this.from={aim:this.aim.clone(),fov:c.fov,orbit:new T.Spherical().setFromVector3(offset),angle:atan2(offset.x,offset.z)}
  this.opening=false
  this.transition=duration
  this.timer=0
  this.zoomTarget=1
  this.mode=mode
  this.elapsed=0
  this.filters={}
  this.heading=null
  if(mode==='free'){
   this.free.copy(c.position)
   this.speed.set(0,0,0)
   const e=new T.Euler().setFromQuaternion(c.quaternion,'YXZ')
   this.pitch=e.x;this.yaw=e.y
   this.transition=0
  }
 }
 start(){
  this.set('documentary',0)
  this.opening=true
 }
 move(dt){
  const k=this.keys, axis=(a,b)=>Number(k.has(a))-Number(k.has(b))
  this.yaw+=axis('ArrowLeft','ArrowRight')*dt
  this.pitch=clamp(this.pitch+axis('ArrowUp','ArrowDown')*dt,-1.48,1.48)
  const q=new T.Quaternion().setFromEuler(new T.Euler(this.pitch,this.yaw,0,'YXZ'))
  const v=new V(axis('KeyD','KeyA'),0,this.touchFly?-.75:axis('KeyS','KeyW')).applyQuaternion(q)
  v.y+=axis('KeyE','KeyQ')
  v.normalize().multiplyScalar(k.has('ShiftLeft')||k.has('ShiftRight')?64:19)
  this.speed.lerp(v,1-exp(-dt*5))
  this.free.addScaledVector(this.speed,dt)
  if(Math.hypot(this.free.x,this.free.z)>850){
   const f=850/Math.hypot(this.free.x,this.free.z)
   this.free.x*=f;this.free.z*=f
  }
  this.free.y=clamp(this.free.y,max(.86,height(this.free.x,this.free.z)+1.9),460)
  this.pos.copy(this.free)
  this.aim.set(0,0,-10).applyQuaternion(q).add(this.pos)
 }
 // Exact critically damped response for a constant goal over the frame.
 // Separate time constants keep the pan, dolly and lens from moving in lockstep.
 smooth(name,target,dt,rate){
  const f=this.filters[name]??={x:target,v:0}
  const d=f.x-target,h=f.v+rate*d,w=exp(-rate*dt)
  f.x=target+(d+h*dt)*w
  f.v=(f.v-rate*h*dt)*w
  return f.x
 }
 // Measure the projected silhouette of a fixed sample. A few stragglers
 // should neither widen the lens nor pull the frame away from a split.
 measure(data,center,heading,pitch,range){
  const {xs,ys}=this,n=xs.length
  const s=sin(heading),c=cos(heading),u=sin(pitch),v=cos(pitch)
  const depth=range/v
  let cross=0,energy=0
  for(let i=0;i<n;i++){
   const k=8*Math.floor(i*(data.length/8)/n)
   const x=data[k]-center.x,y=data[k+1]-center.y,z=data[k+2]-center.z
   const right=c*x-s*z,back=s*x+c*z
   const weight=depth/max(depth*.58,depth-v*back+u*y)
   xs[i]=right*weight
   ys[i]=(v*y+u*back)*weight
   cross-=2*right*back
   energy+=right*right+back*back
  }
  xs.sort();ys.sort()
  const l=xs[3],r=xs[n-4],b=ys[3],t=ys[n-4]
  return {width:r-l,height:t-b,x:(r+l)*.5,y:(t+b)*.5,turn:cross/(energy+1)}
 }
 tracking(frame,center,dt,aspect,portrait){
  const p=this.pos,a=this.aim,t=this.elapsed,high=this.mode==='aerial'
  const pull=this.opening?ease(-1,17,t):1
  const look=this.opening?ease(-.8,13,t):1
  const crane=this.opening?ease(11,22,t):1
  // Hold the warm valley beyond the flock through the first ascent.
  // The sequence continues across the 30s boundary without a cut.
  const crest=ease(19,31,t)*(1-ease(31,44,t))
  const next=step(44,55,t)*ease(.18,1,sin(.103*t+.6))
  const lift=high?1:crest+next
  const sweep=high?1.12*sin(.073*t-.25)+.19*sin(.154*t):
   .47*sin(.095*t+.22)+.17*sin(.161*t-.63)
  const bearing=sunset+sweep*(high?1:.56+.44*step(14,32,t))*(1-.79*crest-.59*next)
  const pitch=high?-.21-.077*cos(t*.117-.38):
   mix(.26+.032*sin(t*.127),-.228,lift)
  const arc=high?19*cos(t*.152):16*cos(t*.185+.7)
  const base=(high?164:145)+arc+portrait*25
  const field=this.measure(frame.data,center,bearing,pitch,base)
  // A positive covariance gradient means a small move clockwise reveals
  // more of the folded sheet. Do not swivel to chase each wing of a split.
  const heading=bearing+this.smooth('turn',field.turn,dt,.93)*.26*(1-.82*lift)
  const s=sin(heading),c=cos(heading)
  const span=pad(field.width/aspect,field.height)
  const scale=this.smooth('scale',clamp(span*.47-30,-16,48),dt,1.28)
  const range=base+scale
  p.set(mix(-5.4,center.x+s*range,pull),0,mix(267.2,center.z+c*range,pull))
  const floor=this.smooth('floor',max(0,height(p.x,p.z))+13,dt,2)
  const y=pad(center.y-range*Math.tan(pitch),floor)
  p.y=mix(2.6+7.5*ease(2,15,t),y,crane)
  // Negative space ahead of the flock, a little extra lake in silhouettes,
  // a skyline above the flock in high shots.
  const speed=frame.velocity[0]*c-frame.velocity[2]*s
  const x=this.smooth('x',field.x*.69+speed*.4,dt,2.1)
  const h=this.smooth('y',field.y*.69,dt,2.23)
  const vertical=h+range*mix(-.058,.064,lift)
  a.set(center.x+c*x,center.y+vertical,center.z-s*x)
  a.lerp(new V(p.x+91-45*portrait,7,p.z-256),1-look)
  const fill=(high?.56:.66+.046*cos(.21*t))+.1*portrait
  const lens=2*Math.atan(.5*span*cos(pitch)/(fill*range))*180/Math.PI
  const desired=clamp(lens,30+lift*10+portrait*22,51+portrait*34)
  const fov=this.smooth('lens',desired,dt,1.17)
  return mix(50+portrait*22,fov,step(4,17,t))
 }
 follow(frame,dt){
  const eagle=this.mode==='eagle'?frame.eagle:null,d=frame.data,k=this.focus*8
  const p=this.pos,a=this.aim
  a.fromArray(eagle?eagle.pos:d,eagle?0:k)
  const v=new V().fromArray(eagle?eagle.vel:d,eagle?0:k+3).normalize()
  const yaw=atan2(v.x,v.z)
  if(this.heading===null)this.heading=yaw
  const delta=yaw-this.heading
  this.heading+=atan2(sin(delta),cos(delta))
  // Let the bird bank across the frame on a sharp turn without whipping
  // the horizon round with it. Unwrapped angles survive the ±pi seam.
  const last=this.filters.heading?.x??this.heading
  const lead=.48*Math.tanh((this.heading-last)/.48)
  const angle=this.smooth('heading',last+lead,dt,3.8)
  const s=sin(angle),c=cos(angle)
  const pitch=this.smooth('pitch',clamp(v.y*.73,-.17,.43),dt,3)
  const lag=eagle?4.41:.875
  const side=eagle?1.19:.47+.123*sin(this.elapsed*.23)
  p.set(a.x-s*lag-c*side,a.y+(eagle?1.68:.394)-lag*pitch,a.z-c*lag+s*side)
  a.y+=eagle?.32:.054
  return eagle?41:37
 }
 update(frame,dt,real,title=false){
  const c=this.camera,p=this.pos,a=this.aim,center=new V().fromArray(frame.center)
  const aspect=c.aspect,portrait=clamp((1.36-aspect)*1.3)
  this.elapsed+=dt
  this.timer+=real
  this.zoom=mix(this.zoom,this.zoomTarget,1-exp(-real*6))
  let fov=38
  if(frame.data[this.focus*8+7]<0)this.focus=frame.data.findIndex((v,i)=>i%8===7&&v>=0)>>3
  if(title){
   p.set(-32,3.24,268)
   const shift=clamp((aspect-1)*4.3)
   fov=43+max(0,1.58-aspect)*12+(1-shift)*6
   a.set(mix(.17,.117-aspect*.142,shift),mix(-.053,.132,shift),-1).multiplyScalar(260).add(p)
  }else if(this.mode==='free'){
   this.move(real)
   fov=58+portrait*22
  }else if(this.mode==='bird'||(this.mode==='eagle'&&frame.eagle)){
   fov=this.follow(frame,dt)+portrait*27
  }else if(this.mode==='ground'){
   p.set(-29,2.52,268)
   a.copy(center)
   a.y*=.79
   fov=clamp(34-(center.distanceTo(p)-200)*.044,26,47)+portrait*22
  }else{
   fov=this.tracking(frame,center,dt,aspect,portrait)
  }
  if(!title)fov=min(95,fov*this.zoom)
  if(this.timer<this.transition){
   const w=step(0,1,this.timer/this.transition)
   const from=this.from
   // Interpolate around the optical target. A straight positional mix
   // can cross through a bird, causing the camera to flip 180 degrees.
   const to=new T.Spherical().setFromVector3(p.clone().sub(a))
   const delta=to.theta-from.angle
   from.angle+=atan2(sin(delta),cos(delta))
   to.theta=mix(from.orbit.theta,from.angle,w)
   to.phi=mix(from.orbit.phi,to.phi,w)
   to.radius=Math.exp(mix(Math.log(max(.1,from.orbit.radius)),Math.log(max(.1,to.radius)),w))
   a.lerp(from.aim,1-w)
   p.setFromSpherical(to).add(a)
   fov=mix(from.fov,fov,w)
  }
  p.y=max(p.y,.62,height(p.x,p.z)+.96)
  c.position.copy(p)
  c.lookAt(a)
  c.fov=fov
  c.updateProjectionMatrix()
  c.updateMatrixWorld()
  if(this.opening&&this.elapsed>=30)this.opening=false
 }
}
