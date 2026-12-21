// All clocks are in seconds in the original recording. String 1 is the high E.
export const OPEN=[0,64,59,55,50,45,40]
export const PC=['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B']
export const MODES={finger:'指弹',strum:'弹唱',lead:'单音'}
export const FINGERS=['空弦','食指','中指','无名指','小指']
export const TECH={'':'普通','H':'击弦','P':'勾弦','/':'滑音','×':'闷音','◇':'泛音','↓':'下扫','↑':'上扫','~':'揉弦'}
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
export const round=t=>Math.round(t*10000)/10000
export const midi=(n,capo=0)=>OPEN[n.s]+n.f+capo
export const pitch=(p,oct=true)=>PC[(p+120)%12]+(oct?Math.floor(p/12)-1:'')
export const rightHand=s=>s>=4?'P':['','A','M','I'][s]
export function rightFingers(ns){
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
export const fmt=(t,prec=false)=>{
  const unit=prec?100:1, a=Math.floor(Math.max(0,t||0)*unit+.0001)
  return [Math.floor(a/60/unit),Math.floor(a/unit)%60].map(v=>String(v).padStart(2,'0')).join(':')+(prec?'.'+String(a%100).padStart(2,'0'):'')
}
export const strumNames={ballad:'抒情切分',folk:'民谣八分',simple:'每拍下扫',light:'轻扫切分',waltz:'低音与高音'}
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
export const chordChoices=['','m','7','maj7','m7','sus4','sus2','dim','add9'].flatMap(s=>PC.map(r=>r+s)).concat(['D/F#','G/B','C/E','Am/G','C/G','G/D','Em/B'])
export function transpose(name,step){
  return String(name).split('/').map(n=>n.replace(/^[A-G][b#]?/,m=>PC[(roots[m]+120+step)%12])).join('/')
}
export function shape(name,simple=false){
  if(!name)return []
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
  const list=Array.from(seq,(v,i)=>v==='x'?null:{s:6-i,f:+v,finger:fingers?+fingers[i]:null}).filter(Boolean)
  assignFingers(list)
  return list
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
export function assignFingers(notes,position=0){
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
  const cost=capo=>chords.reduce((acc,c)=>{
    const name=transpose(c.name,-capo)
    const ns=shape(name),fretted=ns.filter(n=>n.f)
    return acc+Math.max(0,fretted.length-3)*1.25+Math.max(0,Math.max(...ns.map(n=>n.f))-3)*.65+
      (ns.some(n=>!n.f)?0:2.6)+capo*.14
  },0)
  return Array.from({length:8},(_,i)=>i).sort((a,b)=>cost(a)-cost(b))[0]
}
function groupNotes(doc,lead) {
  const groups=[]
  for(const [t,p,c,d] of doc.notes){
    if(p<40+doc.capo||p>86||t>=doc.duration)continue
    let g=groups.at(-1)
    if(!g||t-g.t>(lead?.078:.056)){g={t,raw:[]};groups.push(g)}
    const old=g.raw.find(x=>x.p===p)
    if(!old)g.raw.push({p,c,d})
    else if(old.c<c)Object.assign(old,{c,d})
  }
  let last=64
  for(const g of groups){
    if(lead){
      const score=n=>n.c*1.72+clamp((n.p-51)/24,-.45,.76)-.015*Math.abs(last-n.p)
      g.raw.sort((a,b)=>score(b)-score(a));g.raw.length=1;last=g.raw[0].p
    }else{
      g.raw.sort((a,b)=>b.c-a.c);g.raw=g.raw.slice(0,6)
    }
  }
  return groups
}
function candidates(group,doc){
  const capo=doc.capo, head=doc.chords[floorIdx(doc.chords,group.t+.047)]
  const preferred=shape(transpose(head.name,-capo))
  let options=[]
  function search(raw,i,chosen,high,hiF,loF,score) {
    if(i===raw.length){
      if(chosen.filter(n=>n.f).length>4&&!fitHand(chosen))return
      const pos=hiF?Math.max(1,Math.min(loF,Math.max(1,hiF-3))):0
      const cost=score+(hiF?Math.max(0,hiF-loF-2)*.29:0)+.08*pos
      options.push({pos,cost,ns:chosen});return
    }
    const {p,c,d}=raw[i]
    for(let s=high-1;s>=1;s--){
      const f=p-OPEN[s]-capo
      if(f<0||f+capo>22)continue
      const max=Math.max(hiF,f),min=f?Math.min(loF,f):loF
      if(max-min>4)continue
      const bonus=preferred.some(n=>n.s===s&&n.f===f)?-.4:0
      search(raw,i+1,chosen.concat({s,f,c,d}),s,max,min,score+bonus+(f?f*.048:-.11))
    }
  }
  const values=[...group.raw]
  while(values.length&&!options.length){
    search(values.slice().sort((a,b)=>a.p-b.p),0,[],7,0,90,0)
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
export function strum(doc){
  const beat=60/doc.bpm,m=doc.meter,out=[]
  const pattern=doc.pattern||'folk'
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
    if(pattern==='waltz')ns=step===0?ns.slice(0,1):ns.slice(-3)
    if(up)ns=ns.slice(-3).reverse()
    const last=Number.isFinite(doc.ending)&&t>=doc.ending-.01&&pattern==='ballad'
    if(pattern==='ballad'&&step===4&&!last)ns=ns.slice(0,Math.min(4,ns.length))
    ns.forEach(n=>{n.c=ch.c;n.d=last?doc.duration-t:beat*(pattern==='ballad'?1.16:.87)})
    out.push({t:round(Math.max(0,t)),notes:ns,tech:up?'↑':'↓',suggested:true})
  }
  return out
}
export function createTrack(doc,mode) {
  if(mode==='strum')return strum(doc)
  const written=doc.capo===(doc.writtenCapo||0)
  if(mode==='lead'&&doc.melody){
    if(written)return structuredClone(doc.melody)
    const notes=doc.melody.map(e=>[e.t,midi(e.notes[0],doc.writtenCapo||0),1,e.notes[0].d])
    return smoothPath(groupNotes({...doc,notes},true),doc)
  }
  if(mode==='finger'&&doc.score&&written)return structuredClone(doc.score)
  if(mode==='lead'&&doc.score&&written)return doc.score.map(e=>({...e,notes:[{...e.notes.reduce((a,b)=>midi(a)>midi(b)?a:b)}]}))
  return smoothPath(groupNotes(doc,mode==='lead'),doc)
}
export function validDoc(d){
  const finite=n=>typeof n==='number'&&Number.isFinite(n)
  const time=t=>finite(t)&&t>=0&&t<d.duration+.01
  const seq=xs=>Array.isArray(xs)&&xs.length>0&&xs.length<=60000&&xs.every((e,i)=>e&&time(e.t)&&(!i||e.t>=xs[i-1].t))
  const goodEvents=xs=>seq(xs)&&xs.every(e=>Array.isArray(e.notes)&&e.notes.length>=1&&e.notes.length<=6&&new Set(e.notes.map(n=>n?.s)).size===e.notes.length&&e.notes.every(n=>n&&Number.isInteger(n.s)&&n.s>=1&&n.s<=6&&Number.isInteger(n.f)&&n.f>=0&&n.f<=22&&(!Object.hasOwn(n,"d")||finite(n.d)&&n.d>0&&n.d<=1201)&&(!n.finger||Number.isInteger(n.finger)&&n.finger>=0&&n.finger<=4))&&(!e.tech||Object.hasOwn(TECH,e.tech)))
  if(!d||d.version!==1||d.segments?.[0]?.t!==0||d.chords?.[0]?.t!==0||typeof d.title!=='string'||!finite(d.duration)||d.duration<=0||d.duration>1201||
    !finite(d.bpm)||d.bpm<20||d.bpm>360||!finite(d.offset)||d.offset<0||d.offset>=d.duration||![2,3,4,6].includes(d.meter)||
    !Number.isInteger(d.capo)||d.capo<0||d.capo>12||!seq(d.chords)||!d.chords.every(c=>chordChoices.includes(c.name))||
    (d.pins&&(!Array.isArray(d.pins)||d.pins.length>100||!d.pins.every(p=>p&&time(p.a)&&time(p.b)&&p.b-p.a>=.15&&typeof p.name==='string')))|| 
    !seq(d.segments)||!d.segments.every(s=>typeof s.name==='string')||!Array.isArray(d.notes)||d.notes.length>70000||
    !d.notes.every((n,i)=>Array.isArray(n)&&(!i||n[0]>=d.notes[i-1][0])&&n.length===4&&time(n[0])&&Number.isInteger(n[1])&&n[1]>=40&&n[1]<=88&&finite(n[2])&&finite(n[3]))||
    !Array.isArray(d.wave)||d.wave.length>6000||!d.wave.every(finite)||(d.score&&!goodEvents(d.score))||(d.melody&&!goodEvents(d.melody))||
    (d.writtenCapo!=null&&(!Number.isInteger(d.writtenCapo)||d.writtenCapo<0||d.writtenCapo>12))||
    (d.tracks&&!Object.entries(d.tracks).every(([m,v])=>Object.hasOwn(MODES,m)&&goodEvents(v))))return false
  return true
}


// Rank short, playable windows. Sections always point into the original clock.
export function practicePhrases(doc,track){
  const bar=60/doc.bpm*doc.meter
  const windows=[]
  const count=Math.max(1,Math.ceil((doc.duration-doc.offset)/bar-.0001))
  for(let i=0;i<count;i++){
    const a=i===0?0:doc.offset+bar*i,b=Math.min(doc.duration,doc.offset+bar*(i+1))
    let j=ceilIdx(track,a),start=j,leaps=0,span=0,fast=0,guess=0,dense=0,countTech=0,previous=0,past=-20
    if(track[j]?.t>=b)continue
    for(;j<track.length&&track[j].t<b-.0002;j++){
      const e=track[j],frets=e.notes.filter(n=>n.f>0).map(n=>n.f)
      const low=Math.min(...frets),high=Math.max(...frets)
      if(previous&&frets.length)leaps=Math.max(leaps,Math.abs(low-previous))
      if(frets.length){previous=low;span=Math.max(span,high-low)}
      if(e.t-past<.225)fast++
      if(e.omitted||e.notes.some(n=>n.c<.54))guess++
      if(e.notes.length>2)dense++
      if(e.tech&&['H','P','/','~'].includes(e.tech))countTech++
      past=e.t
    }
    if(j<=start||b-a<.16)continue
    const criteria=[]
    if(leaps>=3)criteria.push('换把 '+leaps+' 品')
    if(guess)criteria.push(guess+' 处待核对')
    if(span>=3)criteria.push('跨 '+span+' 品')
    if(fast>=2)criteria.push('连续快拨')
    if(countTech)criteria.push('击勾与装饰音')
    if(!criteria.length)criteria.push(dense?'多弦协调':'节拍与换弦')
    const rank=leaps*.85+Math.max(0,span-1)*.82+Math.min(4,guess)*1.6+Math.min(fast,10)*.34+countTech*.86+
      dense*.38+(j-start)/Math.max(.2,b-a)
    windows.push({a:round(a),b:round(b),name:'第 '+(i+1)+' 小节',sub:criteria.slice(0,2).join(' · '),rank,i})
  }
  return windows.sort((a,b)=>b.rank-a.rank||a.i-b.i)
}
