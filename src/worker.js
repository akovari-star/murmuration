import { Flock } from './flock.js'
import { createSearch } from './compute.js'

// Fixed 30 Hz physics. Only one request may be in flight, so the page can
// drop rendering frames without accumulating a queue of expensive searches.
let flock,compute
onmessage=async ({data:msg})=>{
 try{
  if(msg.count){
   flock=new Flock(msg.count)
   flock.seed=msg.seed??(Math.random()*4294967296)>>>0
   // Keep the initial composition reproducible. Live performances choose
   // independent local initiators while the test clock retains a fixed seed.
   if(msg.seed==null)flock.airSeed^=flock.seed
   if(msg.count>=25000)createSearch(msg.count,flock.cellSize).then(c=>{compute=c})
  }
  if(msg.eagle)flock.summon()
  if(msg.blast)flock.blast()
  for(let i=0;i<msg.steps;i++){
   let indices
   if(compute){
    indices=await compute.search(flock.data)
    if(!indices){compute.destroy();compute=null}
   }
   flock.step(1/30,msg.wind,indices)
  }
  const data=msg.recycle||new Float32Array(flock.data.length)
  data.set(flock.data)
  const {time,center,eagle,radius,velocity,blastTime}=flock
  const focus=msg.focus??0
  postMessage({data,time,center,eagle,radius,velocity,blastTime,focus,
   neighbors:flock.neighbors(focus),backend:compute?'WebGPU':'CPU'},[data.buffer])
 }catch(error){postMessage({error:String(error)})}
}
