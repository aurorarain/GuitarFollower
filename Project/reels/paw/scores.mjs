// node scores.mjs <work-dir> [portable-dir]
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const folder=resolve(process.argv[2])
const base=process.argv[3]?pathToFileURL(resolve(process.argv[3],'FretFlow/web')+'/'):new URL('../../../弦境便携版/FretFlow/web/',import.meta.url)
const M=await import(new URL('music.js',base))
const {pawPart,PAW_MODES,partGain}=await import(new URL('paw.js',base))
const {exportScore}=await import(new URL('export.js',base))
const {BANKS}=await import(new URL('audio.js',base))
mkdirSync(folder,{recursive:true})
const parts={}
for(const [id,mode] of Object.entries(PAW_MODES)){
  const d=pawPart(id),track=M.createTrack(d,mode)
  assert(M.validDoc(d),id+' valid score')
  assert.deepEqual(track,d.score)
  assert.deepEqual(d.notes,track.flatMap(e=>e.notes.map(n=>[e.t,M.midi(n),1,n.d])))
  assert(track.every((e,i)=>e.t<d.duration&&(!i||e.t>track[i-1].t)))
  const I=M.INST
  parts[id]={doc:d,tone:I.tone,open:I.open,mode,name:I.name,gain:partGain[id],bank:BANKS[I.tone]}
  writeFileSync(join(folder,id+'.mid'),Buffer.from(exportScore('mid',d,track,mode),'base64'))
  writeFileSync(join(folder,id+'.musicxml'),exportScore('musicxml',d,track,mode))
  writeFileSync(join(folder,id+'.txt'),exportScore('txt',d,track,mode))
  console.log(id,d.duration,track.length,d.notes.length,'attacks')
}
writeFileSync(join(folder,'parts.json'),JSON.stringify(parts))
