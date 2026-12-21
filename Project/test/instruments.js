// Every instrument opens its featured song, renders each practice mode,
// shows its chord panel and note editor, and exports all score formats.
lab.player.volume(0)
const shots=[]
for(const k of [3,'piano','violin','ukulele']){
  lab.study(k,true)
  await wait(()=>lab.doc&&(k===3?lab.doc.study===3:lab.doc.instrument===k),8000)
  const inst=k===3?'guitar':k
  check(document.body.dataset.inst===inst,inst+' 主题')
  await wait(()=>lab.neck?.el.dataset.render===(k===3?'sculta':'board'),8000)
  for(const b of [...document.querySelectorAll('#modes [data-mode]')].map(b=>b.dataset.mode)){
    click('#modes [data-mode="'+b+'"]')
    await wait(()=>lab.mode===b&&lab.track.length>0)
    lab.seek(lab.track[Math.min(lab.track.length-1,12)].t)
    await shot(inst+'-'+b,260)
    check(lab.track.length>0&&!sel('#leftTip').textContent.includes('undefined'),inst+' '+b+' 手位提示')
    shots.push([inst,b,lab.track.length])
  }
  click('!chord');await shot(inst+'-chord',200);click('!hide')
  click('!edit');lab.selectNote(3,inst==='piano'?lab.track[3].notes[0].k:lab.track[3].notes[0].s);await shot(inst+'-note',220);click('!hide');click('!edit')
  if(inst!=='guitar'){
    for(const kind of ['pdf','musicxml','mid','txt','fretflow']){
      const j=queue.length
      click('!export');click('[data-do=doExport][data-n="'+kind+'"]')
      await wait(()=>queue.slice(j).some(m=>m.type==='exported'||m.type==='error'),25000)
      check(queue.slice(j).some(m=>m.type==='exported'&&m.ok),inst+' 导出 '+kind)
    }
  }
}
click('!instrument');await shot('instruments',300);click('!dismiss')
click('!library');await shot('library',300);click('!dismiss')
click('!ai');await shot('ai',300);click('!dismiss')
click('!importOptions');await shot('import',250);click('!dismiss')
lab.study(3,true)
note.push({shots})
