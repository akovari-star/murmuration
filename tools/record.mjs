import { open } from './browser.mjs'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdirSync} from 'node:fs'
import {strict as assert} from 'node:assert'
mkdirSync('qa',{recursive:true})
const {page,b,errors,input,click,start,ready,advance}=await open(840,480)
try{
 await start()
 await input('quality',0)
 await input('count',5000)
 await ready()
 const sequence=async(name,n,steps=2)=>{
  const movie=spawn(process.env.FFMPEG||'ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate',String(30/steps),'-vcodec','mjpeg','-i','pipe:0','-an','-vcodec','libvpx','-deadline','realtime','-cpu-used','7','-b:v','3M','-pix_fmt','yuv420p','qa/'+name+'.webm'],{stdio:['pipe','ignore','inherit']})
  const done=once(movie,'exit')
  for(let i=0;i<n;i++){
   const snap=await advance(steps)
   const image=await page.evaluate(()=>document.querySelector('#sky').toDataURL('image/jpeg',.96).split(',')[1])
   if(!movie.stdin.write(Buffer.from(image,'base64')))await once(movie.stdin,'drain')
   if(i%8===0)console.log(name,i,snap.time,snap.triangles,new Date().toISOString())
  }
  movie.stdin.end()
  assert.equal((await done)[0],0)
 }
 if(process.argv[2]==='wing'){
  await advance(390)
  await input('quality',1)
  await page.keyboard.press('3')
  await advance(87)
  await sequence('wing',54,1)
 }else{
 await advance(184)
 await click('blast')
 await sequence('wave',42)
 await page.keyboard.press('4')
 await advance(82)
 await sequence('pursuit',42)
 }
 assert.deepEqual(errors,[])
}finally{await b.close()}
