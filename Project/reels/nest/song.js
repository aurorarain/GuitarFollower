// 弦境扒万物 #01：「ji」套娃。An original 20-bar song in A minor, 112 BPM,
// Am–F–C–G. The spoken intro (鸡 / 唱 / 跳 / rap / 篮球 / music) comes first;
// the song starts on the downbeat after "music" with all four instruments:
// 唱 violin, 跳 ukulele, rap guitar, 篮球 piano. Bars 1–4 intro (violin holds
// long notes), 5–12 verse, 13–20 chorus. Inlined into take.js (M = music.js).
const SONG={bpm:112,bars:20,prog:['Am','F','C','G'],
  parts:{violin:{entry:0,label:'唱',layer:2,mode:'lead'},ukulele:{entry:0,label:'跳',layer:3,mode:'finger'},
    guitar:{entry:0,label:'rap',layer:4,mode:'finger'},piano:{entry:0,label:'篮球',layer:5,mode:'finger'}}}
function buildSong(M,inst){
  const beat=60/SONG.bpm,bar=beat*4,e8=beat/2,R=t=>Math.round(t*10000)/10000
  const PCN={C:0,'C#':1,D:2,Eb:3,E:4,F:5,'F#':6,G:7,Ab:8,A:9,Bb:10,B:11}
  const K=s=>{const m=s.match(/^([A-G][#b]?)(\d)$/);return 12*(+m[2]+1)+PCN[m[1]]}
  const line=s=>s.trim().split(/\s+/).map(x=>{const [u,l,n]=x.split(':');return {u:+u,l:+l,k:K(n)}})
  const PAD=['0:8:E5','0:8:F5','0:8:E5','0:6:D5 6:2:E5']
  const A=['0:1:E5 1:1:E5 2:1:G5 3:3:A5 6:2:G5','0:2:F5 2:1:E5 3:3:C5 6:2:D5','0:1:E5 1:1:E5 2:1:G5 3:3:C6 6:1:B5 7:1:A5','0:4:G5 4:2:D5 6:2:E5']
  const B=['0:3:A5 3:1:G5 4:2:E5 6:2:C5','0:2:D5 2:2:E5 4:2:F5 6:2:A5','0:3:G5 3:1:E5 4:2:C5 6:1:D5 7:1:E5','0:6:D5 6:1:B4 7:1:D5']
  const END=['0:1:E5 1:1:E5 2:1:G5 3:3:A5 6:2:G5','0:2:F5 2:1:E5 3:3:C5 6:2:D5','0:1:E5 1:1:E5 2:1:G5 3:3:C6 6:1:B5 7:1:G5','0:8:A5']
  const tune=[...PAD,...A,...B,...A,...END]
  const last=SONG.bars-1,chordOf=i=>i===last?'Am':SONG.prog[i%4]
  const lift=i=>i<4?.72:i<12?.86:1
  const P=SONG.parts[inst]
  M.useInstrument(inst)
  const score=[],notes=[]
  const push=(t,ns,tech='')=>{
    ns=ns.map(n=>({...n,c:1}))
    score.push({t:R(t),notes:ns,...(tech?{tech}:{})})
    for(const n of ns)notes.push([R(t),n.k!=null?n.k:M.OPEN[n.s]+n.f,1,n.d])
  }
  for(let i=0;i<SONG.bars;i++){
    const t0=i*bar,name=chordOf(i),L=lift(i)
    if(inst==='violin'){
      for(const n of line(tune[i]))notes.push([R(t0+n.u*e8),n.k,1,R(n.l*e8*(i===last||i<4?.98:1.02))])
    }else if(inst==='ukulele'){
      const grip=M.shape(name)
      if(i===last){push(t0,grip.map(n=>({...n,d:bar,v:.8})),'↓');continue}
      const hits=i<4?[[0,0],[3,1],[6,0]]:[[0,0],[2,0],[3,1],[5,1],[6,0],[7,1]]
      for(const [u,up] of hits){
        const ns=up?grip.slice(-3).reverse():grip
        push(t0+u*e8,ns.map(n=>({s:n.s,f:n.f,finger:n.finger,d:R(e8*1.7),v:R((u===0?.72:.55)*L)})),up?'↑':'↓')
      }
    }else if(inst==='guitar'){
      const grip=M.shape(name),low=grip[0],alt=grip[1],str=s=>grip.find(n=>n.s===s)||grip.at(-1)
      if(i===last){push(t0,grip.map(n=>({...n,d:bar,v:.8})),'↓');continue}
      const cell=(n,d,v)=>({s:n.s,f:n.f,finger:n.finger,d:R(d),v:R(v*L)})
      if(i<4){
        // Intro: bass and two picked notes, no chucks yet.
        push(t0,[cell(low,e8*3.6,.8)]);push(t0+2*e8,[cell(str(3),e8*1.8,.5)]);push(t0+4*e8,[cell(alt,e8*3.6,.7)]);push(t0+6*e8,[cell(str(2),e8*1.8,.5)])
        continue
      }
      push(t0,[cell(low,e8*1.8,.8)])
      push(t0+e8,[cell(str(3),e8,.5)])
      push(t0+2*e8,grip.slice(-3).map(n=>cell(n,e8*.4,.62)),'×')
      push(t0+3*e8,[cell(str(2),e8,.5)])
      push(t0+4*e8,[cell(alt,e8*1.8,.72)])
      push(t0+5*e8,[cell(str(3),e8,.5)])
      push(t0+6*e8,grip.slice(-3).map(n=>cell(n,e8*.4,.62)),'×')
      push(t0+7*e8,[cell(str(1),e8,.5)])
    }else{
      const [root]=M.pianoChord(name,'L'),right=M.pianoChord(name,'R').map(n=>({...n,k:n.k+12}))
      if(i===last){push(t0,[{k:root.k,h:'L',d:bar},{k:root.k+12,h:'L',d:bar},...right.map(n=>({k:n.k,h:'R',d:bar,v:.6}))]);continue}
      if(i<4){
        // Intro: held root octave and one soft chord per bar.
        push(t0,[{k:root.k,h:'L',d:R(bar*.95),v:.7},{k:root.k+12,h:'L',d:R(bar*.95),v:.5},...right.map(n=>({k:n.k,h:'R',d:R(bar*.9),v:.42}))])
        continue
      }
      // Dribble: root–octave bounce on every eighth, chord stabs off the beat.
      for(let u=0;u<8;u++){
        const ns=[{k:root.k+(u%2?12:0),h:'L',d:R(e8*.9),v:R((u%2?.5:.72)*L)}]
        if(u===3||u===6)ns.push(...right.map(n=>({k:n.k,h:'R',d:R(e8*1.4),v:R(.52*L)})))
        push(t0+u*e8,ns)
      }
    }
  }
  if(inst==='piano')M.pianoFingers(score)
  notes.sort((a,b)=>a[0]-b[0]||a[1]-b[1])
  const duration=R(SONG.bars*bar+.8)
  const chords=[];for(let i=0;i<SONG.bars;i++)if(!i||chordOf(i)!==chordOf(i-1))chords.push({t:R(i*bar),name:chordOf(i),c:1})
  const segments=[{t:0,name:'前奏'},{t:R(4*bar),name:'主歌'},{t:R(12*bar),name:'副歌'}]
  const circled='①②③④⑤'
  const doc={version:1,instrument:inst,title:'第 '+circled[P.layer-1]+' 层 · '+P.label,key:'Am',bpm:SONG.bpm,meter:4,offset:0,capo:0,duration,
    notes,chords,segments,wave:Array.from({length:800},(_,k)=>.25+.2*Math.abs(Math.sin(k*.37))+.12*Math.abs(Math.sin(k*1.9))),stem:false,
    arrangement:'弦境扒万物 #01'}
  if(inst!=='violin'){doc.score=score;doc.writtenCapo=0}
  return doc
}
