import {round,transpose,pianoChord,pianoFingers,useInstrument} from './music.js'

// Practice arrangements for the non-guitar instruments. They are FretFlow's
// own teaching versions: melodies follow the public tune, and rhythm, key and
// harmony were arranged for practice. No recording is included.
const PC={C:0,'C#':1,Db:1,D:2,'D#':3,Eb:3,E:4,F:5,'F#':6,Gb:6,G:7,'G#':8,Ab:8,A:9,'A#':10,Bb:10,B:11}
const key=s=>{const m=s.match(/^([A-G][#b]?)(\d)$/);return 12*(+m[2]+1)+PC[m[1]]}
// A line is "start:length:note" in grid units.
const parse=line=>line.trim().split(/\s+/).filter(Boolean).map(s=>{const [a,b,n]=s.split(':');return {u:+a,len:+b,k:key(n)}})

function wave(events,duration){
  return Array.from({length:1600},(_,k)=>{
    const t=k/1600*duration
    let amp=.01
    for(const e of events){const dt=t-e.t;if(dt>0&&dt<2.2)amp+=.4*Math.sqrt(e.notes.length)*Math.exp(-dt*4.4)}
    return Math.min(.95,amp*(.86+.17*Math.cos(k*3.1)+.1*Math.sin(k*2.3)))
  })
}

// City of Stars, piano, B dorian, two hands. Eighth-note grid.
function stars(){
  const bpm=88,meter=4,beat=60/bpm,bar=beat*meter,unit=beat/2
  const chart=[['Bm7'],['Bm7'],['E7'],['Amaj7'],['F#m7'],['Bm7'],['E7'],['Dmaj7'],['Dmaj7'],
    ['Bm7'],['F#m7'],['Amaj7'],['E'],['A','F#m7'],['Bm'],['Bm7'],['Bm']]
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
  const names=[[0,'前奏 · 分解和弦'],[1,'主题 · 星光之城'],[5,'主题再现'],[9,'副句 · 美好的开始'],[13,'梦的尾声'],[15,'回到主题']]
  return piano({title:'City of Stars',sub:'爱乐之城',en:'La La Land · piano study',key:'Bm',bpm,meter,beat,bar,unit,chart,tune,names,cover:5,
    credit:'Justin Hurwitz 作曲 · 电影《爱乐之城》。弦境钢琴练习改编，旋律参考公开字母谱，节奏与和声为改编。'})
}
function piano(song){
  useInstrument('piano')
  const {bar,unit,chart,tune,beat}=song
  const duration=round(bar*chart.length),score=[],melody=[],notes=[],chords=[]
  chart.forEach((names,i)=>names.forEach((name,k)=>{
    if(k||name!==chart[i-1]?.at(-1))chords.push({t:round((i+k/names.length)*bar),name,c:1})
  }))
  for(let i=0;i<chart.length;i++){
    const cells=new Map(),add=(u,n)=>{if(!cells.has(u))cells.set(u,[]);const ns=cells.get(u);if(!ns.some(m=>m.k===n.k))ns.push(n)}
    for(const n of parse(tune[i]||'')){
      const note={k:n.k,h:'R',d:round(n.len*unit*.96),c:1}
      add(n.u,note);melody.push({t:round(i*bar+n.u*unit),notes:[{...note}]})
    }
    const last=i===chart.length-1
    for(let u=0;u<8;u++){
      const names=chart[i],name=names[u>=8/names.length*(names.length-1)&&names.length>1?names.length-1:0]
      const [root,fifth]=pianoChord(name,'L')
      const third=pianoChord(name,'R')[1].k-12
      const tones=[root.k,fifth.k,root.k+12,third>root.k+12?third:third+12]
      if(last){if(u===0)for(const k of [root.k,fifth.k,root.k+12])add(0,{k,h:'L',d:round(bar*.95),c:1});continue}
      const k=tones[[0,1,2,3,2,1,2,3][u]]
      add(u,{k,h:'L',d:round(unit*(u===0?3.6:1.8)),c:1})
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
    notes:notes.sort((a,b)=>a[0]-b[0]||a[1]-b[1]),score,melody,chords,segments:song.names.map(([i,name])=>({t:round(i*bar),name})),
    wave:wave(score,duration),stem:false,builtin:true,study:'piano',cover:song.cover,credit:song.credit,arrangement:'钢琴练习版',pattern:'ballad',
    pins:[{name:'主题 · 起句',a:bar,b:bar*3},{name:'副句 · 连续同音',a:bar*9,b:bar*11}]}
}

// All I Want for Christmas Is You, ukulele, moved to C so the tune sits on
// the four strings. Two bars per line, eighth-note grid.
function christmas(){
  useInstrument('ukulele')
  const bpm=120,meter=4,beat=60/bpm,bar=beat*meter,unit=beat/2
  const lines=[
    ['C','C'],
    ['C','C','0:1:C4 1:1:E4 2:1:G4 3:1:B4 4:2:C5 6:2:B4 8:2:A4 10:6:G4'],
    ['C','C','0:1:D5 1:1:C5 2:1:C5 3:1:B4 4:2:C5 6:2:B4 8:2:A4 10:6:G4'],
    ['F','F','0:1:F4 1:1:A4 2:1:C5 3:1:D5 4:2:Eb5 6:2:D5 8:2:C5 10:6:A4'],
    ['Fm','Fm','0:1:F4 1:1:G#4 2:2:C5 4:2:D5 6:1:Eb5 7:1:D5 8:2:Bb4 10:6:G#4'],
    ['C','E7','0:1:C5 1:1:D5 2:2:B4 4:2:C5 6:2:A4 8:2:B4 10:2:A4 12:4:G#4'],
    ['Am','Fm','0:1:E5 1:1:D5 2:2:C5 4:2:B4 6:1:A4 7:1:B4 8:2:A4 10:6:G#4'],
    ['C','A7','0:2:G4 2:2:A4 4:2:C5 6:2:G5 8:8:F5'],
    ['Dm7','G7','0:1:E5 1:1:D5 2:2:C5 4:2:A4 6:1:G#4 7:1:D5 8:2:E5 10:2:D5 12:4:C5'],
    ['C','C','0:1:E5 1:1:D5 2:2:C5 4:2:A4 6:1:G#4 7:1:D5 8:2:E5 10:2:D5 12:4:C5']
  ]
  const chart=lines.flatMap(([a,b])=>[[a],[b]]).concat([['C']])
  const duration=round(bar*chart.length),notes=[],chords=[],melody=[]
  chart.forEach(([name],i)=>{if(name!==chart[i-1]?.[0])chords.push({t:round(i*bar),name,c:1})})
  lines.forEach(([,,tune],j)=>{
    for(const n of parse(tune||'')){
      const t=round(j*2*bar+n.u*unit)
      notes.push([t,n.k,1,round(n.len*unit*.94)])
    }
  })
  // Soft chord tones under the tune give the finger-style mode a bass line.
  chart.forEach(([name],i)=>{
    const root={C:60,F:65,Fm:65,E7:64,Am:69,A7:69,Dm7:62,G7:67}[name]||60
    notes.push([round(i*bar),root,.82,round(beat*1.6)])
  })
  notes.sort((a,b)=>a[0]-b[0]||a[1]-b[1])
  const names=[[0,'前奏'],[2,'主歌 · 礼物'],[6,'圣诞树下'],[10,'只想要你'],[14,'愿望成真'],[18,'All I want · 收尾']]
  const doc={version:1,instrument:'ukulele',title:'All I Want for Christmas Is You',sub:'圣诞只想要你',en:'Ukulele strum study',key:'C',bpm,meter,offset:0,capo:0,duration,
    notes,chords,segments:names.map(([i,name])=>({t:round(i*bar),name})),wave:[],stem:false,builtin:true,study:'ukulele',cover:6,pattern:'folk',
    credit:'Mariah Carey、Walter Afanasieff 作曲。弦境尤克里里练习改编（C 调），旋律参考公开字母谱，节奏与和声为改编。',arrangement:'尤克里里弹唱版',
    ending:(chart.length-1)*bar,pins:[{name:'F → Fm 转小调',a:bar*6,b:bar*10},{name:'愿望成真 · 高音',a:bar*14,b:bar*16}]}
  doc.wave=wave(notes.map(([t])=>({t,notes:[1]})),duration)
  return doc
}

// 我不难过 chorus, violin, concert A-flat, from the guitar study's lead line
// one octave up so it lies across the D, A and E strings.
const ballad=[
  '0:g 2:g 3:d 7:a 8:a 9:g 13:g 15:f','0:g 1:e 2:d 7:f 8:f 10:f 11:g 12:f','0:d 2:d 7:d 8:e 9:d 11:c 13:E 14:d 15:b',
  '0:b 1:c 3:c 4:c 8:E 9:d 10:c 12:c 14:b','0:c 3:b 4:c 6:c 8:X 9:d 11:c 13:g 15:g','0:a 2:b 4:d 5:d 9:b 10:a 11:g 12:g 14:f 15:a',
  '0:b 1:E 3:g 6:g 7:a 8:a 10:g 11:f 12:a 14:c','0:b 2:g 5:d 7:b 8:a 10:f 12:D 14:f','0:g 2:g 3:d 7:a 8:a 9:g 12:b 13:a 15:f',
  '0:g 1:e 2:d 6:b 7:f 8:f 10:f 12:g 14:a','0:d 2:d 6:f 7:d 8:e 9:d 11:c 13:E 14:d 15:b','0:b 1:c 3:c 4:c 8:E 9:d 10:c 12:c 14:b',
  '0:c 3:b 4:c 6:c 8:X 9:d 11:c 13:g 14:a 15:g','0:a 2:b 4:d 5:d 8:e 9:b 10:a 11:g 12:g 14:f 15:a','0:b 1:E 3:g 5:b 7:c 8:a 10:g 11:f 12:a 15:c',
  '0:c 2:g 4:a 6:c 8:b 10:a 12:g','0:G'
]
const balladChart=[['G'],['Bm7'],['Dm7','E7'],['Am7'],['Cm7'],['Bm7','Em7'],['Am7','D7'],['G','D7'],['G'],['Bm7'],['Dm7','E7'],['Am7'],['Cm7'],['Bm7','Em7'],['Am7','D7'],['Gsus4','G'],['G']]
// Guitar string/fret of each symbol in the original study (capo 1).
const balladPitch={D:50,X:51,E:52,f:54,g:55,a:57,b:59,c:60,d:62,e:64,G:67}
function violinBallad(){
  useInstrument('violin')
  const bpm=64,beat=60/bpm,bar=beat*4,unit=beat/4,duration=round(bar*balladChart.length),notes=[],chords=[]
  balladChart.forEach((names,i)=>names.forEach((name,k)=>{
    if(k||name!==balladChart[i-1]?.at(-1))chords.push({t:round((i+k/2)*bar),name:transpose(name,1),c:1})
  }))
  ballad.forEach((line,i)=>{
    const points=line.split(' ').map(s=>{const [u,c]=s.split(':');return [+u,c]})
    points.forEach(([u,c],j)=>{
      const len=i===ballad.length-1?bar*.95:((points[j+1]?.[0]??16)-u)*unit*.92
      notes.push([round(i*bar+u*unit),balladPitch[c]+1+12,1,round(len)])
    })
  })
  const names=[[0,'副歌 · 起句'],[2,'小七转属七'],[4,'副歌 · 回应'],[6,'回到主和弦'],[8,'再现 · 长弓'],[12,'连续换弦'],[14,'尾声']]
  return {version:1,instrument:'violin',title:'我不难过',sub:'旋律版',en:'Violin study',key:'Ab',bpm,meter:4,offset:0,capo:0,duration,
    notes,chords,segments:names.map(([i,name])=>({t:round(i*bar),name})),wave:wave(notes.map(([t])=>({t,notes:[1]})),duration),stem:false,builtin:true,
    study:'violin',cover:7,credit:'孙燕姿原唱 · 参考李荣浩版调性。弦境小提琴练习改编，与吉他副歌练习版同一旋律，高八度，降 A 大调。',arrangement:'小提琴旋律版',
    pins:[{name:'小七转属七 · 换弦',a:bar*2,b:bar*3},{name:'副歌回应 · 连续换把',a:bar*4,b:bar*6}]}
}
const builders={piano:stars,ukulele:christmas,violin:violinBallad}
export const featured={piano:{title:'City of Stars',sub:'爱乐之城',bpm:88,meter:4},ukulele:{title:'All I Want for Christmas Is You',sub:'圣诞只想要你',bpm:120,meter:4},violin:{title:'我不难过',sub:'旋律版',bpm:64,meter:4}}
export function featuredSong(id){
  const doc=builders[id]()
  useInstrument(id)
  return doc
}
