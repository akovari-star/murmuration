import {open} from './browser.mjs'
import {writeFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
const {page,b,errors}=await open(1920,1140)
try{
 for(const [name,w,h] of [['poster',1920,1140],['portrait',640,1280]]){
  await page.setViewportSize({width:w,height:h})
  await page.waitForFunction(w=>document.querySelector('#sky').width===w,w)
  const data=await page.evaluate(()=>document.querySelector('#sky').toDataURL('image/jpeg',.942))
  writeFileSync('assets/'+name+'.jpg',Buffer.from(data.split(',')[1],'base64'))
 }
 assert.deepEqual(errors,[])
}finally{await b.close()}
