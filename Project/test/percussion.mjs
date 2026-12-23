// node Project/test/percussion.mjs [extracted portable folder]
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const root=process.argv[2]||process.env.FRETFLOW_PORTABLE
const web=root?pathToFileURL(resolve(root,'FretFlow/web')+'/'):new URL('../../弦境便携版/FretFlow/web/',import.meta.url)
const {createTrack,validDoc,useInstrument}=await import(new URL('music.js',web))
const {demo}=await import(new URL('demo.js',web))
const {pawPart,PAW_MODES,PAW_BPM}=await import(new URL('paw.js',web))
const {drumNote,syncDrums,DRUM}=await import(new URL('drums.js',web))
const {exportScore}=await import(new URL('export.js',web))
const counts={}
for(const [id,mode] of Object.entries(PAW_MODES)){
  const d=pawPart(id),t=createTrack(d,mode)
  assert(validDoc(d));assert.equal(d.bpm,PAW_BPM);assert.equal(Math.round(d.duration*d.bpm/240),32)
  assert.deepEqual(t,d.score)
  const roundTrip=JSON.parse(exportScore('fretflow',d,t,mode))
  assert(validDoc(roundTrip));assert.deepEqual(roundTrip,d)
  counts[id]=t.flatMap(e=>e.notes).length
}
assert.deepEqual(counts,{drums:471,guitar:268,ukulele:416,piano:362,violin:116})
useInstrument('guitar')
const legacy=demo(0)
delete legacy.instrument
assert(validDoc(legacy));assert(createTrack(legacy,'finger').length>0)
const d=pawPart('drums'),track=createTrack(d,'kit')
const hits=track.flatMap(e=>e.notes)
assert.equal(hits.length,createTrack(d,'shells').concat(createTrack(d,'cymbals')).flatMap(e=>e.notes).length)
let rejected=0
for(const mutate of [
  (n,e)=>n.k=50,(n,e)=>n.k='42',(n,e)=>n.k=38.2,(n,e)=>n.v=0,
  (n,e)=>n.v=1.01,(n,e)=>n.v=NaN,(n,e)=>delete n.v,(n,e)=>n.d=-.1,
  (n,e)=>n.h='L',(n,e)=>n.s=1,(n,e)=>n.f=1,(n,e)=>n.c=1.1,
  (n,e)=>e.tech='H',(n,e)=>e.notes.push({...n}),(n,e)=>e.notes.push(drumNote(46)),
  (n,e)=>e.notes.length=0,(n,e,x)=>x.capo=1,(n,e,x)=>x.notes[0][1]=65,
  (n,e,x)=>x.score[1].t=e.t,(n,e,x)=>x.score.at(-1).t=x.duration,
  (n,e,x)=>x.tracks={kit:[{t:0,notes:[drumNote(39)]}]}
]){
  const x=structuredClone(d),e=x.score[0]
  mutate(e.notes[0],e,x)
  assert.equal(validDoc(x),false,String(mutate));rejected++
}
const xml=exportScore('musicxml',d,track,'kit')
assert.equal(xml.match(/<unpitched>/g).length,hits.length)
assert(!xml.includes('<pitch>')&&xml.includes('<sign>percussion</sign>'))
assert.equal(xml.match(/<midi-channel>10<\/midi-channel>/g).length,8)
assert.equal(xml.match(/<measure number=/g).length,32)
assert.deepEqual([...xml.matchAll(/<instrument id="P1-I(\d+)"\/>/g)].map(m=>+m[1]),hits.map(n=>n.k))
assert(exportScore('txt',d,track,'kit').includes('军鼓'))
const file=Buffer.from(exportScore('mid',d,track,'kit'),'base64')
assert.equal(file.toString('ascii',0,4),'MThd')
assert.equal(file.toString('ascii',14,18),'MTrk')
assert.equal(file.readUInt32BE(18),file.length-22)
let p=22,time=0,on=[],off=0
function vlq(){let n=0;for(let j=0;j<4;j++){const b=file[p++];n=n*128+(b&127);if(b<128)return n}throw Error('bad MIDI variable-length number')}
while(p<file.length){
  time+=vlq()
  const status=file[p++]
  if(status===255){p++;const size=vlq();p+=size;continue}
  assert([0x99,0x89].includes(status),'all percussion must be on channel 10')
  const k=file[p++],strength=file[p++];assert(DRUM[k])
  if(status===0x99)on.push([time,k,strength]);else off++
}
assert.equal(off,hits.length)
assert.deepEqual(on,track.flatMap(e=>e.notes.map(n=>[Math.round(e.t*d.bpm/60*file.readUInt16BE(12)),n.k,Math.round(127*n.v)])))
assert.equal(time,32*4*file.readUInt16BE(12))
track[0].notes[0].v=.31
syncDrums(d,track)
const edited=JSON.parse(exportScore('fretflow',d,track,'kit'))
assert(validDoc(edited));assert.equal(createTrack(edited,'kit')[0].notes[0].v,.31)
console.log(JSON.stringify({counts,rejected,events:track.length,midiChannel:10,legacy:true,edited:true}))