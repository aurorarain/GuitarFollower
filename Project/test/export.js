const name=MODE
lab.study(STUDY);lab.applyMode(name)
lab.player.volume(0)
for(let kind of ['pdf','musicxml','mid','txt','fretflow']){
 const start=queue.length
 click('!export');click('[data-do=doExport][data-n='+kind+']')
 await wait(()=>queue.slice(start).some(m=>m.type==='exported'||m.type==='error'),9500)
 check(queue.slice(start).some(m=>m.type==='exported'&&m.ok),name+' · '+kind)
}
note.push({m:name,study:lab.doc.study,events:lab.track.length,count:lab.track.reduce((a,e)=>a+e.notes.length,0)})
