import * as T from '../../vendor/three.module.min.js'
import {makeWorld} from './world.js'
import {Birds} from './birds.js'
import {Soundscape} from '../../src/audio.js'
import {Director} from './camera.js'
import {Science} from '../../src/science.js'
import {$,interfaceFor} from '../../src/ui.js'

const mobile=matchMedia('(pointer:coarse)').matches
const review=new URLSearchParams(location.search).has('review')
const state={mode:'documentary',started:false,opening:false,paused:false,clean:false,day:1,wind:.32,
 count:mobile?5000:10000,quality:-1,speed:1,volume:.65,music:false,science:false}
const audio=new Soundscape(),scene=new T.Scene(),camera=new T.PerspectiveCamera(40,1,.08,6600)
const director=new Director(camera,$('sky')),science=new Science()
let renderer,world,birds,worker,previous,current,buffer,spare,pending=false,requested={},frame
let targetTime=0,displayTime=0,lastDistance,scale=1,autoQuality=mobile?0:1,oldVolume=.65
let now=0,dirty=true,lastChange=0,estimate=1/60,ready=false,resetting=false,loaded=false
let cut=true,viewDay=1,hadEagle=false,carried=false,issued=false
const url=URL.createObjectURL(new Blob([WORKER],{type:'text/javascript'}))
const ui=interfaceFor(state,{
 start(){
  if(state.started||resetting||!ready)return
  audio.start()
  resetting=true
  document.body.classList.add('change')
  setTimeout(()=>{
   state.started=true
   $('live').hidden=false
   document.body.classList.remove('welcome','change')
   director.start()
   state.opening=true
   resetting=false
   ui.refresh()
   now=performance.now()
   dirty=true
  },620)
 },
 skip(){select('documentary',3.3)},
 pause(){
  state.paused=!state.paused
  targetTime=displayTime
  document.body.classList.add('awake')
  ui.refresh()
 },
 hide(){
  state.clean=!state.clean
  document.body.classList.toggle('clean',state.clean)
  $('ui').inert=state.clean
  if(!state.clean)ui.message('')
 },
 sound(){
  if(state.volume){oldVolume=state.volume;state.volume=0}
  else state.volume=oldVolume
  ui.refresh()
 },
 eagle(){
  if(issued||current?.eagle){ui.message('waiting');return}
  summon()
 },
 blast(){
  if(!current)return
  requested.blast=true
  const v=new T.Vector3(-75,2,130)
  audio.blast(v.distanceTo(camera.position),pan(v))
  if(state.paused)ui.message('play')
 },
 mode:select,
 setting(id){
  if(id==='count')restart(false)
  if(id==='quality'){scale=1;resize()}
  if(id==='science'&&state.science){if(state.mode!=='bird')director.focus=pickFocus();requested.graph=true}
  dirty=true
 },
 reset(){restart(true)}
})
function select(mode,duration){
 cut=duration===0
 if(mode==='eagle'&&!current?.eagle&&!issued)summon()
 if(mode==='bird')director.focus=pickFocus()
 director.set(mode,duration)
 state.mode=mode;state.opening=false
 ui.message(mode==='free'?(mobile?'touchHint':'freeHint'):'')
 ui.refresh()
 dirty=true
}
function pickFocus(){
 if(!current)return 0
 const c=new T.Vector3().fromArray(current.center)
 const d=current.data,p=new T.Vector3()
 let nearest=Infinity,idx=0
 for(let k=0;k<d.length;k+=8){
  if(d[k+7]<0)continue
  const delta=p.fromArray(d,k).distanceToSquared(c)
  if(delta<nearest){nearest=delta;idx=k/8}
 }
 return idx
}
function summon(){
 issued=true
 requested.eagle=true
 if(state.paused)ui.message('play')
}
function pan(v){return Math.max(-1,Math.min(1,v.clone().sub(camera.position).normalize().dot(new T.Vector3().setFromMatrixColumn(camera.matrixWorld,0))))}
function restart(reset){
 worker?.terminate()
 worker=new Worker(url)
 spare=previous=current=frame=null
 buffer=new Float32Array(state.count*8)
 targetTime=displayTime=0
 hadEagle=carried=issued=false
 lastDistance=undefined
 requested={}
 pending=true
 director.focus=0
 if(state.started){
  if(reset){
   director.start()
   state.opening=true;state.paused=false;state.mode='documentary'
   state.day=viewDay=1;state.wind=.32;state.speed=1
   $('wind').value=32;$('day').value=100;$('speed').value=1
   $('science').checked=state.science=false
  }else if(state.mode==='eagle')select('documentary')
  ui.message('')
  ui.refresh()
 }
 dirty=true
 worker.onerror=e=>ui.error(e.message)
 worker.onmessage=({data})=>{
  if(data.error){ui.error(data.error);return}
  spare=previous?.data
  previous=current
  current=data
  pending=false
  if(!previous||state.paused)dirty=true
  if(!state.started)begin()
 }
 worker.postMessage({count:state.count,seed:review?78523:undefined,steps:0})
}
function tickWorker(){
 if(!current||pending)return
 const steps=Math.min(state.count>=25000?2:4,Math.max(0,Math.floor((targetTime-current.time)*30+.00001)))
 if(!steps&&!requested.graph&&!requested.eagle&&!requested.blast)return
 const recycle=spare
 worker.postMessage({...requested,steps,focus:director.focus,wind:state.wind,recycle},recycle?[recycle.buffer]:[])
 requested={}
 spare=null
 pending=true
}
function sample(t){
 const b=current,a=previous
 if(!a||t>=b.time||b.time===a.time)return b
 const f=Math.max(0,(t-a.time)/(b.time-a.time))
 const vec=(x,y)=>x.map((v,i)=>v+f*(y[i]-v))
 for(let i=0;i<buffer.length;i++)buffer[i]=a.data[i]+(b.data[i]-a.data[i])*f
 let eagle=b.eagle
 if(a.eagle&&eagle)eagle={...eagle,pos:vec(a.eagle.pos,eagle.pos),vel:vec(a.eagle.vel,eagle.vel)}
 return {...b,time:t,data:buffer,eagle,center:vec(a.center,b.center)}
}
function quality(){return state.quality<0?autoQuality:state.quality}
function resize(){
 if(!renderer)return
 camera.aspect=innerWidth/innerHeight
 const limit=[.9,1.35,2][quality()]
 const dpr=Math.min(limit,devicePixelRatio,Math.sqrt([1200000,2700000,5700000][quality()]/(innerWidth*innerHeight)))*scale
 renderer.autoClear=true
 renderer.setSize(Math.round(innerWidth*dpr),Math.round(innerHeight*dpr),false)
 dirty=true
 if(review&&!state.started&&ready)render(0,0)
}
function adaptive(dt){
 if(review||state.quality!==-1||state.paused||!state.started)return
 estimate+=.055*(dt-estimate)
 lastChange+=dt
 if(lastChange<2.8)return
 const old=scale,q=autoQuality
 if(estimate>.028){
  if(scale>.76)scale=Math.max(.74,scale-.14)
  else if(autoQuality>0){autoQuality--;scale=1}
 }else if(estimate<.018){
  if(scale<1)scale=Math.min(1,scale+.08)
  else if(autoQuality<1&&!mobile){autoQuality++;scale=.8}
 }
 if(old!==scale||q!==autoQuality){lastChange=0;resize()}
}
function sound(dt){
 const v=new T.Vector3().fromArray(frame.center),dist=camera.position.distanceTo(v)
 const eagle=frame.eagle?new T.Vector3().fromArray(frame.eagle.pos):null
 if(eagle&&!hadEagle){audio.eagle(pan(eagle));issued=false}
 if(!eagle&&hadEagle&&state.mode==='eagle'){
  select('documentary',3.8);ui.message('ended')
 }
 if(frame.eagle?.carrying&&!carried)ui.message('captured')
 carried=!!frame.eagle?.carrying
 hadEagle=!!eagle
 audio.update({time:frame.time,dt,volume:state.volume,music:state.music,wind:state.wind,paused:state.paused||document.hidden,
  distance:dist,pan:pan(v),density:Math.min(1,Math.sqrt(state.count/10000)*22/frame.radius),
  forwardSpeed:((lastDistance??dist)-dist)/Math.max(.001,dt),eagleDistance:eagle?eagle.distanceTo(camera.position):Infinity,
  eaglePan:eagle?pan(eagle):0,altitude:camera.position.y,day:viewDay})
 lastDistance=dist
}
function render(dt,real){
 if(!current||!world)return
 frame=sample(displayTime)
 if(state.started)sound(real)
 director.update(frame,dt,real,!state.started)
 if(director.opening!==state.opening){
  state.opening=director.opening
  ui.refresh()
 }
 birds.uniforms.reveal.value=state.opening?T.MathUtils.smoothstep(director.elapsed,0,6.6):1
 birds.update(frame.data,frame.eagle,camera,frame.time,viewDay,quality(),state.science,state.mode==='bird'?director.focus:-1)
 const focus=['bird','eagle'].includes(state.mode)&&camera.position.distanceTo(director.aim)<16?
  camera.position.distanceTo(director.aim):0
 world.render(renderer,camera,frame.time,viewDay,state.wind,frame.time-frame.blastTime,quality(),focus,real,review||!state.started||cut)
 cut=false
 science.draw(state.science,camera,frame)
 dirty=false
}
function loop(ms){
 requestAnimationFrame(loop)
 const dt=Math.max(0,Math.min((ms-now)*.001,.12))
 now=ms
 if(!state.started||!current||document.hidden||review)return
 adaptive(dt)
 const t=displayTime
 if(!state.paused){
  targetTime=Math.min(current.time+.132,targetTime+dt*state.speed)
  displayTime=Math.max(t,Math.min(current.time,targetTime-1/30))
 }
 if(Math.abs(viewDay-state.day)>.001){
  viewDay+=(state.day-viewDay)*(1-Math.exp(-dt*5))
  dirty=true
 }
 if(!state.paused||dirty||state.mode==='free'||director.timer<director.transition)render(displayTime-t,dt)
 else if(frame)sound(dt)
 tickWorker()
}
function begin(){
 if(!loaded||!current||ready)return
 if(review)render(0,0)
 ready=true
 $('start').disabled=false
 document.body.classList.remove('loading')
 requestAnimationFrame(loop)
}
try{
 renderer=new T.WebGLRenderer({canvas:$('sky'),antialias:false,powerPreference:'high-performance',preserveDrawingBuffer:review})
 resize()
 restart(false)
 requestAnimationFrame(()=>requestAnimationFrame(()=>{
  try{world=makeWorld(scene,renderer);birds=new Birds(scene,world.uniforms);loaded=true;begin()}
  catch(e){ui.error(e)}
 }))
 window.addEventListener('resize',resize)
 document.addEventListener('visibilitychange',()=>{
  now=performance.now()
  if(document.hidden&&audio.ctx)audio.ctx.suspend().catch(()=>{})
  else if(audio.ctx)audio.start()
 })
 $('sky').addEventListener('webglcontextrestored',()=>location.reload())
}catch(err){ui.error(err)}

// A deterministic capture clock for the browser test suite.
if(review)window.review={
 get ready(){return ready&&!!current&&!pending},
 get frame(){return {time:current?.time,center:current?.center,backend:current?.backend,eagle:!!current?.eagle,position:camera.position.toArray(),state,triangles:renderer.info.render.triangles}},
 async advance(steps,wall=steps/30){
  const wait=async()=>{while(pending)await new Promise(r=>setTimeout(r,1))}
  await wait()
  const t=current.time
  pending=true
  worker.postMessage({...requested,steps:state.paused?0:steps,focus:director.focus,wind:state.wind})
  requested={}
  await wait()
  targetTime=displayTime=current.time
  viewDay=state.day
  render(current.time-t,wall)
  renderer.getContext().readPixels(0,0,1,1,6408,5121,new Uint8Array(4))
  return this.frame
 }
}
