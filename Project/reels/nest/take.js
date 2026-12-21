// Capture one layer of 弦境扒万物 #01 in the real FretFlow window, frame by
// frame on a virtual clock. Frame k shows song time k/FPS.
//@@SONG@@
const INST=@@INST@@,FPS=30,BEGIN=@@BEGIN@@,END=@@END@@
const M=await import('./music.js')
const {player}=lab
player.volume(0)
lab.prefs.preview=true;lab.prefs.plucking=true;lab.prefs.label='finger'
const doc=buildSong(M,INST),P=SONG.parts[INST]
check(M.validDoc(doc),INST+' 曲谱有效')
await lab.load(doc,'demo')
await wait(()=>lab.doc?.title===doc.title)
lab.applyMode(P.mode)
await wait(()=>lab.mode===P.mode&&lab.track.length>0)
await wait(()=>lab.neck?.el.dataset.render===(INST==='guitar'?'sculta':'board'),15000)
// The four mode buttons become 唱 / 跳 / rap / 篮球, the import button becomes "ji".
const labels=['唱','跳','rap','篮球']
sel('#modes').innerHTML=labels.map(l=>'<button class="'+(l===P.label?'active':'')+'" data-nest="'+l+'" style="font-size:17px;font-weight:800;letter-spacing:.06em">'+l+'</button>').join('')
const pick=sel('[data-do=pick]');pick.innerHTML='<span style="font-size:20px;font-weight:900;letter-spacing:.04em">ji</span>';pick.style.minWidth='84px'
sel('[data-do=importOptions]').style.display='none'
sel('#instrument').style.display='none'
await sleep(250)
// performance.now() and animation timestamps both follow the frame clock.
let clock=1e6
const realNow=performance.now.bind(performance)
performance.now=()=>clock
const raf=window.requestAnimationFrame.bind(window)
window.requestAnimationFrame=cb=>raf(()=>cb(performance.now()))
const ready=()=>new Promise(r=>raf(()=>raf(r)))
const capture=async name=>{const start=queue.length;msg('shot',{name,format:'jpg'});await wait(()=>queue.slice(start).some(x=>x.type==='captured'&&x.name===name),20000)}
const rect=q=>{const b=sel(q).getBoundingClientRect();return [b.left,b.top,b.width,b.height].map(v=>+(v*devicePixelRatio).toFixed(1))}
if(BEGIN===0||BEGIN===Math.round(P.entry*4*60/SONG.bpm*FPS)){
  const buttons=Object.fromEntries(labels.map(l=>[l,rect('[data-nest="'+l+'"]')]));buttons.ji=rect('[data-do=pick]')
  note.push({inst:INST,doc:{title:doc.title,instrument:INST,bpm:doc.bpm,meter:4,duration:doc.duration,key:doc.key,capo:0},
    track:lab.track.map(e=>({t:e.t,tech:e.tech||'',notes:e.notes.map(n=>({s:n.s,f:n.f,k:n.k,h:n.h,d:n.d,v:n.v}))})),
    tone:player.tone,buttons,size:[innerWidth,innerHeight],dpr:devicePixelRatio})
  // Idle frame of this layer for the spoken intro; the violin also gives layer ①, titled "ji".
  player.playing=false;player.t=0;lab.tick(false);lab.tick(true);await ready()
  await capture('still-'+INST)
  if(INST==='violin'){
    sel('#title').textContent='第 ① 层 · ji'
    sel('#modes').querySelectorAll('button').forEach(b=>b.classList.remove('active'))
    await ready();await capture('still')
    sel('#title').textContent=doc.title
    sel('[data-nest="'+P.label+'"]').classList.add('active')
  }
}const stamp=realNow()
let was=null
for(let k=BEGIN;k<END;k++){
  const t=Math.min(doc.duration,k/FPS)
  clock=1e6+t*1000
  const playing=t<doc.duration-.001
  player.playing=playing;player.t=t
  if(playing!==was){lab.tick(false);was=playing}
  lab.tick(true)
  await ready()
  await capture('f'+String(k).padStart(5,'0'))
}
player.playing=false
note.push({begin:BEGIN,end:END,ms:Math.round(realNow()-stamp)})
