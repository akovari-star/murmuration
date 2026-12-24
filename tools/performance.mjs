import {open} from './browser.mjs'
import {strict as assert} from 'node:assert'
const {page,b,errors,start,click,input,ready,advance}=await open(720,405)
try{
 await start();await click('skip');await input('quality',0)
 console.log(await page.evaluate(()=>{
  const canvas=document.querySelector('#sky'),gl=canvas.getContext('webgl2')
  return [gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),canvas.width,canvas.height]
 }))
 console.log('Economy, documentary, single 1/30 s update + render + forced pixel readback. 1 warmup, 3 samples. Not display FPS.')
 for(const count of [1000,5000,10000,25000,50000]){
  await input('count',count);await ready()
  await advance(1,4)
  const result=await page.evaluate(async()=>{
   const ms=[]
   let frame
   for(let i=0;i<3;i++){
    const t=performance.now()
    frame=await window.review.advance(1)
    ms.push(Math.round(performance.now()-t))
   }
   return {count:frame.state.count,search:frame.backend,ms}
  })
  console.log(result)
  assert.equal(result.count,count)
 }
 assert.deepEqual(errors,[])
}finally{await b.close()}
