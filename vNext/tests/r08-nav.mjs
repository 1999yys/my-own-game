// Offline browser probe. Run separately from frame measurements.
import {chromium} from 'playwright-core'
import {mkdirSync, writeFileSync} from 'node:fs'
const browser=await chromium.launch({channel:'chrome'})
try{
 const p=await browser.newPage({viewport:{width:1600,height:900}})
 await p.goto('http://127.0.0.1:5174/test-scenes/r08/street.tmj')
 const result=await p.evaluate(async()=>{
 const {MapLoader}=await import('/src/MapLoader.ts')
 const {MovementSystem}=await import('/src/MovementSystem.ts')
 const {connect}=await import('/test-scenes/r08/path.ts')
 const load=async(id,url)=>MapLoader.parse(id,await (await fetch(url)).json())
 const template=await load('r08-road','/test-scenes/r08/street.tmj')
 const street=await load('street','/maps/dengshi.tmj')
 const {area}=connect(template)
 const times=[]
 for(let i=0;i<5;i++){
  const measure=f=>{const t=performance.now();f();return +(performance.now()-t).toFixed(2)}
  times.push({street:measure(()=>new MovementSystem(street)),merged:measure(()=>new MovementSystem(area)),segmented:measure(()=>connect(template))})
 }
 return times
 })
 mkdirSync('artifacts/r08-c',{recursive:true})
 writeFileSync('artifacts/r08-c/navigation.json',JSON.stringify(result,null,2))
 console.table(result)
}finally{await browser.close()}
