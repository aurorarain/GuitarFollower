// Only drive a newly created target on mobile.py's isolated, headless browser.
import {writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {setTimeout as sleep} from 'node:timers/promises'
import assert from 'node:assert/strict'
const [port,debug,path,out]=process.argv.slice(2)
assert(/^\d+$/.test(debug)&&/^\d+$/.test(port)&&path.startsWith('/devtools/browser/'))
const ws=new WebSocket('ws://127.0.0.1:'+debug+path)
let i=0,sessionId
const messages=new Map(),errors=[],passed=[]
ws.onmessage=({data})=>{
  const {result,error,id,method,params}=JSON.parse(data)
  if(id&&messages.has(id)){
    const {resolve,reject}=messages.get(id);messages.delete(id)
    if(error)reject(Error(error.message));else resolve(result)
  }else if(method==='Runtime.exceptionThrown')errors.push(params.exceptionDetails.exception?.description||params.exceptionDetails.text)
  else if(method==='Runtime.consoleAPICalled'&&params.type==='error')errors.push(params.args.map(a=>a.value??a.description).join(' '))
}
const send=(method,params={},sid=sessionId)=>new Promise((resolve,reject)=>{
  const id=++i
  messages.set(id,{resolve,reject})
  ws.send(JSON.stringify({id,method,params,sessionId:sid}))
})
const ev=async expression=>{
  const o=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true})
  if(o.exceptionDetails)throw Error(o.exceptionDetails.exception?.description||o.exceptionDetails.text)
  return o.result.value
}
async function wait(code){
  for(let j=0;j<170;j++){if(await ev(code))return;await sleep(65)}
  throw Error('Timed out: '+code)
}
const shot=async name=>writeFileSync(join(out,name+'.png'),Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'))
const check=(b,name)=>{assert.ok(b,name);passed.push(name);console.log('PASS',name)}
const go=async page=>{await send('Page.navigate',{url:'http://127.0.0.1:'+port+'/web/'+page})}
const size=async (width,height)=>{
  await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true,screenWidth:width,screenHeight:height})
  await ev('window.ffFit?.('+width+','+height+')');await sleep(450)
}
const touch=async expr=>{
  const pt=await ev('(()=>{const point=('+expr+');return {x:point.x,y:point.y}})()')
  await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pt]})
  await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await sleep(130)
}
const tap=selector=>touch('(()=>{const r=document.querySelector('+JSON.stringify(selector)+').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()')
const pad=k=>touch('(()=>{const r=lab.board.canvas.getBoundingClientRect(),p=lab.board.geo.pads.find(p=>p.k==='+k+');return {x:r.x+p.x,y:r.y+p.y}})()')
await new Promise((ok,no)=>{ws.onopen=ok;ws.onerror=no})
try{
  const {targetId}=await send('Target.createTarget',{url:'about:blank'})
  ;({sessionId}=await send('Target.attachToTarget',{targetId,flatten:true}))
  await send('Runtime.enable');await send('Page.enable')
  await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5})
  await size(390,844)
  await go('selftest.html')
  await wait('document.title==="done"')
  const lines=(await ev('document.querySelector("#out").textContent')).split('\n')
  console.log(lines.join('\n'));assert(lines.length>=16&&lines.every(l=>l.startsWith('PASS ')))
  passed.push(...lines)
  await go('index.html?qa=1')
  await wait('window.lab?.doc&&window.__ffLite')
  await ev('lab.player.volume(0)')
  await sleep(350)
  await shot('phone-home')
  await tap('#instrument')
  await wait('!!document.querySelector("[data-do=pickInstrument][data-n=drums]")')
  await tap('[data-do=pickInstrument][data-n=drums]')
  await wait('lab.doc.instrument==="drums"&&lab.board.geo?.pads?.length===8')
  check(await ev('lab.player.source==="band"&&lab.player.band.length===4'),'触控选择架子鼓和五件合奏')
  await ev('lab.player.prepare()')
  for(const [w,h] of [[390,844],[844,390],[360,640],[760,560],[412,915]]){
    await size(w,h)
    const geo=await ev(`(()=>{
      const b=lab.board.canvas.getBoundingClientRect(),stats=[innerWidth,innerHeight,visualViewport.scale,b.width,b.height]
      const pads=lab.board.geo.pads
      const buttons=['#instrument','#play','#listen','#modes','[data-do=pick]']
      const bad=buttons.filter(sel=>{const el=document.querySelector(sel),r=el.getBoundingClientRect()
        return !r.width||r.left<-.5||r.right>innerWidth+.5||r.top<0||r.bottom>innerHeight+.5||!el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))})
      return {stats,bad,pads:pads.filter(p=>document.elementFromPoint(b.x+p.x,b.y+p.y)===lab.board.canvas).length}
    })()`)
    console.log(w,h,geo)
    await shot('phone-'+w)
    check(!geo.bad.length&&geo.pads===8,w+'×'+h+' controls and pads in bounds')
  }
  await tap('#listen')
  await wait('lab.waiting')
  await pad(38)
  check(await ev('lab.player.t===0&&document.querySelector("#signal").textContent.includes("再试")'),'错击留在原拍')
  await pad(36)
  check(await ev('lab.player.t===0'),'同一拍仍需补齐踩镲')
  await pad(42)
  check(await ev('lab.player.t===lab.track[1].t&&!lab.listener.stream'),'敲齐当前一组后前进且不申请麦克风')
  await shot('phone-tap')
  await ev("lab.run('endListen');lab.dismiss()")
  for(const name of ['guitar','ukulele','piano','violin','drums','ready']){
    const id=await ev(`(async()=>{const filename="${name}.fretflow";return __ffLite.importBytes(filename,new Uint8Array(await (await fetch(filename)).arrayBuffer()))})()`)
    await wait('lab.id==='+JSON.stringify(id))
    if(name==='ready'){
      await wait('lab.player.source==="guitar"')
      check(await ev('lab.doc.draft&&lab.doc.instrument==="drums"&&lab.player.native.src.startsWith("blob:")'),'三轨鼓组录音和初稿')
      await ev('lab.player.setSource("backing")')
    }else check(await ev('lab.doc.instrument==="'+name+'"&&lab.player.source==="band"&&lab.player.band.length===4'),name+' .fretflow 分谱合奏')
    await ev('lab.seek(lab.doc.duration*.68);lab.player.start()')
    await wait('lab.player.playing&&lab.player.t>lab.doc.duration*.68+.16')
    check(await ev('!lab.player.sampled||lab.player.voices.size>0'),name+' 播放')
    await ev('lab.player.stop()')
  }
  await ev('document.querySelector(".ffLite").click()')
  await wait('document.querySelector("#ffNotice")?.hidden===false')
  await shot('notice')
  check(await ev('document.querySelector("#ffNotice").innerText.includes("不支持离线自动识别")'),'明确精简版限制')
  assert.deepEqual(errors,[])
  writeFileSync(join(out,'mobile.json'),JSON.stringify(passed,null,2)+'\n')
  console.log('Passed',passed.length,'mobile web checks')
}catch(e){
  console.error(e,errors)
  await shot('fail').catch(()=>{})
  process.exitCode=1
}finally{
  await send('Browser.close',{},null).catch(()=>{})
  ws.close()
}