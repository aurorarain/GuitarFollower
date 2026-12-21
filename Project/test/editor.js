const {player}=lab
player.volume(0)
check(lab.doc.study===3&&lab.mode==='strum','默认进入副歌弹唱')
await shot('home')
click('!chord');await shot('diagram');click('!hide')
click('[data-mode=lead]');lab.seek(0);click('!edit')
lab.selectNote(0,3);await shot('pos')
const tone=n=>[0,64,59,55,50,45,40][n.s]+n.f+lab.doc.capo
const initial=tone(lab.track[0].notes[0])
click('[data-do=samePitch][data-n="4"]');check(+sel('#fret').value===5,'G 弦空弦换到四弦五品')
click('!saveNote')
check(lab.track[0].notes[0].s===4&&tone(lab.track[0].notes[0])===initial,'同音换弦保持实际音高')
click('!undo');check(lab.track[0].notes[0].s===3,'撤销换弦')
click('[data-mode=strum]');click('!edit');lab.selectNote(0,5);input('#fret','3')
click('!saveNote');check(!lab.track[0].suggested,'改谱后使用手动品位')
click('!undo')
lab.prefs.analysis='direct';msg('qaPick',{path:'@VIDEO@'})
await wait(()=>lab.id!=='demo'&&player.source==='original',20000)
check(lab.mode==='finger','新导入曲直接进入指弹原谱')
const todo=()=>lab.track.reduce((k,e)=>k+e.notes.filter(n=>n.c<.54).length+(e.omitted?1:0),0)
let left=todo()
check(left>0,'发现低置信音符')
click('!review');await shot('review')
note.push({pending:left,omitted:lab.track.filter(e=>e.omitted).map(e=>e.t)});let advances=0
while(advances<50&&!sel('#float').hidden&&sel('[data-do=reviewNext]')){
 click('!reviewNext');advances++
 check(todo()<left,'确认后减少待核对音')
 left=todo()
}
check(left===0&&sel('#float').hidden,'可以逐个核对到底')
click('[data-mode=lead]');lab.save()
const id=lab.id
click('!library');click('[data-do=study][data-n="0"]');click('!library')
await wait(()=>sel('[data-do=open][data-n="'+id+'"]'))
click('[data-do=open][data-n="'+id+'"]');await wait(()=>lab.id===id&&player.source==='original')
check(lab.mode==='lead','重新打开恢复上次练法')
click('[data-mode=finger]');check(todo()===0,'重新打开保留核对结果')

