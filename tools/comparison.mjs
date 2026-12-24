import {open} from './browser.mjs'
import {mkdirSync} from 'node:fs'
import {strict as assert} from 'node:assert'
const folder=process.argv[2]||'after'
mkdirSync('qa/'+folder,{recursive:true})
const {page,b,errors,start,shot,click,input,ready,advance}=await open(1100,660)
try{
const show=async n=>{await page.evaluate(()=>document.querySelector('#sky').toDataURL().length);await shot(folder+'/'+n);console.log(n)}
await page.evaluate(()=>{document.querySelector('#poster').style.display='none';document.querySelector('#shade').style.display='none';document.querySelector('#ui').style.display='none'})
await show('cover');await start()
for(let [n,t] of [['overwater',49],['eight',179],['seventeen',302],['high',331],['doc',280]]){await advance(t);await show(n)}
await page.keyboard.press('3');await advance(84);await show('detail')
await page.keyboard.press('4');await advance(93);await show('eagle')
await page.keyboard.press('2');await advance(93);await show('shore')
await input('day',0);await advance(12);await show('blue')
assert.deepEqual(errors,[])
}finally{await b.close()}
