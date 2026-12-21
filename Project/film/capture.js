// Exercise actual WebView2 controls and capture the compositor after each state.
// Frame clock is external during takes, so writes to disk can't alter the tempo.
const {player,listener,neck}=lab
note.push({viewport:[innerWidth,innerHeight],ratio:devicePixelRatio,mode:lab.mode,title:lab.doc.title,model:lab.neck.el.dataset.render})
player.volume(.74);await player.wake();player.master.gain.value=0;player.setSpeed(1);player.native.muted=true
lab.study(3);lab.applyMode('strum')
const gesture=(s)=>s.startsWith('!')?'[data-do="'+s.slice(1)+'"]':s
const here=(s)=>{
  const b=sel(gesture(s))
  if(!b)throw Error('Missing control '+s)
  const r=b.getBoundingClientRect()
  return [r.left+r.width/2,r.top+r.height/2]
}
const finishFrame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
let f=0,m=[innerWidth*.72,innerHeight*.7],points=[],beats=[],listening=[],pending=null
const fps=30, frame=()=>f/fps
const nativeStep=player.step.bind(player)
player.step=gen=>{pending=gen}
const runClock=(t)=>{
  if(!player.playing)return
  if(player.source==='demo'){
    player.anchor=t;player.began=player.ctx.currentTime
  }else{
    player.native.pause();player.native.currentTime=t
  }
  nativeStep(player.playGen);cancelAnimationFrame(player.raf)
}
async function take(){
  await finishFrame()
  const n='s'+String(f).padStart(4,'0')
  const j=queue.length;msg('shot',{name:n})
  await wait(()=>queue.slice(j).some(e=>e.type==='captured'&&e.name===n),8500)
  f++
}
const go=async(to,task)=>{
 const end=Math.round(to*fps)
 while(f<end){if(task)await task(frame());await take()}
}
const target=(s,method='click')=>{
 const pos=Array.isArray(s)?s:here(s)
 points.push([f,pos[0]/innerWidth,pos[1]/innerHeight,method,Array.isArray(s)?'':s])
 if(method==='click'&&!Array.isArray(s)) click(s)
}
const play=async()=>{
  pending=null
  target('!play')
  await wait(()=>pending!==null)
  if(player.source!=='demo')player.native.pause()
}
const stop=()=>{if(player.playing)target('!play')}
const line=(which)=>Array.from(document.querySelectorAll(gesture(which))).filter(e=>e.getBoundingClientRect().height>0)
target([innerWidth*.72,innerHeight*.69],'start')
await go(.58)
await play()
await go(4.33,t=>runClock(t-.60))
stop()
await go(4.86)
target('!chord')
await go(6.36)
target('!hide')
await go(6.76)
target('[data-mode=finger]')
lab.seek(0)
await go(7.5)
await play()
await go(11.77,t=>runClock(t-7.5))
stop()
await go(12.22)
target('!importOptions')
await go(13.14)
target('[data-do=importMode][data-n=direct]')
await go(13.71)
target('#endTime','focus');input('#endTime','00:24')
await go(14.38)
target('!importPick')
await wait(()=>sel('#progress'))
while(lab.id==='demo'&&f<17*fps){await take()}
await wait(()=>lab.id!=='demo'&&player.source==='original',30000)
note.push({endFrame:f,input:lab.doc.title,tempo:lab.doc.bpm,notes:lab.doc.notes.length,events:lab.track.length})
if(f>=18*fps)throw Error('Capture ran too long')
await go(17.5)
await play()
const startFrame=f
await go(22.47,t=>runClock(t-startFrame/fps))
stop()
await go(23.03)
target('!review')
await go(23.77)
player.level=0;target('!audition')
beats.push([f,player.t])
await go(24.68)
player.level=.74;target('!snap')
await go(25.43)
target('!saveNote')
await go(26.03)
target('!edit')
await go(26.42)
target('!split')
await go(27.62)
target('!practice')
await go(28.7)
target('[data-pref=ramp]','focus')
if(!lab.prefs.ramp)click('[data-pref=ramp]')
await go(29.35)
pending=null
target('[data-do=focusPhrase][data-n="0"]')
await wait(()=>pending!==null)
player.native.pause()
const first=player.loop[0]
note.push({loop:player.loop,speed:player.speed})
let loopCursor=f/fps,totalCycles=player.cycles
await go(34.28,t=>{
 runClock(first+Math.max(0,(t-loopCursor)*player.speed))
 if(player.cycles!==totalCycles){loopCursor=t;totalCycles=player.cycles}
})
check(player.playing&&Math.abs(player.t-first)<.45&&player.cycles===1,'循环返回起点')
stop()
await go(34.7)
target('!library')
await go(35.69)
target('[data-do=study][data-n="3"]')
await go(36.22)
target('[data-mode=lead]')
lab.seek(0)
player.setSpeed(1)
await go(36.82)
// Route a synthesised practice signal to Web Audio, never to a physical mic.
listener.open=async()=>{
 listener.close()
 const ctx=await player.wake()
 listener.source=ctx.createGain()
 listener.connect(listener.source)
 return true
}
target('!listen');await wait(()=>lab.waiting)
const testTone=async(p,noMove=false)=>{
 const ctx=player.ctx,at=ctx.currentTime
 const source=ctx.createBufferSource(),gain=ctx.createGain()
 const key=Math.round(p/2)*2
 source.buffer=await player.loadSample(p)
 source.playbackRate.value=2**((p-key)/12)
 gain.gain.value=.88
 source.connect(gain).connect(listener.source)
 const current=player.t
 listening.push([f,p,current,noMove])
 source.start()
 if(noMove)await sleep(465)
 else await wait(()=>player.t!==current,1150)
 source.stop();source.disconnect();gain.disconnect();await sleep(185)
 if(noMove)check(current===player.t,'错音保持当前位置')
 else check(current!==player.t,'正确音前进')
}
await go(37.41)
await testTone(65,true)
await go(38.26)
for(let j=0;j<5;j++){
 await testTone(Math.max(...listener.targets))
 await go(38.9+j*.56)
}
target('!endListen')
await go(42.29)
target('!dismiss')
await go(42.75)
target('!export')
await go(44.02)
target('[data-do=doExport][data-n="pdf"]')
await wait(()=>queue.some(m=>m.type==='exported'&&m.ok))
await go(45)
note.push({f,points,beats,listening})

