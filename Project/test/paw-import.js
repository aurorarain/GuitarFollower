// Use the actual five practice bundles and a short section of the mastered band.
lab.player.volume(0)
const parts=@PROJECTS@
const M=await import('./music.js'),P=await import('./paw.js')
for(const [id,path] of Object.entries(parts)){
  const prev=lab.id
  msg('qaPick',{path})
  await wait(()=>lab.id!==prev&&lab.doc.instrument===id)
  check(lab.mode===P.PAW_MODES[id]&&lab.player.source==='band'&&lab.player.band.length===4,id+' 分谱打开合奏')
  check(JSON.stringify(lab.track)===JSON.stringify(P.pawPart(id).score),id+' 演奏与完整分谱一致')
  lab.seek(40)
  await lab.player.start();await wait(()=>lab.player.t>40.15)
  check(lab.player.voices.size>0&&lab.player.band.every(x=>x.next>0),id+' 在同一时间播放')
  lab.player.stop()
  await lab.player.setSource('minus')
  check(lab.player.band.every(x=>x.inst.id!==id),id+' 伴奏移除当前声部')
}
lab.study(3,true)
lab.prefs.importAs='piano'
click('!instrument');click('[data-do=pickInstrument][data-n=drums]')
click('!importOptions')
check(sel('[data-do=importAs][data-n=drums]').classList.contains('active'),'切到鼓组后按鼓组导入')
click('[data-do=importMode][data-n=mix]');click('!dismiss')
const j=queue.length
msg('qaPick',{path:@AUDIO@})
await wait(()=>queue.slice(j).some(m=>m.type==='score'||m.type==='error'),100000)
await wait(()=>lab.doc.draft&&lab.player.source==='guitar',6000)
check(M.validDoc(lab.doc)&&lab.doc.instrument==='drums'&&lab.mode==='kit'&&lab.doc.stem,'离线扒鼓并载入鼓组分轨')
check(lab.track.length>40&&Math.abs(lab.doc.bpm-122.5)<1&&sel('#contextText').textContent.includes('鼓谱初稿'),'分轨后提示人工核对鼓谱')
await shot('draft')
for(const name of ['original','backing','guitar','demo']){
  await lab.player.setSource(name);lab.seek(0)
  await lab.player.start();await wait(()=>lab.player.t>.25)
  check(lab.player.playing&&lab.player.source===name,'鼓组工程播放 '+name)
  lab.player.stop()
}
lab.applyMode('cymbals')
check(lab.track.length>20&&lab.track.every(e=>e.notes.every(n=>n.k===42)),'从初稿单练镲片')
lab.applyMode('kit')
lab.save()
await shot('kit-imported')