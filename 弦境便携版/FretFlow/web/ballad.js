import {shape,transpose,midi,round,assignFingers} from './music.js'

// A short teaching arrangement, not a master recording. Chord names in the
// chart are concert pitches. All written frets are relative to the capo.
export const feature={title:'我不难过',en:'Guitar study',key:'Ab',capo:1,bpm:64,meter:4}
const chart=[
  ['G'],['Bm7'],['Dm7','E7'],['Am7'],
  ['Cm7'],['Bm7','Em7'],['Am7','D7'],['G','D7'],
  ['G'],['Bm7'],['Dm7','E7'],['Am7'],
  ['Cm7'],['Bm7','Em7'],['Am7','D7'],['Gsus4','G'],['G']
]
const phrases=[
  [0,'副歌 · 起句','低音先落到六弦 3 品。换 Bm7 时，食指轻横按二品，手腕留一点余量。'],
  [2,'小七转属七','Dm7 的食指轻压一、二弦。第 3 拍换 E7，先松开食指再落到三弦。'],
  [4,'副歌 · 回应','Cm7 的小横按先从三根细弦试起。切换到 Bm7 时，整个手型往琴头移一品。'],
  [6,'回到主和弦','唱句收尾留出呼吸。D7 在第 3 拍进入，提前准备好二弦 1 品。'],
  [8,'再现 · 强拍','拇指稳定低音，指尖在拍子之间穿插。先循环前两小节，再逐步提速。'],
  [10,'再现 · 切分','右手保持摆动。未发声的拍子从弦上方掠过，不要停顿。'],
  [12,'连续换把','把相邻两次换把单独循环。借空弦的延音放松左手，听清每个低音。'],
  [14,'尾声','最后一个 G 和弦轻轻下扫，留出完整一小节让琴弦自然衰减。']
]
// Each lead phrase is in sixteenths, in an accessible register over a
// separate alternating bass. Single notes omit all accompanying voices.
const tune=[
  '0:g 2:g 3:d 7:a 8:a 9:g 13:g 15:f',
  '0:g 1:e 2:d 7:f 8:f 10:f 11:g 12:f',
  '0:d 2:d 7:d 8:e 9:d 11:c 13:E 14:d 15:b',
  '0:b 1:c 3:c 4:c 8:E 9:d 10:c 12:c 14:b',
  '0:c 3:b 4:c 6:c 8:X 9:d 11:c 13:g 15:g',
  '0:a 2:b 4:d 5:d 9:b 10:a 11:g 12:g 14:f 15:a',
  '0:b 1:E 3:g 6:g 7:a 8:a 10:g 11:f 12:a 14:c',
  '0:b 2:g 5:d 7:b 8:a 10:f 12:D 14:f',
  '0:g 2:g 3:d 7:a 8:a 9:g 12:b 13:a 15:f',
  '0:g 1:e 2:d 6:b 7:f 8:f 10:f 12:g 14:a',
  '0:d 2:d 6:f 7:d 8:e 9:d 11:c 13:E 14:d 15:b',
  '0:b 1:c 3:c 4:c 8:E 9:d 10:c 12:c 14:b',
  '0:c 3:b 4:c 6:c 8:X 9:d 11:c 13:g 14:a 15:g',
  '0:a 2:b 4:d 5:d 8:e 9:b 10:a 11:g 12:g 14:f 15:a',
  '0:b 1:E 3:g 5:b 7:c 8:a 10:g 11:f 12:a 15:c',
  '0:c 2:g 4:a 6:c 8:b 10:a 12:g',
  '0:G'
]
// string, fret, finger
const positions={D:[4,0,0],X:[4,1,1],E:[4,2,2],f:[4,4,4],g:[3,0,0],a:[3,2,1],b:[2,0,0],c:[2,1,1],d:[2,3,3],e:[1,0,0],G:[1,3,4]}
const beat=60/feature.bpm,bar=beat*4,unit=beat/4
export function ballad(){
  const duration=bar*chart.length,notes=[],chords=[],score=[],melody=[]
  const sections=phrases.map(([i,name,tip])=>({t:round(i*bar),name,tip}))
  for(let i=0;i<chart.length;i++){
    const names=chart[i]
    names.forEach((name,k)=>{
      if(k||name!==chart[i-1]?.at(-1))chords.push({t:round((i+k/2)*bar),name:transpose(name,feature.capo),c:1})
    })
    const points=tune[i].split(' ').map(str=>{const [k,key]=str.split(':');return [+k,key]})
    const cells=new Map()
    const add=(x,n)=>{
      if(!cells.has(x))cells.set(x,[])
      const ns=cells.get(x)
      if(!ns.some(v=>v.s===n.s))ns.push({...n,c:1})
    }
    for(let j=0;j<points.length;j++){
      const [x,key]=points[j], [s,f,finger]=positions[key]
      const d=round(((points[j+1]?.[0]??16)-x)*unit*.94)
      const n={s,f,finger,d,c:1}
      melody.push({t:round(i*bar+x*unit),notes:[{...n}]})
      add(x,n)
    }
    if(i===chart.length-1){
      for(const n of shape('G'))add(0,{...n,d:bar*.96})
    }else for(const x of [0,2,4,6,8,10,12,14]){
      const name=names[x>=8?names.length-1:0],grip=shape(name)
      const base=grip[0]
      const bass=name==='Dm7'?{s:5,f:0}:name==='D7'?{s:5,f:0}:base
      const treble=cells.get(x)?.[0]
      if(x%8===0){
        // Use an open A under a simultaneous D on string 4. Dm7/D7 can
        // otherwise retain their own root bass.
        const n=treble?.s===base.s?bass:base
        add(x,{s:n.s,f:n.f,d:beat*1.8})
        if(x===0&&i%8===0)add(x,{s:4,f:0,d:beat*.62})
      }else if(!treble){
        const preferred=grip.find(n=>n.s===(x===4||x===12?4:3))||grip[1]
        const prior=points.filter(p=>p[0]<x).at(-1)
        const held=positions[prior[1]][0]
        const n=preferred.s!==held?preferred:grip.find(n=>n.s!==held&&n.s!==base.s)||base
        if(x%4===0||i>=8)add(x,{s:n.s,f:n.f,d:beat*.72})
      }
    }
    for(const [x,ns] of [...cells.entries()].sort(([a],[b])=>a-b)){
      const t=round(i*bar+x*unit)
      ns.sort((a,b)=>b.s-a.s)
      if(ns.length>1&&i!==chart.length-1){
        for(const n of ns)delete n.finger
        assignFingers(ns)
      }
      if(ns.some(n=>n.finger==null))assignFingers(ns)
      score.push({t,notes:ns,tech:i===chart.length-1?'↓':''})
      for(const n of ns)notes.push([t,midi(n,feature.capo),1,n.d])
    }
  }
  const wave=Array.from({length:1600},(_,k)=>{
    const t=k/1600*duration
    let amp=.008
    for(const e of score){const dt=t-e.t;if(dt>0&&dt<2.4)amp+=.47*Math.sqrt(e.notes.length)*Math.exp(-dt*4.95)}
    return Math.min(.98,amp*(.86+.19*Math.cos(k*3.7)+.12*Math.sin(k*2.9)))
  })
  return {version:1,...feature,offset:0,duration,notes,score,melody,segments:sections,chords,wave,stem:false,builtin:true,study:3,
    writtenCapo:feature.capo,pattern:'ballad',arrangement:'副歌练习版',ending:16*bar,
    pins:[{name:'小七转属七 · Dm7 → E7',a:bar*2,b:bar*3},{name:'横按换把 · Cm7 → Bm7',a:bar*4,b:bar*6}]}
}