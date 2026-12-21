check(!navigator.onLine,'断网模拟启动')
check(lab.doc.study===3&&lab.mode==='strum','新曲库默认曲目与弹唱模式')
lab.player.volume(0)
click('!play');await wait(()=>lab.player.t>.4);click('!play')
check(lab.player.t>.38,'示范琴离线播放')
click('!importOptions');click('[data-do=importMode][data-n=mix]');click('!importPick')
await wait(()=>sel('#progress'))
await wait(()=>queue.some(m=>m.type==='progress'),8000)
click('!cancel')
await wait(()=>queue.some(m=>m.type==='cancelled'),6000)
check(lab.id==='demo'&&!sel('#modal[open]'),'取消分轨后保留原曲')
queue.length=0
click('!importOptions');click('[data-do=importMode][data-n=mix]');input('#startTime','00:02');input('#endTime','00:17');click('!importPick')
await wait(()=>sel('#modal[open] #progress'))
await shot('importing')
await wait(()=>queue.some(m=>m.type==='score'||m.type==='error'),90000)
note.push(queue.filter(m=>m.type==='error'))
await wait(()=>lab.id!=='demo'&&lab.player.source!=='demo',4000)
check(lab.doc.notes.length>12&&lab.doc.stem,'视频解码、吉他分离与识谱')
check(Math.abs(lab.doc.duration-15)<.06&&lab.doc.sourceStart===2,'只分析所选区间')
note.push([lab.doc.duration,lab.doc.bpm,lab.doc.notes.length,lab.doc.stemDb,lab.doc.warning])
for(const k of ['guitar','backing','original','demo']){
 await lab.player.setSource(k);lab.player.seek(.09);await lab.player.start();await wait(()=>lab.player.t>.48);lab.player.stop()
 check(lab.player.source===k&&lab.player.t>.45,'播放 '+k)
}
click('!source');await shot('tracks');click('!hide');lab.save()
for(const kind of ['backing','guitar','fretflow']){
 let len=queue.length
 click('!export');click('[data-do=doExport][data-n='+kind+']')
 await wait(()=>queue.slice(len).some(m=>['exported','error'].includes(m.type)),6000)
 check(queue.slice(len).some(m=>m.type==='exported'&&m.ok),'导出 '+kind)
}
note.push({id:lab.id})

