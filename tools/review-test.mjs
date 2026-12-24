import {createRequire} from 'node:module'
import {strict as assert} from 'node:assert'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT||'playwright')
const b=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--disable-gpu','--single-process','--no-zygote']})
try{
 const page=await b.newPage({viewport:{width:1280,height:840}})
 const errors=[]
 page.on('pageerror',err=>errors.push(err.message))
 await page.goto(new URL('../qa/compare.html',import.meta.url).href)
 await page.locator('#split').press('ArrowRight')
 assert.equal(await page.locator('#split').inputValue(),'51')
 for(const id of ['cover','eight','high','detail','eagle','blue']){
  await page.click('#'+id)
  await page.waitForFunction(()=>['old','new'].every(id=>document.getElementById(id).naturalWidth===1100))
 }
 await page.click('#motionTab')
 for(const id of ['wave','pursuit','wing']){
  await page.click('#'+id)
  await page.waitForFunction(()=>[...document.querySelectorAll('video')].every(v=>v.readyState>=2 && v.currentTime>.14 && !v.paused))
  await page.click('#slow')
  await page.click('#play')
  const data=await page.$$eval('video',vs=>vs.map(v=>[v.duration,v.paused,v.playbackRate,v.videoWidth]))
  assert.deepEqual(data[0],data[1])
  assert(data[0][1]&&data[0][2]===.25&&data[0][3]>600)
  await page.locator('#seek').press('Home')
 }
 await page.click('#stillTab')
 await page.setViewportSize({width:390,height:844})
 for(const tab of ['stillTab','motionTab']){
  await page.click('#'+tab)
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 }
 assert.deepEqual(errors,[])
 console.log('PASS  All six comparison shots, divider, three paired clips, slow motion, pause, scrub and narrow layout.')
}finally{await b.close()}
