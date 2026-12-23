import {round,pianoChord,pianoFingers,useInstrument,shape,OPEN} from './music.js'

import {pawPart,PAW_BPM} from './paw.js'
// Practice arrangements for the non-guitar instruments. They are FretFlow's
// own teaching versions: melodies follow the public tune, and rhythm, key and
// accompaniment were arranged for practice. No recording is included.
// Notes may carry `v` (0–1), a playback level: accompaniment sits under the tune.
const PC={C:0,'C#':1,Db:1,D:2,'D#':3,Eb:3,E:4,F:5,'F#':6,Gb:6,G:7,'G#':8,Ab:8,A:9,'A#':10,Bb:10,B:11}
const key=s=>{const m=s.match(/^([A-G][#b]?)(\d)$/);return 12*(+m[2]+1)+PC[m[1]]}
// A line is "start:length:note" in grid units.
const parse=line=>String(line||'').trim().split(/\s+/).filter(Boolean).map(s=>{const [a,b,n]=s.split(':');return {u:+a,len:+b,k:key(n)}})

function wave(events,duration){
  return Array.from({length:1600},(_,k)=>{
    const t=k/1600*duration
    let amp=.01
    for(const e of events){const dt=t-e.t;if(dt>0&&dt<2.2)amp+=.4*Math.sqrt(e.notes.length)*Math.exp(-dt*4.4)}
    return Math.min(.95,amp*(.86+.17*Math.cos(k*3.1)+.1*Math.sin(k*2.3)))
  })
}
function chordList(chart,bar){
  const chords=[]
  chart.forEach((names,i)=>names.forEach((name,k)=>{
    if(!chords.length||name!==chords.at(-1).name)chords.push({t:round((i+k/names.length)*bar),name,c:1})
  }))
  chords[0].t=0
  return chords
}

// City of Stars, piano, B dorian, two hands, eighth-note grid. The theme is
// played twice: the second time with the tune in octaves and a fuller left hand.
function stars(){
  const bpm=88,meter=4,beat=60/bpm,bar=beat*meter,unit=beat/2
  const first=[['Bm7'],['Bm7'],['E7'],['Amaj7'],['F#m7'],['Bm7'],['E7'],['Dmaj7'],['Dmaj7'],
    ['Bm7'],['F#m7'],['Amaj7'],['E'],['A','F#m7'],['Bm'],['Bm7']]
  const tune=[
    '',
    '0:1:B4 1:1:C#5 2:2:D5 4:4:F#5',
    '0:2:G#5 2:1:A5 3:1:F#5 4:1:G#5 5:1:E5 6:2:F#5',
    '0:6:C#5',
    '0:1:B4 1:1:C#5 2:2:D5 4:4:F#5',
    '0:1:G#5 1:1:A5 2:1:F#5 3:1:G#5 4:1:E5 5:1:F#5 6:2:C#5',
    '2:2:C#5 4:4:D5',
    '',
    '0:1:F#5 1:1:E5 2:1:F#5 3:1:E5 4:4:F#5',
    '0:1:F#5 1:1:E5 2:1:F#5 3:1:C#5 4:1:C#5 5:1:C#5 6:1:C#5 7:1:C#5',
    '0:4:C#5 6:1:C#5 7:1:B4',
    '0:2:F#5 2:6:G#4',
    '0:1:E4 1:1:F#4 2:1:C#5 3:1:B4 4:2:G#4 6:2:F#4',
    '0:8:B4',
    '0:1:B4 1:1:C#5 2:2:D5 4:4:F#5',
    '0:8:B4'
  ]
  const chart=[...first,...first.slice(1),['Bm7'],['Bm']]
  const lines=[...tune,...tune.slice(1),'0:1:B4 1:1:C#5 2:2:D5 4:4:F#5','']
  const names=[[0,'前奏 · 分解和弦'],[1,'主题 · 星光之城'],[5,'主题再现'],[9,'副句 · 美好的开始'],[13,'梦的尾声'],[15,'回到主题'],
    [16,'第二遍 · 八度旋律'],[24,'副句 · 第二遍'],[28,'梦的尾声 · 第二遍'],[31,'尾声']]
  return piano({title:'City of Stars',sub:'爱乐之城',en:'La La Land · piano study',key:'Bm',bpm,meter,beat,bar,unit,chart,tune:lines,names,cover:5,
    doubled:i=>i>=16&&i<=30,
    credit:'Justin Hurwitz 作曲 · 电影《爱乐之城》。弦境钢琴练习改编，旋律参考公开字母谱，节奏与伴奏为改编，主题完整演奏两遍。'})
}
function piano(song){
  useInstrument('piano')
  const {bar,unit,chart,tune,beat}=song
  const duration=round(bar*chart.length),score=[],melody=[],notes=[]
  for(let i=0;i<chart.length;i++){
    const cells=new Map(),add=(u,n)=>{if(!cells.has(u))cells.set(u,[]);const ns=cells.get(u);if(!ns.some(m=>m.k===n.k))ns.push(n)}
    const full=song.doubled?.(i)
    for(const n of parse(tune[i])){
      const note={k:n.k,h:'R',d:round(n.len*unit*.97),c:1}
      add(n.u,note);melody.push({t:round(i*bar+n.u*unit),notes:[{...note}]})
      if(full)add(n.u,{k:n.k+12,h:'R',d:note.d,c:1,v:.62})
    }
    const last=i===chart.length-1
    for(let u=0;u<8;u++){
      const names=chart[i],name=names[u>=8/names.length*(names.length-1)&&names.length>1?names.length-1:0]
      const [root,fifth]=pianoChord(name,'L')
      const third=pianoChord(name,'R')[1].k-12
      const tones=[root.k,fifth.k,root.k+12,third>root.k+12?third:third+12]
      if(last){if(u===0)for(const k of [root.k,fifth.k,root.k+12])add(0,{k,h:'L',d:round(bar*.95),c:1,v:.75});continue}
      const k=tones[[0,1,2,3,2,1,2,3][u]]
      add(u,{k,h:'L',d:round(unit*(u===0?3.6:1.8)),c:1,v:u===0?.78:.6})
      if(full&&u===0)add(0,{k:fifth.k,h:'L',d:round(unit*3.6),c:1,v:.6})
    }
    for(const [u,ns] of [...cells.entries()].sort((a,b)=>a[0]-b[0])){
      const t=round(i*bar+u*unit)
      ns.sort((a,b)=>a.k-b.k)
      score.push({t,notes:ns})
      for(const n of ns)notes.push([t,n.k,1,n.d])
    }
  }
  pianoFingers(score);pianoFingers(melody)
  return {version:1,instrument:'piano',title:song.title,sub:song.sub,en:song.en,key:song.key,bpm:song.bpm,meter:song.meter,offset:0,capo:0,duration,
    notes:notes.sort((a,b)=>a[0]-b[0]||a[1]-b[1]),score,melody,chords:chordList(chart,bar),segments:song.names.map(([i,name])=>({t:round(i*bar),name})),
    wave:wave(score,duration),stem:false,builtin:true,study:'piano',cover:song.cover,credit:song.credit,arrangement:'钢琴练习版',pattern:'ballad',
    pins:[{name:'主题 · 起句',a:bar,b:bar*3},{name:'副句 · 连续同音',a:bar*9,b:bar*11},{name:'八度旋律',a:bar*16,b:bar*18}]}
}

// Can't Help Falling in Love, ukulele fingerstyle in F, 3/4. Every eighth note
// is picked: the tune rings on strings 1–2 over a rolling 3-2-1 pattern.
function falling(){
  useInstrument('ukulele')
  const bpm=120,meter=3,beat=60/bpm,bar=beat*meter,unit=beat/2,per=6
  const verse=(a,b,c)=>[
    ['F',a],['Am','0:6:C5'],['Dm',b],['Dm','0:4:G4 4:2:A4'],['Bb','0:6:Bb4'],['F','0:6:A4'],['C','0:12:G4'],['C',''],
    ...ending(c)]
  // "...but I can't help falling in love with you"
  const ending=(tail=true)=>[['Bb','0:6:C4'],['C','0:6:D4'],['Dm','0:6:E4'],['Dm','0:6:F4'],
    ['Bb','0:3:G4 3:3:A4'],['F','0:6:Bb4'],['C','0:6:A4'],['C7','0:6:G4'],['F',tail?'0:12:F4':'0:18:F4'],['F','']]
  const bridge=[['Am','0:1:E4 1:1:A4 2:2:C5 4:2:E5'],['E7','0:6:D5'],['Am','0:1:E4 1:1:A4 2:2:C5 4:2:E5'],['E7','0:6:D5'],
    ['Am','0:1:E4 1:1:A4 2:2:C5 4:2:E5'],['E7','0:6:D5'],['Am','0:2:C5 2:2:C5 4:2:A4'],['D7','0:3:C5 3:3:A4'],['Gm','0:2:Bb4 2:10:A4'],['C7','']]
  const bars=[['F',''],['F',''],...verse('0:6:F4','0:4:G4 4:2:F4'),...bridge,...verse('0:6:F4','0:6:F4'),...ending(false),['F','']]
  const score=[],melody=[],notes=[]
  // Pick order per bar; the tune's string is skipped while it rings.
  const pattern={1:[3,2,4,2,4,2],2:[3,1,4,1,4,1],3:[4,2,1,2,1,2]}
  const stringOf=p=>p>=69?1:p>=64?2:3
  const spans=bars.flatMap(([,line],i)=>parse(line).map(m=>({s:stringOf(m.k),a:i*per+m.u,b:i*per+m.u+m.len})))
  const busyAt=at=>spans.find(r=>r.a<=at&&at<r.b)?.s||0
  bars.forEach(([name,line],i)=>{
    const grip=shape(name),gripOn=s=>grip.find(n=>n.s===s)
    const cells=new Map(),add=(u,n)=>{if(!cells.has(u))cells.set(u,[]);const ns=cells.get(u);if(!ns.some(m=>m.s===n.s))ns.push(n)}
    for(const m of parse(line)){
      const s=stringOf(m.k),f=m.k-OPEN[s],held=gripOn(s)
      const finger=f?(held?.f===f?held.finger:Math.min(4,Math.max(1,f>4?4:f))):0
      const n={s,f,finger,d:round(m.len*unit*.99),c:1}
      add(m.u,n);melody.push({t:round(i*bar+m.u*unit),notes:[{...n}]})
    }
    if(i===bars.length-1){for(const n of grip)add(0,{...n,d:round(bar*.95),c:1,v:.7});}
    else for(let u=0;u<per;u++){
      const busy=busyAt(i*per+u)
      const order=busy?pattern[busy]:[3,2,1,2,1,2]
      let s=order[u]
      if(s===busy)s=4
      const g=gripOn(s)||grip[0]
      if(!cells.get(u)?.some(n=>n.s===g.s))add(u,{s:g.s,f:g.f,finger:g.finger,d:round(unit*(u===0?5:3.2)),c:1,v:u===0?.66:.5})
    }
    for(const [u,ns] of [...cells.entries()].sort((a,b)=>a[0]-b[0])){
      const t=round(i*bar+u*unit)
      ns.sort((a,b)=>b.s-a.s)
      score.push({t,notes:ns})
      for(const n of ns)notes.push([t,OPEN[n.s]+n.f,1,n.d])
    }
  })
  const chart=bars.map(([n])=>[n]),duration=round(bars.length*bar)
  const at=i=>round(i*bar)
  const doc={version:1,instrument:'ukulele',title:"Can't Help Falling in Love",sub:'情不自禁爱上你',en:'Ukulele fingerstyle study',key:'F',bpm,meter,offset:0,capo:0,duration,
    notes:notes.sort((a,b)=>a[0]-b[0]||a[1]-b[1]),score,melody,chords:chordList(chart,bar),
    segments:[{t:0,name:'前奏 · 分解和弦'},{t:at(2),name:'主歌 · Wise men say'},{t:at(10),name:'忍不住爱上你'},{t:at(20),name:'桥段 · Like a river flows'},
      {t:at(30),name:'主歌 · Take my hand'},{t:at(48),name:'尾声 · 再唱一遍'}],
    wave:wave(score,duration),stem:false,builtin:true,study:'ukulele',cover:6,pattern:'waltz',writtenCapo:0,
    credit:'George Weiss、Hugo Peretti、Luigi Creatore 作曲 · 猫王原唱。弦境尤克里里指弹练习改编（F 调），旋律参考公开字母谱，指弹伴奏为改编。',arrangement:'尤克里里指弹版',
    pins:[{name:'主歌 · 换弦保持旋律',a:at(2),b:at(6)},{name:'桥段 · 快速上行',a:at(20),b:at(24)}]}
  return doc
}

// My Heart Will Go On, violin in G major. One long legato line: the verse,
// the chorus, then the chorus again an octave higher on the E string.
function heart(){
  useInstrument('violin')
  const bpm=100,beat=60/bpm,bar=beat*4,unit=beat/2,line=16
  const verse=[
    '0:1:G4 1:1:G4 2:2:G4 4:2:G4 6:1:F#4 7:7:G4',
    '0:2:G4 2:2:F#4 4:4:G4 8:2:A4 10:2:B4 12:4:A4',
    '0:1:G4 1:1:G4 2:2:G4 4:2:G4 6:2:F#4 8:2:G4 10:2:G4 12:4:D4',
    '0:2:G4 2:1:G4 3:1:G4 4:2:G4 6:2:F#4 8:8:G4',
    '0:2:G4 2:2:F#4 4:4:G4 8:2:A4 10:2:B4 12:4:A4',
    '0:1:G4 1:1:G4 2:2:G4 4:2:G4 6:2:F#4 8:2:G4 10:2:G4 12:4:D4']
  const chorus=[
    '0:3:G4 3:3:A4 6:1:D4 7:3:D5 10:2:C5 12:1:B4 13:3:A4',
    '0:2:B4 2:1:C5 3:3:B4 6:1:A4 7:1:G4 8:2:F#4 10:1:G4 11:1:G4 12:4:D4',
    '0:3:G4 3:3:A4 6:1:D4 7:3:D5 10:2:C5 12:1:B4 13:3:A4',
    '0:1:B4 1:1:C5 2:4:B4 6:1:A4 7:1:G4 8:4:F#4 12:4:G4',
    '0:2:G4 2:2:F#4 4:2:G4 6:2:A4 8:4:B4 12:2:A4 14:18:G4']
  const verseChords=[['G'],['D'],['C'],['D'],['G'],['D'],['G'],['D'],['C'],['D'],['G'],['D']]
  const chorusChords=[['G'],['D'],['C'],['D'],['G'],['D'],['C'],['D'],['G'],['D'],['C'],['G']]
  const notes=[],sections=[]
  let cursor=0
  const play=(lines,shift)=>lines.forEach(text=>{
    let end=0
    for(const n of parse(text)){
      notes.push([round((cursor+n.u)*unit),n.k+shift,1,round(n.len*unit+.04)])
      end=Math.max(end,n.u+n.len)
    }
    cursor+=Math.max(line,Math.ceil(end/line)*line)
  })
  sections.push({t:0,name:'主歌 · Every night in my dreams'});play(verse,0)
  sections.push({t:round(cursor*unit),name:'副歌 · Near, far'});play(chorus,0)
  sections.push({t:round(cursor*unit),name:'副歌 · 高八度'});play(chorus,12)
  const duration=round(cursor*unit)
  const chart=[...verseChords,...chorusChords,...chorusChords]
  return {version:1,instrument:'violin',title:'My Heart Will Go On',sub:'泰坦尼克号',en:'Violin legato study',key:'G',bpm,meter:4,offset:0,capo:0,duration,
    notes:notes.sort((a,b)=>a[0]-b[0]),chords:chordList(chart,bar),segments:sections,
    wave:wave(notes.map(([t])=>({t,notes:[1]})),duration),stem:false,builtin:true,study:'violin',cover:7,
    credit:'James Horner 作曲 · 席琳·迪翁原唱，电影《泰坦尼克号》主题曲。弦境小提琴练习改编（G 大调），旋律参考公开字母谱，副歌第二遍升高八度。',arrangement:'小提琴连弓版',
    pins:[{name:'副歌 · 八度跳进 D4 → D5',a:round(12*bar),b:round(14*bar)},{name:'高八度 · E 弦换把',a:round(24*bar),b:round(26*bar)}]}
}
const builders={drums:()=>pawPart('drums'),piano:stars,ukulele:falling,violin:heart}
export const featured={drums:{title:'一爪定拍',sub:'弦境原创',bpm:PAW_BPM,meter:4},piano:{title:'City of Stars',sub:'爱乐之城',bpm:88,meter:4},ukulele:{title:"Can't Help Falling in Love",sub:'情不自禁爱上你',bpm:120,meter:3},violin:{title:'My Heart Will Go On',sub:'泰坦尼克号',bpm:100,meter:4}}
export function featuredSong(id){
  const doc=builders[id]()
  useInstrument(id)
  return doc
}
