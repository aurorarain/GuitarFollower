import {DRUM,drumTrack,validHits} from './drums.js'
// All clocks are in seconds in the original recording. String 1 is the
// highest-pitched string on every stringed instrument.
export const PC=['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B']
// Each instrument owns its strings, playable range, practice modes and look.
// `kind` decides the view: fret (guitar, ukulele), bow (violin), keys (piano), drums (percussion).
export const INSTRUMENTS={
  guitar:{id:'guitar',name:'木吉他',short:'吉他',en:'Acoustic Guitar',kind:'fret',open:[0,64,59,55,50,45,40],frets:22,low:40,high:88,capo:12,
    modes:{finger:'指弹',strum:'弹唱',lead:'单音'},modeIcons:{finger:'guitar',strum:'mic-vocal',lead:'music-2'},
    tones:{steel:'钢弦',nylon:'尼龙弦'},tone:'steel',sheet:'六线谱',tuning:'标准调弦 E A D G B E',midi:25,stem:'吉他'},
  piano:{id:'piano',name:'钢琴',short:'钢琴',en:'Piano',kind:'keys',open:[0],frets:0,low:36,high:96,capo:0,
    modes:{finger:'双手',lead:'右手旋律',strum:'和弦伴奏'},modeIcons:{finger:'piano',lead:'music-2',strum:'rows-3'},
    tones:{piano:'三角钢琴'},tone:'piano',sheet:'卷帘谱',tuning:'61 键 · C2 – C7',midi:0,stem:'钢琴'},
  violin:{id:'violin',name:'小提琴',short:'小提琴',en:'Violin',kind:'bow',open:[0,76,69,62,55],frets:12,low:55,high:88,capo:0,
    modes:{lead:'旋律',finger:'双音'},modeIcons:{lead:'violin',finger:'music-2'},
    tones:{violin:'小提琴'},tone:'violin',sheet:'指位谱',tuning:'G D A E 定弦',midi:40,stem:'弦乐'},
  ukulele:{id:'ukulele',name:'尤克里里',short:'尤克里里',en:'Ukulele',kind:'fret',open:[0,69,64,60,67],frets:15,low:60,high:84,capo:7,
    modes:{strum:'弹唱',finger:'指弹',lead:'单音'},modeIcons:{strum:'mic-vocal',finger:'ukulele',lead:'music-2'},
    tones:{uke:'尤克里里'},tone:'uke',sheet:'四线谱',tuning:'G C E A 定弦',midi:24,stem:'弹拨'},
  drums:{id:'drums',name:'架子鼓',short:'鼓组',en:'Drum Kit',kind:'drums',open:[0],frets:0,low:36,high:51,capo:0,
    modes:{kit:'全鼓组',shells:'鼓身',cymbals:'镲片'},modeIcons:{kit:'drum',shells:'rows-3',cymbals:'disc-3'},
    tones:{drums:'原声鼓组'},tone:'drums',sheet:'分轨鼓谱',tuning:'8 件鼓镲',midi:0,stem:'鼓组'}
}
export const ORDER=['guitar','piano','violin','ukulele','drums']
// Live bindings: importers see the instrument of the open song.
export let INST=INSTRUMENTS.guitar
export let OPEN=INST.open
export let STRINGS=6
export let FRETS=22
export let MODES=INST.modes
export function useInstrument(id){
  INST=INSTRUMENTS[id]||INSTRUMENTS.guitar
  OPEN=INST.open;STRINGS=INST.open.length-1;FRETS=INST.frets;MODES=INST.modes
  return INST
}
export const instrumentOf=d=>INSTRUMENTS[d?.instrument]||INSTRUMENTS.guitar
export const FINGERS=['空弦','食指','中指','无名指','小指']
export const PIANO_FINGERS=['','拇指','食指','中指','无名指','小指']
export const TECH={'':'普通','H':'击弦','P':'勾弦','/':'滑音','×':'闷音','◇':'泛音','↓':'下扫','↑':'上扫','~':'揉弦'}
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
export const round=t=>Math.round(t*10000)/10000
export const midi=(n,capo=0)=>n.k!=null?n.k:OPEN[n.s]+n.f+capo
export const pitch=(p,oct=true)=>PC[(p+120)%12]+(oct?Math.floor(p/12)-1:'')
export const isBlack=p=>[1,3,6,8,10].includes((p+120)%12)
export const rightHand=s=>INST.kind!=='fret'?'':STRINGS===4?['','A','M','I','P'][s]:s>=4?'P':['','A','M','I'][s]
export function rightFingers(ns){
  if(INST.kind!=='fret')return []
  const used=ns.slice().sort((a,b)=>b.s-a.s).map(n=>rightHand(n.s))
  if(used.length>4)return []
  if(used.length===4)return ['P','I','M','A']
  if(used.length>1&&new Set(used).size!==used.length){
    const fingers=['P','I','M','A']
    let j=0
    return used.map((f,i)=>{const x=Math.min(4-used.length+i,Math.max(j,fingers.indexOf(f)));j=x+1;return fingers[x]})
  }
  return used
}
// Numbered notation (简谱) relative to the major tonic of the key.
const DEGREE=['1','#1','2','b3','3','4','#4','5','#5','6','b7','7']
// `center` (usually the melody's median) decides which octave has no dots.
export function jianpu(p,key='C',center=66){
  const k=String(key||'C'),minor=k.endsWith('m')
  const tonic=((roots[k.replace(/m$/,'')]??0)+(minor?3:0))%12
  const base=center-(((center-tonic)%12)+12)%12
  const rel=p-base
  return {d:DEGREE[(rel%12+12)%12],oct:Math.floor(rel/12)}
}
export const fmt=(t,prec=false)=>{
  const unit=prec?100:1, a=Math.floor(Math.max(0,t||0)*unit+.0001)
  return [Math.floor(a/60/unit),Math.floor(a/unit)%60].map(v=>String(v).padStart(2,'0')).join(':')+(prec?'.'+String(a%100).padStart(2,'0'):'')
}
export const strumNames={ballad:'抒情切分',folk:'民谣八分',simple:'每拍下扫',light:'轻扫切分',waltz:'低音与高音'}
export const pianoNames={ballad:'抒情分解',folk:'流行八分',simple:'柱式和弦',light:'轻快切分',waltz:'华尔兹'}
export const fmtMeasure=(doc,t)=>1+Math.max(0,Math.floor((t-doc.offset+.0001)*doc.bpm/60/doc.meter))
export function floorIdx(items,t) {
  let lo=0,hi=items.length
  while(lo<hi){const m=(lo+hi)>>1;if(items[m].t<=t+.0002)lo=m+1;else hi=m}
  return Math.max(0,lo-1)
}
export function ceilIdx(items,t){
  let i=floorIdx(items,t)
  if(items[i]&&items[i].t<t-.0002)i++
  return i
}
const roots={C:0,'C#':1,Db:1,D:2,'D#':3,Eb:3,E:4,F:5,'F#':6,Gb:6,G:7,'G#':8,Ab:8,A:9,'A#':10,Bb:10,B:11}
const INTERVALS={'':[0,4,7],m:[0,3,7],'7':[0,4,7,10],maj7:[0,4,7,11],m7:[0,3,7,10],sus4:[0,5,7],sus2:[0,2,7],dim:[0,3,6],add9:[0,2,4,7]}
export function chordTones(name){
  const [,root,suf]=String(name).match(/^([A-G][b#]?)([^/]*)/)||['','C','']
  const r=roots[root]??0
  const bass=String(name).split('/')[1]
  return {root:r,pcs:(INTERVALS[suf]||INTERVALS['']).map(v=>(v+r)%12),bass:bass?roots[bass]:r}
}
const common={
  C:'x32010',Cm:'x35543',C7:'x32310',Cmaj7:'x32000',Cm7:'x35343',Csus2:'x30013',Csus4:'x33011',Cadd9:'x32033',
  D:'xx0232',Dm:'xx0231',D7:'xx0212',Dmaj7:'xx0222',Dm7:'xx0211',Dsus2:'xx0230',Dsus4:'xx0233','D/F#':'2x0232',
  E:'022100',Em:'022000',E7:'020100',Emaj7:'021100',Em7:'020000',Esus4:'022200',Esus2:'024400',
  F:'133211',Fm:'133111',F7:'131211',Fmaj7:'xx3210',Fm7:'131111',Fsus2:'xx3011',Fsus4:'133311',
  G:'320003',Gm:'355333',G7:'320001',Gmaj7:'320002',Gm7:'353333',Gsus4:'330013',Gsus2:'300033',Gadd9:'320203','G/B':'x20033',
  A:'x02220',Am:'x02210',A7:'x02020',Amaj7:'x02120',Am7:'x02010',Asus2:'x02200',Asus4:'x02230',
  B:'x24442',Bm:'x24432',B7:'x21202',Bmaj7:'x24342',Bm7:'x24232',Bsus4:'x24452',
  Bb:'x13331',Bbm:'x13321','F#m':'244222','F#m7':'242222',
  'C/E':'032010','Am/G':'302210','C/G':'332010','G/D':'xx0003','Em/B':'x22000'
}
const knownFingers={
  Bm7:'x13121',Cm7:'x13121',Dm7:'xx0211',E7:'020100',D7:'xx0213',Em7:'020000',Gsus4:'320014',C:'x32010',Cmaj7:'x32000',Cadd9:'x21034',G:'210003',G7:'320001',Gmaj7:'320001',Am7:'x02010',
  A:'x01230',Am:'x02310',D:'xx0132',Dm:'xx0231',Dsus4:'xx0134',Dsus2:'xx0130',
  Em:'023000',E:'023100',Fmaj7:'xx3210',F:'134211',Bm:'x13421','D/F#':'2x0131'
}
// Ukulele grips, string 4 (G) to string 1 (A), with the usual fingers.
const uke={
  C:['0003','0003'],C7:['0001','0001'],Cmaj7:['0002','0002'],Cm:['0333','0111'],Cadd9:['0203','0102'],
  D:['2220','1230'],Dm:['2210','2310'],D7:['2223','1112'],Dm7:['2213','2314'],Dmaj7:['2224','1113'],
  E:['1402','1402'],E7:['1202','1203'],Em:['0432','0321'],Em7:['0202','0102'],
  F:['2010','2010'],F7:['2313','2314'],Fm:['1013','1024'],Fmaj7:['2413','2413'],
  G:['0232','0132'],G7:['0212','0213'],Gm:['0231','0231'],Gmaj7:['0222','0111'],Gsus4:['0233','0123'],
  A:['2100','2100'],Am:['2000','2000'],A7:['0100','0100'],Am7:['0000','0000'],Amaj7:['1100','1200'],
  B:['4322','3211'],Bm:['4222','3111'],B7:['2322','1211'],Bm7:['2222','1111'],Bb:['3211','3211']
}
export const chordChoices=['','m','7','maj7','m7','sus4','sus2','dim','add9'].flatMap(s=>PC.map(r=>r+s)).concat(['D/F#','G/B','C/E','Am/G','C/G','G/D','Em/B'])
export function transpose(name,step){
  return String(name).split('/').map(n=>n.replace(/^[A-G][b#]?/,m=>PC[(roots[m]+120+step)%12])).join('/')
}
// Lowest-cost grip on any fretted instrument: every string sounds a chord
// tone, the root is present, and the hand spans at most four frets.
function autoGrip(name){
  const {root,pcs}=chordTones(name)
  let best=null,price=Infinity
  const n=STRINGS,frets=new Array(n+1)
  function search(s,lo,hi){
    if(s>n){
      const notes=[]
      for(let k=1;k<=n;k++)if(frets[k]!=null)notes.push(OPEN[k]+frets[k])
      if(notes.length<Math.min(n,3))return
      const got=new Set(notes.map(p=>p%12))
      if(!got.has(root)||pcs.slice(1,2).some(p=>!got.has(p)))return
      const missing=pcs.filter(p=>!got.has(p)).length
      const used=Object.values(frets).filter(f=>f>0)
      const cost=missing*3+(hi>0?hi*.42+Math.max(0,hi-lo)*.6:0)+used.length*.25+(n-notes.length)*1.4
      if(cost<price){price=cost;best=frets.slice()}
      return
    }
    for(let f=-1;f<=7;f++){
      if(f<0&&(n<=4||s<n-2))continue
      if(f>=0&&!pcs.includes((OPEN[s]+f)%12))continue
      const nlo=f>0?Math.min(lo,f):lo,nhi=f>0?Math.max(hi,f):hi
      if(nhi&&nlo<99&&nhi-nlo>3)continue
      frets[s]=f<0?null:f
      search(s+1,nlo,nhi)
    }
    frets[s]=null
  }
  search(1,99,0)
  if(!best)return []
  return best.map((f,s)=>f==null||!s?null:{s,f,finger:null}).filter(Boolean).sort((a,b)=>b.s-a.s)
}
export function shape(name,simple=false){
  if(!name||INST.kind==='bow'||INST.kind==='drums')return []
  if(INST.kind==='keys')return pianoChord(name)
  let list
  if(INST.id==='ukulele'){
    const grip=uke[name]
    list=grip?Array.from(grip[0],(v,i)=>({s:4-i,f:+v,finger:+grip[1][i]||(+v?null:0)})):autoGrip(name)
    return assignFingers(list)
  }
  let seq=common[name], fingers=knownFingers[name]
  if(simple&&['F','Fm','Gm','Bm','B','Bb','Cm','Bm7','Cm7'].includes(name)){
    seq={F:'xx3211',Fm:'xx3111',Gm:'xx5333',Bm:'xx4432',B:'xx4442',Bb:'xx3331',Cm:'xx5543',Cm7:'x3534x',Bm7:'x20202'}[name];fingers={F:'xx3211',Fm:'xx3111',Gm:'xx3111',Bm:'xx3421',B:'xx2341',Bb:'xx2341',Cm:'xx3421',Cm7:'x1324x',Bm7:'x10203'}[name]
  }
  if(!seq){
    const [,root,suf]=name.match(/^([A-G][b#]?)([^/]*)/)||['','C','']
    const e=(roots[root]+8)%12,a=(roots[root]+3)%12
    const useE=e<=a, base=useE?e:a
    const shapes=useE?{'':'022100',m:'022000',m7:'020000','7':'020100',maj7:'021100',sus2:'024400',sus4:'022200',dim:'0120xx',add9:'024100'}:
      {'':'x02220',m:'x02210',m7:'x02010','7':'x02020',maj7:'x02120',sus2:'x02200',sus4:'x02230',dim:'x0121x',add9:'x02420'}
    seq=Array.from(shapes[suf]||shapes[''],v=>v==='x'?v:+v+base)
  }
  list=Array.from(seq,(v,i)=>v==='x'?null:{s:6-i,f:+v,finger:fingers?+fingers[i]:null}).filter(Boolean)
  assignFingers(list)
  return list
}
// Close-position triad for the right hand around middle C, root in the bass for the left.
export function pianoChord(name,hand='R'){
  const {pcs,bass}=chordTones(name)
  if(hand==='L'){
    const r=36+((bass-36)%12+12)%12
    return [{k:r,h:'L',finger:5},{k:r+7,h:'L',finger:2}]
  }
  let k=55+((pcs[0]-55)%12+12)%12
  const ks=pcs.map(p=>{let v=55+((p-55)%12+12)%12;while(v<k)v+=12;return v}).sort((a,b)=>a-b)
  const fingers=ks.length>=4?[1,2,3,5]:[1,3,5]
  return ks.slice(0,4).map((k,i)=>({k,h:'R',finger:fingers[i]}))
}
// Plan fingers in ascending fret order. Sharing a finger requires a barre at
// one fret, with no lower fret or open note covered by that barre.
function fitHand(notes,position=0) {
  const order=notes.filter(n=>n.f>0).sort((a,b)=>a.f-b.f||b.s-a.s)
  if(!order.length)return []
  const low=order[0].f,high=order.at(-1).f
  const closed=order.length===notes.length&&order.length>=3
  const base=closed?low:(position||Math.max(1,Math.min(low,high-3)))
  const plan=[]
  let best=null,price=Infinity
  function search(i,total){
    if(total>=price)return
    if(i===order.length){best=plan.slice();price=total;return}
    const n=order[i],p=order[i-1]
    let from=p?plan[i-1]+(p.f===n.f?0:1):1
    const wanted=clamp(1+n.f-base,1,4)
    for(let finger=from;finger<=4;finger++){
      if(n.finger&&finger!==n.finger)continue
      const shared=i>0&&plan[i-1]===finger
      if(shared&&notes.some(q=>q.s>n.s&&q.s<p.s&&q.f<n.f))continue
      let cost=Math.abs(finger-wanted)*.67
      if(shared)cost+=finger===1?(closed?.29:.85):finger===3?1.42:2.2
      if(i===0&&closed&&finger!==1)cost+=.8
      plan[i]=finger
      search(i+1,total+cost)
    }
  }
  search(0,0)
  return best&&order.map((n,i)=>[n,best[i]])
}
// Violin: whole-step finger slots per position (first position: 1 = 1–2,
// 2 = 3–4, 3 = 5–6, 4 = 7 semitones above the open string).
const VIOLIN_SLOT=[0,1,1,2,2,3,3,4]
// Stay in first position up to 7 semitones; higher notes shift the hand so the
// highest note falls under the fourth finger.
export function violinFingers(notes){
  const top=Math.max(0,...notes.map(n=>n.f)),shift=top>7?top-7:0
  for(const n of notes)n.finger=n.f?VIOLIN_SLOT[clamp(n.f-shift,1,7)]:0
  return notes
}
export function assignFingers(notes,position=0){
  if(INST.kind==='bow')return violinFingers(notes)
  for(const n of notes)if(!n.f)n.finger=0
  if(notes.every(n=>!n.f||n.finger))return notes
  const plan=fitHand(notes,position)
  if(plan){for(const [n,finger] of plan)n.finger=finger}
  else {
    // Honor explicit user fingerings even for a crossed voicing. For a
    // missing finger, prefer leaving the annotation blank to a false one.
    const occupied=new Set(notes.map(n=>n.finger).filter(Boolean))
    for(const n of notes.filter(n=>n.f&&!n.finger).sort((a,b)=>a.f-b.f)){
      const free=[1,2,3,4].find(k=>!occupied.has(k))
      if(free){occupied.add(free);n.finger=free}
    }
  }
  return notes
}
export function suggestCapo(chords){
  if(INST.kind!=='fret')return 0
  const cost=capo=>chords.reduce((acc,c)=>{
    const name=transpose(c.name,-capo)
    const ns=shape(name),fretted=ns.filter(n=>n.f)
    if(!ns.length)return acc+9
    return acc+Math.max(0,fretted.length-3)*1.25+Math.max(0,Math.max(...ns.map(n=>n.f))-3)*.65+
      (ns.some(n=>!n.f)?0:2.6)+capo*.14
  },0)
  return Array.from({length:Math.min(8,INST.capo+1)},(_,i)=>i).sort((a,b)=>cost(a)-cost(b))[0]
}
function groupNotes(doc,lead) {
  const groups=[],low=INST.low+(doc.capo||0),high=INST.kind==='keys'?INST.high:INST.high-2
  for(const [t,p,c,d] of doc.notes){
    if(p<low||p>high||t>=doc.duration)continue
    let g=groups.at(-1)
    if(!g||t-g.t>(lead?.078:.056)){g={t,raw:[]};groups.push(g)}
    const old=g.raw.find(x=>x.p===p)
    if(!old)g.raw.push({p,c,d})
    else if(old.c<c)Object.assign(old,{c,d})
  }
  let last=INST.low+24
  const center=INST.low+11,keep=INST.kind==='keys'?10:INST.kind==='bow'?2:STRINGS
  for(const g of groups){
    if(lead){
      const score=n=>n.c*1.72+clamp((n.p-center)/24,-.45,.76)-.015*Math.abs(last-n.p)
      g.raw.sort((a,b)=>score(b)-score(a));g.raw.length=1;last=g.raw[0].p
    }else{
      g.raw.sort((a,b)=>b.c-a.c);g.raw=g.raw.slice(0,keep)
    }
  }
  return groups
}
function candidates(group,doc){
  const capo=doc.capo, head=doc.chords[floorIdx(doc.chords,group.t+.047)]
  const preferred=shape(transpose(head.name,-capo))
  const bow=INST.kind==='bow',reach=bow?5:4
  let options=[]
  function search(raw,i,chosen,high,hiF,loF,score) {
    if(i===raw.length){
      if(!bow&&chosen.filter(n=>n.f).length>4&&!fitHand(chosen))return
      if(bow&&chosen.length===2&&Math.abs(chosen[0].s-chosen[1].s)!==1)return
      const pos=hiF?Math.max(1,Math.min(loF,Math.max(1,hiF-3))):0
      const cost=score+(hiF?Math.max(0,hiF-loF-2)*.29:0)+.08*pos
      options.push({pos,cost,ns:chosen});return
    }
    const {p,c,d}=raw[i]
    for(let s=high-1;s>=1;s--){
      const f=p-OPEN[s]-capo
      if(f<0||f+capo>FRETS)continue
      const max=Math.max(hiF,f),min=f?Math.min(loF,f):loF
      if(max-min>reach)continue
      const bonus=preferred.some(n=>n.s===s&&n.f===f)?-.4:0
      const open=bow?(f?f*.06:.02):(f?f*.048:-.11)
      search(raw,i+1,chosen.concat({s,f,c,d}),s,max,min,score+bonus+open)
    }
  }
  const values=[...group.raw]
  while(values.length&&!options.length){
    search(values.slice().sort((a,b)=>a.p-b.p),0,[],STRINGS+1,0,90,0)
    if(!options.length){
      let weak=0,rank=999
      for(let i=0;i<values.length;i++){
        const n=values[i],k=n.c+((n.p===Math.min(...values.map(x=>x.p))||n.p===Math.max(...values.map(x=>x.p)))?.08:0)
        if(k<rank){rank=k;weak=i}
      }
      values.splice(weak,1)
    }
  }
  if(values.length<group.raw.length)group.omitted=group.raw.length-values.length
  return options.sort((a,b)=>a.cost-b.cost).slice(0,16)
}
function smoothPath(groups,doc){
  // Viterbi over playable chord shapes, with penalties for large position changes.
  let prior=[{value:0,pos:1,ns:[]}]
  for(const g of groups){
    const all=candidates(g,doc)
    for(const cur of all){
      cur.value=Infinity
      for(const prev of prior){
        const move=(cur.pos&&prev.pos)?Math.abs(cur.pos-prev.pos):0
        let cost=prev.value+cur.cost+.53*move+.28*Math.max(0,move-2)
        const a=prev.ns.at(-1),b=cur.ns.at(-1)
        if(a&&b)cost+=Math.abs(a.s-b.s)*.115
        for(const q of prev.ns){
          for(const n of cur.ns){
            if(q.s===n.s&&n.f!==q.f&&q.d>g.t-(prev.t||0)+.08)cost+=.34
            if(q.s!==n.s&&midi(q)===midi(n))cost+=.5
          }
        }
        if(cost<cur.value){cur.value=cost;cur.prev=prev}
      }
      cur.t=g.t
    }
    if(all.length)prior=all
  }
  let result=[],node=prior.reduce((a,b)=>a.value<b.value?a:b)
  for(let i=groups.length-1;i>=0&&node?.ns.length;i--){
    const g=groups[i]
    const position=node.pos||1
    assignFingers(node.ns,position)
    result.push({t:node.t,notes:node.ns,...(g.omitted?{omitted:g.omitted}:{})})
    node=node.prev
  }
  return result.reverse()
}
// Piano fingering: keep a five-finger frame per hand and move it only when a
// note leaves it. Fingers count white keys from the thumb.
function whiteSteps(a,b){
  let n=0
  for(let p=Math.min(a,b);p<Math.max(a,b);p++)if(!isBlack(p+1))n++
  return n
}
export function pianoFingers(track){
  const frame={R:null,L:null}
  for(const e of track){
    for(const h of ['R','L']){
      const ns=e.notes.filter(n=>n.h===h).sort((a,b)=>a.k-b.k)
      if(!ns.length)continue
      if(ns.length>1){
        const plan=ns.length===2?(Math.abs(ns[1].k-ns[0].k)>=7?[1,5]:[1,3]):ns.length===3?[1,3,5]:ns.length===4?[1,2,3,5]:[1,2,3,4,5]
        const order=h==='R'?ns:ns.slice().reverse()
        order.forEach((n,i)=>{if(!n.finger)n.finger=plan[i]})
        frame[h]=h==='R'?ns[0].k:ns.at(-1).k
        continue
      }
      const n=ns[0]
      let thumb=frame[h]
      const steps=thumb==null?99:h==='R'?(n.k>=thumb?whiteSteps(thumb,n.k):-1):(n.k<=thumb?whiteSteps(n.k,thumb):-1)
      if(steps<0||steps>4){
        // Leaving the frame: land on the thumb when moving outward, on 3 when jumping in.
        thumb=steps<0?n.k:(h==='R'?n.k-(isBlack(n.k)?3:4):n.k+(isBlack(n.k)?3:4))
        frame[h]=thumb
      }
      if(!n.finger)n.finger=clamp(1+(h==='R'?whiteSteps(thumb,n.k):whiteSteps(n.k,thumb)),1,5)
      if(isBlack(n.k)&&n.finger===1&&ns.length===1)n.finger=2
    }
  }
  return track
}
function pianoTrack(doc,lead){
  const groups=groupNotes(doc,lead),out=[]
  for(const g of groups){
    const ps=g.raw.slice().sort((a,b)=>a.p-b.p)
    const split=ps.at(-1).p<62?64:ps[0].p>=57?(lead?0:57):60
    const notes=ps.map(n=>({k:n.p,h:lead||n.p>=split?'R':'L',c:n.c,d:Math.max(.12,n.d||.4)}))
    const hands={R:notes.filter(n=>n.h==='R').slice(-5),L:notes.filter(n=>n.h==='L').slice(0,5)}
    out.push({t:round(g.t),notes:[...hands.L,...hands.R]})
  }
  return pianoFingers(out)
}
function pianoAccomp(doc){
  const beat=60/doc.bpm,m=doc.meter,out=[],pattern=doc.pattern||'folk'
  for(let i=0,t=doc.offset;t<doc.duration-.035;i++,t=doc.offset+i*beat/2){
    const step=i%(m*2)
    if(Number.isFinite(doc.ending)&&t>doc.ending+.01)continue
    const ch=doc.chords[floorIdx(doc.chords,t+.06)],name=ch.name
    const left=pianoChord(name,'L'),right=pianoChord(name,'R'),[root,fifth]=left
    const third=right[1]?.k-12
    const arp=[root,fifth,{k:root.k+12,h:'L',finger:1},{k:third>root.k?third:third+12,h:'L',finger:2}]
    let ns=[]
    if(pattern==='simple'){if(step%2===0)ns=step===0?[root,...right]:right.slice()}
    else if(pattern==='waltz'){if(step%2===0)ns=step===0?[root]:right.slice()}
    else if(pattern==='light'){if([0,3,4,6].includes(step))ns=step===0?[root,...right]:step===4?[fifth,...right]:right.slice()}
    else{
      ns=[arp[step%4]]
      if(step===0||(pattern==='folk'&&step===m*2-4))ns.push(...right)
    }
    if(!ns.length)continue
    const len=step===0&&pattern!=='folk'?beat*1.9:beat*(pattern==='ballad'?1.6:.9)
    out.push({t:round(Math.max(0,t)),notes:ns.map(n=>({...n,c:ch.c??1,d:len})),suggested:true})
  }
  return out
}
export function strum(doc){
  if(INST.kind==='keys')return pianoAccomp(doc)
  if(INST.kind==='bow')return []
  const beat=60/doc.bpm,m=doc.meter,out=[]
  const pattern=doc.pattern||'folk',upper=STRINGS===4?4:3
  for(let i=0,t=doc.offset;t<doc.duration-.035;i++,t=doc.offset+i*beat/2){
    const step=i%(m*2),up=step%2===1
    if(pattern==='ballad'){
      if(Number.isFinite(doc.ending)&&t>doc.ending+.01)continue
      if(step===1||step===7||(m===4&&step===5&&Math.floor(i/8)%2===0))continue
    }
    if(pattern==='simple'&&up||pattern==='waltz'&&up)continue
    if(pattern==='folk'&&(step===1||step===4))continue
    if(pattern==='light'&&(step===1||step===2||step===5||step===6))continue
    const ch=doc.chords[floorIdx(doc.chords,t+.06)]
    let ns=shape(transpose(ch.name,-doc.capo),doc.easy)
    if(!ns.length)continue
    if(pattern==='waltz')ns=step===0?ns.slice(0,1):ns.slice(-3)
    if(up)ns=ns.slice(-upper).reverse()
    const last=Number.isFinite(doc.ending)&&t>=doc.ending-.01&&pattern==='ballad'
    if(pattern==='ballad'&&step===4&&!last)ns=ns.slice(0,Math.min(4,ns.length))
    ns.forEach(n=>{n.c=ch.c;n.d=last?doc.duration-t:beat*(pattern==='ballad'?1.16:.87)})
    out.push({t:round(Math.max(0,t)),notes:ns,tech:up?'↑':'↓',suggested:true})
  }
  return out
}
export function createTrack(doc,mode) {
  useInstrument(doc.instrument)
  if(INST.kind==='drums')return drumTrack(doc,mode)
  if(mode==='strum')return strum(doc)
  const keys=INST.kind==='keys'
  const written=doc.capo===(doc.writtenCapo||0)
  if(mode==='lead'&&doc.melody){
    if(written)return structuredClone(doc.melody)
    const notes=doc.melody.map(e=>[e.t,midi(e.notes[0],doc.writtenCapo||0),1,e.notes[0].d])
    return keys?pianoTrack({...doc,notes},true):smoothPath(groupNotes({...doc,notes},true),doc)
  }
  if(mode==='finger'&&doc.score&&written)return structuredClone(doc.score)
  if(mode==='lead'&&doc.score&&written)return doc.score.map(e=>({...e,notes:[{...e.notes.reduce((a,b)=>midi(a)>midi(b)?a:b)}]}))
  if(keys)return pianoTrack(doc,mode==='lead')
  return smoothPath(groupNotes(doc,mode==='lead'),doc)
}
export function validDoc(d){
  if(!d||typeof d!=='object')return false
  if(d.instrument!=null&&!Object.hasOwn(INSTRUMENTS,d.instrument))return false
  const I=instrumentOf(d),drums=I.kind==='drums',strings=I.open.length-1,keys=I.kind==='keys'
  const finite=n=>typeof n==='number'&&Number.isFinite(n)
  const time=t=>finite(t)&&t>=0&&t<d.duration+.01
  const seq=xs=>Array.isArray(xs)&&xs.length>0&&xs.length<=60000&&xs.every((e,i)=>e&&time(e.t)&&(!i||e.t>=xs[i-1].t))
  const length=n=>!Object.hasOwn(n,"d")||finite(n.d)&&n.d>0&&n.d<=1201
  const strung=e=>e.notes.length<=strings&&new Set(e.notes.map(n=>n?.s)).size===e.notes.length&&e.notes.every(n=>n&&Number.isInteger(n.s)&&n.s>=1&&n.s<=strings&&Number.isInteger(n.f)&&n.f>=0&&n.f<=I.frets+I.capo&&length(n)&&(!n.finger||Number.isInteger(n.finger)&&n.finger>=0&&n.finger<=4))
  const keyed=e=>e.notes.length<=10&&new Set(e.notes.map(n=>n?.k)).size===e.notes.length&&e.notes.every(n=>n&&Number.isInteger(n.k)&&n.k>=21&&n.k<=108&&(n.h==='L'||n.h==='R')&&length(n)&&(!n.finger||Number.isInteger(n.finger)&&n.finger>=1&&n.finger<=5))
  const goodEvents=xs=>seq(xs)&&xs.every(e=>Array.isArray(e.notes)&&e.notes.length>=1&&(drums?validHits(e)&&e.notes.every(length):keys?keyed(e):strung(e))&&(!e.tech||Object.hasOwn(TECH,e.tech)))
  if(drums&&(d.capo!==0||d.writtenCapo||d.melody||!d.score&&!d.tracks?.kit||
    [d.score,...Object.values(d.tracks||{})].some(xs=>xs&&(!goodEvents(xs)||xs.some((e,i)=>e.t>=d.duration||i>0&&e.t<=xs[i-1].t)))))return false
  if(d.version!==1||d.segments?.[0]?.t!==0||d.chords?.[0]?.t!==0||typeof d.title!=='string'||!finite(d.duration)||d.duration<=0||d.duration>1201||
    !finite(d.bpm)||d.bpm<20||d.bpm>360||!finite(d.offset)||d.offset<0||d.offset>=d.duration||![2,3,4,6].includes(d.meter)||
    !Number.isInteger(d.capo)||d.capo<0||d.capo>12||!seq(d.chords)||!d.chords.every(c=>chordChoices.includes(c.name))||
    (d.pins&&(!Array.isArray(d.pins)||d.pins.length>100||!d.pins.every(p=>p&&time(p.a)&&time(p.b)&&p.b-p.a>=.15&&typeof p.name==='string')))||
    !seq(d.segments)||!d.segments.every(s=>typeof s.name==='string')||!Array.isArray(d.notes)||d.notes.length>70000||
    !d.notes.every((n,i)=>Array.isArray(n)&&(!i||n[0]>=d.notes[i-1][0])&&n.length===4&&time(n[0])&&Number.isInteger(n[1])&&n[1]>=21&&n[1]<=108&&(!drums||DRUM[n[1]])&&finite(n[2])&&finite(n[3]))||
    !Array.isArray(d.wave)||d.wave.length>6000||!d.wave.every(finite)||(d.score&&!goodEvents(d.score))||(d.melody&&!goodEvents(d.melody))||
    (d.writtenCapo!=null&&(!Number.isInteger(d.writtenCapo)||d.writtenCapo<0||d.writtenCapo>12))||
    (d.tracks&&!Object.entries(d.tracks).every(([m,v])=>Object.hasOwn(I.modes,m)&&goodEvents(v))))return false
  return true
}


// Rank short, playable windows. Sections always point into the original clock.
export function practicePhrases(doc,track){
  const bar=60/doc.bpm*doc.meter,keys=INST.kind==='keys'
  const windows=[]
  const count=Math.max(1,Math.ceil((doc.duration-doc.offset)/bar-.0001))
  for(let i=0;i<count;i++){
    const a=i===0?0:doc.offset+bar*i,b=Math.min(doc.duration,doc.offset+bar*(i+1))
    let j=ceilIdx(track,a),start=j,leaps=0,span=0,fast=0,guess=0,dense=0,countTech=0,previous=0,past=-20
    if(track[j]?.t>=b)continue
    for(;j<track.length&&track[j].t<b-.0002;j++){
      const e=track[j],frets=keys?e.notes.filter(n=>n.h==='R').map(n=>n.k/2):e.notes.filter(n=>n.f>0).map(n=>n.f)
      const low=Math.min(...frets),high=Math.max(...frets)
      if(previous&&frets.length)leaps=Math.max(leaps,Math.round(Math.abs(low-previous)))
      if(frets.length){previous=low;span=Math.max(span,Math.round(high-low))}
      if(e.t-past<.225)fast++
      if(e.omitted||e.notes.some(n=>n.c<.54))guess++
      if(e.notes.length>(INST.kind==='drums'?1:2))dense++
      if(e.tech&&['H','P','/','~'].includes(e.tech))countTech++
      past=e.t
    }
    if(j<=start||b-a<.16)continue
    const criteria=[]
    if(leaps>=3)criteria.push(keys?'大跳 '+leaps*2+' 半音':INST.kind==='bow'?'换把 '+leaps+' 个半音':'换把 '+leaps+' 品')
    if(guess)criteria.push(guess+' 处待核对')
    if(span>=3&&!keys)criteria.push('跨 '+span+' 品')
    if(INST.kind==='drums'&&dense)criteria.push('手脚配合')
    if(fast>=2)criteria.push(INST.kind==='drums'?'连续快击':'连续快音')
    if(INST.kind==='drums'&&!criteria.length)criteria.push('强弱拍练习')
    if(countTech)criteria.push('击勾与装饰音')
    if(!criteria.length)criteria.push(dense?(keys?'双手协调':'多弦协调'):(keys?'节拍与指法':'节拍与换弦'))
    const rank=leaps*.85+Math.max(0,span-1)*.82+Math.min(4,guess)*1.6+Math.min(fast,10)*.34+countTech*.86+
      dense*.38+(j-start)/Math.max(.2,b-a)
    windows.push({a:round(a),b:round(b),name:'第 '+(i+1)+' 小节',sub:criteria.slice(0,2).join(' · '),rank,i})
  }
  return windows.sort((a,b)=>b.rank-a.rank||a.i-b.i)
}
