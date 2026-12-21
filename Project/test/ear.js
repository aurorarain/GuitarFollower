const {player,listener}=lab
lab.study(3);lab.applyMode('lead')
await player.wake();player.volume(0)
listener.open=async()=>{
 listener.close()
 const ctx=await player.wake()
 listener.source=ctx.createGain()
 listener.connect(listener.source)
 return true
}
const act=async (ds,time,volume=.86)=>{
 const ctx=player.ctx
 const sources=await Promise.all(ds.map(async p=>{
    const bu=ctx.createBufferSource(),g=ctx.createGain()
    const k=Math.round(p/2)*2
    bu.buffer=await player.loadSample(p)
    bu.playbackRate.value=2**((p-k)/12)
    g.gain.value=volume/Math.sqrt(ds.length)
    bu.connect(g).connect(listener.source)
    return bu
 }))
 const at=ctx.currentTime+.01
 sources.forEach(s=>s.start(at))
 await sleep(time)
 for(const s of sources){s.stop();s.disconnect()}
 await sleep(201)
}
click('!listen');await wait(()=>lab.waiting)
const begin=player.t
await act([65],540)
check(player.t===begin,'错音不推进')
await act([56],1090)
note.push([player.t,lab.track[1].t])
check(player.t===lab.track[1].t,'持续同一个音只前进一步')
await act([56],415)
check(player.t===lab.track[2].t,'再次拨相同音能通过')
key(' ')
check(player.t===lab.track[3].t,'空格跳过')
click('!endListen')
check(!lab.waiting&&!listener.stream&&!listener.source&&!listener.an,'结束跟练停止收音')
check(sel('#modal').textContent.includes('可复练')&&sel('[data-do=practiceMiss]'),'失误标记与重练')
click('!practiceMiss');check(!!player.loop,'打开失误区间')
click('!loop');lab.applyMode('strum');lab.seek(0);lab.prefs.strict=true
click('!listen');await wait(()=>lab.waiting)
const t=player.t,ps=listener.targets.slice()
note.push(ps)
await act([Math.max(...ps)],480)
check(player.t===t,'和弦严格模式拒绝单独高音')
await act(ps,515)
check(player.t===lab.track[1].t,'和弦严格模式可通过六弦齐奏')
click('!endListen');click('!dismiss')
lab.prefs.strict=false;lab.seek(0)
click('!listen');await wait(()=>lab.waiting)
await act([Math.max(...listener.targets)],427)
check(player.t===lab.track[1].t,'流畅模式只弹最高音也可通过')
click('!endListen');click('!dismiss')
click('!tune');await wait(()=>listener.an)
await act([45],340)
note.push(sel('#tuneName').textContent,sel('#tuneFreq').textContent)
check(sel('#tuneName').textContent==='A2','调音器识别五弦空弦')
click('!dismiss')
check(!listener.an&&!listener.source,'关闭调音器停止收音')
