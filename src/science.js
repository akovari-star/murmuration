import * as T from '../vendor/three.module.min.js'

// Draw in screen space to keep arrows legible at long focal lengths.
// The seven indices come from the very same graph used for steering.
export class Science {
 constructor(){
  this.canvas=document.createElement('canvas')
  this.canvas.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none'
  document.getElementById('ui').prepend(this.canvas)
  this.g=this.canvas.getContext('2d')
 }
 draw(enabled,camera,frame){
  this.canvas.hidden=!enabled
  if(!enabled)return
  const w=innerWidth,h=innerHeight,r=Math.min(devicePixelRatio,2)
  if(this.canvas.width!==Math.round(w*r)||this.canvas.height!==Math.round(h*r)){
   this.canvas.width=Math.round(w*r);this.canvas.height=Math.round(h*r)
  }
  const g=this.g,d=frame.data
  g.setTransform(r,0,0,r,0,0);g.clearRect(0,0,w,h)
  const project=(id,dt=0)=>{
   const k=id*8,p=new T.Vector3(d[k]+dt*d[k+3],d[k+1]+dt*d[k+4],d[k+2]+dt*d[k+5]).project(camera)
   if(p.z>1||p.z<0||d[k+7]<0)return null
   return [(1+p.x)*w*.5,(1-p.y)*h*.5]
  }
  const a=project(frame.focus)
  g.shadowColor='#17202c';g.shadowBlur=3
  g.strokeStyle='#ffe6a5';g.lineWidth=1.5
  if(a){
   g.beginPath();g.arc(...a,6,0,Math.PI*2);g.stroke()
   for(const id of frame.neighbors){
    const b=project(id)
    if(!b)continue
    g.beginPath();g.moveTo(...a);g.lineTo(...b);g.stroke()
    g.beginPath();g.arc(...b,3,0,Math.PI*2);g.stroke()
   }
  }
  g.lineWidth=1.35
  for(let id=0;id<d.length/8;id+=Math.ceil(d.length/8/96)){
   const a=project(id),b=project(id,.4)
   if(!a||!b)continue
   const angle=Math.atan2(b[1]-a[1],b[0]-a[0])
   const len=Math.min(32,Math.max(10,Math.hypot(b[1]-a[1],b[0]-a[0])))
   g.save();g.translate(...a);g.rotate(angle)
   g.strokeStyle=d[id*8+7]>.1?'#ff6555':'#76eaff'
   g.beginPath();g.moveTo(0,0);g.lineTo(len,0);g.lineTo(len-4,-2.5);g.moveTo(len,0);g.lineTo(len-4,2.5);g.stroke()
   g.restore()
  }
 }
}
