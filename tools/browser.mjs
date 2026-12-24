import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT||'playwright')
export async function open(width=1280,height=768,review=true,options={}){
 const b=await chromium.launch({
  executablePath:process.env.CHROME||undefined,
  args:process.env.SOFTWARE?['--disable-gpu','--disable-gpu-compositing','--disable-accelerated-2d-canvas','--single-process','--no-zygote','--in-process-gpu','--use-angle=swiftshader','--disable-crash-reporter','--enable-unsafe-webgpu']:[]
 })
 const page=await b.newPage({viewport:{width,height},...options}), errors=[]
 page.setDefaultTimeout(75000)
 page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text().slice(-800))}})
 page.on('pageerror',err=>{errors.push(err.message);console.error(err.message)})
 await page.goto(pathToFileURL(resolve('dist/index.html')).href+(review?'?review':''))
 const ready=async()=>page.waitForFunction(()=>window.review?.ready)
 if(review)await ready()
 const click=id=>page.evaluate(i=>document.getElementById(i).click(),id)
 const input=(id,value)=>page.evaluate(([id,v])=>{
  const el=document.getElementById(id)
  el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}))
 },[id,value])
 const shot=async n=>{await page.screenshot({path:'qa/'+n+'.jpg',quality:94,animations:'disabled'})}
 const advance=(n,w)=>page.evaluate(([n,w])=>review.advance(n,w),[n,w])
 const start=async()=>{await click('start');await page.waitForFunction(()=>!document.body.classList.contains('welcome'))}
 return {b,page,errors,click,input,shot,advance,ready,start}
}
