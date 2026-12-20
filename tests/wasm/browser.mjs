import {spawn} from 'node:child_process'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
fs.mkdirSync('result-browser',{recursive:true})
const {verifyRenderer}=await import(pathToFileURL(process.argv[3]))
const profile=fs.mkdtempSync(path.resolve('result-browser','check-'))
const errors=[]
const browser=process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':'chromium'
const p=spawn(browser,['--headless','--disable-gpu','--no-first-run','--disable-background-networking','--remote-debugging-pipe','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','ignore','pipe','pipe']})
p.on('error',error=>{throw error})
let loaded
let id=0,buf=''
const callbacks=new Map()
p.stdio[4].setEncoding('utf8').on('data',data=>{
 buf+=data
 while(buf.includes('\0')){
 const j=buf.indexOf('\0'),msg=JSON.parse(buf.slice(0,j))
 buf=buf.slice(j+1)
 if(msg.method==="Runtime.exceptionThrown") errors.push(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text)
 if(msg.method==="Runtime.consoleAPICalled" && msg.params.type==="error")errors.push(msg.params.args)
 if(msg.method==="Log.entryAdded" && msg.params.entry.level==="error")errors.push(msg.params.entry.text)
 if(msg.method==='Page.loadEventFired' && loaded)loaded()
 if(callbacks.has(msg.id)){callbacks.get(msg.id)(msg);callbacks.delete(msg.id)}
 }
})
const send=(method,params={},sessionId)=>new Promise((resolve,reject)=>{
 const current=++id
 callbacks.set(current,m=>m.error?reject(Error(m.error.message)):resolve(m.result))
 p.stdio[3].write(JSON.stringify({id:current,method,params,sessionId})+'\0')
})
try{
 const {targetId}=await send('Target.createTarget',{url:'about:blank'})
 const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true})
 const dom=(m,a)=>send(m,a,sessionId)
 const js=async expression=>{
 const r=await dom('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})
 if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text)
 return r.result.value
 }
 await dom('Page.enable')
 const url = process.argv[2].startsWith('https:')?process.argv[2]:pathToFileURL(path.resolve(process.argv[2])).href
 const navigate = async href => {
   const done = new Promise(resolve => {loaded=resolve})
   const result=await dom('Page.navigate',{url:href})
   assert(!result.errorText,result.errorText)
   await done
   loaded=undefined
   assert.equal(await js('location.href'),href)
   assert.equal(await js('document.readyState'), 'complete')
 }
 const typeKeys=async keys=>{
   for(const key of keys){
     const code=key===' '?'Space':/^[0-9]$/.test(key)?'Digit'+key:key.length===1?'Key'+key.toUpperCase():key
     const text=key==='Enter'?'\r':key.length===1?key:''
     await dom('Input.dispatchKeyEvent',{type:'keyDown',key,code,text})
     await dom('Input.dispatchKeyEvent',{type:'keyUp',key,code})
   }
 }
 await dom('Runtime.enable')
 await dom('Log.enable')
 const ready=async condition=>{
   for(let frame=0;frame<300;frame++){
     if(await js(condition)) return
     await js('new Promise(requestAnimationFrame)')
   }
   assert.deepEqual(errors,[])
   assert.fail('Missing state '+condition)
 }
 const resize=async width=>{
   await dom('Emulation.setDeviceMetricsOverride',{width,height:width>1600?1440:860,deviceScaleFactor:1,mobile:width<500})
 }
 await dom('Page.addScriptToEvaluateOnNewDocument',{source:`
   window.clock=0
   performance.now=()=>window.clock
   window.el=id=>document.getElementById(id)
   window.framesPainted=async()=>{for(let n=0;n<3;n++)await new Promise(requestAnimationFrame)}
   window.copied=''
   navigator.clipboard.writeText=async t=>{window.copied=t}
 `})
 await resize(1360)
 await navigate(url)
 await ready('el("tty")?.querySelector("canvas") && el("tty").contains(document.activeElement)')
 await typeKeys([...'82 2','ArrowLeft','8','Enter'])
 await js('framesPainted()')
 const result=await js('el("count").textContent')
 const [x,y,scroll]=await js(`(()=>{const c=document.querySelector('canvas');c.scrollIntoView({block:"start"});let r=c.getBoundingClientRect();return [r.left+3,r.top+7,scrollY]})()`)
 const mouse=(type,x)=>dom('Input.dispatchMouseEvent',{type,x,y,button:'left',buttons:type==='mouseReleased'?0:1,clickCount:1})
 await mouse('mousePressed',x)
 const down=await js('scrollY')
 await mouse('mouseMoved',x+55)
 await mouse('mouseReleased',x+55)
 const actual={result,scroll,down,end:await js('scrollY'),copied:await js('window.copied')}
 console.log(actual)
 assert(scroll>0)
 assert.deepEqual(actual,{result:'0 matches for “82 82”',scroll,down:scroll,end:scroll,copied:'find >'})
 await navigate(url+'?cursor')
 await ready('el("tty")?.querySelector("textarea") && el("tty").contains(document.activeElement)')
 const caret=await js(`[el("tty"),el("tty").querySelector("textarea"),el("phrase")].map(n=>getComputedStyle(n).caretColor)`)
 const transparent='rgba(0, 0, 0, 0)'
 assert.deepEqual(caret.slice(0,2),[transparent,transparent])
 assert.notEqual(caret[2],transparent)
 assert.equal(await js('el("tty").term.options.cursorBlink'),false)
 const pixel=async(time,column=7,row=0)=>js(`(async()=>{
   window.clock=${time}
   await framesPainted()
   const c=el('tty').querySelector('canvas')
   const w=c.width/el('tty').term.cols,h=c.height/4
   return [...c.getContext('2d').getImageData(${column}*w+1,${row}*h+1,1,1).data].slice(0,3)
 })()`)
 const full=[255,198,0],bare=[25,53,73]
 for(const ms of [0,250,500,750,1000,1500]){
   const rgb=await pixel(ms)
   console.log(ms,rgb)
   if(ms%500===0) assert.deepEqual(rgb,ms%1000?bare:full)
   else assert(rgb.every((v,i)=>Math.abs(v-(full[i]+bare[i])/2)<=1))
 }
 await js("el('phrase').focus()")
 assert.deepEqual(await pixel(1500),full)
 await js("el('tty').querySelector('textarea').focus()")
 assert.deepEqual(await pixel(1500),full)
 assert.deepEqual(await pixel(2000),bare)
 await js("document.hasFocus=()=>false;window.dispatchEvent(new Event('blur'))")
 assert.deepEqual(await pixel(2000),full)
 await js("delete document.hasFocus;window.dispatchEvent(new Event('focus'))")
 assert.deepEqual(await pixel(2500),bare)
 await typeKeys([...'low tie','ArrowLeft'])
 assert.deepEqual(await pixel(2500,13),full)
 assert(await js(`(()=>{
   const c=el('tty').querySelector('canvas')
   const w=c.width/el('tty').term.cols
   const data=c.getContext('2d').getImageData(13*w,0,w,c.height/4).data
   for(let i=0;i<data.length;i+=4)if(data[i]<140)return true
   return false
 })()`),'the e under the block is legible')
 await typeKeys(['d','Enter'])
 await ready('el("count").textContent===\'2 matches for “low tide”\'')
 await typeKeys([...'draft','ArrowUp','ArrowDown','Enter'])
 await ready('el("phrase").value==="draft"')
 await typeKeys([...'xier 44','Home','Backspace','Delete','p','End','Delete','Backspace','Enter'])
 await ready('el("phrase").value==="pier 4" && el("locator")?.textContent==="ferry.md · line 5"')
 await typeKeys([...'rd sea','Home','ArrowRight'])
 await js(`(()=>{const clipboardData=new DataTransfer();clipboardData.setData('text/plain','e');document.activeElement.dispatchEvent(new ClipboardEvent('paste',{clipboardData,bubbles:true,cancelable:true}))})()`)
 await typeKeys(['Enter'])
 await ready('el("phrase").value==="red sea" && el("locator")?.textContent==="survey.md · line 5"')
 await typeKeys([...'x'.repeat(53),'ArrowLeft'])
 await resize(320)
 await ready('el("tty").term.cols<35')
 await js("el('phrase').focus();el('tty').focus()")
 const columns=await js("el('tty').term.cols")
 assert.deepEqual(await pixel(2500,59%columns,Math.floor(59/columns)),full)
 await typeKeys(['y','Enter'])
 await ready('el("phrase").value==="x".repeat(52)+"yx"')
 await dom('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]})
 assert.deepEqual(await pixel(3000),full)
 await dom('Emulation.setEmulatedMedia',{features:[]})
 for(const width of [3440,1360,390,320]){
   await resize(width)
   await dom('Emulation.setTouchEmulationEnabled',{enabled:width<500})
   await navigate(url+'?width='+width)
   await ready('el("tty")?.querySelector("canvas") && el("document").querySelector("mark")')
   await js('document.fonts.ready.then(framesPainted)')
   assert.equal(await js('el("tty").contains(document.activeElement)'),width>=820)
   assert.equal(await js('scrollY'),0)
   assert(await js('document.documentElement.scrollWidth<=innerWidth'))
   assert(await js('document.querySelectorAll("#frontmatter").length===1 && JSON.parse(el("frontmatter").textContent).schema===1'))
   fs.writeFileSync(profile+'/'+width+'.png',Buffer.from((await dom('Page.captureScreenshot')).data,'base64'))
   await js('el("matches").children[1].click()')
   await ready('el("locator")?.textContent==="survey.md · line 5" && document.querySelector("mark").textContent==="low tide"')
   await js('document.querySelector("[data-query=fog]").click()')
   await ready('el("locator")?.textContent==="station.md · line 5"')
   const query=async term=>{
     await js('el("phrase").focus(); el("phrase").select()')
     await dom('Input.insertText',{text:term})
     await ready('el("phrase").value==='+JSON.stringify(term))
     await js('el("search").requestSubmit()')
     await js('framesPainted()')
   }
   await query('.*')
   await ready('el("matches")?.children.length===0 && el("count").textContent==="0 matches for “.*”"')
   await query('docscan extract')
   await ready('el("count").textContent==="Exit 1" && el("document")?.textContent.includes("extract requires a file argument")')
   await query('docscan extract --format md docs/pages/files/station.md')
   await ready('el("count").textContent==="Exit 0" && el("document")?.textContent.includes("Weather watch")')
   await js('el("reset").click()')
   await ready('el("locator")?.textContent==="ferry.md · line 5"')
   if(width<500){
     const point=await js(`(()=>{const c=document.querySelector('canvas');c.scrollIntoView({block:'center'});const r=c.getBoundingClientRect();return {x:r.left+20,y:r.top+6}})()`)
     await dom('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]})
     await dom('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
     await ready('el("tty").contains(document.activeElement)')
   }else await js("el('tty').focus()")
   await typeKeys([...'red sea','Enter'])
   await ready('el("locator")?.textContent==="survey.md · line 5"')
   await js('document.querySelector("summary").focus()')
   assert(await js(`[...document.querySelectorAll("button,a,summary")].every(n=>getComputedStyle(n).cursor==='pointer')`))
   const summary=await js(`(()=>{
     const s=document.querySelector('summary')
     s.scrollIntoView({block:'center'})
     const r=s.getBoundingClientRect()
     return {x:r.left+15,y:r.top+r.height/2}
   })()`)
   await dom('Input.dispatchMouseEvent',{type:'mouseMoved',...summary})
   assert.equal(await js(`getComputedStyle(document.elementFromPoint(${summary.x},${summary.y})).cursor`),'pointer')
   await typeKeys(['Enter'])
   await ready('el("licenses").open')
   await js('document.querySelector("nav a:nth-child(2)").click()')
   assert.equal(await js('location.hash'),'#try-it-locally')
   for(const [method,hash] of [['back',''],['forward','#try-it-locally']]){
     await js('new Promise(resolve=>{onpopstate=()=>resolve(true);history.'+method+'()})')
     assert.equal(await js('location.hash'),hash)
   }
   assert.deepEqual(await js('performance.getEntriesByType("resource").filter(r=>!r.name.startsWith("data:")&&!r.name.endsWith("icon.png")).map(r=>r.name)'),[])
   console.log('Verified width',width)
 }
 await resize(1360)
 await dom('Emulation.setTouchEmulationEnabled',{enabled:false})
 await navigate(url+'?anchor#example')
 await ready('el("tty")?.querySelector("canvas") && scrollY>0')
 assert(await js('!el("tty").contains(document.activeElement) && scrollY>0'))
 await js('document.documentElement.style.zoom="200%";framesPainted()')
 assert(await js('document.documentElement.scrollWidth<=innerWidth'))
 await navigate(url+'?reload#demo')
 await ready('el("tty")?.querySelector("canvas") && scrollY>0')
 const reloaded=new Promise(resolve=>{loaded=resolve})
 await dom('Page.reload',{ignoreCache:true})
 await reloaded
 loaded=undefined
 await ready('el("tty")?.querySelector("canvas") && scrollY>0')
 assert(await js('location.hash==="#demo" && !el("tty").contains(document.activeElement)'))
 await verifyRenderer(js)
 const {identifier}=await dom('Page.addScriptToEvaluateOnNewDocument',{source:'window.WebAssembly=undefined'})
 await navigate(url+'?fallback=1')
 await ready('document.body.innerText.includes("unavailable") && document.querySelector("mark")?.textContent==="low tide"')
 await dom('Page.removeScriptToEvaluateOnNewDocument',{identifier})
 await resize(320)
 await dom('Emulation.setScriptExecutionDisabled',{value:true})
 await navigate(url+'?fallback=2#example')
 await dom('Emulation.setScriptExecutionDisabled',{value:false})
 assert(await js('document.querySelector("#example pre").innerText.includes("Pier 4") && document.querySelector("mark").textContent==="low tide" && document.documentElement.scrollWidth<=innerWidth'))
 assert.deepEqual(errors,[])
 console.log('Static fallbacks and browser diagnostics passed',profile)
}finally{await send('Browser.close')}
