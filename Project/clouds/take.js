// Uses the shipped WebView2 app. Test mode feeds a local WAV path in place
// of Windows' picker and keeps the camera clock separate from encode time.
const {player,neck,timeline}=lab
const R=30, ticks=[], steps=[], evidence=[], stage=[], positions=[]
const rect = q=>{
  let e=typeof q==='string'?sel(q.startsWith('!')?'[data-do="'+q.slice(1)+'"]':q):q
  if(!e) return null
  const b=e.getBoundingClientRect()
  return [b.left,b.top,b.width,b.height].map(x=>Math.round(x*devicePixelRatio*100)/100)
}
const measure = () => Object.fromEntries(['#topbar','#stage','#handBar','#sheet','#tab','#overview','#wave','footer','#float','#modal','#chord','#play','.importGroup','!review','!split','!loop','!practice','!speed','#contextText'].map(q=>[q,rect(q)]))
const log = (id,extra={})=>{
  steps.push({id,rects:measure(),t:player.t,speed:player.speed,loop:player.loop,mode:lab.mode, ...extra})
}
const cap = async(id,delay=65,extra={})=>{await shot(id,delay);log(id,extra)}
const position=(id,q)=>{
  const bb=rect(q)
  if(!bb||!bb[2])throw Error('control is not visible '+q)
  positions.push({id,q,box:bb})
}
const tap=(id,q)=>{position(id,q);click(q)}
const ready = () => new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
const progress=ev=>{
  if(ev.data.type==='progress')stage.push([Math.round(performance.now()-zero),ev.data.percent,ev.data.detail])
}
const pitch=n=>[0,64,59,55,50,45,40][n.s]+n.f
await player.wake()
player.master.gain.value=0;player.native.muted=true
const oldStep=player.step.bind(player)
let running=null
player.step=gen=>{running=gen}
const play=async()=>{
  running=null
  click('!play')
  await wait(()=>running!=null)
  player.native.pause()
}
const stop=()=>{if(player.playing)click('!play')}
// Sample the real player at a known time, preserving the guitar and A/B code.
const jump = t=>{
  player.native.pause();player.native.currentTime=t
  oldStep(player.playGen);cancelAnimationFrame(player.raf)
}
async function record(id,k,t){
  jump(t)
  await ready()
  const name=id+String(k).padStart(4,'0')
  await shot(name,0)
  const n=lab.track[timeline.index]
  ticks.push([name,+player.t.toFixed(5),+player.speed.toFixed(4),timeline.index,player.cycles,Math.round((timeline.origin+timeline.pps*player.t+timeline.tab.getBoundingClientRect().left)*devicePixelRatio),n?.notes.map(pitch)])
}
const exportAs=async(kind)=>{
 const j=queue.length
 click('!export');click('[data-do=doExport][data-n="'+kind+'"]')
 await wait(()=>queue.slice(j).some(m=>m.type==='exported'||m.type==='error'),25000)
 check(queue.slice(j).some(m=>m.type==='exported'&&m.ok),'导出 '+kind)
}
const info = ()=>({title:lab.doc.title,seconds:lab.doc.duration,beats:lab.doc.bpm,key:lab.doc.key,offset:lab.doc.offset,notes:lab.doc.notes.length,attacks:lab.track.length,segments:lab.doc.segments.length,warning:sel('.review')?.textContent,source:player.source,builtin:lab.doc.builtin||false,model:neck.el.dataset.render})
const header={viewport:[innerWidth,innerHeight],scale:devicePixelRatio,model:neck.el.dataset.render}
check(header.model==='sculta','三维琴加载')
lab.study(1);lab.applyMode('finger')
await cap('studio',380)
tap('studio','!importOptions');await cap('import',165)
tap('import','[data-do=importMode][data-n="direct"]');await cap('direct',220)
check(!sel('#startTime').value&&!sel('#endTime').value&&lab.prefs.analysis==='direct','整首处理 · 清晰吉他')
let zero=performance.now()
chrome.webview.addEventListener('message',progress)
tap('direct','!importPick')
await wait(()=>sel('#progress'),4500)
const importFrames=[]
let frameNo=0
while(lab.id==='demo'&&performance.now()-zero<115000){
  if(!sel('#progress'))break
  const file='job'+String(frameNo++).padStart(3,'0')
  const frame=[file,Math.round(performance.now()-zero),sel('#percent')?.innerText,sel('#phase')?.innerText]
  await shot(file,1);importFrames.push(frame)
}
await wait(()=>lab.player.source==='original'&&lab.id!=='demo',20000)
const elapsed=Math.round(performance.now()-zero)
chrome.webview.removeEventListener('message',progress)
const initial=info()
check(initial.title==='流行的云'&&initial.seconds===250&&initial.key==='D'&&initial.beats===72,'完整 WAV 的实际分析结果')
check(!initial.builtin&&lab.mode==='finger'&&stage.at(-1)[1]===100,'离线引擎完成，进入指弹')
await cap('analyzed',290,{initial})
await exportAs('fretflow')
await sleep(2550);await cap('idle',55)
position('idle','!play')
await play()
for(let k=0;k<200;k++)await record('play',k,k/R)
stop()
lab.seek(2*240/72);await cap('paused')
key('Home');await cap('home')
tap('home','!review');await cap('review',220)
const first=player.t
const editorPitch=()=>Number(sel('#fret').value)+[0,64,59,55,50,45,40][Number(sel('#string').value)]
check(Math.abs(first-1.69)<.05&&editorPitch()===43,'跳到首个被误作新拨弦的低音 G2')
const level=player.level
player.level=0
tap('review','!audition');await cap('audition',305)
await sleep(1030)
player.level=level
const subtract=async(label)=>{
  const t=player.t,p=editorPitch()
  const count=lab.track.flatMap(e=>e.notes).length
  tap(label,'!deleteNote')
  check(lab.track.flatMap(e=>e.notes).length===count-1,'删除重复起音 '+t+'s MIDI '+p)
  evidence.push([t,p,lab.track.flatMap(e=>e.notes).length])
}
await subtract('audition')
await cap('clean1',145)
let i=1
for(const [t,p] of [[1.6963,50],[2.5279,57],[3.3595,52],[5.0227,54]]){
  const k=lab.track.findIndex(e=>Math.abs(e.t-t)<.055&&e.notes.some(n=>pitch(n)===p))
  if(k<0)throw Error('Expected note not found '+t+':'+p)
  const note=lab.track[k].notes.find(n=>pitch(n)===p)
  const cell=timeline.targets.find(x=>x.i===k&&x.s===note.s)
  if(cell){
     const r=timeline.tab.getBoundingClientRect()
     const x=(r.left+cell.x)*devicePixelRatio,y=(r.top+cell.y)*devicePixelRatio
     positions.push({id:'clean'+i,q:'tab-note',box:[x-14,y-14,28,28]})
  }
  lab.selectNote(k,note.s)
  i++;await cap('fix'+i,175)
  await subtract('fix'+i)
  await cap('clean'+i,130)
}
click('!edit')
lab.seek(2*240/72);await cap('beforeSplit',160)
tap('beforeSplit','!split');await cap('split',180)
check(lab.doc.segments.length===initial.segments+1,'第一乐句拆成两段')
key('Home');await cap('head',95)
tap('head','!loop')
await cap('loop',110)
check(Math.abs(player.loop[0])<.0001&&Math.abs(player.loop[1]-6.6667)<.001,'循环开头两小节')
tap('loop','!speed');await cap('rates',180)
if(!lab.prefs.ramp)tap('rates','[data-pref=ramp]')
await cap('ramp',170)
tap('ramp','[data-do=rate][data-n="0.75"]')
check(player.speed===.75&&player.ramp,'从 75% 开始并逐轮提速')
await sleep(1750);await cap('go',125)
position('go','!play')
await play()
const n1=267,n2=250
for(let k=0;k<n1;k++)await record('slow',k,k*.75/R)
await record('fast',0,player.loop[1])
check(player.cycles===1&&player.speed===.8,'实际回到 A 点并提速至 80%')
for(let k=1;k<n2;k++)await record('fast',k,k*.8/R)
stop()
await cap('done',140)
tap('done','!export');await cap('export',190)
click('!dismiss')
lab.save()
note.push({header,initial,stage,elapsed,importFrames,steps,positions,ticks,evidence,n1,n2,final:info()})
