import {open} from './browser.mjs'
import {strict as assert} from 'node:assert'
const {page,b,errors,shot}=await open(390,844,false,{isMobile:true,hasTouch:true,locale:'hu-HU'})
try{
 await page.waitForSelector('#start:enabled')
 // English is the default, even in a Hungarian browser. A saved choice wins.
 assert.equal(await page.locator('#en').getAttribute('aria-pressed'),'true')
 assert.equal(await page.locator('html').getAttribute('lang'),'en')
 await page.locator('#hu').click()
 assert.equal(await page.evaluate(()=>localStorage.getItem('living-sky-language')),'hu')
 await shot('portrait')
 await page.locator('#en').click()
 await page.locator('#start').click()
 await page.waitForSelector('#skip:visible')
 await page.keyboard.press('Escape')
 await page.waitForSelector('#skip',{state:'hidden'})
 await page.keyboard.press('p')
 await page.waitForSelector('#pause[title^="Resume"]')
 await page.locator('#options').click()
 await page.locator('#count').selectOption('1000')
 await page.locator('#quality').selectOption('0')
 await page.locator('#close').click()
 await page.locator('#pause').click()
 await page.keyboard.press('2')
 const before=await page.locator('#sky').screenshot()
 await page.evaluate(()=>new Promise(r=>{
  let i=0
  function loop(){if(++i===9)r();else requestAnimationFrame(loop)}
  requestAnimationFrame(loop)
 }))
 const after=await page.locator('#sky').screenshot()
 assert(!before.equals(after))
 await page.keyboard.press('c')
 await page.keyboard.press('p')
 await page.waitForSelector('#pause[title^="Resume"]')
 await shot('mobile-live')
 await page.locator('#hide').click()
 await page.locator('#sky').tap()
 await page.waitForSelector('#tools:visible')
 assert.deepEqual(errors,[])
 console.log('PASS  Standard clock, touch controls, language, skip, camera, changing frames, settings, pause and restore.')
}finally{await b.close()}
