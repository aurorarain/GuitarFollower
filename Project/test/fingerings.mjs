import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const portable = process.argv[2] || process.env.FRETFLOW_PORTABLE
const source = portable ? pathToFileURL(resolve(portable, 'FretFlow/web') + '/') : new URL('../../弦境便携版/FretFlow/web/',import.meta.url)
const {demo} = await import(new URL('demo.js',source))
const {shape,chordChoices,validDoc,createTrack,midi,transpose,practicePhrases} = await import(new URL('music.js',source))
const failures=[],cases=[]
function examine(notes,place) {
 const ns=notes.filter(n=>n.f)
 if (notes.some(n=>n.s<1||n.s>6||n.f<0||n.f>22||!Number.isInteger(n.f)||n.f&&!n.finger||n.finger>4||(!n.f&&n.finger)))failures.push([place,'range / finger',notes])
 if (new Set(notes.map(n=>n.s)).size!==notes.length)failures.push([place,'two frets on one string',notes])
 for (const n of ns)for (const m of ns.filter(x=>x.s<n.s&&x.finger===n.finger)){
  if(n.f!==m.f||notes.some(o=>m.s<o.s&&o.s<n.s&&o.f<n.f))failures.push([place,'impossible barre',notes])
 }
}
let tested=0
const opts={maj:[0,4,7],m:[0,3,7],m7:[0,3,7,10],7:[0,4,7,10],maj7:[0,4,7,11],sus4:[0,5,7],sus2:[0,2,7],add9:[0,2,4,7],dim:[0,3,6]}
const names=['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B']
for(let name of chordChoices)for(let easy of [false,true]){
 let [,root,kind]=name.match(/^([A-G][b#]?)([^/]*)/), base=names.indexOf(root)
 let spec=opts[kind||'maj'], notes=shape(name,easy), test=notes.map(n=>(midi(n)-base+12)%12)
 if(test.some((k,i)=>!spec.includes(k)&&!(i===0&&name.includes('/')))||spec.some(k=>k!==7&&!test.includes(k))) failures.push([name,easy,'pitch classes',test,spec])
 examine(notes,name+(easy?' simple':''))
 tested++
}
for(let i=0;i<=3;i++){
 let d=demo(i)
 if(!validDoc(d))failures.push([d.title,'invalid score'])
 for(let mode of ['strum','finger','lead']){
   let ev=createTrack(d,mode)
   for(let e of ev)examine(e.notes,d.title+' '+mode+' '+e.t)
   if(!ev.length||ev.some((e,i)=>e.t>=d.duration||i>0&&e.t<=ev[i-1].t||mode==='lead'&&e.notes.length!==1))failures.push([d.title,mode,'invalid event'])
   let phrases=practicePhrases(d,ev)
   if(!phrases.length||phrases.some(p=>p.a<0||p.b>d.duration+.0001||p.a>=p.b))failures.push([d.title,'bad phrase'])
   cases.push([d.title,mode,ev.length,phrases.length])
 }
}
for(let capo=0;capo<=12;capo++){
 const d=demo(3);d.capo=capo
 for(let m of ['strum','finger','lead']){
   const es=createTrack(d,m)
   if(!es.length)failures.push(['empty arrangement',capo,m])
   for(let e of es){
     examine(e.notes,'Capo '+capo+' '+m+' '+e.t)
     if(e.notes.some(n=>n.f+capo>22))failures.push(['out of range',capo,m,e.t])
   }
 }
}
// Featured songs of the other instruments: valid documents, every mode
// arranges, notes stay on the instrument, and finger numbers are in range.
const {featuredSong}=await import(new URL('songs.js',source))
const M=await import(new URL('music.js',source))
for(const id of ['piano','violin','ukulele']){
 const d=featuredSong(id),I=M.INSTRUMENTS[id]
 if(!validDoc(d))failures.push([id,'invalid featured song'])
 for(const mode of Object.keys(I.modes)){
  const ev=createTrack(d,mode)
  if(!ev.length)failures.push([id,mode,'empty'])
  for(const e of ev){
   for(const n of e.notes){
    if(I.kind==='keys'){if(!(n.k>=21&&n.k<=108)||!(n.finger>=1&&n.finger<=5)||!['L','R'].includes(n.h))failures.push([id,mode,e.t,'key',n])}
    else{
     if(n.s<1||n.s>I.open.length-1||n.f<0||n.f>I.frets)failures.push([id,mode,e.t,'string',n])
     if(n.f&&!(n.finger>=1&&n.finger<=4))failures.push([id,mode,e.t,'finger',n])
    }
   }
  }
  d.tracks={...d.tracks,[mode]:ev}
  if(!validDoc(d))failures.push([id,mode,'invalid with track'])
  cases.push([id,mode,ev.length])
 }
}
M.useInstrument('ukulele')
for(const name of ['C','G','Am','F','Fm','E7','Dm7','A7','G7','Em','D','Bb'])if(!shape(name).length)failures.push(['ukulele',name,'no grip'])
M.useInstrument('guitar')
console.log(JSON.stringify({chordChecks:tested,studies:cases,capos:13,failures:failures.length,examples:failures.slice(0,5)}))
if(failures.length)process.exitCode=1