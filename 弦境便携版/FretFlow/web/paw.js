// 一爪定拍 · original 32-bar arrangement. The live app, reel and study
// bundles all use these attacks. Grid units are sixteenths, in concert pitch.
import {INSTRUMENTS,round,violinFingers,pianoFingers} from './music.js'
import {drumNote} from './drums.js'

export const PAW_BPM=122.5
export const PAW_MODES={drums:'kit',guitar:'finger',ukulele:'finger',piano:'finger',violin:'lead'}
export const pawKey=k=>k==='drums'?'drums':'paw-'+k
export const pawId=study=>Object.keys(PAW_MODES).find(k=>pawKey(k)===study)
export const isPaw=d=>!!d?.builtin&&pawId(d.study)===d.instrument&&!!d.instrument
export const partGain={drums:.58,guitar:1.9,ukulele:1.74,piano:.32,violin:.65}
const units=15/PAW_BPM
const mark=(b,i=0)=>round((16*b+i)*units)
const harmony=[
  'Em','Em','Em','B7','Em','C','G','B7',
  'Em','C','G','B7','Am','Em','C','B7',
  'Em','Em','Am','B7','Em','C','G','B7',
  'Am','Em','C','B7','Em','C','B7','Em'
]
const chapters=[
  [0,'定拍','先数八分音符，前十一下保持均匀，最后让通鼓收住。'],
  [2,'低弦','跟随木吉他低音，在短促的闷音之间留出空隙。'],
  [4,'反拍','尤克里里在正拍之间轻扫，听它和低弦一问一答。'],
  [6,'跳音','钢琴左手踩稳低音，右手只在空隙里回答。'],
  [8,'追逐','小提琴的短短长动机从弱拍起，副句向下落回主音。'],
  [12,'急转','注意第十五小节末尾的停顿，四件旋律乐器同时收手。'],
  [15,'甩尾','全乐队让出一小节，跟着五下短击重新起步。'],
  [16,'回击','通鼓和吉他交换短句，后两小节听钢琴与尤克里里的回答。'],
  [20,'合奏','保持切分，听稳二、四拍的军鼓。旋律和伴奏错开重音。'],
  [28,'冲刺','分清镲片的重音和轻音，最后三击整齐收住。']
]
// Small syncopations are written once, so they stay aligned at every speed.
function score(id){
  const out=[],I=INSTRUMENTS[id]
  for(let b=0;b<harmony.length;b++){
    const name=harmony[b],big=b>=20,end=b===31
    const ev=new Map()
    function add(i,notes,tech=''){
      if(!ev.has(i))ev.set(i,{t:mark(b,i),notes:[],tech})
      ev.get(i).notes.push(...notes)
    }
    if(id==='drums'){
      const hit=(i,k,v)=>add(i,[drumNote(k,v)])
      if(b<2){
        // Eleven alternating taps, then a six-stroke run round the kit.
        for(let i=0;i<(b?6:16);i+=2){
          hit(i,42,i%4?.52:.78)
          hit(i,i%8===0?36:38,i%4?.47:.94)
        }
        if(b)[[6,38],[8,48],[10,48],[12,41],[14,36],[15,38]].forEach(([i,k])=>hit(i,k,.64+i/47))
      }else if(b===15){
        ;[2,5,7,9,11].forEach((i,j)=>hit(i,[38,48,38,41,41][j],[.86,.74,.94,.86,1][j]))
      }else if(end){
        for(const i of [0,3,6]){hit(i,36,1);hit(i,i===6?49:38,.96)}
      }else if(b===16||b===17){
        for(const [i,k] of (b===16?[[0,36],[3,48],[4,38],[6,41],[8,36],[11,48],[12,38],[14,41]]:[[0,36],[3,38],[4,48],[6,41],[8,36],[10,38],[11,38],[12,48],[13,48],[14,41],[15,41]]))hit(i,k,i%4?.72:.98)
        hit(0,b===16?49:42,.9)
      }else{
        const fill=[7,11,14,19,23,27,30].includes(b)
        const stop=fill?(b===14?10:12):16
        const crash=[2,4,6,8,12,18,20,24,28].includes(b)
        const ride=b>=24&&b<28
        for(let i=0;i<stop;i+=2){
          const k=crash&&!i?49:ride?51:i===14&&b%2===1?46:42
          hit(i,k,k===49?.93:i%4?(big?.66:.54):.81)
          if(big&&!ride&&i%8===6&&i+1<stop&&k===42)hit(i+1,42,.37)
        }
        const kicks=b>=28?[0,3,4,8,10,12,15]:big?(b%2?[0,4,7,8,12,14]:[0,3,4,8,11,12]):b%2?[0,6,8,11]:[0,3,8,10]
        for(const i of kicks)if(i<stop)hit(i,36,i%4?.78:.98)
        for(const i of [4,12])if(i<stop)hit(i,38,.98)
        if(b%2===0&&b!==14)hit(7,38,.31)
        if(fill){
          const roll=b===14?[38,38,48,41]:b===30?[48,41,38,38]:b%3?[38,48,48,41]:[38,38,41,41]
          roll.forEach((k,i)=>hit(i+stop,k,.66+.11*i))
        }
      }
    }else if(id==='guitar'&&b>=2&&b!==15){
      // Low open strings and compact dyads, leaving the upper register to the ukulele.
      const riffs={
        Em:['60','52','40','42','63','50'],C:['53','42','30','52','63','50'],
        G:['63','40','30','52','50','62'],Am:['50','42','32','53','63','52'],
        B7:['52','41','32','54','62','50']
      }
      const pluck=(i,spec,len,v,tech='')=>add(i,spec.map(x=>({s:+x[0],f:+x[1],finger:name==='B7'&&x==='32'?3:name==='Em'&&x==='42'?3:+x[1],v,d:round(units*len),c:1})),tech)
      const shapes={Em:['60','52','42'],C:['53','42','30'],G:['63','52','40'],Am:['50','42','32'],B7:['52','41','32']}
      const riff=riffs[name]
      if(end){for(const i of [0,3,6])pluck(i,shapes.Em,i===6?8:1.9,.98,'↓')}
      else if(b===16||b===17){
        const alt=b===16?[0,1,2,3,2,1,0]:[4,0,1,3,2,1,4,5]
        alt.forEach((n,j)=>pluck([0,2,3,5,8,10,12,14][j],[riff[n]],j===3?2.5:1.45,.98))
      }else{
        const intro=b<4,pattern=intro?[0,2,3,6,8,10,12,14]:big?[0,3,6,8,10,11,14]:[0,3,6,8,11,14]
        const line=intro?[0,0,4,1,3,2,1,5]:big?[0,0,1,0,2,3,1]:[0,1,2,0,1,3]
        pattern.forEach((i,j)=>{
          if(b===14&&i>=12)return
          if(i===0||i===8&&big)pluck(i,shapes[name],i?1.65:2.5,.89,'↓')
          else pluck(i,[riff[line[j]]],i===10?.75:1.55,j===1?.72:.91,i===3&&b%2===0?'×':'')
        })
      }
    }else if(id==='ukulele'&&b>=4&&b!==15&&b!==16&&b!==17){
      const [frets,fingers]={Em:['0432','0321'],C:['0003','0003'],G:['0232','0132'],Am:['2000','2000'],B7:['2322','1211']}[name]
      const up=(i,rev,len,v)=>{
        const notes=Array.from(frets,(f,j)=>({s:4-j,f:+f,finger:+fingers[j],v,c:1,d:round(units*len)}))
        add(i,rev?notes.slice(-3).reverse():notes,rev?'↑':'↓')
      }
      if(end){for(const i of [0,3,6])up(i,i===3,i===6?7:1.4,.97)}
      else{
        const rhythm=b===18?[0,3,6,10,14]:b===19?[2,4,7,10,12,14]:b%2?[2,5,6,10,14]:big?[2,6,9,10,13,14]:[2,6,10,13,14]
        rhythm.forEach(i=>{if(b!==14||i<12)up(i,i%4===2||i%4===3,i%2?.73:b<6?2.3:1.61,i%2?.5:.93)})
      }
    }else if(id==='piano'&&b>=6&&b!==15&&b!==16&&b!==17){
      const chords={Em:[40,47,55,59,64],C:[36,43,55,60,64],G:[43,50,55,59,62],Am:[45,52,57,60,64],B7:[47,54,57,63,66]}
      const [root,fifth,...right]=chords[name]
      const key=(i,ps,h,len,v)=>add(i,ps.map(k=>({k,h,v,c:1,d:round(len*units)})))
      if(end){
        for(const i of [0,3,6]){key(i,[40,52],'L',i===6?8:1.4,.93);key(i,[59,64,67],'R',i===6?8:1.4,.84)}
      }else{
        for(const [i,k] of [[0,root],[3,fifth],[6,root+12],[8,root],[11,fifth],[14,b%2?root+12:fifth]]){
          if(b===14&&i>=12)continue
          key(i,[k],'L',i%4?1.43:2.58,i%4?.68:.91)
        }
        if([6,7,18,19].includes(b)){
          const calls={6:[67,71,74,76,74,71],7:[69,71,75,78,75,71],18:[69,72,76,79,76,72],19:[71,75,78,81,78,75]}
          calls[b].forEach((p,j)=>key([0,2,3,6,10,12][j],[p],'R',j===3?3.4:1.68,.92))
        }else{
          const pattern=big?[0,3,7,12]:[0,7,12]
          for(const i of pattern)if(b!==14||i<12)key(i,right,'R',i===0?2.5:1.38,i===0?.62:.55)
        }
      }
    }else if(id==='violin'){
      // Short-short-long calls answered with a falling minor third.
      const tune={
        7:[[14,71,1],[15,74,1]],
        8:[[0,76,2],[3,76,1.5],[5,79,4.5],[10,78,2],[12,76,3]],
        9:[[0,72,2],[3,72,1.5],[5,76,4.5],[10,74,2],[12,72,2],[14,71,2]],
        10:[[0,67,2],[2,71,2],[4,74,3],[7,76,3],[10,74,2],[12,71,3]],
        11:[[0,69,3],[3,71,2],[5,75,3],[8,78,4],[12,75,2],[14,71,2]],
        12:[[0,76,2],[3,76,1.5],[5,81,4],[9,79,2],[11,76,2],[13,72,3]],
        13:[[0,71,2],[3,71,1.5],[5,79,4],[9,78,2],[11,76,3],[14,74,2]],
        14:[[0,72,2],[2,74,2],[4,76,2],[6,79,2],[8,76,3]],
        19:[[12,66,2],[14,69,1],[15,71,1]],
        22:[[0,79,3],[3,78,2],[5,76,3],[8,74,2],[10,71,2],[12,74,4]],
        23:[[0,75,2],[2,78,2],[4,81,3],[7,78,3],[10,75,2],[12,71,2],[14,75,2]],
        26:[[0,72,2],[2,76,2],[4,79,3],[7,83,4],[11,81,2],[13,79,3]],
        27:[[0,78,5],[5,75,3],[8,71,3],[11,69,2],[13,71,1],[14,74,2]],
        28:[[0,76,2],[3,76,1.5],[5,79,3],[8,83,3],[11,81,2],[13,79,3]],
        29:[[0,76,2],[3,76,1.5],[5,79,3],[8,81,3],[11,79,2],[13,76,3]],
        30:[[0,75,2],[2,78,2],[4,81,2],[6,78,2],[8,75,2],[10,71,2],[12,75,2],[14,78,2]],
        31:[[0,79,2],[3,78,2],[6,76,8]]
      }
      for(const [i,k,len] of tune[b]||(b>=20?tune[b-12]:null)||[]){
        const s=k>=76?1:k>=69?2:k>=62?3:4
        add(i,violinFingers([{s,f:k-I.open[s],v:len>=3?.99:.88,c:1,d:round(len*units*.91)}]),len>=4?'~':'')
      }
    }
    out.push(...[...ev.values()].sort((a,b)=>a.t-b.t))
  }
  if(id==='piano')pianoFingers(out)
  return out
}
export function pawPart(id){
  const I=INSTRUMENTS[id],track=score(id),duration=mark(harmony.length)
  const notes=track.flatMap(e=>e.notes.map(n=>[e.t,n.k??I.open[n.s]+n.f,1,n.d]))
  const wave=Array(1600).fill(.012)
  for(const e of track){
    const i=Math.floor(e.t/duration*wave.length),amp=Math.max(...e.notes.map(n=>n.v))
    for(let j=0;j<18&&i+j<wave.length;j++)wave[i+j]=Math.max(wave[i+j],round(amp*Math.exp(-j*.23)))
  }
  return {version:1,instrument:id,title:'一爪定拍',sub:'弦境原创',arrangement:'五件合奏',credit:'弦境原创练习曲 · E 小调放克。五件乐器共用同一时钟，选音轨可独奏或留出自己的声部。',
    bpm:PAW_BPM,offset:0,duration,meter:4,capo:0,key:'Em',study:pawKey(id),cover:8,builtin:true,practiceMode:PAW_MODES[id],
    notes,score:track,wave,stem:false,segments:chapters.map(([i,name,tip])=>({t:mark(i),name,tip})),
    chords:harmony.flatMap((name,i)=>name===harmony[i-1]?[]:[{name,t:mark(i),c:1}]),
    pins:[{name:'追逐 · 主题动机',a:mark(8),b:mark(12)},{name:'合奏 · 最后三击',a:mark(28),b:duration}]}
}
