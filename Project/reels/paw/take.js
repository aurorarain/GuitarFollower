// Capture the actual built-in part on a deterministic 30 fps clock.
const id=@@ID@@, frames=@@FRAMES@@
const {player}=lab
const P=await import('./paw.js')
player.volume(0)
Object.assign(lab.prefs,{preview:true,plucking:true,label:'finger'})
lab.study(P.pawKey(id),true)
await wait(()=>lab.doc.instrument===id&&lab.mode===P.PAW_MODES[id]&&lab.track.length>0)
await wait(()=>lab.neck?.el.dataset.render===(id==='guitar'?'sculta':'board'),16000)
await document.fonts.ready
await sleep(330)
const rect=q=>{const b=sel(q).getBoundingClientRect();return [b.x,b.y,b.width,b.height].map(x=>Math.round(x*devicePixelRatio))}
note.push({id,rects:Object.fromEntries(['#stage','#title','#chord','#leftTip','.sheetBar','#pulses','#source'].map(k=>[k,rect(k)])),
  size:[innerWidth,innerHeight],dpr:devicePixelRatio,score:lab.track})
const raf=requestAnimationFrame.bind(window)
const now=performance.now.bind(performance)
let clock=1e6
performance.now=()=>clock
window.requestAnimationFrame=cb=>raf(()=>cb(clock))
const ready=()=>new Promise(r=>raf(()=>raf(r)))
player.playing=true
let last=-5000
const start=now()
for(const k of frames){
  const t=k/30
  clock=1e6+t*1000
  player.t=t
  if(k!==last+1)lab.tick(false)
  lab.tick(true)
  await ready()
  const name='f'+String(k).padStart(5,'0'),a=queue.length
  msg('shot',{name,format:'jpg'})
  await wait(()=>queue.slice(a).some(x=>x.type==='captured'&&x.name===name),20000)
  last=k
}
player.playing=false
note.push({count:frames.length,elapsed:Math.round(now()-start)})