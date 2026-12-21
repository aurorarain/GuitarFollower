import {icon,icons} from './icons.js'
import {createTrack,chordChoices,shape,transpose,suggestCapo,assignFingers,fmt,fmtMeasure,OPEN,MODES,TECH,FINGERS,strumNames,floorIdx,ceilIdx,midi,pitch,round,clamp,rightHand,rightFingers,validDoc,practicePhrases} from './music.js'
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
  mode:'strum',analysis:'mix',tone:'steel',zoom:1,ramp:false,autoloop:false,...get('preferences',{})}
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
    if(id==='demo')put('study'+(doc.study||0),doc)
    else send('save',{id,title:doc.title,bpm:doc.bpm,duration:doc.duration,content:JSON.stringify(doc)})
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
  player.loop=state.loop??null
  markerA=player.loop?.[0]??null;markerB=player.loop?.[1]??null
  applyMode(mode,true);schedule()
}
const player=new Player(tick,warn)
const listener=new Listener(player,heard)
const neck=new Neck($('#stage'),(n,right)=>{
  if(editing&&!right){
    const event=track[index()]
    if(event&&Math.abs(event.t-player.t)<.06)writeNote(index(),n.s,n.f)
    else insertAt(player.t,n.s,n.f)
  }else{
    if(waiting||tuner)return
    player.preview({notes:[n]});neck.pluck([n])
    toast(n.s+' 弦 '+(n.f?n.f+' 品':'空弦')+' · '+pitch(midi(n,doc.capo)),1050)
  }
})
const timeline=new Tab($('#tab'),$('#wave'),{
  seek:t=>seek(t),note:(i,s,e)=>selectNote(i,s,e),add:(t,s,e)=>insertAt(t,s,0,e),pause:()=>pause(),
  loop:(a,b)=>setLoop(a,b),zoom:delta=>zoom(delta),string:s=>{if(!waiting)player.preview({notes:[{s,f:0}]})}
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
  if(!Object.hasOwn(MODES,name))name='finger'
  pause();hide()
  doc.tracks??={}
  if(!doc.tracks[name])doc.tracks[name]=createTrack(doc,name)
  if(!doc.tracks[name].length){
    delete doc.tracks[name]
    if(name!=='strum'){toast('当前音区没有可用指法，已切到弹唱');return applyMode('strum',true)}
    toast('当前节拍偏移超出歌曲，请调整首拍');return
  }
  mode=name;track=doc.tracks[name];player.track=track
  prefs.mode=mode;prefsSave()
  if(id!=='demo')put('songMode.'+id,mode)
  doc.practiceMode=mode
  mistakes=new Set();sessionCount=0;listenErrors=0
  if(!force)editing=false
  render()
}
async function load(score,newId,source=''){
  if(!validDoc(score)){warn('谱面不完整，无法打开。请检查工程或重新导入音视频。');return}
  save();pause();hide();dismiss()
  if(newId!=='demo'){
    const last=get('songMode.'+newId,score.practiceMode)
    mode=Object.hasOwn(MODES,last)?last:'finger'
  }
  doc=score;id=newId;track=[];prevIndex=-2;markerA=markerB=null;waiting=false
  editing=false;dirty=false;undoStack.length=0;redoStack.length=0
  player.bind(doc,track,id)
  put('lastSong',id);if(id==='demo')put('lastDemo',doc.study||0)
  applyMode(mode,true)
  if(newId!=='demo')schedule()
  if(doc.warning)toast(doc.warning,8000)
  if(!doc.builtin&&newId!=='demo'){
    try{await player.setSource(source||(doc.stem&&!doc.warning?'guitar':'original'))}
    catch(e){warn('未能读取伴随音轨，仍可播放示范琴。')}
  }
}
function study(i=3,choose=false){
  if(!Number.isInteger(i)||!demoNames[i])i=3
  save()
  const d=get('study'+i,null)
  if(choose)mode=i===3?'strum':'finger'
  load(d&&validDoc(d)?d:demo(i),'demo')
}
function render(){
  if(!doc)return
  prevIndex=-2;prevBeat=prevChord=prevSegment=prevBar=-2;lastClock=''
  $('#title').textContent=doc.title
  $('#title').title=doc.title
  $('#coach').hidden=!(doc.builtin&&doc.study===3)
  $('.album').innerHTML=cover(doc.builtin?doc.study:-1)
  const key=String(doc.key||'').replace(/m$/,'')
  $('#meta').innerHTML=[doc.capo?esc(transpose(String(doc.key||''),-doc.capo))+' 指法':esc(key)+(String(doc.key).endsWith('m')?' 小调':' 大调'),doc.bpm+' BPM',doc.meter+'/4',doc.capo?'夹 '+doc.capo+' 品':'标准调弦'].join('<b></b>')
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
  const unclear=track.filter(e=>!e.suggested&&(e.omitted||e.notes.some(n=>n.c<.54))).length
  $('#contextText').innerHTML=editing?'<small>点数字修改 · 点弦线加音</small><button data-do="undo" class="gold">撤销</button>':
    mode==='strum'?'<span>建议扫弦</span><button data-do="pattern">'+esc(strumNames[doc.pattern||'folk'])+icon('chevron-down',14)+'</button>':
    (doc.warning?'<button class="review" data-do="warning">'+icon('triangle-alert',14)+'参考编配</button>':'')+
    (unclear?'<button class="review" data-do="review" title="跳到下一个待复核音">'+icon('scan-line',15)+unclear+' 处待核对</button>':'')+
    '<button data-do="noteHelp" title="查看左右手指法和技巧符号">'+icon('hand',15)+'指法说明</button>'
  timeline.set(doc,track)
  tick()
}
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
  if(prevChord!==ch){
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
  if(idx!==prevIndex){
    const ev=track[idx],ns=ev.notes
    const addName=n=>({...n,name:pitch(midi(n,doc.capo),false)})
    const next=track[idx+1]
    const sweep=mode==='strum'&&ev.suggested
    const leftGrip=sweep?shape(nameChord(doc.chords[ch]),doc.easy):ns
    const future=sweep?(doc.chords[ch+1]?shape(nameChord(doc.chords[ch+1]),doc.easy):[]):(next?.notes||[])
    neck.set(leftGrip.map(addName),future.map(addName),{...prefs,capo:doc.capo,strike:ns,tech:ev.tech,reduced:media.matches},frame&&player.playing)
    const left=ns.map(n=>n.s+' 弦 '+(n.f?n.f+' 品':'空弦'))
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
    $('#stage').setAttribute('aria-label',left.join('，'))
    prevIndex=idx
  }
  if(!frame){
    const running=player.playing||waiting
    $('#play').innerHTML=icon(running?'pause':'play',25);$('#play').classList.toggle('is-playing',running)
    $('#play').setAttribute('aria-label',running?'暂停':'播放')
    $('#speed').innerHTML=icon('gauge',18)+player.speed.toFixed(2).replace(/0$/, '')+'×'+icon('chevron-up',14)
    for(const [k,active] of Object.entries({metronome:player.click,loop:!!player.loop,loopMenu:!!player.loop,listen:waiting})){
      by(k).classList.toggle('active',active);by(k).setAttribute('aria-pressed',active)
    }
    $('#source').innerHTML=icon('headphones',18)+sources[player.source]+icon('chevron-up',14)
    by('mute').innerHTML=icon(player.level?'volume-2':'volume-x',18)
    $('#volume').value=player.level*100;$('#volume').style.setProperty('--fill',player.level*100+'%')
    $('#listener').hidden=!waiting;$('#contextText').hidden=waiting
    if(waiting)target()
  }
  timeline.update({t,index:idx,loop:player.loop,edit:editing,showPicking:prefs.picking})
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
  pause();doc.tracks[mode]=track;refresh()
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
  if(!neck.model){toast('当前三维模型尚未就绪。');return}
  pause()
  dialog('暮汐   /   木吉他',
    '<div class="exhibitWindow"><canvas id="entire" aria-label="拖动旋转吉他，滚轮缩放，双击复位"></canvas>'+
    '<div class="inscription"><strong>Evening Tide</strong><small>FRETFLOW &nbsp; / &nbsp; 01</small></div><div class="specs">642 mm 弦长 · 22 品 · 钢弦</div></div>'+
    '<div class="line viewerBar"><div id="focusViews">'+options('focusModel',{whole:'整琴',head:'琴头',neck:'指板',body:'琴身',bridge:'琴桥'},'whole')+'</div><div class="opts">'+btn('turn','旋转','rotate-ccw')+btn('separate','分解','rows-3')+btn('wire','线框','hash')+'</div></div>'+
    hint('按住鼠标拖动查看不同角度，滚轮缩放。双击回到整琴。'),true)
  modal.classList.add('exhibit')
  instrument=new Instrument($('#entire'),neck)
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
    row('importMode','完整歌曲','audio-lines','先分离吉他，保留原声与去吉他伴奏。处理需要一些时间。','data-n="mix"',prefs.analysis==='mix')+
    row('importMode','清晰吉他','guitar','推荐用于独奏、指弹录音和吉他教学片段，直接识别。','data-n="direct"',prefs.analysis==='direct')+
    '</div>'+cut+'<h2>只扒想练的一段</h2>'+hint('起止位置支持分秒或秒数。留空处理全曲，每次最长 20 分钟。')+
    '<div class="line twoFields"><label>从 '+field('startTime',pendingImport.start?fmt(pendingImport.start,true):'','placeholder="00:00"')+'</label><label>到 '+field('endTime',pendingImport.end?fmt(pendingImport.end,true):'','placeholder="曲末"')+'</label></div>'+formError+
    suggestion('选项会记住音频类型，时间范围只用于本次导入。歌曲保存在本机，可随时改谱。')+
    foot('importPick','选择音频或视频',btn('dismiss','取消')))
}
function chooseFile(){
  const start=parseTime(val('startTime')),end=parseTime(val('endTime'))
  if(!Number.isFinite(start+end)||start<0||start>86400||end&&end-start<.25||end-start>1200){err('请确认结束位置在起点之后，且时长不超过 20 分钟。');return}
  pendingImport={start,end}
  dismiss();send('pick')
}
function analyze(filename){
  pause();busyFile=filename;progress=true
  dialog('正在扒谱','<div class="job"><div class="jobIcon">'+icon('audio-waveform',29)+'</div><div class="grow"><h3 class="ellipsis">'+esc(filename)+'</h3><small class="muted">'+(prefs.analysis==='mix'?'完整歌曲 · 提取吉他声部':'清晰吉他 · 直接分析')+'</small></div></div>'+
    '<div id="progress"><b></b></div><div class="line"><span id="phase">启动本地分析引擎</span><b class="gold" id="percent">0%</b></div>'+
    hint('完成后会自动打开六线谱。橙色小点表示需要你听一听的地方。')+
    '<div class="btns">'+btn('cancel','取消分析')+'</div>',false,true)
  priorJob=Array.from(modal.children).slice(1).map(el=>el.outerHTML).join('')
  send('analyze',{mode:prefs.analysis,...pendingImport})
  pendingImport={start:0,end:0}
}
let archiveView=false
function coach(){
  pause()
  const j=currentSegment(),seg=doc.segments[j],[a,b]=segRange(j)
  const labels=doc.chords.filter(c=>c.t>=a-.001&&c.t<b-.001).map(nameChord)
  if(!labels.length||doc.chords[currentChord()].t<a-.01)labels.unshift(nameChord(doc.chords[floorIdx(doc.chords,a)]))
  const advice=doc.capo===1?seg.tip:'夹位已改变，请按指板所示的新把位练习。'
  dialog('分段练习 · '+seg.name,
    '<div class="coachCover"><span>'+cover(3)+'</span><div><h3>'+esc(doc.title)+'</h3><small>孙燕姿原唱 · 参考李荣浩版调性</small></div></div>'+
    hint('本地吉他示范，由弦境重新编配。原始练法为 G 指法，夹 1 品，实际音高为 A♭。')+
    '<div class="coachChords">'+labels.slice(0,8).map(esc).join(' <i>→</i> ')+'</div><p>'+esc(advice||'先练熟每次和弦转换，再开节拍器跟弹。')+'</p>'+
    hint(({finger:'指弹版把旋律和低音分给不同琴弦。先试单音，再加上拇指低音。',strum:'下扫由粗弦到细弦，上扫只带过最细的三根弦。点主界面上的和弦可查看按法。',lead:'单音版保留上声部，先按指板记住每一拍的落点。'})[mode])+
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
  const studies=[3,0,1,2].map(k=>{const local=get('study'+k);return [local&&validDoc(local)?local:demoNames[k],k]}).filter(([d,k])=>match(d.title)||k===3&&match('孙燕姿 李荣浩 副歌'))
  const songs=library.filter(d=>match(d.title))
  $('#books').innerHTML=(!archiveView&&studies.length?'<div class="title2">精选练习</div><div class="bookGrid">'+studies.map(([d,k])=>
    '<button data-do="study" data-n="'+k+'" class="book book'+k+(id==='demo'&&doc.study===k?' current':'')+'"><span class="bookArt">'+cover(k)+'</span><strong class="ellipsis">'+esc(d.title)+'</strong><small>'+(k===3?'副歌练习版':'原创')+' · '+d.bpm+' BPM</small></button>'
  ).join('')+'</div>':'')+
  '<div class="title2">'+(archiveView?'已归档':'本地导入')+' · '+songs.length+'</div><div class="scroller">'+(songs.length?songs.map(s=>archiveView?row('restore',s.title,'archive-restore','点击恢复到曲库 · '+fmt(s.duration),'data-n="'+esc(s.id)+'"'):'<div class="entry">'+row('open',s.title,'file-music',fmt(s.duration)+'  ·  '+s.bpm+' BPM'+(s.saved?'  ·  '+s.saved:''),'data-n="'+esc(s.id)+'"',s.id===id)+btn('confirmArchive','','archive','','data-n="'+esc(s.id)+'" title="移出曲库"')+'</div>').join(''):
    hint(term?'没有找到这首曲子。':archiveView?'这里还没有归档。':'把一段木吉他录音或视频拖进窗口，即可生成你的第一首谱。'))+'</div>'
}
function archiveDialog(el){
  const s=library.find(d=>d.id===dataKey(el));if(!s)return
  dialog('移出曲库','<p>将「'+esc(s.title)+'」移入本机归档。</p>'+hint('原始录音或视频仍会保留。可从归档列表恢复这首曲子。')+
    '<div class="btns">'+btn('library','返回')+btn('archive','确认移出','','primary','data-n="'+esc(s.id)+'"')+'</div>')
}
function exportMenu(){
  pause();save()
  let opts=[['fretflow','弦境工程','archive','各练法的当前琴谱与可用音轨'],['pdf','PDF 六线谱','file-text','A4 可打印琴谱'],['mid','MIDI','music-2','保留节拍、起音和音高'],['musicxml','MusicXML','file-music','带弦号与品位的制谱文件'],['txt','纯文本六线谱','align-justify','适合复制到笔记或分享']]
  if(!doc.builtin&&id!=='demo'){
    opts.push(['original','原声音轨','audio-lines','MP3'])
    if(doc.stem)opts.push(['guitar','吉他分轨','guitar','MP3'],['backing','去吉他伴奏','mic-vocal','MP3'])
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
  const recommend=suggestCapo(doc.chords)
  const keyNames=Object.fromEntries(chordChoices.slice(0,24).map(k=>[k,k]))
  dialog('曲目信息与校拍',
    (doc.builtin&&doc.study===3?hint('《我不难过》 · 孙燕姿原唱 · 参考李荣浩版练习调性。弦境编配，仅含自制吉他示范。'):'')+
    line('曲名',field('songName',doc.title,'maxlength="120" style="width:72%"'))+
    line('调性',select('tonality',keyNames,doc.key))+line('拍号',select('meter',{2:'2 / 4',3:'3 / 4',4:'4 / 4',6:'6 / 4'},doc.meter))+
    line('每分钟拍数','<div class="opts">'+btn('halve','½')+number('bpm',doc.bpm,20,360,.1)+btn('twice','×2')+btn('tap','点按测速')+'</div>')+
    line('首拍位置','<div class="opts">'+field('offset',fmt(doc.offset,true),'style="width:104px"')+btn('onBeat','对齐播放线')+'</div>')+
    cut+line('变调夹',select('capo',Object.fromEntries(Array.from({length:13},(_,k)=>[k,k?'第 '+k+' 品':'不使用'])),doc.capo))+
    '<div class="hint">标准调弦 E₂ A₂ D₃ G₃ B₃ E₄ · '+(recommend?'弹唱建议夹在 '+recommend+' 品，可减少大横按。':'这首曲子适合用原位和弦练习。')+'</div>'+
    hint('改拍会更新扫弦节奏。变调夹保持原调并重新排指，超出音域的低音会省去。更换夹位会覆盖各模式改谱，可撤销。')+formError+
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
  if(change&&mode!=='strum'&&!doc.notes.some(n=>n[1]>=40+capo&&n[1]<=86))return err('这个夹位无法弹出当前音区，请降低夹位。')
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
  const notes=shape(name,doc.easy),low=Math.min(...notes.map(n=>n.f||99)),high=Math.max(...notes.map(n=>n.f))
  const start=high>5?Math.max(1,low):1
  const parts=['<svg width="162" height="155" viewBox="0 0 162 155" class="diagram" aria-label="'+esc(name)+' 指法图" fill="none">']
  const label=(x,y,v,c,size=12)=>'<text x="'+x+'" y="'+y+'" text-anchor="middle" dominant-baseline="central" font-size="'+size+'" font-weight="700" fill="'+c+'">'+v+'</text>'
  if(start>1)parts.push(label(13,37,start+'fr','#c6c6c6',10))
  for(let finger=1;finger<=4;finger++){
    const held=notes.filter(n=>n.finger===finger)
    if(held.length<2)continue
    const y=26+(held[0].f-start+.5)*21
    const a=31+(6-held[0].s)*21,b=31+(6-held.at(-1).s)*21
    parts.push('<path d="M'+a+' '+y+'H'+b+'" stroke="#ebbb72" stroke-width="12" opacity=".56" stroke-linecap="round"/>')
  }
  for(let i=0;i<=5;i++){
    const x=31+i*21
    parts.push('<path d="M31 '+(26+i*21)+'h105M'+x+' 26v105" stroke="#a4abb3" stroke-width=".86"/>')
    if(start===1&&i===0)parts.push('<path d="M30 26h107" stroke="#eee1c7" stroke-width="4"/>')
    const n=notes.find(n=>n.s===6-i)
    parts.push(label(x,144,6-i,'#98a1ac',10))
    if(!n||!n.f)parts.push(label(x,12,!n?'×':'○',!n?'#aeaca7':'#f2cc8e'))
    else{
      const y=26+(n.f-start+.5)*21
      parts.push('<circle cx="'+x+'" cy="'+y+'" r="9" fill="#f4cc88"/>',label(x,y,n.finger,'#261f14'))
    }
  }
  return parts.join('')+'</svg>'
}
function chordPanel(el){
  pause()
  const k=currentChord(),c=doc.chords[k],name=nameChord(c)
  const next=nameChord(doc.chords[k+1])
  panel('chord',el,'和弦指法','<div class="line chords"><div><b class="gold">'+esc(name)+'</b>'+diagram(name)+'</div>'+(doc.chords[k+1]?'<div><b>'+esc(next)+'</b>'+diagram(next)+'</div>':'')+'</div>'+
    hint('从左到右为 6 至 1 弦。○ 为空弦，× 不弹，圆点内为左手指号。')+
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
  panel('pattern',el,'弹唱节奏',
    Object.entries(strumNames).map(([k,v])=>row('setPattern',v,'guitar',({ballad:'↓ · ↓ ↑ ↓ · ↓ ·  /  ↓ · ↓ ↑ ↓ ↑ ↓ ·',folk:'↓ · ↓ ↑ · ↑ ↓ ↑',simple:'↓ · ↓ · ↓ · ↓ ·',light:'↓ · · ↑ ↓ · · ↑',waltz:'低音 · 高音 · 高音'})[k],'data-n="'+k+'"',(doc.pattern||'folk')===k)).join('')+
    cut+line('简化常见大横按','<input type="checkbox" id="easy" '+(doc.easy?'checked':'')+'>')+
    hint('扫弦方案根据和弦生成，换方案将重新生成弹唱谱。'),320)
}



function editableNote(i,s){
  const e=track[i]
  return e?.notes.find(n=>n.s===s)
}
function writeNote(i,s,f){
  const ev=track[i]
  if(!ev||f+doc.capo>22||s<1||s>6)return toast('该位置超出指板范围。')
  remember()
  let n=editableNote(i,s)
  if(n){n.f=f;n.c=1;n.finger=null}
  else{n={s,f,c:1,d:60/doc.bpm};ev.notes.push(n)}
  delete ev.suggested;assignFingers(ev.notes)
  changedTrack();player.preview(ev);neck.pluck([n])
}
function insertAt(t,s,f,event){
  pause()
  t=round(clamp(t,0,Math.max(0,doc.duration-.01)))
  const next=ceilIdx(track,t)
  let i=[next,next-1].find(k=>track[k]&&Math.abs(t-track[k].t)<.04)
  if(i!=null){
    if(!editableNote(i,s))writeNote(i,s,f)
  }else{
    remember()
    i=next
    const e={t,notes:assignFingers([{s,f,c:1,d:Math.min(60/doc.bpm,doc.duration-t)}])}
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
  const e=track[i],n=editableNote(i,s)
  const choices=Object.fromEntries(Array.from({length:6},(_,i)=>[i+1,(i+1)+' 弦 · '+pitch(OPEN[i+1]+doc.capo,false)]))
  const exact=[]
  for(let string=1;string<=6;string++){
    const fret=midi(n)-OPEN[string]
    if(fret<0||fret+doc.capo>22||string!==s&&editableNote(i,string))continue
    exact.push('<button data-do="samePitch" data-n="'+string+'" data-fret="'+fret+'" class="'+(string===s?'active':'')+'">'+string+' 弦 '+(fret?fret+' 品':'空弦')+'</button>')
  }
  const needsReview=!e.suggested&&(e.omitted||e.notes.some(note=>note.c<.54))
  const coords=event?{x:event.clientX+18,y:event.clientY+16}:null
  if(coords&&coords.x+352>innerWidth)coords.x=event.clientX-364
  panel('notes',$('#edit'),'修改音符 · '+pitch(midi(n,doc.capo)),
    '<div class="line">'+select('string',choices,s)+'<span>品位</span>'+number('fret',n.f,0,22-doc.capo)+'</div>'+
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
function readNote(){
  const s=Number(val('string')),f=Number(val('fret')),d=Number(val('noteLength')),t=parseTime(val('noteStart'))
  if(val('fret')===''||!Number.isInteger(f)||f<0||f+doc.capo>22||!(d>=.02&&d<=30)||!Number.isFinite(t)||t<0||t>=doc.duration){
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
  remember();delete e.suggested;e.notes=e.notes.filter(n=>n.s!==editString)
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
  pause();editing=true
  let i=index()
  for(let k=1;k<=track.length;k++){
    const j=(i+k)%track.length,e=track[j]
    if(!e.suggested&&(e.omitted||e.notes.some(n=>n.c<.54))){
      render()
      selectNote(j,(e.notes.find(n=>n.c<.54)||e.notes[0]).s)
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
  const available=id==='demo'||doc.builtin?['demo']:doc.stem?['guitar','original','backing','demo']:['original','demo']
  const info={guitar:['guitar','从歌曲中提取的吉他'],original:['audio-waveform','听原始录音核对细节'],backing:['mic-vocal','跟其他声部合奏'],demo:['music-2','按当前琴谱示范']}
  panel('source',el,'播放音轨',available.map(k=>row('switchSource',sources[k],...info[k],'data-n="'+k+'"',k===player.source)).join('')+cut+
    line('示范音色',options('tone',{steel:'钢弦',nylon:'尼龙弦'},player.tone,'segBtns'))+
    (player.source!=='demo'?line('叠加示范琴','<span id="guideText">'+Math.round(player.guide*100)+'%</span>')+range('guide',Math.round(player.guide*100)):'')+
    (doc.warning?hint(doc.warning):''),320)
}
function viewPanel(el){
  panel('view',el,'指板与跟练',line('指板标记',options('label',{finger:'指号',fret:'品位',pitch:'音名'},prefs.label,'segBtns'))+
    check('plucking','右手拨弦特写')+check('preview','预告下一手')+check('picking','谱下显示右手指法')+check('flat','正面视角')+check('mirror','左手琴 · 水平翻转')+cut+
    row('exhibit','查看完整木吉他','guitar','旋转、拆解和线框视图')+cut+check('strict','听弹时检查多个和弦音')+hint('默认只需弹对最高音。多音检查同时听几个和弦音，适合安静环境。')+
    (neck.fallback?hint('当前显卡不支持三维渲染，已切换到平面指板。'):''),338)
}
function noteHelp(){
  dialog('读谱与双手指法',
    '<div class="refCards"><section><h3>左手按弦</h3>'+hint('金色为当前手位，青色虚线为下一手。指板标记可切换成指号、品位或音名。和弦图中连在一起的同号圆点表示横按。')+
    FINGERS.map((f,i)=>line(String(i),'<b class="gold">'+f+'</b>')).join('')+'</section><section><h3>右手拨弦</h3>'+
    hint('1 弦最细，在谱面与音孔图上方。下扫从粗弦到细弦，上扫相反。谱面数字是品位，变调夹处算 0 品。')+
    Object.entries({P:'拇指 · 4 至 6 弦',I:'食指 · 3 弦',M:'中指 · 2 弦',A:'无名指 · 1 弦','•':'同时拨弦'}).map(([k,v])=>line(k,'<b class="gold">'+v+'</b>')).join('')+'</section></div>'+cut+
    '<div class="symbols">'+Object.entries(TECH).filter(([k])=>k).map(([k,v])=>'<span><b class="gold">'+k+'</b> '+v+'</span>').join('')+'</div>'+
    hint('指法与和弦由音高推算，同一个音可在多处演奏。技巧标记供练习参考，可在改谱中设置。'),true)
}
function help(){
  dialog('弦境使用指南',
    '<div class="guideIntro">'+row('importOptions','先挑一段来练','file-music','拖入本地音视频，或在导入菜单中指定起止时间。')+
    row('noteHelp','看懂六线谱与模拟指板','hand','点击琴弦试听，点和弦看指法图，开启改谱可加音和改品位。')+
    row('instructions','拆段、循环与听弹','repeat','波形上拖选难句。听弹模式会等你弹对再前进。')+'</div>'+cut+
    '<div class="helpGrid">'+Object.entries({'Space':'播放 / 暂停 · 听弹时跳过','← →':'逐音试听','↑ ↓':'切换乐句','D':'难句与收藏','S':'从播放线拆段','L':'循环当前乐句','[ ]':'记下 A / B 点','− +':'缩放琴谱','E':'改谱','Ctrl Z / Y':'撤销 / 重做','Ctrl O':'导入音视频','K':'节拍器','W':'听弹跟练','T':'调音器','F':'全屏','M':'静音','Esc':'关闭面板 / 退出全屏'}).map(([key,t])=>line(t,'<kbd>'+key+'</kbd>')).join('')+'</div>'+
    hint('FretFlow 1.0 · 离线木吉他工作室 · 所有声音只在本机处理。'),true)
}
function instructions(){
  dialog('快速练熟一个难句','<ol class="how"><li>用波形定位。拖出一段立即设为循环，按 L 可切回正常播放。</li><li>精确拆段时，先用方向键找准音，再按 S。点击六线谱旁的乐句名，可以改名、合并或循环。</li><li>从 50% 或 75% 速度开始。勾选逐轮提速后，播放每循环一遍提速 5%，最高到原速。</li><li>戴上耳机，开启听弹，弹出提示的目标音。重复的同一个音需要重新拨弦。空格跳过，按 W 暂停，失误位置可单独复练。</li><li>遇到误判先用调音器核对。完整歌曲中吉他不够清楚时，尝试导入吉他独奏片段。</li></ol>'+foot('help','返回指南'))
}



let openingMic=false,lastHeard=-1,wrongCount=0
function micFailure(){
  listener.close();waiting=tuner=openingMic=false
  tick()
  dialog('麦克风未连接','<p>请确认麦克风已接好，并在 Windows 设置的「隐私和安全性 → 麦克风」中允许桌面应用访问。</p>'+
    hint('扬声器、蓝牙耳机或声卡没有可用输入时也会出现此提示。关闭后仍可正常走谱。')+foot('dismiss','知道了'))
}
async function tune(){
  if(openingMic)return
  pause();hide();tuner=true
  dialog('木吉他调音器','<div class="tuning"><span id="tuneString">请单独拨响一根弦</span><strong id="tuneName">—</strong><span id="tuneFreq">标准音 A4 · 440 Hz</span><div class="tuneBar"><i></i></div><div class="line muted"><span>偏低</span><span id="tuneDelta">等待声音</span><span>偏高</span></div></div>'+
    '<div class="opts tuningKeys">'+[6,5,4,3,2,1].map(s=>btn('pluckOpen',pitch(OPEN[s]),'','','data-n="'+s+'"')).join('')+'</div>'+
    hint('取下变调夹。点击音名可听标准音，旋钮请小幅慢转。仅在此窗口打开时使用麦克风。'))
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
    if(!await listener.open())return
    waiting=true;player.cycles=0;player.wait=true;listenIndex=i;wrongCount=0;lastHeard=-1;recordedError=-1
    sessionCount=listenErrors=0;mistakes.clear();listener.strict=prefs.strict
    player.seek(track[i].t)
    render()
  }catch{micFailure()}finally{openingMic=false}
}
function target(){
  const ev=track[listenIndex]
  if(!ev)return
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
  listenIndex=next;recordedError=-1;wrongCount=0
  player.seek(track[next].t)
}
function stopListen(report=false){
  listener.close();waiting=false;player.wait=false;prevIndex=-2;tick()
  if(report){
    const rows=[...mistakes].slice(0,30).map(k=>row('practiceMiss','第 '+fmtMeasure(doc,track[k].t)+' 小节 · '+fmt(track[k].t,true),'repeat',track[k].notes.map(n=>n.s+' 弦 '+n.f+' 品').join('  '),'data-n="'+k+'"')).join('')
    dialog('本轮跟练','<div class="session"><div><strong>'+sessionCount+'</strong>已弹对</div><div><strong>'+mistakes.size+'</strong>可复练</div><div><strong>'+player.cycles+'</strong>循环次数</div></div>'+
      (rows?hint('点击跳过或音高不符的位置，单独循环这里。')+'<div class="scroller">'+rows+'</div>':hint('已停止收音。继续跟练时从播放线附近开始。'))+
      foot('dismiss','结束',btn('listen','继续跟练','mic')))
  }
}
function heard(data,hit){
  if(tuner){
    const live=data.freq&&Number.isFinite(data.num)
    if(!live&&performance.now()-lastHeard<830)return
    if(live)lastHeard=performance.now()
    const s=live?[1,2,3,4,5,6].reduce((a,b)=>Math.abs(OPEN[a]-data.num)<Math.abs(OPEN[b]-data.num)?a:b):0
    const diff=live?Math.round((data.num-OPEN[s])*100):0
    $('#tuneString').textContent=live?s+' 弦 · 目标 '+pitch(OPEN[s]):'请单独拨响一根弦'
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
let full=false
function quit(){save();listener.close();send('quit')}
function beforeClose(busy){
  if(!busy){quit();return}
  send('stay')
  dialog('仍在分析','<p>退出会中断本次扒谱，已保存的曲目不受影响。</p>'+foot('quit','退出弦境',btn('stay','继续分析')),false,true)
}
function setVolume(v){
  prefs.volume=clamp(v,0,1);player.volume(prefs.volume);tick();prefsSave()
}
Object.assign(controls,{
  exhibit,focusModel:b=>instrument.focus(dataKey(b)),turn:()=>instrument.autorotate(),
  separate:b=>b.classList.toggle('active',!!instrument.expand()),wire:b=>b.classList.toggle('active',instrument.wireframe()),
  hide,dismiss,quit,stay:()=>{showJob()},minimize:()=>send('minimize'),maximize:()=>send('maximize'),close:()=>send('close'),full:()=>send('full'),
  library:openLibrary,archives:()=>send('library',{view:archiveView?'songs':'archive'}),restore:b=>send('restore',{id:dataKey(b)}),study:b=>study(dataN(b),true),open:b=>{save();send('open',{id:dataKey(b)})},confirmArchive:archiveDialog,
  archive:b=>{if(id===dataKey(b))study(3);send('archive',{id:dataKey(b)});openLibrary()},
  pick:()=>{pause();dismiss();hide();pendingImport={start:0,end:0};send('pick')},
  importOptions:openImport,importMode:b=>{prefs.analysis=dataKey(b);prefsSave();$$('.choices button').forEach(x=>{x.classList.toggle('active',x===b);x.querySelector('svg:last-child:not(:first-child)')?.remove()});b.insertAdjacentHTML('beforeend',icon('check',16))},
  importPick:chooseFile,cancel:b=>{b.disabled=true;b.textContent='正在取消…';send('cancel')},
  export:exportMenu,doExport,song:songPanel,applySong,tap,
  halve:()=>$('#bpm').value=clamp(+val('bpm')/2,20,360),twice:()=>$('#bpm').value=clamp(+val('bpm')*2,20,360),onBeat:()=>$('#offset').value=fmt(player.t,true),
  resetStudy:()=>{remember();doc=demo(doc.study);player.doc=doc;dismiss();applyMode(mode,true);schedule()},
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
  tone:b=>{prefs.tone=player.tone=dataKey(b);prefsSave();hide();player.prepare().catch(()=>warn('加载示范音色失败。'))},
  mute:()=>{if(player.level){unmuted=player.level;setVolume(0)}else setVolume(unmuted)},
  chord:chordPanel,nextChord:()=>{const next=doc.chords[currentChord()+1];if(next)seek(next.t)},pattern,
  setPattern:b=>{remember();doc.pattern=dataKey(b);hide();changeGrid()},
  hearChord:()=>player.preview({tech:'↓',notes:shape(val('chName'),doc.easy)}),saveChord:()=>saveChord(),insertChord:()=>saveChord(true),
  removeChord:()=>{remember();doc.chords.splice(currentChord(),1);hide();changeGrid()},
  view:viewPanel,label:b=>{prefs.label=dataKey(b);prefsSave();render();popAgain(viewPanel,by('view'))},
  smaller:()=>zoom(-.15),larger:()=>zoom(.15),resetZoom:()=>zoom(0),
  edit:()=>{pause();hide();editing=!editing;render()},saveNote,deleteNote,review,audition,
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
  warning:()=>dialog('参考编配',hint(doc.warning)+foot('dismiss','知道了')),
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
      by('full').title=full?'退出全屏  Esc':'全屏练习  F';break
    case 'beforeClose':beforeClose(m.busy);break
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
    if(val('fret')!==''&&Number.isInteger(f)&&f>=0&&f+doc.capo<=22)$('#float h2').textContent='修改音符 · '+pitch(midi({s,f},doc.capo))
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
if(location.search==='?qa=1')window.lab={get doc(){return doc},get mode(){return mode},get editing(){return editing},get track(){return track},get id(){return id},get waiting(){return waiting},get prefs(){return prefs},player,listener,neck,timeline,load,study,save,tick,applyMode,seek,setLoop,listen,selectNote,insertAt,heard,run,controls,hide,render,dismiss,advance}
const previous=get('lastSong','demo')
study(get('lastDemo',3))
send('ready',{id:previous})

