import {ballad, feature} from './ballad.js'
import {shape, midi, round, useInstrument} from './music.js'

// Three original practice studies. The written fingerings, pitches and times are
// kept together so trial playback, editing and export use the same events.
const studies=[
  {
    title:'晚风来信',en:'Letters at Dusk', key:'G',bpm:80,meter:4,
    progression:['Cadd9','G/B','Am7','D','G','Em7','Cadd9','D','Em','Bm','Cmaj7','G','Am7','D7','G','G7','Cadd9','G/B','Am7','D','Em7','Cadd9','D7','G'],
    names:['前奏','主题 A','过门','主题 B','再现','尾声']
  },
  {
    title:'木窗边的雨',en:'Raindrops',key:'C',bpm:66,meter:3,
    progression:['C','Am7','Fmaj7','G7','C','Em','Fmaj7','G','Dm','G7','C','C'],
    names:['分解和弦','低音交替','收尾']
  },
  {
    title:'沿着海岸',en:'Saltwater',key:'Em',bpm:94,meter:4,
    progression:['Em','G','D','A','C','G','D','Em','Em','C','Am7','B7','Em','G','D','Em'],
    names:['起句','换把','高音区','回到原位']
  }
]
export function demo(index=0) {
  useInstrument('guitar')
  if(index===3)return ballad()
  const study=studies[index]||studies[0]
  const {progression,names,bpm,meter}=study
  const beat=60/bpm,bar=beat*meter
  let chords=[],score=[],segments=[],notes=[]
  const duration=round(bar*progression.length)
  function add(barNo,slot,ns,tech='',len=1.35){
    const t=round(barNo*bar+slot*beat/2)
    const group=ns.map(n=>({...n,c:1,d:Math.min(duration-t,len*beat)}))
    score.push({t,notes:group,tech})
    for(const n of group)notes.push([t,midi(n),1,n.d])
  }
  progression.forEach((name,i)=>{
    const voicing=shape(name)
    const s=j=>voicing.find(n=>n.s===j)||voicing[0]
    if(i%4===0)segments.push({t:round(i*bar),name:names[i/4]})
    if(name!==progression[i-1])chords.push({t:round(i*bar),name,c:1})
    if(i===progression.length-1){add(i,0,voicing,'↓',4);return}
    if(index===0){
      // Each cell is an eighth-note gesture. The upper melody can move
      // independently of the bass string and the held common tones.
      const upper=(j,f,finger)=>(s(j).s===j&&s(j).f===f)?s(j):{s:j,f,finger:f?finger||Math.min(4,f):0}
      const tones={
        b:voicing[0],d:s(4),g:s(3),a:s(2),e:s(1),
        E:upper(1,0),F:upper(1,2,2),G:upper(1,3,4),A:upper(1,5,4),H:upper(1,7,4),
        B:upper(2,0),C:upper(2,1,1),D:upper(2,3,3),u:upper(3,0),v:upper(3,2,2),w:upper(4,0)
      }
      const phrases=[
        'bdaG g a E dF Gh D g','bD g w B gG w F D','bE g a B dE C Bp u','bF a g e bG Fp E D',
        'bG g d D gB d u g','bB g d E gG d F E','bD g d G dE g D B','bF a g D bE g v a',
        'bgBE d g B dG g A H','bF g a F dD g a F','bE g d B gE d Fh G','bG d g D dB g u -',
        'bEC g d E gC d B u','bF a g F bE g C v','bG d g B dD g E F','bG g d F dE g D B',
        'baG d g D dE g F G','bD g w B gG w F D','bE g a B dE C Bp u','bF a g e bG Fp E D',
        'bE g d B gG d E B','bD g d G dE g D B','bF a g F bE C B v'
      ]
      let prev=null
      phrases[i].split(' ').forEach((str,j)=>{
        if(str==='-')return
        const t=str.endsWith('h')?'H':str.endsWith('p')?'P':''
        const ns=[...str.replace(/[hp]/g,'')].map(k=>({...tones[k]}))
        if(ns.length>1)ns.sort((a,b)=>b.s-a.s)
        if(!ns.every(n=>n))throw Error(str)
        const tech=t&&prev&&ns.length===1&&prev.some(p=>p.s===ns[0].s)?t:''
        add(i,j,ns,tech,j===0?2.12:j===4?1.82:1.01)
        prev=ns
      })
      return
    }
    if(index===2&&i>=8&&i<12){
      const positions=[[7,8,10,12,10,8,7,5],[3,5,7,8,7,5,3,0],[5,7,8,10,8,7,5,3],[2,3,5,7,8,7,5,2]][i-8]
      positions.forEach((f,j)=>add(i,j,[{s:1,f,finger:f?[1,2,4,4,2,1,1,1][j]:0}],j===1?'H':j===5?'P':'',.54))
      return
    }
    if(meter===3) {
      ;[[voicing[0],s(1)],[s(3)],[s(2)],[s(1)],[s(2)],[s(3)]].forEach((ns,k)=>add(i,k,ns))
      return
    }
    let events=[
      [voicing[0],s(1)], [s(4)],[s(3)],[s(2)],
      [s(4),s(1)],[s(3)],[s(2)],[s(3)]
    ]
    if(voicing[0].s===4)events[1]=[s(3)]
    if(i%4===1)events=[[voicing[0],s(2)],[s(3)],[s(1)],[s(2)],[s(4),s(2)],[s(3)],[s(2)],[s(1)]]
    if(i%4===2)events[4]=[voicing[0],s(2),s(1)]
    if(i===0&&index===0){
      events[0]=[s(5),s(4),s(2),s(1)];events[1]=[s(3)];events[2]=[s(2)]
      events[3]=[{s:1,f:0,finger:0}];events[4]=[s(4),{s:1,f:2,finger:2}]
      events[5]=[s(1)];events[6]=[s(2)];events[7]=[s(3)]
    }
    if(i===2&&index===0){
      events[5]=[{s:2,f:1,finger:1}];events[6]=[{s:2,f:0,finger:0}]
    }
    if(i>=8&&i<12&&i%2===0)events[0]=[voicing[0],s(3),s(2),s(1)]
    events.forEach((ns,j)=>add(i,j,ns,i===0&&j===5&&index===0?'H':i===2&&j===6&&index===0?'P':'',j%4===0?1.94:1.05))
  })
  const wave=Array.from({length:1600},(_,k)=>{
    let sum=0
    for(const e of score){
      const since=k/1600*duration-e.t
      if(since>=0&&since<2)sum+=Math.sqrt(e.notes.length)*Math.exp(-since*4.2)*(.70+.21*Math.cos(k*24.6)+.09*Math.sin(k*2.86))
    }
    return Math.min(.92,.02+sum*.6)
  })
  const {title,key,en}=study
  return {version:1,title,key,en,bpm,meter,offset:0,capo:0,duration,notes,score,segments,chords,wave,stem:false,builtin:true,study:index}
}
export const demoNames=[...studies,feature].map(({title,bpm,meter})=>({title,bpm,meter}))
