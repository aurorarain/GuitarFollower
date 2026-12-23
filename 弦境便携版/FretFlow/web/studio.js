import {DRUMS,DRUM,HATS,drumNote,padName,padLabel,syncDrums} from './drums.js'
import {icon,icons} from './icons.js'
import {createTrack,chordChoices,shape,transpose,suggestCapo,assignFingers,fmt,fmtMeasure,OPEN,MODES,TECH,FINGERS,PIANO_FINGERS,strumNames,pianoNames,floorIdx,ceilIdx,midi,pitch,round,clamp,rightHand,rightFingers,validDoc,practicePhrases,INSTRUMENTS,ORDER,INST,STRINGS,FRETS,useInstrument,chordTones,pianoFingers,isBlack} from './music.js'
import {pawPart,pawKey,pawId,isPaw,PAW_MODES} from './paw.js'
import {featuredSong,featured} from './songs.js'
import {Board} from './board.js'
import {demo,demoNames} from './demo.js'
import {cover} from './cover.js'
import {Player,Listener,sources} from './audio.js'
import {Instrument} from './instrument.js'
import {Tab} from './tab.js'
import {Neck} from './neck.js'
import {exportScore} from './export.js'

const $=s=>document.querySelector(s)
const $$=s=>[...document.querySelectorAll(s)]
const by=a=>$('[data-do="'+a+'"]')
const esc=t=>String(t??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[m])
const get=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}}
const put=(key,value)=>localStorage.setItem(key,JSON.stringify(value))
const modal=$('#modal'),pop=$('#float')
const prefs={label:'finger',plucking:true,mirror:false,flat:false,preview:true,picking:true,strict:false,volume:.78,
  mode:'strum',analysis:'mix',tone:'steel',zoom:1,ramp:false,autoloop:false,tones:{},...get('preferences',{})}
prefs.tones??={}
const media=matchMedia('(prefers-reduced-motion: reduce)')
let doc,id,mode=prefs.mode,track=[],editing=false,editIndex=-1,editString=1
let dirty=false,saveDelay,library=[],markerA=null,markerB=null,waiting=false,tuner=false,prevIndex=-2
let prevChord=-2,prevBeat=-1,prevSegment=-2,lastClock='',prevBar=-2,toastTimer,progress=false
let busyFile='',popupKey='',pendingImport={start:0,end:0},unmuted=.78,listenIndex=0,listenErrors=0
let mistakes=new Set(),recordedError=-1,sessionCount=0
const undoStack=[],redoStack=[]
const controls={}

function toast(message,timeout=2400){
  clearTimeout(toastTimer)
  $('#toast').textContent=message;$('#toast').classList.add('show')
  toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),timeout)
}
function warn(message){
  if(modal.open||progress){progress=false;dialog('处理提示','<p>'+esc(message)+'</p><div class="btns"><button class="primary" data-do="dismiss">知道了</button></div>')}
  else toast(message,4100)
}
function prefsSave(){put('preferences',prefs)}
function save(){
  clearTimeout(saveDelay)
  if(!doc||!dirty)return
  try{
    if(id==='demo')put('study'+(doc.study??0),doc)
    else send('save',{id,title:doc.title,bpm:doc.bpm,duration:doc.duration,instrument:INST.id,content:JSON.stringify(doc)})
    dirty=false
  }catch(e){toast('自动保存失败，建议导出工程。')}
}
function schedule(){
  dirty=true
  clearTimeout(saveDelay);saveDelay=setTimeout(save,320)
}
function remember(){
  undoStack.push(JSON.stringify({doc,mode,t:player.t,loop:player.loop}))
  while(undoStack.length>35||undoStack.length>1&&undoStack.reduce((sum,s)=>sum+s.length,0)>12582912)undoStack.shift()
  redoStack.length=0
}
function history(from,to){
  if(!from.length)return
  pause();hide()
  to.push(JSON.stringify({doc,mode,t:player.t,loop:player.loop}))
  const state=JSON.parse(from.pop())
  doc=state.doc;mode=state.mode;player.doc=doc;player.t=state.t
  setInstrument(doc.instrument);stageFor()
  player.loop=state.loop??null
  markerA=player.loop?.[0]??null;markerB=player.loop?.[1]??null
  applyMode(mode,true);schedule()
}
const player=new Player(tick,warn)
const listener=new Listener(player,heard)
const drumming=()=>INST.kind==='drums'
const padHits=new Set()
function strike(k,v=.88){
  if(!DRUM[k])return
  const n=drumNote(k,v)
  player.preview({notes:[n]});neck.pluck([n])
  if(!waiting)return
  const ev=track[listenIndex]
  if(!ev.notes.some(n=>n.k===k)){
    mistakes.add(listenIndex)
    $('#signal').textContent='再试一次 · '+DRUM[k].name
    return
  }
  padHits.add(k)
  if(ev.notes.every(n=>padHits.has(n.k))){
    sessionCount++;advance()
  }else target()
}
function onPick(n,right){
  if(drumming()){
    if(editing&&!right)return insertAt(player.t,n.k,0)
    strike(n.k);return
  }
  const keys=n.k!=null
  if(editing&&!right){
    const event=track[index()]
    const key=keys?n.k:n.s
    if(event&&Math.abs(event.t-player.t)<.06)writeNote(index(),key,keys?0:n.f)
    else insertAt(player.t,key,keys?0:n.f)
  }else{
    if(waiting||tuner)return
    const note=keys?{k:n.k,h:n.h,d:1.2}:n
    player.preview({notes:[note]});neck.pluck([note])
    toast(keys?pitch(n.k)+' · '+(n.h==='L'?'左手':'右手')+'区':stringName(n.s)+' '+(n.f?n.f+(INST.kind==='bow'?' 个半音':' 品'):'空弦')+' · '+pitch(midi(n,doc.capo)),1050)
  }
}
let guitarNeck=null,board=null,neck=null
const stringName=s=>INST.kind==='bow'?pitch(OPEN[s],false)+' 弦':s+' 弦'
function stageFor(){
  const stage=$('#stage')
  if(INST.id==='guitar'){
    if(!guitarNeck)guitarNeck=new Neck(stage,onPick)
    board?.show(false);stage.classList.remove('flat2d')
    stage.dataset.render=guitarNeck.model?'sculta':guitarNeck.fallback?'canvas':stage.dataset.render||''
    neck=guitarNeck;guitarNeck.resize()
  }else{
    if(!board)board=new Board(stage,onPick)
    stage.classList.add('flat2d');board.show(true);neck=board
    board.configure(doc,track)
  }
  if(drumming()){
    $('#hero').setAttribute('aria-label','架子鼓练习台')
    stage.setAttribute('aria-label','点击鼓件或按标记的字母键演奏')
    return
  }
  $('#hero').setAttribute('aria-label','模拟'+INST.name+(INST.kind==='keys'?'键盘':'指板'))
  stage.setAttribute('aria-label',INST.name+(INST.kind==='keys'?'键盘，点击琴键试听':'指板，点击琴弦试听'))
}
const timeline=new Tab($('#tab'),$('#wave'),{
  seek:t=>seek(t),note:(i,s,e)=>selectNote(i,s,e),add:(t,s,e)=>insertAt(t,s,0,e),pause:()=>pause(),
  loop:(a,b)=>setLoop(a,b),zoom:delta=>zoom(delta),string:s=>{if(drumming())strike(s);else if(!waiting&&INST.kind!=='keys')player.preview({notes:[{s,f:0}]})}
})
player.volume(prefs.volume)
player.tone=prefs.tone;player.ramp=prefs.ramp
timeline.zoom=prefs.zoom

