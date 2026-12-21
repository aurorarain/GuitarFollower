// Frame-exact capture of one featured song in the real FretFlow window.
// Time is virtual: performance.now() follows the frame clock, so string
// glows, falling notes and the playhead match the rendered soundtrack.
const STUDY=@@STUDY@@,MODE=@@MODE@@,FPS=30,INTRO=@@INTRO@@,BEGIN=@@BEGIN@@,END=@@END@@
const {player,timeline}=lab
player.volume(0)
lab.prefs.preview=true;lab.prefs.plucking=true;lab.prefs.label='finger'
lab.study(STUDY,true)
await wait(()=>lab.doc&&lab.doc.instrument===STUDY)
lab.applyMode(MODE)
await wait(()=>lab.mode===MODE&&lab.track.length>0)
await wait(()=>lab.neck?.el.dataset.render==='board')
await sleep(300)
const doc=lab.doc,track=lab.track
let clock=1e6
const realNow=performance.now.bind(performance)
performance.now=()=>clock
const ready=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
const capture=async name=>{const start=queue.length;msg('shot',{name,format:'jpg'});await wait(()=>queue.slice(start).some(x=>x.type==='captured'&&x.name===name),20000)}
if(BEGIN===0)note.push({doc:{title:doc.title,instrument:doc.instrument,bpm:doc.bpm,meter:doc.meter,duration:doc.duration,key:doc.key,capo:doc.capo},
  track:track.map(e=>({t:e.t,tech:e.tech||'',notes:e.notes.map(n=>({s:n.s,f:n.f,k:n.k,h:n.h,d:n.d,v:n.v}))})),tone:player.tone,
  open:Object.values(document.body.dataset),dpr:devicePixelRatio,size:[innerWidth,innerHeight]})
const stamp=realNow()
let wasPlaying=null
for(let k=BEGIN;k<END;k++){
  const T=k/FPS,t=Math.min(doc.duration,Math.max(0,T-INTRO))
  clock=1e6+T*1000
  const playing=T>=INTRO&&t<doc.duration-.001
  player.playing=playing
  player.t=t
  if(playing!==wasPlaying){lab.tick(false);wasPlaying=playing}
  lab.tick(true)
  await ready()
  await capture('f'+String(k).padStart(5,'0'))
}
player.playing=false
note.push({begin:BEGIN,end:END,ms:Math.round(realNow()-stamp)})
