import fs from 'node:fs'
import {pathToFileURL} from 'node:url'
import {join} from 'node:path'
import {strict as assert} from 'node:assert'
let [app, folder]=process.argv.slice(2)
const {createTrack,validDoc,midi}=await import(pathToFileURL(join(app,'web/music.js')).href)
let d=JSON.parse(fs.readFileSync(join(folder,'clean.json'),'utf8'))
assert(validDoc(d));assert.equal(d.bpm,72);assert.equal(d.key,'D')
let f=createTrack(d,'finger'),l=createTrack(d,'lead'),s=createTrack(d,'strum')
assert.deepEqual(d.score,f);assert.deepEqual(d.melody,l);assert(l.every(e=>e.notes.length===1))
assert.equal(f.length,606);assert.equal(d.duration,250)
let events=f.flatMap(e=>e.notes.map(n=>[e.t,midi(n),1,n.d]));assert.deepEqual(events,d.notes)
assert.equal(events.length,794)
assert.equal(Math.ceil(d.duration*d.bpm/240),75);assert.equal(d.pins.length,6)
assert(validDoc({...d,tracks:{...d.tracks,strum:s}}))
console.log('PASS',d.title,[f.length,l.length,s.length],events.length,d.pins.length)
