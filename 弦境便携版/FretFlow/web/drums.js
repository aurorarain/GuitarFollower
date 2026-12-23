// The same GM numbers drive the sampler, notation, editing, and channel 10.
export const DRUMS=[
  {k:49,name:'强音镲',key:'Q',abbr:'CR',staff:'A5',color:'#ffd794',metal:true},
  {k:51,name:'叮叮镲',key:'I',abbr:'RD',staff:'F5',color:'#ffc175',metal:true},
  {k:46,name:'开踩镲',key:'R',abbr:'OH',staff:'G5',color:'#83e2cf',metal:true},
  {k:42,name:'闭踩镲',key:'A',abbr:'HH',staff:'G5',color:'#67d5cb',metal:true},
  {k:48,name:'高通鼓',key:'U',abbr:'HT',staff:'E5',color:'#b9b0ff'},
  {k:38,name:'军鼓',key:'J',abbr:'SD',staff:'C5',color:'#ff9c87'},
  {k:41,name:'低通鼓',key:'O',abbr:'FT',staff:'A4',color:'#9ab9fa'},
  {k:36,name:'底鼓',key:'V',abbr:'BD',staff:'F4',color:'#ff786e'}
]
export const DRUM=Object.fromEntries(DRUMS.map(p=>[p.k,p]))
export const HATS=[42,46]
export const drumNote=(k,v=.83)=>({k,v,d:.1,c:1})
export const padName=n=>DRUM[n.k].name
export const padLabel=e=>e.notes.map(n=>DRUM[n.k].key).join(' + ')
export const drumLanes=m=>DRUMS.filter(p=>m==='shells'?!p.metal:m==='cymbals'?p.metal:true)
export function drumTrack(d,m){
  // A single master avoids editing duplicates in part views.
  const full=d.tracks?.kit||d.score
  if(m==='kit')return structuredClone(full)
  const keys=new Set(drumLanes(m).map(p=>p.k))
  return full.map(e=>({t:e.t,notes:e.notes.filter(n=>keys.has(n.k))})).filter(e=>e.notes.length)
}
export function syncDrums(doc,track){
  doc.tracks={kit:track}
  doc.score=track
  doc.notes=track.flatMap(e=>e.notes.map(n=>[e.t,n.k,n.c??1,n.d??.1]))
}
export function validHits(e){
  const ns=e.notes,keys=new Set(ns.map(n=>n?.k))
  return !e.tech&&ns.length<=DRUMS.length&&keys.size===ns.length&&!(keys.has(42)&&keys.has(46))&&
    ns.every(n=>n&&Number.isInteger(n.k)&&DRUM[n.k]&&n.h==null&&n.s==null&&n.f==null&&
      Number.isFinite(n.v)&&n.v>0&&n.v<=1&&(n.c==null||Number.isFinite(n.c)&&n.c>=0&&n.c<=1))
}
