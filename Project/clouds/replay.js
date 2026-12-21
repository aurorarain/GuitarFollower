// Capture the *separately checked* performance. The long take must be
// distinguishable from the direct .wav import performed by take.js.
const {player,neck,timeline}=lab
const begin=@@BEGIN@@,stopAt=@@END@@
const first=begin===0
let ticks=[]
await player.wake()
player.master.gain.value=0;player.native.muted=true
const rr=q=>{let b=sel(q).getBoundingClientRect();return [b.left,b.top,b.width,b.height].map(x=>+(x*devicePixelRatio).toFixed(3))}
const take=(name,delay=170)=>shot(name,delay)
const ready=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
if(first){lab.study(0);lab.applyMode('finger')}
click('!pick')
await wait(()=>lab.id!=='demo'&&player.source==='original'&&player.native.readyState>=1,30000)
const count=lab.track.flatMap(e=>e.notes).length
const sizes=Object.fromEntries(['#topbar','.songRow','#stage','#handBar','#sheet','#tab','#overview','#wave','footer','#play','#chord','#parts'].map(q=>[q,rr(q)]))
const details={shape:[innerWidth,innerHeight],dpr:devicePixelRatio,model:neck.el.dataset.render,source:player.source,actualSeconds:player.native.duration,seconds:lab.doc.duration,mode:lab.mode,notes:count,events:lab.track.length,segments:lab.doc.segments.length,pins:lab.doc.pins.length,sizes}
check(lab.doc.title==='流行的云'&&lab.mode==='finger'&&count===794&&lab.doc.bpm===72,'导入全曲标准调弦工程')
check(neck.el.dataset.render==='sculta'&&Math.abs(player.native.duration-250)<.08,'三维指板与整首原声')
if(first){
  await take('ready',450)
  click('[data-mode=lead]');check(lab.track.length===442&&lab.track.every(e=>e.notes.length===1),'完整单音练习');await take('lead')
  click('[data-mode=strum]');check(lab.track.length===450&&lab.track[0].tech==='↓','弹唱节奏与和弦');await take('strum')
  click('[data-mode=finger]')
  click('!practice');await take('saved',220)
  input('#practiceSpeed','75','change')
  click('[data-do=playPin][data-n="0"]')
  await wait(()=>player.playing&&player.t>.41)
  check(player.speed===.75&&player.loop[1]===6.6667,'实时时钟播放收藏的两小节')
  click('!play');click('!loop')
  player.setSpeed(1);lab.seek(0)
  for(const kind of ['pdf','musicxml','mid','txt','fretflow']){
    const j=queue.length
    click('!export');click('[data-do=doExport][data-n="'+kind+'"]')
    await wait(()=>queue.slice(j).some(m=>m.type==='exported'||m.type==='error'),25000)
    check(queue.slice(j).some(m=>m.type==='exported'&&m.ok),'导出 '+kind)
  }
  await sleep(2650)
}
const old=player.step.bind(player)
let started=false
player.step=()=>{started=true}
lab.seek(begin/30)
click('!play');await wait(()=>started,10000);player.native.pause()
const stamp=performance.now()
for(let k=begin;k<stopAt;k++){
  const t=k/30
  player.native.pause()
  player.native.currentTime=t
  old(player.playGen)
  cancelAnimationFrame(player.raf)
  // Record the actual compositor. All markers, including outlined next
  // notes, are drawn by FretFlow.
  await ready()
  const name='f'+String(k).padStart(4,'0')
  await shot(name,0)
  const evt=lab.track[timeline.index]
  ticks.push([k,+player.t.toFixed(5),timeline.index,Math.round((timeline.origin+timeline.pps*player.t)*devicePixelRatio),player.playing?1:0])
  if(k%150===0){
    check(player.playing&&Math.abs(t-player.t)<.002,'逐帧定位 '+k)
    if(neck.el.dataset.render!=='sculta'||lab.mode!=='finger')throw Error('renderer changed @'+k)
  }
}
player.stop()
note.push({initial:details,header:{scale:devicePixelRatio},ticks,begin,end:stopAt,ms:Math.round(performance.now()-stamp)})