function currentSegment(){return floorIdx(doc.segments,player.t+.001)}
function currentChord(){return floorIdx(doc.chords,player.t+.024)}
function index(){return waiting?listenIndex:floorIdx(track,player.t+.015)}
function nameChord(c){return c?transpose(c.name,-doc.capo):'—'}
function styled(name){
  const match=name.match(/^([A-G][#b]?)(m|maj|sus|add|dim)?(\d+)?(.*)$/)
  return match?esc(match[1]+(match[2]||''))+(match[3]?'<small>'+match[3]+'</small>':'')+esc(match[4]):esc(name)
}
function segRange(i=currentSegment()){
  return [doc.segments[i].t,doc.segments[i+1]?.t??doc.duration]
}
function applyMode(name,force=false){
  if(!Object.hasOwn(MODES,name))name=Object.keys(MODES)[0]
  pause();hide()
  doc.tracks??={}
  if(drumming()&&!doc.tracks.kit)doc.tracks.kit=createTrack(doc,'kit')
  if(drumming()&&name!=='kit'){
    // Part views are derived from the full kit, never serialized as stale copies.
    track=createTrack(doc,name)
    if(!track.length){toast('这份鼓谱没有该声部，已打开全鼓组。');name='kit'}
  }
  if(!doc.tracks[name]&&!drumming())doc.tracks[name]=createTrack(doc,name)
  if(!drumming()&&!doc.tracks[name].length){
    delete doc.tracks[name]
    if(name!=='strum'&&Object.hasOwn(MODES,'strum')){toast('当前音区没有可用指法，已切到'+MODES.strum);return applyMode('strum',true)}
    if(name!=='lead'&&Object.hasOwn(MODES,'lead')){toast('当前音区没有可用指法，已切到'+MODES.lead);return applyMode('lead',true)}
    toast('当前节拍偏移超出歌曲，请调整首拍');return
  }
  mode=name
  if(!drumming()||name==='kit')track=doc.tracks[name]
  player.track=track
  prefs.mode=mode;prefsSave()
  neck?.configure?.(doc,track)
  if(id!=='demo')put('songMode.'+id,mode)
  doc.practiceMode=mode
  mistakes=new Set();sessionCount=0;listenErrors=0
  if(!force||drumming()&&mode!=='kit')editing=false
  render()
}
async function load(score,newId,source=''){
  if(!validDoc(score)){warn('谱面不完整，无法打开。请检查工程或重新导入音视频。');return}
  save();pause();hide();dismiss()
  setInstrument(score.instrument)
  if(newId!=='demo'){
    const last=get('songMode.'+newId,score.practiceMode)
    mode=Object.hasOwn(MODES,last)?last:'finger'
  }
  doc=score;id=newId;track=[];prevIndex=-2;markerA=markerB=null;waiting=false
  stageFor()
  editing=false;dirty=false;undoStack.length=0;redoStack.length=0
  player.bind(doc,track,id)
  if(isPaw(doc)){
    player.source='band'
    player.band=ORDER.filter(k=>k!==INST.id).map(k=>{
      const saved=get('study'+pawKey(k))
      const part=isPaw(saved)&&saved.instrument===k&&validDoc(saved)?saved:pawPart(k)
      const play=part.tracks?.[PAW_MODES[k]]??part.score??pawPart(k).score
      const inst=INSTRUMENTS[k]
      return {inst,track:part.capo?play.map(e=>({...e,notes:e.notes.map(n=>({...n,f:n.f+part.capo}))})):play}
    })
  }
  put('lastSong',id);if(id==='demo')put('lastDemo',doc.study??0)
  applyMode(mode,true)
  if(newId!=='demo')schedule()
  if(doc.warning)toast(doc.warning,8000)
  else if(drumming()&&doc.draft)toast('鼓谱初稿 · 请对照原声核对鼓件和重叠的击打。',6500)
  if(!doc.builtin&&newId!=='demo'){
    try{await player.setSource(source||(doc.stem&&!doc.warning?'guitar':'original'))}
    catch(e){warn('未能读取伴随音轨，仍可播放示范琴。')}
  }
}
// Featured studies: 0–3 are the guitar studies, an instrument id is that
// instrument's featured song.
const studyKey=k=>/^\d$/.test(String(k))?+k:String(k)
function builtin(k){
  const previous=INST.id
  try{
    if(pawId(k))return pawPart(pawId(k))
    if(typeof k==='number')return demo(k)
    return featuredSong(k)
  }finally{useInstrument(previous)}
}
function switchPart(k){
  if(!Object.hasOwn(PAW_MODES,k))return
  const keep=isPaw(doc),t=player.t,loop=player.loop,source=player.source
  prefs.importAs=k
  study(pawKey(k),true)
  if(keep){
    if(['demo','band','minus'].includes(source))player.source=source
    if(loop)setLoop(...loop,false)
    player.seek(t)
  }
}
function partButtons(){
  return '<div class="segBtns bandParts">'+ORDER.map(k=>btn('partStudy',INSTRUMENTS[k].name,k,isPaw(doc)&&INST.id===k?'active':'','data-n="'+k+'"')).join('')+'</div>'
}
function study(i=3,choose=false){
  i=studyKey(i)
  if(typeof i==='number'?!demoNames[i]:!featured[i]&&!pawId(i))i=3
  save()
  const d=get('study'+i,null)
  if(pawId(i))mode=choose?PAW_MODES[pawId(i)]:d?.practiceMode||PAW_MODES[pawId(i)]
  else if(choose)mode=i===3?'strum':typeof i==='number'?'finger':Object.keys(INSTRUMENTS[i].modes)[0]
  load(d&&validDoc(d)?d:builtin(i),'demo')
}
function setInstrument(idName){
  useInstrument(idName)
  document.body.dataset.inst=INST.id
  player.tone=prefs.tones[INST.id]||(INST.id==='guitar'?prefs.tone:INST.tone)
  if(!INST.tones[player.tone])player.tone=INST.tone
  if(drumming())player.preparePart('drums',[]).catch(()=>warn('鼓组采样未能全部载入。'))
  $('#modes').innerHTML=Object.entries(MODES).map(([k,v])=>'<button data-mode="'+k+'">'+icon(INST.modeIcons[k]||'music-2',19)+esc(v)+'</button>').join('')
  $('#instrument').innerHTML=icon(INST.id==='guitar'?'guitar':INST.id,18)+'<span>'+esc(INST.name)+'</span>'+icon('chevron-down',14)
  $('#sheetName').textContent=INST.sheet
  by('tune').hidden=INST.kind==='keys'||drumming()
  $('#aiButton').hidden=drumming()
  $('#listen').innerHTML=icon(drumming()?'drum':'mic',18)+(drumming()?'敲击跟练':'听弹跟练')
  $('#listen').title=drumming()?'点按鼓垫或键盘，敲齐再前进  W':'开启麦克风，弹对再往下走  W'
  by('view').querySelector('span').textContent=drumming()?'鼓组':INST.kind==='keys'?'键盘':'指板'
  by('view').title=drumming()?'鼓组提示':'设置指板与提示'
  $('#chord').setAttribute('aria-label',drumming()?'当前鼓键和读谱说明':'当前和弦与指法')
  $('#nextChord').title=drumming()?'跳到下一击':'跳到下个和弦'
  $('#meta').title=drumming()?'节拍与速度':'调弦、变调夹与拍速校正'
  $('#tab').setAttribute('aria-label',INST.sheet+'时间轴，左右方向键逐组试听')
  by('smaller').title='缩小'+INST.sheet+'  −';by('larger').title='放大'+INST.sheet+'  +'
  $('#edit').title=drumming()?'点鼓点修改，点网格添加  E':'点击音符修改，点击空白处添加  E'
  $$('.hands .kicker').forEach((b,i)=>b.textContent=(drumming()?['本拍','下拍']:['左手','右手'])[i])
  by('exhibit').hidden=INST.id!=='guitar'
  $('#legendNow').textContent=drumming()?'当前击打':INST.kind==='keys'?'右手':'当前按指'
  $('#legendNext').textContent=drumming()?'下一击':INST.kind==='keys'?'左手':'下一手'
  board?.resize()
}
function render(){
  if(!doc)return
  prevIndex=-2;prevBeat=prevChord=prevSegment=prevBar=-2;lastClock=''
  $('#title').textContent=doc.title
  $('#title').title=doc.title
  $('#coach').hidden=!(doc.builtin&&(doc.study===3||typeof doc.study==='string'))
  $('#coach').title=isPaw(doc)?'换声部与分段练习':'查看本段练法与和弦转换'
  $('#coach').textContent=doc.arrangement||'副歌练习版'
  $('.album').innerHTML=cover(doc.builtin?(doc.cover??doc.study):-1)
  const key=String(doc.key||'').replace(/m$/,'')
  $('#meta').innerHTML=[INST.kind!=='fret'?esc(INST.name):'',drumming()?'':doc.capo?esc(transpose(String(doc.key||''),-doc.capo))+' 指法':esc(key)+(String(doc.key).endsWith('m')?' 小调':' 大调'),doc.bpm+' BPM',doc.meter+'/4',doc.capo?'夹 '+doc.capo+' 品':INST.id==='guitar'?'标准调弦':esc(INST.tuning)].filter(Boolean).join('<b></b>')
  $('#duration').textContent=fmt(doc.duration)
  $$('[data-mode]').forEach(b=>{b.classList.toggle('active',b.dataset.mode===mode);b.setAttribute('aria-pressed',b.dataset.mode===mode)})
  $('#pulses').innerHTML='<b></b>'.repeat(doc.meter)
  $('#parts').innerHTML=doc.segments.map(({name,t},i)=>{
    const width=(segRange(i)[1]-t)/doc.duration*100
    return '<button data-do="part" data-n="'+i+'" title="'+esc(name)+' · '+fmt(t)+'，双击循环" style="left:'+t/doc.duration*100+'%;width:'+width+'%">'+(width>3?esc(name):'')+'</button>'
  }).join('')
  $('#zoom').textContent=Math.round(timeline.zoom*100)+'%'
  $('#editTools').hidden=!editing
  $('#edit').classList.toggle('active',editing)
  by('undo').disabled=!undoStack.length
  by('redo').disabled=!redoStack.length
  const unclear=doc.builtin?0:track.filter(e=>!e.suggested&&(e.omitted||e.notes.some(n=>n.c<.54))).length
  $('#contextText').innerHTML=editing?'<small>'+(drumming()?'点鼓点修改 · 点网格加鼓':'点音符修改 · 点空白加音')+'</small><button data-do="undo" class="gold">撤销</button>':
    mode==='strum'?'<span>'+(INST.kind==='keys'?'伴奏织体':'建议扫弦')+'</span><button data-do="pattern">'+esc((INST.kind==='keys'?pianoNames:strumNames)[doc.pattern||'folk'])+icon('chevron-down',14)+'</button>':
    (doc.warning||drumming()&&doc.draft?'<button class="review" data-do="warning">'+icon('triangle-alert',14)+(drumming()?'鼓谱初稿':'参考编配')+'</button>':'')+
    (unclear?'<button class="review" data-do="review" title="跳到下一个待复核音">'+icon('scan-line',15)+unclear+' 处待核对</button>':'')+
    (doc.builtin||drumming()||document.documentElement.classList.contains('android')?'':'<button data-do="ai" title="用你的 AI 密钥复核调性、和弦与误识别音">'+icon('sparkles',15)+'AI 校对</button>')+
    (drumming()?'<button data-do="noteHelp">'+icon('drum',15)+'鼓谱说明</button>':'<button data-do="noteHelp" title="查看左右手指法和技巧符号">'+icon('hand',15)+'指法说明</button>')
  timeline.set(doc,track)
  tick()
}
let shellState={}
function tick(frame=false){
  if(!doc||!track.length)return
  const t=player.t,idx=index(),ch=currentChord(),seg=currentSegment()
  const measure=fmtMeasure(doc,Math.min(t,doc.duration-.002)),time=fmt(t)
  const beat=Math.max(0,Math.floor((t-doc.offset+.0001)*doc.bpm/60))%doc.meter
  if(time!==lastClock){$('#clock').textContent=time;lastClock=time}
  if(prevBar!==measure){
    $('#barLabel').textContent=String(measure).padStart(2,'0')+' / '+String(fmtMeasure(doc,doc.duration-.002)).padStart(2,'0')+' 小节'
    prevBar=measure
  }
  if(prevBeat!==beat){$$('#pulses b').forEach((b,i)=>b.className=i===beat?'lit':'');prevBeat=beat}
  if(!drumming()&&prevChord!==ch){
    $('#chord').innerHTML=styled(nameChord(doc.chords[ch]))
    const next=doc.chords[ch+1]
    $('#nextChord').innerHTML=next?styled(nameChord(next)):''
    $('#nextChord').disabled=!next;$('.chordArrow').style.visibility=next?'visible':'hidden'
    prevChord=ch
  }
  if(prevSegment!==seg){
    $('#section').innerHTML='<span class="ellipsis">'+esc(doc.segments[seg].name)+'</span>'+icon('chevron-down',14)
    $$('#parts button').forEach((b,i)=>b.classList.toggle('active',i===seg))
    prevSegment=seg
  }
  const before=track[idx].t>t+.015
  const rest=!waiting&&(before||((isPaw(doc)||drumming())&&
    (track[idx+1]?.t??doc.duration)-track[idx].t>60/doc.bpm*1.25&&
    t-track[idx].t>Math.max(.28,...track[idx].notes.map(n=>n.d||.1))))
  const active=rest?(before?-1:idx+.5):idx
  if(rest&&active!==prevIndex){
    const next=track[before?idx:idx+1]
    const cue=next?.notes.map(n=>({...n,name:drumming()?padName(n):pitch(midi(n,doc.capo),false)}))||[]
    neck.set([],cue,{...prefs,capo:doc.capo,strike:[],reduced:media.matches},false)
    $('#leftTip').textContent='休止'
    $('#rightTip').textContent=next?'第 '+fmtMeasure(doc,next.t)+' 小节进入':'结束'
    $('#stage').setAttribute('aria-label','休止')
    if(drumming()){
      $('#chord').textContent='休止'
      $('#nextChord').textContent=next?padLabel(next):''
      $('#nextChord').disabled=!next;$('.chordArrow').style.visibility=next?'visible':'hidden'
    }
    prevIndex=active
  }else if(!rest&&idx!==prevIndex){
    const ev=track[idx],ns=ev.notes
    const addName=n=>({...n,name:drumming()?padName(n):pitch(midi(n,doc.capo),false)})
    const next=track[idx+1]
    const sweep=mode==='strum'&&ev.suggested&&INST.kind==='fret'
    const leftGrip=sweep?shape(nameChord(doc.chords[ch]),doc.easy):ns
    const future=sweep?(doc.chords[ch+1]?shape(nameChord(doc.chords[ch+1]),doc.easy):[]):(next?.notes||[])
    neck.set(leftGrip.map(addName),future.map(addName),{...prefs,capo:doc.capo,strike:ns,tech:ev.tech,bow:idx%2?-1:1,reduced:media.matches},frame&&player.playing)
    const left=drumming()?ns.map(padName):INST.kind==='keys'?ns.map(n=>pitch(n.k)):ns.map(n=>stringName(n.s)+' '+(n.f?n.f+(INST.kind==='bow'?'':' 品'):'空弦'))
    if(INST.kind!=='fret')handTips(ev,idx)
    else{
    const tip=sweep?'保持 '+nameChord(doc.chords[ch])+' 手型':left.length>2?'按 '+nameChord(doc.chords[ch])+' · '+ns.map(n=>n.s).join('、')+' 弦':left.join(' + ')
    $('#leftTip').innerHTML=esc(tip)+(ns.length===1&&ns[0].f&&ns[0].finger?'<em>'+FINGERS[ns[0].finger]+'</em>':'')
    if(ev.tech==='↓'||ev.tech==='↑'){
      const range=ns.map(n=>n.s).sort((a,b)=>ev.tech==='↓'?b-a:a-b)
      $('#rightTip').innerHTML='<b>'+TECH[ev.tech]+' '+ev.tech+'</b>'+(range.length>1?'<em>'+range[0]+' 弦 → '+range.at(-1)+' 弦</em>':'')
    }
    else {
      const fingers=rightFingers(ns)
      $('#rightTip').innerHTML=fingers.map(f=>'<b>'+f+'</b>').join('')+'<em>'+(ev.tech?esc(TECH[ev.tech]):!fingers.length?'多弦齐奏或扫弦':ns.length>1?'同时拨弦':({P:'拇指',I:'食指',M:'中指',A:'无名指'})[fingers[0]])+'</em>'
    }
    }
    $('#stage').setAttribute('aria-label',left.join('，'))
    prevIndex=idx
  }
  if(neck?.time)neck.time(t)
  if(!frame){
    const running=player.playing||waiting
    $('#play').innerHTML=icon(running?'pause':'play',25);$('#play').classList.toggle('is-playing',running)
    $('#play').setAttribute('aria-label',running?'暂停':'播放')
    // The shell shows the song and play state in the tray and on the taskbar.
    if(running!==shellState.playing||doc.title!==shellState.title){shellState={playing:running,title:doc.title};send('status',shellState)}
    $('#speed').innerHTML=icon('gauge',18)+player.speed.toFixed(2).replace(/0$/, '')+'×'+icon('chevron-up',14)
    for(const [k,active] of Object.entries({metronome:player.click,loop:!!player.loop,loopMenu:!!player.loop,listen:waiting})){
      by(k).classList.toggle('active',active);by(k).setAttribute('aria-pressed',active)
    }
    $('#source').innerHTML=icon('headphones',18)+esc(srcName(player.source))+icon('chevron-up',14)
    by('mute').innerHTML=icon(player.level?'volume-2':'volume-x',18)
    $('#volume').value=player.level*100;$('#volume').style.setProperty('--fill',player.level*100+'%')
    $('#listener').hidden=!waiting;$('#contextText').hidden=waiting
    if(waiting)target()
  }
  timeline.update({t,index:active,loop:player.loop,edit:editing,showPicking:prefs.picking})
}
function handTips(ev,idx){
  const ns=ev.notes
  if(drumming()){
    const next=track[idx+1]
    $('#chord').textContent=padLabel(ev)
    $('#nextChord').textContent=next?padLabel(next):''
    $('#nextChord').disabled=!next;$('.chordArrow').style.visibility=next?'visible':'hidden'
    $('#leftTip').textContent=ns.map(padName).join(' + ')
    $('#rightTip').textContent=next?next.notes.map(padName).join(' + '):'结束'
    return
  }
  if(INST.kind==='keys'){
    const hand=h=>{
      const xs=ns.filter(n=>n.h===h).sort((a,b)=>a.k-b.k)
      return xs.length?xs.map(n=>'<b>'+esc(pitch(n.k))+'</b>').join('')+'<em>'+xs.map(n=>n.finger||'·').join(' ')+' 指</em>':'<em>休止</em>'
    }
    $('#leftTip').innerHTML=hand('L');$('#rightTip').innerHTML=hand('R')
    return
  }
  const n=ns.reduce((a,b)=>midi(a)>midi(b)?a:b)
  $('#leftTip').innerHTML=ns.map(n=>esc(stringName(n.s))+' · '+(n.f?FINGERS[n.finger]||'':'空弦')).join(' + ')+'<em>'+esc(pitch(midi(n)))+'</em>'
  const down=idx%2===0
  $('#rightTip').innerHTML='<b>'+(down?'⊓ 下弓':'∨ 上弓')+'</b><em>'+(ns.length>1?'双音 · 同时拉两根弦':'弓根到弓尖，均匀拉满')+'</em>'
}
function pause(){
  if(waiting)stopListen()
  player.stop()
}
function toggle(){
  if(waiting||player.playing){pause();return}
  hide();player.start()
}
function seek(t){
  if(waiting)stopListen()
  if(player.loop&&(t<player.loop[0]||t>player.loop[1]))player.loop=null
  player.seek(t)
}
function step(dir){
  if(waiting){advance(dir);return}
  const j=dir>0?ceilIdx(track,player.t+.025):floorIdx(track,player.t-.025)
  const e=track[clamp(j,0,track.length-1)]
  seek(e.t);if(!player.playing)player.preview(e)
}
function zoom(delta){
  timeline.zoom=delta?clamp(Math.round((timeline.zoom+delta)*100)/100,.55,3):1
  prefs.zoom=timeline.zoom;prefsSave();timeline.redraw()
  $('#zoom').textContent=Math.round(timeline.zoom*100)+'%'
}
function setLoop(a,b,jump=true){
  a=clamp(a,0,doc.duration);b=clamp(b,0,doc.duration)
  if(b-a<.16){toast('循环范围太短，请重新选择起点和终点。');return}
  if(waiting)stopListen()
  player.loop=[a,b];player.cycles=0;markerA=a;markerB=b
  if(jump||player.t<a||player.t>=b)player.seek(a)
  else tick()
}
function clearLoop(){
  markerA=markerB=null;player.loop=null;tick()
}
function refresh(){
  player.track=track
  schedule();render()
}
function changedTrack(){
  pause()
  if(drumming())syncDrums(doc,track)
  else doc.tracks[mode]=track
  refresh()
}
function changeGrid(){
  delete doc.tracks.strum
  if(mode==='strum')applyMode(mode,true)
  refresh()
}
function seekPart(i){
  const [a,b]=segRange(i)
  if(player.loop||prefs.autoloop)setLoop(a,b)
  else seek(a)
}
function run(action,el,e){
  if(!doc&&action!=='close'&&action!=='dismiss')return
  try{
    const r=controls[action]?.(el,e)
    if(r?.catch)r.catch(e=>warn(e.message))
  }catch(err){send('log',{message:err.stack});warn('操作未能完成 · '+err.message)}
}
function hide(){
  if(popupKey==='notes')stopRef()
  pop.hidden=true;popupKey=''
}
let instrument=null
function closeExhibit(){
  if(instrument){instrument.destroy();instrument=null}
  modal.classList.remove('exhibit')
}
function exhibit(){
  if(!guitarNeck?.model){toast('当前三维模型尚未就绪。');return}
  pause()
  dialog('暮汐   /   木吉他',
    '<div class="exhibitWindow"><canvas id="entire" aria-label="拖动旋转吉他，滚轮缩放，双击复位"></canvas>'+
    '<div class="inscription"><strong>Evening Tide</strong><small>FRETFLOW &nbsp; / &nbsp; 01</small></div><div class="specs">642 mm 弦长 · 22 品 · 钢弦</div></div>'+
    '<div class="line viewerBar"><div id="focusViews">'+options('focusModel',{whole:'整琴',head:'琴头',neck:'指板',body:'琴身',bridge:'琴桥'},'whole')+'</div><div class="opts">'+btn('turn','旋转','rotate-ccw')+btn('separate','分解','rows-3')+btn('wire','线框','hash')+'</div></div>'+
    hint('按住鼠标拖动查看不同角度，滚轮缩放。双击回到整琴。'),true)
  modal.classList.add('exhibit')
  instrument=new Instrument($('#entire'),guitarNeck)
}
function dismiss(){
  closeExhibit()
  if(tuner){listener.close();tuner=false}
  if(modal.open)modal.close()
}
function panel(key,anchor,title,body,width=300,coords=null){
  if(popupKey===key&&!coords){hide();return false}
  popupKey=key
  pop.hidden=false
  pop.style.width=width+'px'
  pop.innerHTML=(title?'<div class="pophead"><h2>'+esc(title)+'</h2><button data-do="hide" aria-label="关闭">'+icon('x',17)+'</button></div>':'')+body
  const box=anchor.getBoundingClientRect()
  const w=pop.offsetWidth,h=pop.offsetHeight
  let x=coords?coords.x:box.left+(box.width-w)/2
  let y=coords?coords.y:box.bottom+8
  if(y+h>innerHeight-10)y=coords?coords.y-h-8:box.top-h-9
  pop.style.left=clamp(x,10,innerWidth-w-10)+'px'
  pop.style.top=clamp(y,10,Math.max(10,innerHeight-h-10))+'px'
  return true
}
function dialog(title,body,wide=false,locked=false){
  closeExhibit();hide();if(tuner&&!title.includes("调音器")){tuner=false;listener.close()}
  modal.classList.toggle('wide',wide)
  modal.innerHTML='<div class="pophead"><h2 id="modalTitle">'+esc(title)+'</h2>'+(locked?'':'<button data-do="dismiss" aria-label="关闭">'+icon('x',20)+'</button>')+'</div>'+body
  if(!modal.open)modal.showModal()
}
function row(action,title,symbol,sub='',attr='',active=false){
  return '<button class="listrow '+(active?'active':'')+'" data-do="'+action+'" '+attr+'>'+icon(symbol,18)+'<span class="grow"><strong>'+esc(title)+'</strong>'+(sub?'<small>'+esc(sub)+'</small>':'')+'</span>'+(active?icon('check',16):'')+'</button>'
}
function options(action,choices,active,cls='opts'){
  return '<div class="'+cls+'">'+Object.entries(choices).map(([k,label])=>'<button class="'+(String(active)===k?'active':'')+'" data-do="'+action+'" data-n="'+esc(k)+'">'+esc(label)+'</button>').join('')+'</div>'
}
function line(label,html){return '<div class="line"><span>'+label+'</span>'+html+'</div>'}
function check(key,title){
  return '<label class="line">'+esc(title)+'<input type="checkbox" data-pref="'+key+'" '+(prefs[key]?'checked':'')+'></label>'
}
const cut='<div class="cut"></div>'
function dataN(b){return +b.dataset.n}
function parseTime(str){
  if(!str.trim())return 0
  if(!/^\s*\d+(:\d{1,2}){0,2}(\.\d+)?\s*$/.test(str))return NaN
  return str.split(':').reduce((t,v)=>t*60+Number(v),0)
}


const select=(key,items,value)=>'<select id="'+key+'">'+Object.entries(items).map(([n,text])=>'<option value="'+esc(n)+'" '+(String(value)===n?'selected':'')+'>'+esc(text)+'</option>').join('')+'</select>'
const field=(id,val,attrs='')=>'<input id="'+id+'" value="'+esc(val)+'" '+attrs+'>'
const number=(id,val,min,max,step=1)=>field(id,val,'type="number" min="'+min+'" max="'+max+'" step="'+step+'"')
const btn=(key,text,sym='',cl='',attr='')=>'<button data-do="'+key+'" class="'+cl+'" '+attr+'>'+(sym?icon(sym,16):'')+esc(text)+'</button>'
const hint=s=>'<div class="hint">'+esc(s)+'</div>'
const foot=(key,text,extra='')=>'<div class="btns">'+extra+btn(key,text,'','primary')+'</div>'
const range=(k,n,a=0,b=100,d=1)=>'<input type="range" id="'+k+'" min="'+a+'" max="'+b+'" step="'+d+'" value="'+n+'" style="--fill:'+100*(n-a)/(b-a)+'%" aria-label="'+esc(k)+'">'
const dataKey=b=>b.dataset.n
const suggestion=(s)=>'<div class="noteBox">'+icon('info',16)+'<span>'+esc(s)+'</span></div>'
const err=s=>{const el=$('#formError');if(el)el.textContent=s;else toast(s)}
const formError='<div class="formError" role="alert" id="formError"></div>'
const val=id=>$('#'+id).value.trim()
function popAgain(fn,anchor){hide();fn(anchor)}
function openImport(){
  pause()
  dialog('导入扒谱',
    '<div class="choices">'+
    line('扒成哪种乐器',options('importAs',Object.fromEntries(ORDER.map(k=>[k,INSTRUMENTS[k].name])),importAs(),'segBtns'))+
    row('importMode','完整歌曲','audio-lines','先分离出'+INSTRUMENTS[importAs()].stem+'声部，保留原声与伴奏。处理需要一些时间。','data-n="mix"',prefs.analysis==='mix')+
    row('importMode','清晰独奏','music-2','推荐用于独奏、教学片段和单件乐器录音，直接识别，速度最快。','data-n="direct"',prefs.analysis==='direct')+
    '</div>'+cut+'<h2>只扒想练的一段</h2>'+hint('起止位置支持分秒或秒数。留空处理全曲，每次最长 20 分钟。')+
    '<div class="line twoFields"><label>从 '+field('startTime',pendingImport.start?fmt(pendingImport.start,true):'','placeholder="00:00"')+'</label><label>到 '+field('endTime',pendingImport.end?fmt(pendingImport.end,true):'','placeholder="曲末"')+'</label></div>'+formError+
    suggestion(importAs()==='drums'?'根据起音和频谱估计底鼓、军鼓、通鼓与镲片。鼓组重叠或混响较重时请对照原声修正。':'选项会记住音频类型，时间范围只用于本次导入。歌曲保存在本机，可随时改谱。')+
    foot('importPick','选择音频或视频',btn('dismiss','取消')))
}
const importAs=()=>Object.hasOwn(INSTRUMENTS,prefs.importAs)?prefs.importAs:INST.id
function chooseFile(){
  const start=parseTime(val('startTime')),end=parseTime(val('endTime'))
  if(!Number.isFinite(start+end)||start<0||start>86400||end&&end-start<.25||end-start>1200){err('请确认结束位置在起点之后，且时长不超过 20 分钟。');return}
  pendingImport={start,end}
  dismiss();send('pick')
}
function analyze(filename){
  pause();busyFile=filename;progress=true
  dialog('正在扒谱','<div class="job"><div class="jobIcon">'+icon('audio-waveform',29)+'</div><div class="grow"><h3 class="ellipsis">'+esc(filename)+'</h3><small class="muted">'+(prefs.analysis==='mix'?'完整歌曲 · 提取'+INSTRUMENTS[importAs()].stem+'声部':'清晰独奏 · 直接分析')+' · '+INSTRUMENTS[importAs()].name+'</small></div></div>'+
    '<div id="progress"><b></b></div><div class="line"><span id="phase">启动本地分析引擎</span><b class="gold" id="percent">0%</b></div>'+
    hint('完成后会自动打开'+INSTRUMENTS[importAs()].sheet+'。橙色小点表示需要复核的位置。')+
    '<div class="btns">'+btn('cancel','取消分析')+'</div>',false,true)
  priorJob=Array.from(modal.children).slice(1).map(el=>el.outerHTML).join('')
  send('analyze',{mode:prefs.analysis,instrument:importAs(),...pendingImport})
  pendingImport={start:0,end:0}
}
let archiveView=false
function coachTip(){
  if(drumming())return '先在鼓身模式练稳底鼓与军鼓，再单练镲片。切回全鼓组，打开「敲击跟练」，逐拍把手脚合起来。'
  if(INST.kind==='keys')return ({finger:'双手版先分手练：右手唱旋律，左手按 1-5-8 分解和弦。两手都稳了再合手。',lead:'右手旋律跟着下落音符走，指法数字写在音符底部。',strum:'伴奏织体由和弦生成，左手低音落在每小节第一拍。'})[mode]
  if(INST.kind==='bow')return '先空弦长弓找稳音色，再加左手。指位谱的数字是手指，0 是空弦；上方简谱方便视唱。'
  if(INST.id==='ukulele')return ({strum:'右手食指下扫用指甲，上扫用指肚，手腕放松。点和弦可看四弦按法。',finger:'拇指管 4、3 弦，食指和中指管 2、1 弦。',lead:'单音版保留主旋律，适合先唱再弹。'})[mode]
  return ({finger:'指弹版把旋律和低音分给不同琴弦。先试单音，再加上拇指低音。',strum:'下扫由粗弦到细弦，上扫只带过最细的三根弦。点主界面上的和弦可查看按法。',lead:'单音版保留上声部，先按指板记住每一拍的落点。'})[mode]
}
function coach(){
  pause()
  const j=currentSegment(),seg=doc.segments[j],[a,b]=segRange(j)
  const labels=doc.chords.filter(c=>c.t>=a-.001&&c.t<b-.001).map(nameChord)
  if(!labels.length||doc.chords[currentChord()].t<a-.01)labels.unshift(nameChord(doc.chords[floorIdx(doc.chords,a)]))
  const guitar=doc.study===3
  const advice=guitar?(doc.capo===1?seg.tip:'夹位已改变，请按指板所示的新把位练习。'):seg.tip
  dialog('分段练习 · '+seg.name,
    '<div class="coachCover"><span>'+cover(doc.cover??3)+'</span><div><h3>'+esc(doc.title)+'</h3><small>'+esc(guitar?'孙燕姿原唱 · 参考李荣浩版调性':(doc.sub||'')+' · '+INST.name)+'</small></div></div>'+
    hint(guitar?'本地吉他示范，由弦境重新编配。原始练法为 G 指法，夹 1 品，实际音高为 A♭。':doc.credit||'')+
    (isPaw(doc)?partButtons():'')+
    '<div class="coachChords">'+(drumming()?track.slice(ceilIdx(track,a),ceilIdx(track,b)).slice(0,5).map(padLabel).join('　'):labels.slice(0,8).map(esc).join(' <i>→</i> '))+'</div><p>'+esc(advice||'先练熟每次和弦转换，再开节拍器跟弹。')+'</p>'+
    hint(coachTip())+
    '<div class="btns">'+btn('dismiss','返回')+btn('practiceSection','以 0.75× 循环本段','repeat','primary','data-n="'+j+'"')+'</div>')
}
function openLibrary(){
  archiveView=false;pause();save()
  dialog('我的曲库','<div class="line">'+field('search','','class="grow" placeholder="搜索曲名" aria-label="搜索曲名"')+btn('pick','导入扒谱','plus','primary')+'</div>'+
    '<div id="books"></div><div class="line"><small class="hint">改谱自动保存，导出工程可随身带走。</small>'+btn('archives','查看归档','archive')+'</div>',true)
  listLibrary('');send('library')
}
function listLibrary(term){
  if(!$('#books'))return
  $('#modalTitle').textContent=archiveView?'已归档的曲目':'我的曲库'
  by('archives').innerHTML=icon(archiveView?'arrow-left':'archive',16)+(archiveView?'返回曲库':'查看归档')
  const match=name=>String(name).toLowerCase().includes(term.trim().toLowerCase())
  const studies=[3,'piano','violin','ukulele',0,1,2].map(k=>{const local=get('study'+k);return [local&&validDoc(local)?local:typeof k==='number'?demoNames[k]:featured[k],k]})
    .filter(([d,k])=>match(d.title)||match(d.sub||'')||match(INSTRUMENTS[typeof k==='number'?'guitar':k].name)||k===3&&match('孙燕姿 李荣浩 副歌'))
  const songs=library.filter(d=>match(d.title))
  const band=!archiveView&&['一爪定拍','弦境原创','五件合奏',...ORDER.map(k=>INSTRUMENTS[k].name)].some(match)
  $('#books').innerHTML=(band?'<div class="title2">一爪定拍 · 五件合奏</div>'+partButtons():'')+(!archiveView&&studies.length?'<div class="title2">精选练习</div><div class="bookGrid">'+studies.map(([d,k])=>
    '<button data-do="study" data-n="'+k+'" style="--tone:'+TONE[typeof k==='number'?'guitar':k]+'" class="book book'+k+(id==='demo'&&doc.study===k?' current':'')+'"><span class="bookArt">'+cover(typeof k==='number'?k:COVER[k])+'</span><strong class="ellipsis">'+esc(d.title)+'</strong><small>'+esc(INSTRUMENTS[typeof k==='number'?'guitar':k].name)+' · '+(k===3?'副歌练习版':typeof k==='number'?'原创':esc(d.sub||'练习版'))+' · '+d.bpm+' BPM</small></button>'
  ).join('')+'</div>':'')+
  '<div class="title2">'+(archiveView?'已归档':'本地导入')+' · '+songs.length+'</div><div class="scroller">'+(songs.length?songs.map(s=>archiveView?row('restore',s.title,'archive-restore','点击恢复到曲库 · '+fmt(s.duration),'data-n="'+esc(s.id)+'"'):'<div class="entry">'+row('open',s.title,INSTRUMENTS[s.instrument]&&s.instrument!=='guitar'?s.instrument:'file-music',(INSTRUMENTS[s.instrument]?INSTRUMENTS[s.instrument].name+'  ·  ':'')+fmt(s.duration)+'  ·  '+s.bpm+' BPM'+(s.saved?'  ·  '+s.saved:''),'data-n="'+esc(s.id)+'"',s.id===id)+btn('confirmArchive','','archive','','data-n="'+esc(s.id)+'" title="移出曲库"')+'</div>').join(''):
    hint(term?'没有找到这首曲子。':archiveView?'这里还没有归档。':document.documentElement.classList.contains('android')?'点「导入谱子」添加弦境工程或 score.json。':'把一段演奏录音或视频拖进窗口，即可生成你的第一首谱。'))+'</div>'
}
function archiveDialog(el){
  const s=library.find(d=>d.id===dataKey(el));if(!s)return
  dialog('移出曲库','<p>将「'+esc(s.title)+'」移入本机归档。</p>'+hint('原始录音或视频仍会保留。可从归档列表恢复这首曲子。')+
    '<div class="btns">'+btn('library','返回')+btn('archive','确认移出','','primary','data-n="'+esc(s.id)+'"')+'</div>')
}
function exportMenu(){
  pause();save()
  let opts=[['fretflow','弦境工程','archive','各练法的当前琴谱与可用音轨'],['pdf','PDF '+INST.sheet,'file-text','A4 可打印琴谱'],['mid','MIDI','music-2',drumming()?'第 10 通道 · 保留鼓号与力度':'保留节拍、起音和音高'],['musicxml','MusicXML','file-music',drumming()?'无固定音高打击乐谱':INST.kind==='keys'?'双手大谱表与指法':INST.kind==='bow'?'五线谱与小提琴指法':'带弦号与品位的制谱文件'],['txt','纯文本'+INST.sheet,'align-justify','适合复制到笔记或分享']]
  if(!doc.builtin&&id!=='demo'){
    opts.push(['original','原声音轨','audio-lines','MP3'])
    if(doc.stem)opts.push(['guitar',srcName('guitar'),'audio-lines','MP3'],['backing',srcName('backing'),'mic-vocal','MP3'])
  }
  dialog('导出 · '+MODES[mode],'<div class="scroller">'+opts.map(([k,t,s,d])=>row('doExport',t,s,d,'data-n="'+k+'"')).join('')+'</div>'+hint('琴谱导出当前练法。工程保留所有练法，方便下次接着练。'))
}
async function doExport(el){
  const format=dataKey(el)
  dismiss()
  let content=exportScore(format,doc,track,mode)
  if(format==='pdf'){await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))}
  send('export',{format,title:doc.title,id,content})
}
function songPanel(){
  pause()
  const recommend=INST.kind==='fret'?suggestCapo(doc.chords):0
  const keyNames=Object.fromEntries(chordChoices.slice(0,24).map(k=>[k,k]))
  dialog('曲目信息与校拍',
    (doc.builtin&&doc.study===3?hint('《我不难过》 · 孙燕姿原唱 · 参考李荣浩版练习调性。弦境编配，仅含自制吉他示范。'):'')+
    line('曲名',field('songName',doc.title,'maxlength="120" style="width:72%"'))+
    (drumming()?field('tonality',doc.key||'C','type="hidden"'):line('调性',select('tonality',keyNames,doc.key)))+line('拍号',select('meter',{2:'2 / 4',3:'3 / 4',4:'4 / 4',6:'6 / 4'},doc.meter))+
    line('每分钟拍数','<div class="opts">'+btn('halve','½')+number('bpm',doc.bpm,20,360,.1)+btn('twice','×2')+btn('tap','点按测速')+'</div>')+
    line('首拍位置','<div class="opts">'+field('offset',fmt(doc.offset,true),'style="width:104px"')+btn('onBeat','对齐播放线')+'</div>')+
    (INST.kind==='fret'?cut+line('变调夹',select('capo',Object.fromEntries(Array.from({length:INST.capo+1},(_,k)=>[k,k?'第 '+k+' 品':'不使用'])),doc.capo))+
    '<div class="hint">'+esc(INST.tuning)+' · '+(recommend?'弹唱建议夹在 '+recommend+' 品，可减少大横按。':'这首曲子适合用原位和弦练习。')+'</div>':'<input type="hidden" id="capo" value="0">'+hint(INST.tuning))+
    (doc.credit?hint(doc.credit):'')+
    hint(drumming()?'校拍只改变谱面网格与节拍器，鼓点保持原来的时间位置。':'改拍会更新扫弦节奏。变调夹保持原调并重新排指，超出音域的低音会省去。更换夹位会覆盖各模式改谱，可撤销。')+formError+
    foot('applySong','保存修改',(id==='demo'?btn('resetStudy','还原练习曲'):'')+btn('dismiss','取消')))
}
let tapTimes=[]
function tap(){
  const now=performance.now();if(!tapTimes.length||now-tapTimes.at(-1)>3000)tapTimes=[]
  tapTimes.push(now);tapTimes=tapTimes.slice(-8)
  if(tapTimes.length>1)$('#bpm').value=Math.round(clamp(60000*(tapTimes.length-1)/(now-tapTimes[0]),20,360))
}
function applySong(){
  const title=val('songName'),bpm=+val('bpm'),offset=parseTime(val('offset')),meter=+val('meter'),capo=+val('capo'),key=val('tonality')
  if(!title||!Number.isFinite(offset)||offset<0||offset>=doc.duration-.05||!Number.isFinite(bpm)||bpm<20||bpm>360)return err('请检查曲名、首拍位置和拍速范围（20 至 360）。')
  const grid=bpm!==doc.bpm||Math.abs(offset-doc.offset)>.006||meter!==doc.meter
  const change=capo!==doc.capo
  if(change&&mode!=='strum'&&!doc.notes.some(n=>n[1]>=INST.low+capo&&n[1]<=INST.high-2))return err('这个夹位无法弹出当前音区，请降低夹位。')
  remember()
  Object.assign(doc,{title,bpm,meter,capo,key})
  if(grid){doc.offset=offset;delete doc.tracks.strum}
  if(change)doc.tracks={}
  dismiss();applyMode(mode,true);schedule()
}



let practiceList=[]
function practice(el){
  pause()
  practiceList=practicePhrases(doc,track).slice(0,8)
  const saved=(doc.pins||[]).map((p,i)=>'<div class="entry">'+row('playPin',p.name,'bookmark',fmt(p.a,true)+' – '+fmt(p.b,true),'data-n="'+i+'"')+
      btn('removePin','','x','','data-n="'+i+'" title="移除收藏"')+'</div>').join('')
  const rows=practiceList.map((p,i)=>row('focusPhrase',p.name,'circle-play',fmt(p.a)+' · '+p.sub,'data-n="'+i+'"')).join('')
  panel('practice',el,'难句练习',
    '<div class="line">起始速度'+select('practiceSpeed',{50:'50%',65:'65%',75:'75%',85:'85%',100:'原速'},prefs.phraseSpeed||65)+'</div>'+
    check('ramp','每轮提速 5%，直到原速')+
    btn('pinLoop',player.loop?'收藏当前循环':'收藏当前乐句','bookmark','pill savePhrase')+
    '<div class="phraseList">'+(saved?'<div class="title2">我的收藏</div>'+saved:'')+
    '<div class="title2">建议先练 · 点击慢速循环</div>'+rows+'</div>',325)
}
function startPhrase(p){
  prefs.phraseSpeed=+val('practiceSpeed');prefsSave()
  hide();player.setSpeed(prefs.phraseSpeed/100);setLoop(p.a,p.b)
  player.start()
}
function pinLoop(){
  const [a,b]=player.loop||segRange()
  if((doc.pins||[]).some(p=>Math.abs(p.a-a)<.01&&Math.abs(p.b-b)<.01))return toast('这一段已经收藏过了。')
  if((doc.pins||[]).length>=100)return toast('每首曲子可收藏 100 个片段。')
  dialog('收藏练习片段',line('片段名',field('pinName',doc.segments[currentSegment()].name+' · '+fmt(a),'maxlength="36" style="width:75%"'))+
    hint(fmt(a,true)+' 至 '+fmt(b,true)+' · 可从「难句」快速回到这里。')+
    foot('savePin','收藏',btn('dismiss','取消')))
  $('#pinName').select()
}
function savePin(){
  const [a,b]=player.loop||segRange()
  remember()
  doc.pins??=[];doc.pins.push({a,b,name:val('pinName')||fmt(a,true)})
  schedule();dismiss();render();toast('已收藏到这首曲子的「难句」')
}
function sections(el){
  const segs=doc.segments.map((s,k)=>{
    const [a,b]=segRange(k)
    return '<div class="entry">'+row('toPart',s.name,'corner-down-right',fmt(a,true)+' – '+fmt(b,true),'data-n="'+k+'"',currentSegment()===k)+
      btn('partLoop','','repeat','','title="循环练习" data-n="'+k+'"')+btn('namePart','','pencil-line','','title="修改乐句" data-n="'+k+'"')+'</div>'
  }).join('')
  panel('sections',el,'乐句 · '+doc.segments.length,'<div id="segmentsList">'+segs+'</div>'+cut+check('autoloop','选中乐句后自动循环')+
    '<div class="btns">'+btn('split','从播放线拆段','scissors')+btn('autoParts','重排乐句','rows-3')+'</div>',365)
  $('#segmentsList')?.querySelector('.active')?.scrollIntoView({block:'nearest'})
}
function split(){
  pause();hide()
  const k=currentSegment(),[a,b]=segRange(k)
  const t=round(player.t)
  if(t-a<.2||b-t<.2){toast('请把播放线移到乐句中间，两侧各留 0.2 秒。');return}
  remember()
  doc.segments.splice(k+1,0,{name:'乐句 '+String(k+2).padStart(2,'0'),t})
  if(player.loop)setLoop(t,b)
  refresh();toast('已拆分 · 点击乐句名可以重命名或合并')
}
function namePart(el){
  const k=dataN(el),s=doc.segments[k]
  dialog('编辑乐句',line('名称',field('partName',s.name,'maxlength="32" style="width:70%"'))+
    line('起点',field('partTime',fmt(s.t,true),'style="width:130px" '+(!k?'disabled':'')))+
    hint('只调整相邻乐句的分界，录音与所有音符都会保留。')+formError+
    '<div class="btns">'+(k?btn('merge','合并到前一段','','danger','data-n="'+k+'"'):'')+btn('dismiss','取消')+btn('savePart','完成','','primary','data-n="'+k+'"')+'</div>')
  $('#partName').select()
}
function savePart(el){
  const i=dataN(el),[a,b]=segRange(i)
  const t=i?(fmt(a,true)===val('partTime')?a:parseTime(val('partTime'))):0
  if(!val('partName')||!Number.isFinite(t)||i&&(t<doc.segments[i-1].t+.16||t>b-.16))return err('名称不能为空，起点需落在相邻乐句的范围内。')
  remember();Object.assign(doc.segments[i],{name:val('partName'),t})
  if(player.loop&&Math.abs(player.loop[0]-a)<.015)setLoop(t,b)
  refresh();dismiss()
}
function autoParts(){
  dialog('按小节重排乐句',hint('用新的等长小节替换现有拆段和名称，保留全部琴谱。')+
    line('每段小节数',select('sizeBars',{1:'1 小节',2:'2 小节',4:'4 小节',8:'8 小节',16:'16 小节'},4))+
    foot('newParts','重新拆段',btn('dismiss','取消')))
}
function newParts(){
  const len=60/doc.bpm*doc.meter*Number(val('sizeBars'))
  if((doc.duration-doc.offset)/len>1500)return err('小节数太少，请选择更长的乐句。')
  remember();clearLoop();doc.segments=[]
  for(let k=0;k===0||doc.offset+len*k<doc.duration-.15;k++)
    doc.segments.push({t:k?round(doc.offset+len*k):0,name:'乐句 '+String(k+1).padStart(2,'0')})
  dismiss();refresh();toast('已重排为 '+doc.segments.length+' 个乐句')
}
function loopPanel(el){
  const [a,b]=segRange()
  panel('ab',el,'A–B 循环',
    line('A  起点',field('loopA',fmt(markerA??a,true),'style="width:102px"')+btn('nowA','当前位置','','pill'))+
    line('B  终点',field('loopB',fmt(markerB??b,true),'style="width:102px"')+btn('nowB','当前位置','','pill'))+
    check('ramp','每轮提速 5%，直到原速')+hint('在波形上拖选，或按住 Shift 拖选谱面。')+formError+
    foot('loopRange','开始循环',btn(player.loop?'loopOff':'loop',player.loop?'关闭循环':'当前乐句')),333)
}
function markA(){
  markerA=player.t;markerB=null;player.loop=null;tick();toast('已记下 A · '+fmt(markerA,true)+'，移到终点按 ]')
}
function markB(){
  if(markerA==null)markerA=segRange()[0]
  if(player.t-markerA<.16)return toast('请先移动到 A 点之后。')
  setLoop(markerA,player.t)
}
function diagram(name){
  if(INST.kind==='keys')return keyDiagram(name)
  if(INST.kind==='bow'){
    const {pcs}=chordTones(name)
    const flat=/^[A-G]b|^F(?!#)/.test(name)||/m/.test(name)&&/^(C|D|G|F)/.test(name)
    const spell=p=>flat?['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'][p]:pitch(p,false)
    return '<div class="keyDiagram">'+pcs.map(p=>'<b class="gold" style="margin:0 6px">'+esc(spell(p))+'</b>').join('')+'</div><small class="muted">和弦音 · 适合练习分解琶音</small>'
  }
  const notes=shape(name,doc.easy),N=STRINGS,step=105/(N-1)
  if(!notes.length)return ''
  const low=Math.min(...notes.map(n=>n.f||99)),high=Math.max(...notes.map(n=>n.f))
  const start=high>5?Math.max(1,low):1
  const parts=['<svg width="162" height="155" viewBox="0 0 162 155" class="diagram" aria-label="'+esc(name)+' 指法图" fill="none">']
  const label=(x,y,v,c,size=12)=>'<text x="'+x+'" y="'+y+'" text-anchor="middle" dominant-baseline="central" font-size="'+size+'" font-weight="700" fill="'+c+'">'+v+'</text>'
  if(start>1)parts.push(label(13,37,start+'fr','#c6c6c6',10))
  const X=s=>31+(N-s)*step
  for(let finger=1;finger<=4;finger++){
    const held=notes.filter(n=>n.finger===finger)
    if(held.length<2)continue
    const y=26+(held[0].f-start+.5)*21
    parts.push('<path d="M'+X(held[0].s)+' '+y+'H'+X(held.at(-1).s)+'" stroke="#ebbb72" stroke-width="12" opacity=".56" stroke-linecap="round"/>')
  }
  for(let i=0;i<=5;i++)parts.push('<path d="M31 '+(26+i*21)+'h105" stroke="#a4abb3" stroke-width=".86"/>')
  if(start===1)parts.push('<path d="M30 26h107" stroke="#eee1c7" stroke-width="4"/>')
  for(let s=N;s>=1;s--){
    const x=X(s)
    parts.push('<path d="M'+x+' 26v105" stroke="#a4abb3" stroke-width=".86"/>',label(x,144,s,'#98a1ac',10))
    const n=notes.find(n=>n.s===s)
    if(!n||!n.f)parts.push(label(x,12,!n?'×':'○',!n?'#aeaca7':'#f2cc8e'))
    else{
      const y=26+(n.f-start+.5)*21
      parts.push('<circle cx="'+x+'" cy="'+y+'" r="9" fill="#f4cc88"/>',label(x,y,n.finger,'#261f14'))
    }
  }
  return parts.join('')+'</svg>'
}
function keyDiagram(name){
  const ks=[...shape(name),...shape(name).length?[]:[]].map(n=>n.k),lo=Math.min(...ks)-((Math.min(...ks)%12)+12)%12,hi=lo+23
  const whites=[];for(let p=lo;p<=hi;p++)if(!isBlack(p))whites.push(p)
  const w=13,parts=['<svg width="'+(whites.length*w+2)+'" height="70" viewBox="0 0 '+(whites.length*w+2)+' 70" class="diagram keyDiagram">']
  whites.forEach((p,i)=>parts.push('<rect x="'+(1+i*w)+'" y="1" width="'+(w-1)+'" height="66" rx="2" fill="'+(ks.includes(p)?'var(--gold)':'#f3efe6')+'"/>'))
  for(let p=lo;p<=hi;p++)if(isBlack(p)){const i=whites.indexOf(p-1);parts.push('<rect x="'+(1+i*w+w*.62)+'" y="1" width="'+(w*.72)+'" height="40" rx="1.5" fill="'+(ks.includes(p)?'var(--gold)':'#1a1b1f')+'"/>')}
  return parts.join('')+'</svg><small class="muted" style="display:block">'+ks.map(k=>esc(pitch(k))).join(' · ')+'</small>'
}
function chordPanel(el){
  if(drumming())return noteHelp()
  pause()
  const k=currentChord(),c=doc.chords[k],name=nameChord(c)
  const next=nameChord(doc.chords[k+1])
  panel('chord',el,'和弦指法','<div class="line chords"><div><b class="gold">'+esc(name)+'</b>'+diagram(name)+'</div>'+(doc.chords[k+1]?'<div><b>'+esc(next)+'</b>'+diagram(next)+'</div>':'')+'</div>'+
    hint(INST.kind==='fret'?'从左到右为 '+STRINGS+' 至 1 弦。○ 为空弦，× 不弹，圆点内为左手指号。':INST.kind==='keys'?'右手常用 1-3-5 指按三和弦，左手弹根音和五度。':'小提琴以旋律为主，和弦音可用于练习分解琶音。')+
    (doc.capo?hint('夹 '+doc.capo+' 品 · 实际和弦 '+c.name):'')+cut+
    line('当前和弦',select('chName',Object.fromEntries([...new Set([name,...chordChoices])].map(k=>[k,k])),name))+
    hint('校正和弦会更新弹唱编配。可用 Ctrl + Z 撤销。')+
    '<div class="btns">'+btn('hearChord','试听','volume-2')+(k?btn('removeChord','删除'):'')+btn('insertChord','插入和弦')+btn('saveChord','替换','','primary')+'</div>',403)
}
function saveChord(insert=false){
  const k=currentChord(),where=insert?round(player.t):doc.chords[k].t
  const name=transpose(val('chName'),doc.capo)
  if(!chordChoices.includes(name))return toast('这个转位暂时不能移调，请选择另一和弦。')
  if(where>=doc.duration)return toast('请移到曲子结束前。')
  remember()
  const prev=doc.chords.findIndex(c=>Math.abs(c.t-where)<.05)
  if(prev>=0)Object.assign(doc.chords[prev],{name,c:1})
  else {doc.chords.push({t:where,name,c:1});doc.chords.sort((a,b)=>a.t-b.t)}
  hide();changeGrid();toast('和弦已更新')
}
function pattern(el){
  if(INST.kind==='keys'){
    panel('pattern',el,'伴奏织体',Object.entries(pianoNames).map(([k,v])=>row('setPattern',v,'piano',({ballad:'左手 1-5-8-10 分解，右手每小节一次柱式',folk:'左手八分分解，右手在一、四拍补和弦',simple:'双手在每拍按柱式和弦',light:'切分节奏，强拍落在 1 与 3 拍',waltz:'低音 · 和弦 · 和弦'})[k],'data-n="'+k+'"',(doc.pattern||'folk')===k)).join('')+hint('伴奏根据和弦生成，换织体会重新生成伴奏谱。'),330)
    return
  }
  panel('pattern',el,'弹唱节奏',
    Object.entries(strumNames).map(([k,v])=>row('setPattern',v,'guitar',({ballad:'↓ · ↓ ↑ ↓ · ↓ ·  /  ↓ · ↓ ↑ ↓ ↑ ↓ ·',folk:'↓ · ↓ ↑ · ↑ ↓ ↑',simple:'↓ · ↓ · ↓ · ↓ ·',light:'↓ · · ↑ ↓ · · ↑',waltz:'低音 · 高音 · 高音'})[k],'data-n="'+k+'"',(doc.pattern||'folk')===k)).join('')+
    cut+line('简化常见大横按','<input type="checkbox" id="easy" '+(doc.easy?'checked':'')+'>')+
    hint('扫弦方案根据和弦生成，换方案将重新生成弹唱谱。'),320)
}



function editDrums(){
  if(drumming()&&mode!=='kit'){
    applyMode('kit',true)
    toast('已切到全鼓组，改动同步到两种分练。')
  }
}
function editableNote(i,s){
  const e=track[i]
  return e?.notes.find(n=>drumming()||INST.kind==='keys'?n.k===s:n.s===s)
}
function writeNote(i,s,f){
  const ev=track[i]
  if(drumming()){
    if(!ev||!DRUM[s]||editableNote(i,s))return
    remember()
    if(HATS.includes(s))ev.notes=ev.notes.filter(n=>!HATS.includes(n.k))
    ev.notes.push(drumNote(s));changedTrack();return
  }
  if(INST.kind==='keys'){
    if(!ev)return
    remember()
    let n=editableNote(i,s)
    if(!n){n={k:s,h:s>=60?'R':'L',d:60/doc.bpm};ev.notes.push(n)}
    n.c=1;delete n.finger;delete ev.suggested
    ev.notes.sort((a,b)=>a.k-b.k);pianoFingers([ev])
    changedTrack();player.preview(ev);neck.pluck([n]);return
  }
  if(!ev||f+doc.capo>FRETS||s<1||s>STRINGS)return toast('该位置超出指板范围。')
  remember()
  let n=editableNote(i,s)
  if(n){n.f=f;n.c=1;n.finger=null}
  else{n={s,f,c:1,d:60/doc.bpm};ev.notes.push(n)}
  delete ev.suggested;assignFingers(ev.notes)
  changedTrack();player.preview(ev);neck.pluck([n])
}
function insertAt(t,s,f,event){
  pause()
  if(drumming()&&(!DRUM[s]||mode!=='kit'))return
  t=round(clamp(t,0,Math.max(0,doc.duration-.01)))
  const next=ceilIdx(track,t)
  let i=[next,next-1].find(k=>track[k]&&Math.abs(t-track[k].t)<(drumming()?.018:.04))
  if(i!=null){
    if(!editableNote(i,s))writeNote(i,s,f)
  }else{
    remember()
    i=next
    const d=Math.min(60/doc.bpm,doc.duration-t)
    const e=drumming()?{t,notes:[drumNote(s)]}:INST.kind==='keys'?pianoFingers([{t,notes:[{k:s,h:s>=60?'R':'L',c:1,d}]}])[0]:{t,notes:assignFingers([{s,f,c:1,d}])}
    track.splice(i,0,e)
    changedTrack()
  }
  selectNote(i,s,event)
}
function selectNote(i,s,event){
  const wasPlaying=player.playing
  if(popupKey==='notes')stopRef()
  if(editing)pause()
  seek(track[i].t)
  if(!player.playing&&!wasPlaying&&!waiting){player.preview(track[i]);neck.pluck(track[i].notes)}
  if(!editing){hide();return}
  editIndex=i;editString=s
  if(drumming())return drumPopup(i,s,event)
  if(INST.kind==='keys')return keyPopup(i,s,event)
  const e=track[i],n=editableNote(i,s)
  const choices=Object.fromEntries(Array.from({length:STRINGS},(_,i)=>[i+1,stringName(i+1)+' · '+pitch(OPEN[i+1]+doc.capo,false)]))
  const exact=[]
  for(let string=1;string<=STRINGS;string++){
    const fret=midi(n)-OPEN[string]
    if(fret<0||fret+doc.capo>FRETS||string!==s&&editableNote(i,string))continue
    exact.push('<button data-do="samePitch" data-n="'+string+'" data-fret="'+fret+'" class="'+(string===s?'active':'')+'">'+stringName(string)+' '+(fret?fret+(INST.kind==='bow'?' 半音':' 品'):'空弦')+'</button>')
  }
  const needsReview=!e.suggested&&(e.omitted||e.notes.some(note=>note.c<.54))
  const coords=event?{x:event.clientX+18,y:event.clientY+16}:null
  if(coords&&coords.x+352>innerWidth)coords.x=event.clientX-364
  panel('notes',$('#edit'),'修改音符 · '+pitch(midi(n,doc.capo)),
    '<div class="line">'+select('string',choices,s)+'<span>'+(INST.kind==='bow'?'半音':'品位')+'</span>'+number('fret',n.f,0,FRETS-doc.capo)+'</div>'+
    (exact.length>1?'<div class="alternates"><small>同音换弦</small><div class="opts">'+exact.join('')+'</div></div>':'')+
    line('左手指法',select('finger',{'auto':'自动分配',1:'1 · 食指',2:'2 · 中指',3:'3 · 无名指',4:'4 · 小指'},n.finger||'auto'))+
    line('技巧',select('tech',TECH,e.tech||''))+
    line('整组起音',field('noteStart',fmt(e.t,true),'style="width:105px"')+btn('snap','对齐拍点','','pill'))+
    line('时值 · 秒',number('noteLength',round(n.d||60/doc.bpm),.02,30,.01))+
    (e.omitted?hint('原分析另有 '+e.omitted+' 个冲突音未排入指板，请听录音核对。'):'')+formError+
    '<div class="btns">'+btn('deleteNote','','trash-2','danger','title="删除该音"')+(id!=='demo'&&!doc.builtin?btn('audition','原声','headphones'):'')+btn('previewNote','试听')+btn('saveNote','确定','','primary')+'</div>'+
    (needsReview?btn('reviewNext','确认并核对下一处','arrow-right','checkNext','title="保存修改并跳到下一处待核对音"'):''),
    343,coords)
  $('#fret').select()
}
function keyPopup(i,k,event){
  const e=track[i],n=editableNote(i,k)
  const coords=event?{x:event.clientX+18,y:event.clientY+16}:null
  if(coords&&coords.x+352>innerWidth)coords.x=event.clientX-364
  const keys=Object.fromEntries(Array.from({length:61},(_,j)=>[36+j,pitch(36+j)]))
  panel('notes',$('#edit'),'修改音符 · '+pitch(n.k),
    line('音高',select('keyName',keys,n.k))+line('手',select('hand',{R:'右手',L:'左手'},n.h))+
    line('指法',select('finger',{auto:'自动分配',1:'1 · 拇指',2:'2 · 食指',3:'3 · 中指',4:'4 · 无名指',5:'5 · 小指'},n.finger||'auto'))+
    line('整组起音',field('noteStart',fmt(e.t,true),'style="width:105px"')+btn('snap','对齐拍点','','pill'))+
    line('时值 · 秒',number('noteLength',round(n.d||60/doc.bpm),.02,30,.01))+formError+
    '<div class="btns">'+btn('deleteNote','','trash-2','danger','title="删除该音"')+(id!=='demo'&&!doc.builtin?btn('audition','原声','headphones'):'')+btn('previewNote','试听')+btn('saveNote','确定','','primary')+'</div>',343,coords)
}
function drumPopup(i,k,event){
  const n=editableNote(i,k),e=track[i]
  const choices=Object.fromEntries(DRUMS.map(p=>[p.k,p.name+'  ·  '+p.key]))
  const coords=event?{x:event.clientX+14,y:event.clientY+12}:null
  if(coords&&coords.x+352>innerWidth)coords.x=event.clientX-355
  panel('notes',$('#edit'),'修改鼓点 · '+padName(n),
    line('鼓件',select('pad',choices,k))+line('力度 %',number('velocity',Math.max(1,Math.round(n.v*100)),1,100))+
    line('整组起拍','<div class="opts">'+field('noteStart',fmt(e.t,true),'style="width:95px"')+btn('snap','吸附')+'</div>')+
    hint('时间调整会移动这一拍的全部鼓点。力度只作用于所选鼓件。')+formError+
    '<div class="btns">'+btn('deleteNote','','trash-2','danger','title="删除鼓点"')+(id!=='demo'&&!doc.builtin?btn('audition','原声','headphones'):'')+btn('previewNote','试听')+btn('saveNote','确定','','primary')+'</div>',340,coords)
}
function readDrum(){
  const k=+val('pad'),v=+val('velocity')/100,e=structuredClone(track[editIndex])
  const t=fmt(e.t,true)===val('noteStart')?e.t:parseTime(val('noteStart'))
  if(!DRUM[k]||!(v>0&&v<=1)||!(t>=0&&t<doc.duration))return err('请检查鼓件、力度和起拍位置。')
  if(e.notes.some(n=>n.k!==editString&&(n.k===k||HATS.includes(k)&&HATS.includes(n.k))))return err('同一拍不能重复鼓件或同时开闭踩镲。')
  if(t!==e.t&&track.some((x,i)=>i!==editIndex&&Math.abs(x.t-t)<.012))return err('这个位置已有一组鼓点。')
  Object.assign(e.notes.find(n=>n.k===editString),{k,v,c:1})
  e.t=t;return e
}
function readKey(){
  const k=Number(val('keyName')),d=Number(val('noteLength')),t=parseTime(val('noteStart'))
  if(!(d>=.02&&d<=30)||!Number.isFinite(t)||t<0||t>=doc.duration){err('请检查时值和起音位置。');return}
  if(k!==editString&&editableNote(editIndex,k)){err('这个音已经在这一组里。');return}
  if(track.some((e,j)=>j!==editIndex&&Math.abs(e.t-t)<.012)){err('这个位置已有一组音，请调整起音位置。');return}
  const e=structuredClone(track[editIndex]),n=e.notes.find(n=>n.k===editString)
  Object.assign(n,{k,h:val('hand'),d,c:1,finger:Number(val('finger'))||null})
  if(!n.finger)delete n.finger
  if(fmt(e.t,true)!==val('noteStart'))e.t=t
  delete e.omitted;delete e.suggested
  e.notes.sort((a,b)=>a.k-b.k);pianoFingers([e])
  return e
}
function readNote(){
  if(drumming())return readDrum()
  if(INST.kind==='keys')return readKey()
  const s=Number(val('string')),f=Number(val('fret')),d=Number(val('noteLength')),t=parseTime(val('noteStart'))
  if(val('fret')===''||!Number.isInteger(f)||f<0||f+doc.capo>FRETS||!(d>=.02&&d<=30)||!Number.isFinite(t)||t<0||t>=doc.duration){
    err('请检查品位、时值和起音位置。');return
  }
  if(s!==editString&&editableNote(editIndex,s)){err('这根弦已有音符，请换一根弦。');return}
  if(track.some((e,k)=>k!==editIndex&&Math.abs(e.t-t)<.012)){err('这个位置已有一组音，请调整起音位置。');return}
  const e=structuredClone(track[editIndex])
  const n=e.notes.find(n=>n.s===editString)
  Object.assign(n,{s,f,d,c:1,finger:f?Number(val('finger'))||null:0})
  if(fmt(e.t,true)!==val('noteStart'))e.t=t
  e.tech=val('tech');delete e.omitted;delete e.suggested
  if(s!==editString||f!==editableNote(editIndex,editString).f){
    e.notes.sort((a,b)=>e.tech==='↑'?a.s-b.s:b.s-a.s)
    for(const m of e.notes)if(m!==n)delete m.finger
  }
  assignFingers(e.notes)
  return e
}
function saveNote(){
  const e=readNote();if(!e)return
  remember();track[editIndex]=e;track.sort((a,b)=>a.t-b.t)
  hide();player.t=e.t;changedTrack();player.preview(e);neck.pluck(e.notes)
  return true
}
function deleteNote(){
  const e=track[editIndex]
  if(!e)return
  if(e.notes.length===1&&track.length===1){err('请保留至少一个音。');return}
  remember();delete e.suggested;const gone=editableNote(editIndex,editString);e.notes=e.notes.filter(n=>n!==gone)
  if(!e.notes.length)track.splice(editIndex,1)
  hide();changedTrack()
}
let reference=null,refTimer,refSerial=0,refUrl=null
function stopRef(){
  refSerial++
  clearTimeout(refTimer)
  if(refUrl){URL.revokeObjectURL(refUrl);refUrl=null}
  if(reference){reference.pause();reference.removeAttribute('src');reference.load();reference=null}
}
async function audition(){
  stopRef()
  const serial=refSerial,key=id,t=track[editIndex].t
  const r=await fetch('https://audio.fretflow.local/'+key+'/original.mp3')
  if(!r.ok)return err('无法读取原声。')
  const blob=await r.blob()
  if(serial!==refSerial||id!==key||popupKey!=='notes')return
  const src=refUrl=URL.createObjectURL(blob)
  const a=reference=new Audio(src)
  a.onloadeddata=()=>URL.revokeObjectURL(src)
  a.volume=player.level;a.preservesPitch=true;a.playbackRate=player.speed
  a.currentTime=Math.max(0,t-.125)
  try{await a.play()}catch(e){if(serial===refSerial)err('无法试听，请检查原声音轨。');return}
  if(serial!==refSerial)return
  refTimer=setTimeout(stopRef,1300/player.speed)
}
function review(){
  pause();editDrums();editing=true
  let i=index()
  for(let k=1;k<=track.length;k++){
    const j=(i+k)%track.length,e=track[j]
    if(!e.suggested&&(e.omitted||e.notes.some(n=>n.c<.54))){
      render()
      const n=e.notes.find(n=>n.c<.54)||e.notes[0]
      selectNote(j,n.k??n.s)
      return
    }
  }
  render();toast('待核对音符已处理完')
}
function speedPanel(el){
  const speeds=[.4,.5,.65,.75,.85,1,1.25,1.5]
  panel('speed',el,'练习速度',
    '<div class="line"><b class="gold" id="rateTitle">'+Math.round(player.speed*100)+'%</b><span id="beatRate">'+Math.round(player.speed*doc.bpm)+' BPM</span></div>'+
    range('rate',player.speed*100,35,150,1)+options('rate',Object.fromEntries(speeds.map(r=>[r.toFixed(2),Math.round(r*100)+'%'])),player.speed.toFixed(2))+
    cut+check('ramp','每轮循环后提速 5%')+hint('原声与分轨变速时保持音高。循环提速最高到原速。'),306)
}
function sourcePanel(el){
  const available=isPaw(doc)?['band','minus','demo']:id==='demo'||doc.builtin?['demo']:doc.stem?['guitar','original','backing','demo']:['original','demo']
  const info={band:['audio-lines','五件乐器同步演奏，当前声部跟随所选练法'],minus:['mic-vocal','留出'+INST.name+'，和其他四件乐器一起练'],guitar:['audio-lines','从歌曲中提取的'+INST.stem+'声部'],original:['audio-waveform','听原始录音核对细节'],backing:['mic-vocal','跟其他声部合奏'],demo:['music-2','按当前谱面示范']}
  panel('source',el,'播放音轨',available.map(k=>row('switchSource',srcName(k),...info[k],'data-n="'+k+'"',k===player.source)).join('')+cut+
    (Object.keys(INST.tones).length>1?line('示范音色',options('tone',INST.tones,player.tone,'segBtns')):'')+
    (!player.sampled?line(drumming()?'叠加示范鼓':'叠加示范琴','<span id="guideText">'+Math.round(player.guide*100)+'%</span>')+range('guide',Math.round(player.guide*100)):'')+
    (doc.warning?hint(doc.warning):''),320)
}
function viewPanel(el){
  if(drumming())return panel('view',el,'鼓组与跟练',check('preview','圈出下一击')+row('noteHelp','鼓件与快捷键','keyboard','按住 Shift 轻击，松开重击')+hint('按 W 开始敲击跟练。按下鼓垫或对应字母键，敲齐当前一组后继续。'),315)
  const guitar=INST.id==='guitar',keys=INST.kind==='keys'
  panel('view',el,keys?'键盘与跟练':'指板与跟练',line(keys?'琴键标记':'指板标记',options('label',keys?{finger:'指法',pitch:'音名'}:{finger:'指号',fret:INST.kind==='bow'?'半音':'品位',pitch:'音名'},prefs.label,'segBtns'))+
    (keys?'':check('plucking',INST.kind==='bow'?'琴身与弓法特写':'右手拨弦特写'))+check('preview',keys?'描出下一组琴键':'预告下一手')+(INST.kind==='fret'?check('picking','谱下显示右手指法'):'')+
    (guitar?check('flat','正面视角')+check('mirror','左手琴 · 水平翻转')+cut+row('exhibit','查看完整木吉他','guitar','旋转、拆解和线框视图'):'')+cut+check('strict','听弹时检查多个和弦音')+hint('默认只需弹对最高音。多音检查同时听几个和弦音，适合安静环境。')+
    (guitar&&guitarNeck?.fallback?hint('当前显卡不支持三维渲染，已切换到平面指板。'):''),338)
}
function noteHelp(){
  if(drumming())return dialog('读鼓谱与敲击跟练',
    '<div class="refCards">'+[false,true].map(m=>'<section><h3>'+(m?'镲片 · 交叉符号':'鼓身 · 实心符号')+'</h3>'+
      DRUMS.filter(p=>!!p.metal===m).map(p=>line(p.name+'  ·  '+p.abbr,'<kbd>'+p.key+'</kbd>')).join('')+'</section>').join('')+'</div>'+
    hint('一个竖列的鼓点同时击打。标记越大力度越强，橙点表示建议复核。打开改谱后点空白处加鼓，按十六分音符吸附。'+
    '点鼓点可改力度、鼓件和整组时间。开闭踩镲不能在同一拍同时出现。')+cut+
    hint('按 W 或选择敲击跟练。用鼓垫或字母键敲齐每一组，可分次完成。Shift 加字母键轻击，空格跳过，Esc 结束。此模式不录音，不评价时差。'),true)
  if(INST.kind==='keys')return dialog('读卷帘谱与钢琴指法',
    '<div class="refCards"><section><h3>卷帘与下落音符</h3>'+hint('每一行是一个琴键，色条越长音越长。上方下落的音符落到琴键时按下。主色是右手，副色是左手。')+'</section><section><h3>手指编号</h3>'+
    PIANO_FINGERS.slice(1).map((f,i)=>line(String(i+1),'<b class="gold">'+f+'</b>')).join('')+'</section></div>'+hint('指法由音高推算，遇到大跳时提前换位，可在改谱中按你的习惯调整。'),true)
  if(INST.kind==='bow')return dialog('读指位谱与小提琴指法',
    '<div class="refCards"><section><h3>四根弦与指位</h3>'+hint('谱面从上到下是 E、A、D、G 弦。数字是左手手指，0 是空弦。指板上的浅色贴条是第一把位 1–4 指的位置。')+
    FINGERS.map((f,i)=>line(String(i),'<b class="gold">'+f+'</b>')).join('')+'</section><section><h3>简谱与弓法</h3>'+hint('谱面上方是简谱，点表示高低八度。右手 ⊓ 为下弓、∨ 为上弓，跟练时交替提示。')+'</section></div>',true)
  dialog('读谱与双手指法',
    '<div class="refCards"><section><h3>左手按弦</h3>'+hint('金色为当前手位，青色虚线为下一手。指板标记可切换成指号、品位或音名。和弦图中连在一起的同号圆点表示横按。')+
    FINGERS.map((f,i)=>line(String(i),'<b class="gold">'+f+'</b>')).join('')+'</section><section><h3>右手拨弦</h3>'+
    hint('1 弦最细，在谱面与音孔图上方。下扫从粗弦到细弦，上扫相反。谱面数字是品位，变调夹处算 0 品。')+
    Object.entries({P:'拇指 · 4 至 6 弦',I:'食指 · 3 弦',M:'中指 · 2 弦',A:'无名指 · 1 弦','•':'同时拨弦'}).map(([k,v])=>line(k,'<b class="gold">'+v+'</b>')).join('')+'</section></div>'+cut+
    '<div class="symbols">'+Object.entries(TECH).filter(([k])=>k).map(([k,v])=>'<span><b class="gold">'+k+'</b> '+v+'</span>').join('')+'</div>'+
    hint('指法与和弦由音高推算，同一个音可在多处演奏。技巧标记供练习参考，可在改谱中设置。'),true)
}
function help(){
  const lite=document.documentElement.classList.contains('android')
  dialog('弦境使用指南',
    '<div class="guideIntro">'+(lite?row('pick','导入谱子','file-music','选择弦境工程 .fretflow 或 score.json。'):row('importOptions','先挑一段来练','file-music','拖入本地音视频，或在导入菜单中指定起止时间。'))+
    (drumming()?row('noteHelp','看懂鼓谱与敲击跟练','drum','点击鼓件试听，打开改谱编辑鼓点和力度。'):row('noteHelp','看懂'+INST.sheet,'hand','点击乐器试听，开启改谱可加音或修改音符。'))+
    row('instructions','拆段、循环与跟练','repeat','在波形上拖选难句。跟练会等你完成这一组再前进。')+
    row('update','检查更新','download','当前版本 '+appVersion+(lite?' · 打开 GitHub 发布页查看并下载新版本。':' · 下载更新包，核验后只替换有变化的文件。'))+
    (lite?'':row('shortcut','添加到桌面和开始菜单','square-plus','以后不用再进文件夹找「启动弦境.exe」。不安装任何东西。'))+'</div>'+cut+
    '<div class="helpGrid">'+Object.entries({'Space':'播放 / 暂停 · 跟练时跳过','← →':'逐音试听','↑ ↓':'切换乐句','D':'难句与收藏','S':'从播放线拆段','L':'循环当前乐句','[ ]':'记下 A / B 点','− +':'缩放琴谱','E':'改谱','Ctrl Z / Y':'撤销 / 重做','Ctrl O':lite?'导入工程':'导入音视频','K':'节拍器','W':drumming()?'敲击跟练':'听弹跟练',...(['keys','drums'].includes(INST.kind)?{}:{'T':'调音器'}),'F':'全屏','M':'静音','Esc':'关闭面板 / 退出全屏'}).map(([key,t])=>line(t,'<kbd>'+key+'</kbd>')).join('')+'</div>'+
    hint('弦境 FretFlow '+appVersion+' · 吉他、钢琴、小提琴、尤克里里、架子鼓 · '+(lite?'支持导入工程，不支持离线自动识别。':'默认在本机完成扒谱和跟练。联网功能仅限可选的 AI 校对与检查更新。')),true)
}
function instructions(){
  if(drumming())return dialog('循环练鼓',hint('在波形上拖选需要练习的片段，按 L 开关循环。先选鼓身或镲片慢练，切回全鼓组后按 W，依次敲齐每一组。')+foot('help','返回指南'))
  dialog('快速练熟一个难句','<ol class="how"><li>用波形定位。拖出一段立即设为循环，按 L 可切回正常播放。</li><li>精确拆段时，先用方向键找准音，再按 S。点击谱面旁的乐句名，可以改名、合并或循环。</li><li>从 50% 或 75% 速度开始。勾选逐轮提速后，播放每循环一遍提速 5%，最高到原速。</li><li>戴上耳机，开启听弹，演奏提示的目标音。连续出现相同的音时，需要重新起音。空格跳过，按 W 暂停，失误位置可单独复练。</li><li>遇到误判时，先确认输入设备，减少环境噪声。'+(INST.kind==='keys'?'和弦较难时可先只练右手旋律。':'按 T 可以用调音器核对弦音。')+'</li></ol>'+foot('help','返回指南'))
}



let openingMic=false,lastHeard=-1,wrongCount=0
function micFailure(){
  listener.close();waiting=tuner=openingMic=false
  tick()
  const tip=document.documentElement.classList.contains('android')?'请在手机设置中找到「应用 → 弦境 → 权限」，允许在使用应用时访问麦克风。':'请确认麦克风已接好，并在 Windows 设置的「隐私和安全性 → 麦克风」中允许桌面应用访问。'
  dialog('麦克风未连接','<p>'+tip+'</p>'+
    hint('扬声器、蓝牙耳机或声卡没有可用输入时也会出现此提示。关闭后仍可正常走谱。')+foot('dismiss','知道了'))
}
async function tune(){
  if(openingMic)return
  if(drumming())return
  if(INST.kind==='keys')return toast('钢琴不需要调音器。')
  pause();hide();tuner=true
  dialog(INST.name+'调音器','<div class="tuning"><span id="tuneString">请单独拨响一根弦</span><strong id="tuneName">—</strong><span id="tuneFreq">标准音 A4 · 440 Hz</span><div class="tuneBar"><i></i></div><div class="line muted"><span>偏低</span><span id="tuneDelta">等待声音</span><span>偏高</span></div></div>'+
    '<div class="opts tuningKeys">'+Array.from({length:STRINGS},(_,i)=>STRINGS-i).map(s=>btn('pluckOpen',pitch(OPEN[s]),'','','data-n="'+s+'"')).join('')+'</div>'+
    hint((INST.kind==='bow'?'':'取下变调夹。')+'点击音名可听标准音，调弦时请小幅慢转。仅在此窗口打开时使用麦克风。'))
  openingMic=true
  try{await listener.open()}catch{if(tuner)micFailure()}finally{openingMic=false}
}
async function listen(){
  if(waiting){stopListen(true);return}
  if(openingMic)return
  hide();dismiss();pause();editing=false
  const [a,b]=player.bounds(),from=player.t>=b-.005?a:Math.max(a,player.t-.03)
  let i=ceilIdx(track,from)
  if(i>=track.length||track[i].t>=b)i=ceilIdx(track,a)
  if(!track[i]||track[i].t>=b)return toast('选区中没有音符，请扩大循环范围。')
  openingMic=true
  try{
    if(!drumming()&&!await listener.open())return
    padHits.clear()
    waiting=true;player.cycles=0;player.wait=true;listenIndex=i;wrongCount=0;lastHeard=-1;recordedError=-1
    sessionCount=listenErrors=0;mistakes.clear();listener.strict=prefs.strict
    player.seek(track[i].t)
    render()
  }catch{micFailure()}finally{openingMic=false}
}
function target(){
  const ev=track[listenIndex]
  if(!ev)return
  if(drumming()){
    const todo=ev.notes.filter(n=>!padHits.has(n.k))
    $('#listener').innerHTML='<b>敲 '+padLabel({notes:todo})+'</b><em id="signal">已过 '+sessionCount+' 组</em>'+btn('skip','跳过','step-forward')+btn('endListen','结束','check')
    return
  }
  const ps=ev.notes.map(n=>midi(n,doc.capo))
  listener.targets=ps
  const goal=pitch(Math.max(...ps))
  $('#listener').innerHTML='<span class="levelDot"></span><b>等你弹 '+(prefs.strict&&ps.length>1?'和弦':goal)+'</b><em id="signal">已过 '+sessionCount+' 音</em>'+btn('skip','跳过','step-forward')+btn('endListen','结束','mic-off')
}
function advance(dir=1,skip=false){
  if(!waiting)return
  const [a,b]=player.bounds()
  let next=listenIndex+dir
  if(skip)mistakes.add(listenIndex)
  if(next<0||track[next]?.t<a-.001)next=ceilIdx(track,a)
  if(next>=track.length||track[next].t>=b-.002){
    if(player.loop){next=ceilIdx(track,a);player.cycles++}
    else{player.t=doc.duration;stopListen(true);return}
  }
  listenIndex=next;recordedError=-1;wrongCount=0;padHits.clear()
  if(drumming()){player.t=track[next].t;tick()}
  else player.seek(track[next].t)
}
function stopListen(report=false){
  listener.close();waiting=false;player.wait=false;prevIndex=-2;tick()
  if(report){
    const rows=[...mistakes].slice(0,30).map(k=>row('practiceMiss','第 '+fmtMeasure(doc,track[k].t)+' 小节 · '+fmt(track[k].t,true),'repeat',track[k].notes.map(n=>drumming()?padName(n):n.k!=null?pitch(n.k):n.s+' 弦 '+n.f+' 品').join('  '),'data-n="'+k+'"')).join('')
    dialog('本轮跟练','<div class="session"><div><strong>'+sessionCount+'</strong>已完成</div><div><strong>'+mistakes.size+'</strong>可复练</div><div><strong>'+player.cycles+'</strong>循环次数</div></div>'+
      (rows?hint('点击跳过或出错的位置，单独循环这里。')+'<div class="scroller">'+rows+'</div>':hint(drumming()?'已结束敲击跟练。':'已停止收音。继续跟练时从播放线附近开始。'))+
      foot('dismiss','结束',btn('listen','继续跟练',drumming()?'drum':'mic')))
  }
}
function heard(data,hit){
  if(tuner){
    const live=data.freq&&Number.isFinite(data.num)
    if(!live&&performance.now()-lastHeard<830)return
    if(live)lastHeard=performance.now()
    const s=live?Array.from({length:STRINGS},(_,i)=>i+1).reduce((a,b)=>Math.abs(OPEN[a]-data.num)<Math.abs(OPEN[b]-data.num)?a:b):0
    const diff=live?Math.round((data.num-OPEN[s])*100):0
    $('#tuneString').textContent=live?stringName(s)+' · 目标 '+pitch(OPEN[s]):'请单独拨响一根弦'
    $('#tuneName').textContent=live?data.name:'—'
    $('#tuneFreq').textContent=live?data.freq.toFixed(1)+' Hz':'标准音 A4 · 440 Hz'
    $('#tuneDelta').textContent=live?(Math.abs(diff)<=5?'音准合适':(diff>0?'+':'')+diff+' 音分'):'等待声音'
    $('.tuneBar i').style.left=clamp(50+diff,0,100)+'%'
    $('.tuning').classList.toggle('good',!!live&&Math.abs(diff)<=5)
    return
  }
  if(!waiting)return
  const signal=$('#signal')
  if(!signal)return
  const goal=Math.max(...listener.targets)
  $('.levelDot').style.setProperty('--l',clamp(data.rms*120,0,9)+'px')
  if(hit){
    neck.pluck(track[listenIndex].notes)
    sessionCount++;lastHeard=performance.now()
    advance();return
  }
  if(performance.now()-lastHeard<330){signal.textContent='✓ 已过 '+sessionCount+' 音';return}
  if(data.name){
    signal.textContent='听到 '+data.name
    if(data.pitch!==goal&&data.rms>.005){
      wrongCount++
      if(wrongCount>=7&&recordedError!==listenIndex){
        mistakes.add(listenIndex);recordedError=listenIndex;listenErrors++
      }
    }else wrongCount=0
  }else{signal.textContent='已过 '+sessionCount+' 音';wrongCount=0}
}
const TONE={guitar:'#f3cc8d',piano:'#a9c8ff',violin:'#f5ad7d',ukulele:'#8fe3c4',drums:'#ffa18b'}
const COVER={piano:5,ukulele:6,violin:7,drums:8}
const DESC={guitar:'指弹 · 弹唱 · 单音，三维指板',piano:'双手卷帘谱、下落音符与伴奏织体',violin:'指位谱、简谱与弓法提示',ukulele:'四线谱与弹唱和弦',drums:'8 件原声鼓镲 · 分轨鼓谱与敲击跟练'}
function srcName(k){return ({band:'五件合奏',minus:'乐队伴奏',demo:drumming()?'示范鼓组':INST.kind==='keys'?'示范钢琴':'示范琴',original:'原声',guitar:INST.stem+'分轨',backing:'去'+INST.stem+'伴奏'})[k]||k}
function instrumentPanel(){
  pause()
  dialog('选择乐器','<div class="instGrid">'+ORDER.map(k=>'<button class="instCard'+(k===INST.id?' active':'')+'" data-do="pickInstrument" data-n="'+k+'" style="--tone:'+TONE[k]+'"><span class="glyph">'+icon(k==='guitar'?'guitar':k,24)+'</span><strong>'+esc(INSTRUMENTS[k].name)+'</strong><small>'+esc(DESC[k])+'</small></button>').join('')+'</div>'+
    (isPaw(doc)?'<div class="title2">一爪定拍 · 同一位置换声部</div>'+partButtons():'')+
    hint(id==='demo'||doc.builtin||drumming()?'切换后打开该乐器的精选练习曲。':'切换到架子鼓会打开鼓组精选曲，保留当前谱面。其他乐器按音域与指法重新编排，可撤销。'),true)
}
function pickInstrument(b){
  const k=dataKey(b);dismiss()
  prefs.instrument=k;prefs.importAs=k;prefsSave()
  if(k===INST.id)return
  if(id==='demo'||doc.builtin||k==='drums'||drumming()){study(k==='guitar'?3:k,true);return}
  remember()
  doc.instrument=k
  setInstrument(k)
  doc.capo=INST.kind==='fret'?Math.min(doc.capo,INST.capo):0
  doc.tracks={}
  stageFor();applyMode(Object.keys(MODES)[0],true);schedule()
  toast('已按'+INST.name+'重新编排 · Ctrl + Z 可撤销')
}
let aiInfo={configured:false,url:'',model:''},aiJob=0,aiPlan=null
const AI_SYSTEM='你是资深扒谱编曲老师。输入是自动识谱得到的文字谱面，音名后带 ? 表示置信度低。请根据乐理与常见流行和声，修正调性与和弦进行，并找出 uncertain 列表里明显误识别的音（泛音、衰减尾音、与和弦冲突的孤立短音）。只输出一个 JSON 对象，不要解释：{"key":"调性，如 G 或 Em","chords":[[起始秒,"和弦名"]],"drop":[uncertain 里要删除的序号],"summary":"一句中文说明"}。和弦名只用 C C# D Eb E F F# G Ab A Bb B，可加 m 7 maj7 m7 sus4 sus2 dim add9 后缀；第一个和弦从 0 秒开始，时间递增。'
function aiPanel(){
  if(drumming())return toast('鼓谱请对照原声校正鼓件与节拍。')
  pause();send('aiStatus')
  const host=u=>{try{return new URL(u).host}catch{return u}}
  dialog('AI 校对 · 用你自己的密钥',
    '<div class="aiState'+(aiInfo.configured?' on':'')+'"><b></b><span>'+(aiInfo.configured?'已配置 '+esc(aiInfo.model)+' · '+esc(host(aiInfo.url)):'尚未配置 · 弦境默认完全离线')+'</span></div>'+
    hint('支持 OpenAI 兼容接口，例如 DeepSeek、通义千问、Kimi、智谱、OpenAI，或本机 Ollama。密钥用 Windows 加密保存在本机，只在你点「AI 校对本曲」时连接。')+
    '<div class="aiFields"><span>接口地址</span>'+field('aiUrl',aiInfo.url,'placeholder="https://api.deepseek.com/v1" spellcheck="false"')+
    '<span>模型</span>'+field('aiModel',aiInfo.model,'placeholder="deepseek-chat" spellcheck="false"')+
    '<span>API 密钥</span>'+field('aiKey','','type="password" autocomplete="off" placeholder="'+(aiInfo.configured?'已保存，留空表示不修改':'sk-…')+'"')+'</div>'+
    suggestion('只发送谱面文字：曲名、拍速、调性、和弦和每小节的音名。不会上传录音或视频。AI 给出的修改要你确认后才会写入，可撤销。')+formError+
    '<div class="btns">'+(aiInfo.configured?btn('aiClear','清除密钥','','danger'):'')+btn('aiSave','保存设置')+
    btn('aiRun','AI 校对本曲','sparkles','primary',doc.builtin?'disabled title="内置练习曲已人工校订"':'')+'</div>')
}
function aiSave(run=false){
  const url=val('aiUrl').replace(/\/+$/,''),model=val('aiModel'),key=$('#aiKey').value.trim()
  if(!/^https:\/\/[^\s/]+/i.test(url)&&!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(url))return err('接口地址需以 https:// 开头（本机模型可用 http://localhost）。'),false
  if(!model)return err('请填写模型名称。'),false
  if(!key&&!aiInfo.configured)return err('请填写 API 密钥。'),false
  send('aiSave',{url,model,key});aiInfo={configured:true,url,model}
  if(!run)toast('AI 设置已保存在本机')
  return true
}
function aiRequest(){
  const bar=60/doc.bpm*doc.meter,bars=[]
  doc.notes.forEach(([t,p,c])=>{const i=Math.max(0,Math.floor((t-doc.offset)/bar));(bars[i]??=[]).push(pitch(p)+(c<.54?'?':''))})
  const uncertain=doc.notes.map((n,i)=>[i,n]).filter(([,n])=>n[2]<.6).slice(0,400).map(([i,[t,p,c]])=>[i,+t.toFixed(2),pitch(p),+c.toFixed(2)])
  const payload={title:doc.title,instrument:INST.name,bpm:doc.bpm,meter:doc.meter,key:doc.key,duration:+doc.duration.toFixed(2),
    chords:doc.chords.slice(0,400).map(c=>[+c.t.toFixed(2),c.name]),bars:bars.slice(0,300).map((b,i)=>[i+1,(b||[]).slice(0,40).join(' ')]),uncertain}
  return [{role:'system',content:AI_SYSTEM},{role:'user',content:JSON.stringify(payload)}]
}
function aiRun(){
  if(doc.builtin)return
  if(($('#aiUrl')&&(val('aiUrl')!==aiInfo.url||val('aiModel')!==aiInfo.model||$('#aiKey').value.trim()))&&!aiSave(true))return
  if(!aiInfo.configured)return err('请先填写接口地址、模型和密钥。')
  const job=++aiJob
  dialog('AI 正在校对','<div class="job"><div class="jobIcon">'+icon('sparkles',27)+'</div><div class="grow"><h3 class="ellipsis">'+esc(doc.title)+'</h3><small class="muted">'+esc(aiInfo.model)+' · 通常需要 10 – 60 秒</small></div></div><div id="progress"><b style="width:35%"></b></div>'+
    hint('只发送了谱面文字。完成后会先列出修改，确认后才写入。')+'<div class="btns">'+btn('aiCancel','取消')+'</div>')
  send('aiAsk',{job,messages:JSON.stringify(aiRequest())})
}
const SPELL={Db:'C#','D#':'Eb',Gb:'F#','G#':'Ab','A#':'Bb',Cb:'B',Fb:'E','E#':'F','B#':'C'}
function normChord(name){
  const m=String(name||'').trim().match(/^([A-G][#b]?)(.*)$/)
  if(!m)return null
  let suf=m[2].replace(/^min(?!or)/,'m').replace(/^maj$/,'').replace(/^M7$/,'maj7').replace(/^-/,'m').split('/')[0]
  const out=(SPELL[m[1]]||m[1])+suf
  return chordChoices.includes(out)?out:chordChoices.includes((SPELL[m[1]]||m[1])+suf.replace(/\d+$/,''))?(SPELL[m[1]]||m[1])+suf.replace(/\d+$/,''):null
}
function aiReply(m){
  if(m.job!==aiJob)return
  if(!m.ok)return dialog('AI 校对未完成','<p>'+esc(m.message||'接口没有返回结果。')+'</p>'+hint('请检查接口地址、模型名和密钥，或稍后再试。识谱结果没有改动。')+'<div class="btns">'+btn('ai','检查设置')+btn('dismiss','知道了','','primary')+'</div>')
  let data
  try{const text=String(m.text||''),a=text.indexOf('{'),b=text.lastIndexOf('}');data=JSON.parse(text.slice(a,b+1))}catch{return aiReply({job:m.job,ok:false,message:'AI 返回的内容不是可识别的 JSON。'})}
  const key=normChord(String(data.key||'').replace(/m$/,''))&&/^[A-G][#b]?m?$/.test(String(data.key||'').trim())?(SPELL[String(data.key).trim().replace(/m$/,'')]||String(data.key).trim().replace(/m$/,''))+(String(data.key).trim().endsWith('m')?'m':''):doc.key
  let chords=(Array.isArray(data.chords)?data.chords:[]).map(c=>Array.isArray(c)?{t:+c[0],name:normChord(c[1])}:{t:+c.t,name:normChord(c.name)})
    .filter(c=>c.name&&Number.isFinite(c.t)&&c.t>=0&&c.t<doc.duration).sort((a,b)=>a.t-b.t)
  chords=chords.filter((c,i)=>!i||c.name!==chords[i-1].name&&c.t-chords[i-1].t>.12).map(c=>({t:round(c.t),name:c.name,c:.9}))
  if(chords.length)chords[0].t=0
  const allowed=new Set(doc.notes.map((n,i)=>n[2]<.6?i:-1)),drop=[...new Set((Array.isArray(data.drop)?data.drop:[]).map(Number).filter(i=>allowed.has(i)))]
  const sameChords=!chords.length||JSON.stringify(chords.map(c=>[c.t,c.name]))===JSON.stringify(doc.chords.map(c=>[c.t,c.name]))
  aiPlan={key,chords:sameChords?null:chords,drop}
  const rows=[]
  if(key!==doc.key)rows.push('<div><span>调性</span><span><s>'+esc(doc.key)+'</s> → <ins>'+esc(key)+'</ins></span></div>')
  if(!sameChords){
    rows.push('<div><span>和弦</span><span><s>'+doc.chords.length+' 处</s> → <ins>'+chords.length+' 处</ins></span></div>')
    chords.slice(0,10).forEach(c=>{const old=doc.chords[floorIdx(doc.chords,c.t+.01)];if(old.name!==c.name)rows.push('<div><span>'+fmt(c.t)+'</span><span><s>'+esc(nameChord(old))+'</s> → <ins>'+esc(nameChord(c))+'</ins></span></div>')})
  }
  if(drop.length)rows.push('<div><span>疑似误识别</span><span><ins>删除 '+drop.length+' 个音</ins></span></div>')
  dialog('AI 校对结果',(data.summary?'<p>'+esc(String(data.summary).slice(0,240))+'</p>':'')+
    (rows.length?'<div class="aiDiff">'+rows.join('')+'</div>':hint('AI 认为当前识谱不需要修改。'))+
    hint('应用后会按新和弦与音符重新排指，各练法的手动改谱会重新生成，可用 Ctrl + Z 撤销。')+
    '<div class="btns">'+btn('dismiss','不应用')+(rows.length?btn('aiApply','应用修改','check','primary'):'')+'</div>')
}
function aiApply(){
  if(!aiPlan)return
  remember()
  const {key,chords,drop}=aiPlan,gone=new Set(drop)
  doc.key=key
  if(chords)doc.chords=chords
  if(gone.size)doc.notes=doc.notes.filter((_,i)=>!gone.has(i))
  doc.aiReviewed=new Date().toISOString().slice(0,10)
  doc.tracks={};aiPlan=null
  dismiss();applyMode(mode,true);schedule();toast('已应用 AI 校对 · Ctrl + Z 可撤销')
}
// In-app updates. The shell talks to GitHub; the page only shows states.
let appVersion='2.2.0',updateInfo=null,updateBusy=false
const mb=n=>n<1048576?Math.max(1,Math.round(n/1024))+' KB':(n/1048576).toFixed(n<10485760?1:0)+' MB'
function updatePanel(info=updateInfo){
  updateInfo=info
  const s=info?.state
  const head='<div class="aiState'+(s==='available'||s==='ready'?' on':'')+'"><b></b><span>当前版本 '+esc(appVersion)+(info?.version&&s!=='latest'?' · 最新 '+esc(info.version):'')+'</span></div>'
  let body='',buttons=''
  if(!s||s==='checking'){body=hint('正在连接 GitHub 查看最新版本……');buttons=btn('dismiss','关闭')}
  else if(s==='latest'){body='<p style="margin-top:14px">已经是最新版本。</p>';buttons=btn('dismiss','好的','','primary')}
  else if(s==='available'){
    body=(info.notes?'<div class="aiDiff"><div style="display:block;white-space:pre-wrap">'+esc(String(info.notes).slice(0,1500))+'</div></div>':'')+
      hint('需要下载 '+mb(info.size)+'，替换 '+info.changed+' 个文件。曲库、改谱和设置都不会动。下载完成后重启即可生效，旧文件会自动备份。')
    buttons=btn('dismiss','以后再说')+btn('updateDownload','下载更新 · '+mb(info.size),'download','primary')
  }else if(s==='progress'){
    body='<div id="progress"><b style="width:'+info.percent+'%"></b></div><div class="line"><span>正在下载并校验</span><b class="gold">'+info.percent+'%</b></div>'
    buttons=btn('dismiss','后台继续')
  }else if(s==='ready'){
    body='<p style="margin-top:14px">新版本 '+esc(info.version)+' 已下载并校验完成。</p>'+hint('现在重启大约几秒钟。也可以继续用，退出弦境时会自动换上新版本，放在托盘里也不会错过。')
    buttons=btn('dismiss','退出时再更新')+btn('updateRestart','立即重启更新','rotate-ccw','primary')
  }else if(s==='manual'){
    body='<p style="margin-top:14px">'+esc(info.message||'')+'</p>'+hint('会在手机浏览器里打开 GitHub 发布页，弦境本身仍然不联网。新版本直接覆盖安装，曲库会保留。')
    buttons=btn('dismiss','关闭')+btn('openRelease','打开发布页','download','primary','data-n="'+esc(info.page||'')+'"')
    return dialog('检查更新',head+body+'<div class="btns">'+buttons+'</div>')
  }else if(s==='full'){
    body='<p>新版本 '+esc(info.version||'')+' 更换了运行库或识谱模型，需要到发布页下载完整版。</p>'+hint('解压新版本后直接使用即可，曲库保存在系统用户目录，不会丢失。')
    buttons=btn('dismiss','关闭')+btn('openRelease','打开发布页','download','primary','data-n="'+esc(info.page||'')+'"')
  }else if(s==='error'){body='<p>'+esc(info.message||'检查更新失败。')+'</p>';buttons=btn('dismiss','关闭')+btn('updateCheck','重试','rotate-ccw','primary')}
  dialog('检查更新',head+body+cut+check('autoUpdate','启动时自动检查更新')+hint('关闭时弦境不会主动联网。更新文件来自 GitHub 发布页，并逐个核对 SHA-256。')+'<div class="btns">'+buttons+'</div>')
}
function updateMessage(m){
  const info=m.info
  if(m.quiet){
    if(info.state==='available'||info.state==='full'){updateInfo=info;toast('发现新版本 '+info.version+' · 点右下角「?」→ 检查更新',6000)}
    return
  }
  updateBusy=info.state==='progress'
  if(info.state==='progress'&&!$('#modalTitle')?.textContent.includes('检查更新')){updateInfo=info;return}
  if(modal.open&&$('#modalTitle')?.textContent!=='检查更新'&&info.state!=='ready')return
  updatePanel(info)
}
let full=false
function quit(remember=false){save();listener.close();send('quit',{remember})}
function beforeClose(busy,ask){
  if(!ask&&!busy){quit();return}
  send('stay')
  if(!ask){
    dialog('仍在分析','<p>退出会中断本次扒谱，已保存的曲目不受影响。</p>'+foot('quit','退出弦境',btn('stay','继续分析')),false,true)
    return
  }
  dialog('关闭弦境',
    '<p>'+(busy?'正在扒谱。放到托盘会继续分析，退出则中断本次扒谱。':'放到托盘后，正在播放的曲子和后台任务会继续，单击右下角托盘图标即可回来。')+'</p>'+
    '<label class="line">记住我的选择，下次不再询问<input type="checkbox" id="closeRemember"></label>'+
    hint('以后想改，右键托盘图标 →「点击 × 时」。')+
    foot('closeToTray','最小化到托盘',btn('stay','取消')+btn('closeQuit','退出弦境','x')))
}
const closeRemember=()=>!!$('#closeRemember')?.checked
function setVolume(v){
  prefs.volume=clamp(v,0,1);player.volume(prefs.volume);tick();prefsSave()
}
Object.assign(controls,{
  exhibit,focusModel:b=>instrument.focus(dataKey(b)),turn:()=>instrument.autorotate(),
  separate:b=>b.classList.toggle('active',!!instrument.expand()),wire:b=>b.classList.toggle('active',instrument.wireframe()),
  hide,dismiss,quit:()=>quit(),stay:()=>{if(progress&&priorJob)showJob();else dismiss()},
  closeQuit:()=>quit(closeRemember()),
  closeToTray:()=>{const remember=closeRemember();if(progress&&priorJob)showJob();else dismiss();send('tray',{remember})},
  minimize:()=>send('minimize'),maximize:()=>send('maximize'),close:()=>send('close'),full:()=>send('full'),
  instrument:instrumentPanel,pickInstrument,partStudy:b=>switchPart(dataKey(b)),importAs:b=>{prefs.importAs=dataKey(b);prefsSave();openImport()},
  ai:aiPanel,aiSave:()=>aiSave(),aiRun,aiApply,aiClear:()=>{send('aiClear');aiInfo={configured:false,url:'',model:''};aiPanel()},aiCancel:()=>{aiJob++;send('aiCancel');dismiss()},
  update:()=>{if(!updateBusy&&updateInfo?.state!=='ready'){send('updateCheck');updatePanel({state:'checking'})}else updatePanel()},
  updateCheck:()=>{send('updateCheck');updatePanel({state:'checking'})},updateDownload:()=>{send('updateDownload');updatePanel({state:'progress',percent:0})},
  updateRestart:()=>{save();send('updateRestart')},openRelease:b=>send('openRelease',{url:dataKey(b)}),
  shortcut:()=>{dismiss();send('shortcut')},
  library:openLibrary,archives:()=>send('library',{view:archiveView?'songs':'archive'}),restore:b=>send('restore',{id:dataKey(b)}),study:b=>study(studyKey(dataKey(b)),true),open:b=>{save();send('open',{id:dataKey(b)})},confirmArchive:archiveDialog,
  archive:b=>{if(id===dataKey(b))study(3);send('archive',{id:dataKey(b)});openLibrary()},
  pick:()=>{pause();dismiss();hide();pendingImport={start:0,end:0};send('pick')},
  importOptions:openImport,importMode:b=>{prefs.analysis=dataKey(b);prefsSave();$$('.choices button').forEach(x=>{x.classList.toggle('active',x===b);x.querySelector('svg:last-child:not(:first-child)')?.remove()});b.insertAdjacentHTML('beforeend',icon('check',16))},
  importPick:chooseFile,cancel:b=>{b.disabled=true;b.textContent='正在取消…';send('cancel')},
  export:exportMenu,doExport,song:songPanel,applySong,tap,
  halve:()=>$('#bpm').value=clamp(+val('bpm')/2,20,360),twice:()=>$('#bpm').value=clamp(+val('bpm')*2,20,360),onBeat:()=>$('#offset').value=fmt(player.t,true),
  resetStudy:()=>{remember();doc=builtin(doc.study);player.doc=doc;dismiss();applyMode(mode,true);schedule()},
  practice,pinLoop,savePin,focusPhrase:b=>startPhrase(practiceList[dataN(b)]),playPin:b=>startPhrase(doc.pins[dataN(b)]),
  removePin:b=>{remember();doc.pins.splice(dataN(b),1);schedule();popAgain(practice,by('practice'))},
  segments:sections,split,part:b=>seekPart(dataN(b)),toPart:b=>{hide();seekPart(dataN(b))},partLoop:b=>{hide();setLoop(...segRange(dataN(b)))},namePart,savePart,
  merge:b=>{remember();doc.segments.splice(dataN(b),1);clearLoop();refresh();dismiss()},autoParts,newParts,
  loop:()=>{hide();if(player.loop)clearLoop();else setLoop(...segRange())},loopOff:()=>{hide();clearLoop()},loopMenu:loopPanel,
  nowA:()=>$('#loopA').value=fmt(player.t,true),nowB:()=>$('#loopB').value=fmt(player.t,true),
  loopRange:()=>{const a=parseTime(val('loopA')),b=parseTime(val('loopB'));if(!Number.isFinite(a+b)||a<0||b>doc.duration+.01||b-a<.16)return err('范围需在曲内且相隔至少 0.16 秒。');hide();setLoop(a,b);player.start()},
  play:toggle,prev:()=>step(-1),next:()=>step(1),metronome:()=>{player.click=!player.click;tick();toast(player.click?'节拍器已开启 · '+doc.bpm+' BPM':'节拍器已关闭')},
  speed:speedPanel,rate:b=>{player.setSpeed(dataN(b));hide()},source:sourcePanel,
  switchSource:async b=>{hide();await player.setSource(dataKey(b))},
  tone:b=>{prefs.tone=player.tone=dataKey(b);prefs.tones[INST.id]=player.tone;prefsSave();hide();player.prepare().catch(()=>warn('加载示范音色失败。'))},
  mute:()=>{if(player.level){unmuted=player.level;setVolume(0)}else setVolume(unmuted)},
  chord:chordPanel,nextChord:()=>{if(drumming())return step(1);const next=doc.chords[currentChord()+1];if(next)seek(next.t)},pattern,
  setPattern:b=>{remember();doc.pattern=dataKey(b);hide();changeGrid()},
  hearChord:()=>player.preview({tech:INST.kind==='fret'?'↓':'',notes:INST.kind==='bow'?chordTones(val('chName')).pcs.map((p,i)=>({s:1,f:0,k:60+p+(p<5?12:0),d:1})):shape(val('chName'),doc.easy).map(n=>({...n,d:1.3}))}),saveChord:()=>saveChord(),insertChord:()=>saveChord(true),
  removeChord:()=>{remember();doc.chords.splice(currentChord(),1);hide();changeGrid()},
  view:viewPanel,label:b=>{prefs.label=dataKey(b);prefsSave();render();popAgain(viewPanel,by('view'))},
  smaller:()=>zoom(-.15),larger:()=>zoom(.15),resetZoom:()=>zoom(0),
  edit:()=>{pause();hide();if(!editing)editDrums();editing=!editing;render()},saveNote,deleteNote,review,audition,
  previewNote:()=>{stopRef();const e=readNote();if(e)player.preview(e)},
  reviewNext:()=>{if(saveNote())review()},
  samePitch:b=>{
    $('#string').value=dataKey(b);$('#fret').value=b.dataset.fret;$('#finger').value='auto'
    $('#float h2').textContent='修改音符 · '+pitch(midi({s:dataN(b),f:+b.dataset.fret},doc.capo))
    $$('.alternates button').forEach(n=>n.classList.toggle('active',n===b))
    stopRef();const e=readNote()
    if(e){const n=e.notes.find(v=>v.s===dataN(b));player.preview({notes:[n]});neck.pluck([n])}
  },
  snap:()=>{const grid=15/doc.bpm,t=parseTime(val('noteStart'));$('#noteStart').value=fmt(clamp(doc.offset+Math.round((t-doc.offset)/grid)*grid,0,doc.duration-.01),true)},
  undo:()=>history(undoStack,redoStack),redo:()=>history(redoStack,undoStack),
  warning:()=>dialog(drumming()?'鼓谱初稿':'参考编配',hint(doc.warning||'根据起音与频谱估计底鼓、军鼓和镲片。请对照原声核对重叠鼓点，通鼓和镲片种类可在改谱中手动调整。')+foot('dismiss','知道了')),
  listen,tune,endListen:()=>stopListen(true),skip:()=>advance(1,true),pluckOpen:b=>player.preview({notes:[{s:dataN(b),f:-doc.capo}]}),
  practiceMiss:b=>{const k=dataN(b);dismiss();const e=track[k];setLoop(Math.max(0,e.t-.16),Math.min(doc.duration,e.t+120/doc.bpm))},
  coach,practiceSection:b=>{dismiss();const [a,z]=segRange(dataN(b));setLoop(a,z);player.setSpeed(.75);player.start()},
  help,noteHelp,instructions
})



let priorJob='',jobState=null
function showJob(){if(progress&&priorJob){dialog('正在扒谱',priorJob,false,true);if(jobState)updateJob(jobState)}}
function updateJob(m){
  jobState=m
  if(!$('#progress'))return
  $('#progress b').style.width=m.percent+'%'
  $('#phase').textContent=m.detail;$('#percent').textContent=m.percent+'%'
}
chrome.webview.addEventListener('message',e=>{
  const m=e.data
  switch(m.type){
    case 'missing':study(get('lastDemo',3));break
    case 'score':progress=false;pendingImport={start:0,end:0}
      try{load(JSON.parse(m.data),m.id)}catch{warn('这首曲子的工程不完整。')}
      break
    case 'library':archiveView=!!m.archived;library=m.songs;listLibrary($('#search')?.value||'');break
    case 'picked':analyze(m.filename);break
    case 'progress':updateJob(m);break
    case 'cancelled':progress=false;dismiss();toast('已取消本次分析');break
    case 'dismiss':pendingImport={start:0,end:0};dismiss();break
    case 'exported':$('#printout').replaceChildren();if(m.ok)toast('已导出 '+m.filename);break
    case 'error':warn(m.message);break
    case 'window':
      full=m.fullscreen
      by('maximize').innerHTML=icon(m.maximized||full?'copy':'square',14)
      by('full').innerHTML=icon(full?'minimize':'maximize',18)
      by('full').title=full?'退出全屏  Esc':'全屏练习  F'
      document.body.classList.toggle('resizable',!!m.resizable);break
    case 'beforeClose':beforeClose(m.busy,m.ask);break
    case 'tray':
      // The microphone is not left listening behind a hidden window.
      if(m.hidden){if(waiting)stopListen();if(tuner){tuner=false;listener.close();dismiss()}}
      break
    case 'togglePlay':if(doc)toggle();break
    case 'phrase':if(doc?.segments?.length)seekPart(clamp(currentSegment()+(m.dir<0?-1:1),0,doc.segments.length-1));break
    case 'toast':toast(m.message,5000);break
    case 'restartUpdate':if(updateInfo?.state==='ready')controls.updateRestart();else updatePanel();break
    case 'aiStatus':aiInfo={configured:!!m.configured,url:m.url||'',model:m.model||''};break
    case 'aiReply':aiReply(m);break
    case 'version':appVersion=m.local;if(prefs.autoUpdate)send('updateCheck',{quiet:true});break
    case 'update':
      if(m.state==='applied')toast('已更新到弦境 '+m.version,5000)
      else if(m.state==='failed')warn('更新没有完成，已恢复原来的版本：'+m.message)
      else updateMessage(m)
      break
  }
})
document.addEventListener('click',e=>{
  const b=e.target.closest('button')
  if(!pop.hidden&&!pop.contains(e.target)&&popupKey!==b?.dataset.do&&!b?.matches('#section,#ab'))hide()
  if(e.target===modal&&!progress){
    const r=modal.getBoundingClientRect()
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dismiss()
  }
  if(!b||b.disabled)return
  if(b.dataset.mode&&doc){if(mode!==b.dataset.mode)applyMode(b.dataset.mode);return}
  if(b.dataset.do)run(b.dataset.do,b,e)
})
document.addEventListener('pointerdown',e=>{
  const edge=e.button===0&&e.target.closest('#edges i')
  if(edge){send('resize',{edge:+edge.dataset.edge});return}
  if(!e.target.closest('#float')&&!e.target.closest('button')&&e.target!==$('#tab'))hide()
  if(e.button===0&&e.target.closest('.drag')){
    if(e.detail>1)send('maximize');else send('drag')
  }
})
document.addEventListener('dblclick',e=>{
  const part=e.target.closest('#parts button')
  if(part)setLoop(...segRange(dataN(part)))
})
document.addEventListener('input',e=>{
  const el=e.target
  if(el.type==='range')el.style.setProperty('--fill',100*(+el.value-el.min)/(el.max-el.min)+'%')
  if((el.id==='string'||el.id==='fret')&&popupKey==='notes'){
    $('#finger').value='auto'
    $$('.alternates button').forEach(b=>b.classList.toggle('active',b.dataset.n===val('string')&&b.dataset.fret===val('fret')))
    const s=+val('string'),f=+val('fret')
    if(val('fret')!==''&&Number.isInteger(f)&&f>=0&&f+doc.capo<=FRETS)$('#float h2').textContent='修改音符 · '+pitch(midi({s,f},doc.capo))
  }
  if(el.id==='volume')setVolume(+el.value/100)
  if(el.id==='search')listLibrary(el.value)
  if(el.id==='rate'){
    player.setSpeed(+el.value/100)
    $('#rateTitle').textContent=el.value+'%';$('#beatRate').textContent=Math.round(player.speed*doc.bpm)+' BPM'
    $$('#float .opts button').forEach(b=>b.classList.toggle('active',dataN(b)===player.speed))
  }
  if(el.id==='guide'){
    player.guide=+el.value/100;$('#guideText').textContent=el.value+'%';if(player.guide)player.prepare()
  }
})
document.addEventListener('change',e=>{
  const el=e.target
  if(el.dataset.pref){
    prefs[el.dataset.pref]=el.checked;prefsSave()
    player.ramp=prefs.ramp;listener.strict=prefs.strict;prevIndex=-2;tick()
  }
  if(el.id==='easy'){remember();doc.easy=el.checked;hide();changeGrid()}
  if(el.id==='chName'){
    $('.chords>div:first-child').innerHTML='<b class="gold">'+esc(el.value)+'</b>'+diagram(el.value)
  }
})
modal.addEventListener('cancel',e=>{e.preventDefault();if(!progress)dismiss()})
document.addEventListener('keydown',e=>{
  const key=e.key.toLowerCase(),form=e.target.matches('input,select,textarea')
  const ctrl=e.ctrlKey||e.metaKey
  if(key==='escape'){
    e.preventDefault()
    if(modal.open){if(!progress)dismiss();else if(!$('#progress'))showJob()}
    else if(!pop.hidden)hide()
    else if(waiting)stopListen(true)
    else if(editing){editing=false;render()}
    else if(full)send('full')
    return
  }
  if(key==='enter'&&form){
    const target=(modal.open?modal:pop).querySelector('.btns .primary')
    if(target){e.preventDefault();target.click()}
    return
  }
  if(modal.open||!doc||form&&e.target.type!=='range')return
  if(e.altKey)return
  if(drumming()&&!ctrl&&!e.isComposing&&!form){
    const pad=DRUMS.find(p=>e.code==='Key'+p.key)
    if(pad){e.preventDefault();if(!e.repeat)strike(pad.k,e.shiftKey?.49:.92);return}
  }
  if(e.code==='Space'&&e.target.matches('button:focus-visible')&&e.target.closest('#float'))return
  const action=ctrl?({o:'pick',z:e.shiftKey?'redo':'undo',y:'redo',s:'export'})[key]:
    ({' ':'play',arrowleft:'prev',arrowright:'next',k:'metronome',w:'listen',l:'loop',f:'full',f11:'full',
     t:'tune',m:'mute',d:'practice',s:'split',e:'edit','?':'help','-':'smaller','=':'larger','+':'larger'})[key]
  if(action){
    e.preventDefault()
    if(e.repeat&&!['prev','next','smaller','larger'].includes(action))return
    if(waiting&&action==='play')advance(1,true)
    else run(action,by(action),e);return
  }
  if(ctrl)return
  if(key==='[')markA()
  if(key===']')markB()
  if(key==='home')seek(0)
  if(key==='end')seek(doc.duration)
  if(key==='arrowup'||key==='arrowdown'){e.preventDefault();seekPart(clamp(currentSegment()+(key==='arrowup'?-1:1),0,doc.segments.length-1))}
  if(key==='delete'&&popupKey==='notes')deleteNote()
})
let dragCount=0
window.addEventListener('dragenter',e=>{e.preventDefault();dragCount++;if(!progress)$('#drop').hidden=false})
window.addEventListener('dragover',e=>{e.preventDefault();e.dataTransfer.dropEffect='copy'})
window.addEventListener('dragleave',()=>{if(--dragCount<=0){dragCount=0;$('#drop').hidden=true}})
window.addEventListener('drop',e=>{
  e.preventDefault();dragCount=0;$('#drop').hidden=true
  if(progress)return
  const f=e.dataTransfer.files[0]
  if(!f)return toast('请拖入已下载到本机的音频或视频。')
  pause();dismiss();pendingImport={start:0,end:0};send('drop',{},[f])
})
window.addEventListener('resize',hide)
window.addEventListener('pagehide',()=>{save();listener.close()})
icons()
let seed=20261218
const rnd=()=>{seed=seed*16807%2147483647;return seed}
$('#glints').innerHTML=Array.from({length:75},()=>'<i style="left:'+rnd()*100+'%;top:'+rnd()*100+'%;opacity:'+(.12+rnd()*.5)+';--d:'+(.55+rnd()*1.85)+'px"></i>').join('')
if(location.search==='?qa=1')window.lab={get doc(){return doc},get mode(){return mode},get editing(){return editing},get track(){return track},get id(){return id},get waiting(){return waiting},get prefs(){return prefs},get appVersion(){return appVersion},get updateInfo(){return updateInfo},player,listener,get neck(){return neck},get board(){return board},timeline,load,study,save,tick,applyMode,seek,setLoop,listen,selectNote,insertAt,heard,run,controls,hide,render,dismiss,advance}
send('aiStatus')
const previous=get('lastSong','demo')
study(get('lastDemo',3))
send('ready',{id:previous})

