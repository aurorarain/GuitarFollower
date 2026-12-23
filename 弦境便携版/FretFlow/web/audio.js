import {clamp,midi,ceilIdx,round,pitch} from './music.js'
import {DRUMS,DRUM,HATS} from './drums.js'
import {partGain} from './paw.js'
const mixFile={original:'original.mp3',guitar:'guitar.mp3',backing:'backing.mp3'}
export const sources={demo:'示范琴',original:'原声',guitar:'吉他分轨',backing:'去吉他伴奏'}
const hz=p=>440*2**((p-69)/12)
// Sample banks. Guitar banks hold every other semitone; the VSCO 2 piano and
// violin banks hold the listed keys. The ukulele borrows the nylon bank.
const even=Array.from({length:25},(_,i)=>40+i*2)
export const BANKS={
  drums:{dir:'drums',keys:DRUMS.map(p=>p.k),shape:'drums',sustain:4},
  steel:{dir:'steel',keys:even,sustain:4.4,shape:'pluck'},nylon:{dir:'nylon',keys:even,sustain:4.4,shape:'pluck'},
  uke:{dir:'nylon',keys:even,sustain:2.6,shape:'pluck',gain:.92},
  piano:{dir:'piano',keys:[36,38,40,41,43,45,47,48,50,52,53,55,57,59,60,62,64,65,67,69,71,72,74,76,77,79,81,83,84,86,88,89,91,93,95,96],sustain:4.6,shape:'piano',gain:.82},
  violin:{dir:'violin',keys:[57,60,64,67,69,72,76,79,81,84,88,91,93,96],sustain:5.4,shape:'bow',gain:.62}
}
const bankOf=tone=>BANKS[tone]||BANKS.steel
// Ties resolve upward, as the 1.0 bank did (Math.round).
const nearest=(p,tone)=>bankOf(tone).keys.reduce((a,b)=>Math.abs(b-p)<=Math.abs(a-p)?b:a)

export class Player{
  constructor(changed,fail){
    this.changed=changed;this.fail=fail
    this.t=0;this.speed=1;this.playing=false;this.loop=null
    this.level=.78;this.guide=0;this.click=false
    this.tone='steel';this.bank=new Map();this.voices=new Set()
    this.native=new Audio();this.native.preload='auto';this.native.preservesPitch=true
    this.playGen=0;this.trackGen=0
    this.master=null;this.track=null;this.ringing=new Map()
    this.wait=false
    document.addEventListener('visibilitychange',()=>{if(this.playing&&!this.wait)this.next(this.playGen)})
  }
  get ctx(){
    if(!this.ac){
      const ctx=this.ac=new AudioContext({latencyHint:'interactive'})
      this.master=ctx.createGain()
      const comp=ctx.createDynamicsCompressor()
      comp.threshold.value=-12;comp.ratio.value=4;comp.attack.value=.005
      this.master.connect(comp).connect(ctx.destination)
      const room=ctx.createConvolver()
      const ir=ctx.createBuffer(2,Math.floor(ctx.sampleRate*.63),ctx.sampleRate)
      let noise=13493
      for(let j=0;j<2;j++){
        const data=ir.getChannelData(j)
        for(let i=0;i<data.length;i++){
          noise=noise*16807%2147483647
          data[i]=(2*noise/2147483647-1)*(1-i/data.length)**3.9
        }
      }
      room.buffer=ir
      const wet=ctx.createGain();wet.gain.value=.18
      room.connect(wet).connect(this.master)
      this.room=room
      this.volume(this.level)
    }
    return this.ac
  }
  volume(value){this.level=value;this.native.volume=clamp(value,0,1);if(this.master)this.master.gain.value=value}
  async wake(){
    const ctx=this.ctx
    if(ctx.state==='suspended')await ctx.resume()
    return ctx
  }
  loadSample(p,v=1,tone=this.tone){
    const key=bankOf(tone).dir+'/'+nearest(p,tone)+(tone==='drums'&&v<.72?'-m':'')
    if(!this.bank.has(key)){
      const promise=fetch('./assets/'+key+'.mp3').then(r=>r.arrayBuffer()).then(data=>this.ctx.decodeAudioData(data))
        .catch(e=>{this.bank.delete(key);throw e})
      this.bank.set(key,promise)
    }
    return this.bank.get(key)
  }
  get sampled(){return ['demo','band','minus'].includes(this.source)}
  async preparePart(tone,track,inst){
    if(tone==='drums')return Promise.all(DRUMS.flatMap(({k})=>[this.loadSample(k,1,tone),this.loadSample(k,.5,tone)]))
    const ps=new Set()
    for(const e of track)for(const n of e.notes)ps.add(inst?n.k??inst.open[n.s]+n.f:midi(n,this.doc.capo))
    await Promise.all([...ps].map(p=>this.loadSample(p,1,tone)))
  }
  async prepare(){
    const jobs=[this.preparePart(this.tone,this.track)]
    if(this.sampled&&this.source!=='demo')for(const part of this.band||[])jobs.push(this.preparePart(part.inst.tone,part.track,part.inst))
    await Promise.all(jobs)
  }
  bind(doc,track,id){
    this.stop()
    this.doc=doc;this.track=track;this.id=id;this.loop=null;this.t=0;this.cycles=0
    this.trackGen++
    this.native.removeAttribute('src');this.native.load()
    if(this.blob)URL.revokeObjectURL(this.blob)
    this.blob=null;this.source='demo';this.band=[]
  }
  async setSource(name){
    if(this.source===name)return
    const resume=this.playing
    this.stop()
    const gen=++this.trackGen
    if(name==='demo'||this.band.length&&['band','minus'].includes(name)){
      this.source=name
    }else{
      const r=await fetch('https://audio.fretflow.local/'+this.id+'/'+mixFile[name])
      if(!r.ok)throw Error('找不到原录音，请重新导入。')
      const blob=await r.blob()
      if(gen!==this.trackGen)return
      const url=URL.createObjectURL(blob)
      if(this.blob)URL.revokeObjectURL(this.blob)
      this.blob=url;this.native.src=url;this.native.playbackRate=this.speed
      this.native.currentTime=this.t
      this.source=name
    }
    this.changed()
    if(resume)this.start()
  }
  voice(source,env){
    this.voices.add(source)
    source.onended=()=>{this.voices.delete(source);source.disconnect();env.disconnect()}
  }
  mute(){
    for(const source of this.voices){
      try{source.stop()}catch{}
    }
    this.voices.clear();this.ringing.clear();this.hats=[]
  }
  async hit(n,when,gain=1){
    const ctx=this.ctx,gen=this.playGen,v=n.v??.85
    if(ctx.state==='suspended')ctx.resume()
    let buf
    try{buf=await this.loadSample(n.k,v,'drums')}catch{if(gen===this.playGen)this.fail('未能加载鼓组音色，请检查安装包。');return}
    if(gen!==this.playGen)return
    const at=Math.max(when,ctx.currentTime),osc=ctx.createBufferSource(),vol=ctx.createGain()
    osc.buffer=buf
    vol.gain.setValueAtTime(gain*(.12+.98*v)*(this.band?.length&&DRUM[n.k].metal?1.32:1),at)
    osc.connect(vol).connect(this.master)
    this.voice(osc,vol);osc.start(at)
    if(HATS.includes(n.k)){
      // Keep scheduled future hats intact when a player taps along by hand.
      for(const hit of this.hats||[]){
        if(hit.at<=at&&hit.end>at){
          hit.vol.gain.setTargetAtTime(.0001,at,.008)
          hit.osc.stop(at+.046);hit.end=at
        }
      }
      this.hats=(this.hats||[]).filter(h=>h.end>ctx.currentTime)
      const end=this.hats.reduce((t,h)=>h.at>at?Math.min(t,h.at):t,at+buf.duration)
      if(end<at+buf.duration){vol.gain.setTargetAtTime(.0001,end,.008);osc.stop(end+.046)}
      this.hats.push({osc,vol,at,end})
    }
  }
  async note(p,when=0,len=1.4,gain=.9,gen=this.playGen,string=0,tech='',tone=this.tone){
    const ctx=this.ctx
    if(ctx.state==='suspended')ctx.resume()
    const bank=bankOf(tone)
    const buf=await this.loadSample(p,1,tone)
    if(gen!==this.playGen)return
    const osc=ctx.createBufferSource(),vol=ctx.createGain()
    osc.buffer=buf;osc.playbackRate.value=2**((p-nearest(p,tone))/12)
    gain*=bank.gain||1
    const offset=this.band?.length?({piano:.026,bow:.027,pluck:.006}[bank.shape]||0):0
    const at=Math.max(when,ctx.currentTime),sustain=clamp(len,.08,bank.sustain)
    if(string){
      const last=this.ringing.get(string)
      if(last&&last.start<=at&&last.end>at){
        last.vol.gain.cancelScheduledValues(at)
        last.vol.gain.setTargetAtTime(.0001,at,.012)
        try{last.osc.stop(at+.06)}catch{}
      }
      this.ringing.set(string,{vol,osc,start:at,end:at+sustain})
    }
    if(bank.shape==='bow'){
      // A bowed note swells in, holds and is lifted off; vibrato settles in late.
      const rise=Math.min(.09,sustain*.3)
      vol.gain.setValueAtTime(.0001,at);vol.gain.linearRampToValueAtTime(gain*.72,at+rise)
      vol.gain.linearRampToValueAtTime(gain,at+rise+.08);vol.gain.setValueAtTime(gain,at+Math.max(rise+.09,sustain-.05))
      vol.gain.exponentialRampToValueAtTime(.0001,at+sustain+.16)
      if(sustain>.42)for(let i=0;i<Math.floor((sustain-.3)*11);i++)osc.detune.linearRampToValueAtTime(i%2?11:-11,at+.3+i/11)
      osc.connect(vol);vol.connect(this.master);vol.connect(this.room)
      this.voice(osc,vol);osc.start(at,offset);osc.stop(at+sustain+.2);return
    }
    if(bank.shape==='piano'){
      vol.gain.setValueAtTime(gain,at)
      vol.gain.setTargetAtTime(gain*.55,at+.05,.9)
      vol.gain.setTargetAtTime(.0001,at+Math.max(.12,sustain),.11)
      osc.connect(vol);vol.connect(this.master);vol.connect(this.room)
      this.voice(osc,vol);osc.start(at,offset);osc.stop(at+sustain+.7);return
    }
    if(tech==='~'){
      const depth=12
      for(let i=0;i<Math.floor(Math.min(2,sustain)*18);i++)osc.detune.linearRampToValueAtTime(i%2?depth:-depth,at+i/18)
    }
    if(tech==='/'){osc.detune.setValueAtTime(-180,at);osc.detune.linearRampToValueAtTime(0,at+.095)}
    vol.gain.setValueAtTime(.0001,at)
    vol.gain.linearRampToValueAtTime(gain,at+.002)
    vol.gain.setValueAtTime(gain,at+sustain*.78)
    vol.gain.exponentialRampToValueAtTime(.0001,at+sustain+.076)
    osc.connect(vol);vol.connect(this.master);vol.connect(this.room)
    this.voice(osc,vol);osc.start(at,offset);osc.stop(at+sustain+.15)
  }
  preview(event,at=0,gain=1,inst=null){
    const tone=inst?.tone??this.tone
    if(!event)return
    const when=at||this.ctx.currentTime+.006
    if(tone==='drums'){for(const n of event.notes)this.hit(n,when,gain);return}
    const sweep=event.tech==='↑'||event.tech==='↓'
    const ns=sweep?event.notes.slice().sort((a,b)=>event.tech==='↑'?a.s-b.s:b.s-a.s):event.notes
    const energy=gain*1.7/Math.sqrt(Math.max(1,ns.length*.7))
    ns.forEach((n,j)=>{
      let len=event.tech==='×'?.078:(n.d||1.15)/this.speed
      const strength=event.tech==='H'||event.tech==='P'?.76:1
      const p=inst?n.k??inst.open[n.s]+n.f:midi(n,this.doc.capo)
      const voice=(inst?.id||this.doc.instrument||'guitar')+':'+(n.s??n.k)
      this.note(p,when+j*(sweep?.014:.003),len,energy*(n.s>=5||n.h==='L'?.91:1)*strength*(n.v??1),this.playGen,voice,event.tech,tone)
    })
  }
  tickSound(at,accent=false){
    const ctx=this.ctx,b=ctx.createOscillator(),g=ctx.createGain()
    at=Math.max(ctx.currentTime,at)
    b.type='sine';b.frequency.value=accent?1340:865
    g.gain.setValueAtTime(.24,at);g.gain.exponentialRampToValueAtTime(.0001,at+.045)
    b.connect(g).connect(this.master)
    this.voice(b,g);b.start(at);b.stop(at+.051)
  }
  sync(){
    this.anchor=this.t;this.began=this.ctx.currentTime
    this.upcoming=ceilIdx(this.track,this.t-.016)
    for(const part of this.band||[])part.next=ceilIdx(part.track,this.t-.016)
    this.nextBeat=Math.max(0,Math.ceil((this.t-this.doc.offset-.014)*this.doc.bpm/60))
  }
  setSpeed(v){
    this.speed=clamp(v,.35,1.5)
    this.native.playbackRate=this.speed
    if(this.playing&&!this.wait){this.mute();this.sync()}
    this.changed()
  }
  seek(t){
    this.t=clamp(t,0,this.doc.duration)
    this.mute()
    if(!this.sampled)this.native.currentTime=this.t
    if(this.playing)this.sync()
    this.changed()
  }
  bounds(){return this.loop||[0,this.doc.duration]}
  async start(){
    if(this.playing||!this.track?.length)return
    const [a,b]=this.bounds()
    if(this.t<a||this.t>=b-.007)this.seek(a)
    const gen=++this.playGen
    this.playing=true
    try{
      await this.wake()
      if(this.sampled||this.guide)await this.prepare()
      if(gen!==this.playGen)return
      if(!this.sampled){
        this.native.currentTime=this.t
        this.native.playbackRate=this.speed
        await this.native.play()
      }
      if(gen!==this.playGen)return
      this.sync()
      this.changed()
      this.step(gen)
    }catch(e){
      if(gen!==this.playGen)return
      this.stop();this.fail('播放失败，请重新选择音轨。'+e.message)
    }
  }
  step(gen){
    if(gen!==this.playGen||!this.playing||this.wait)return
    const ctx=this.ctx, doc=this.doc
    const [a,b]=this.bounds()
    this.t=this.sampled?this.anchor+(ctx.currentTime-this.began)*this.speed:this.native.currentTime
    if(this.t>=b-.002||!this.sampled&&this.native.ended){
      if(!this.loop){this.stop();this.seek(doc.duration);return}
      this.cycles++
      this.seek(a)
      if(this.ramp&&this.speed<1)this.setSpeed(Math.min(1,round(this.speed+.05)))
      if(!this.sampled&&this.native.paused)this.native.play().catch(()=>this.stop())
    }
    const until=Math.min(b-.0001,this.t+(document.hidden?1.2:.083)*this.speed)
    if(this.sampled&&this.source!=='demo'){
      for(const part of this.band){
        while(part.next<part.track.length&&part.track[part.next].t<=until){
          const e=part.track[part.next++]
          if(e.t>this.t-.115)this.preview(e,ctx.currentTime+(e.t-this.t)/this.speed,partGain[part.inst.id],part.inst)
        }
      }
    }
    if(this.source!=='minus'&&(this.sampled||this.guide>0)){
      while(this.upcoming<this.track.length&&this.track[this.upcoming].t<=until){
        const e=this.track[this.upcoming++]
        if(e.t>this.t-.115) this.preview(e,ctx.currentTime+(e.t-this.t)/this.speed,this.sampled?(this.source==='band'?partGain[this.doc.instrument]:1):this.guide)
      }
    }
    if(this.click){
      const beat=60/doc.bpm
      let next=this.nextBeat*beat+doc.offset
      while(next<=until){
        if(next>=this.t-.035)this.tickSound(ctx.currentTime+(next-this.t)/this.speed,this.nextBeat%doc.meter===0)
        this.nextBeat++;next+=beat
      }
    }
    this.changed(true)
    this.next(gen)
  }
  // Animation frames stop while the window is hidden (tray, minimized, another
  // app in front on Android); a timer with a longer look-ahead keeps the
  // demonstration and metronome going there.
  next(gen){
    cancelAnimationFrame(this.raf);clearTimeout(this.timer)
    if(document.hidden)this.timer=setTimeout(()=>this.step(gen),250)
    else this.raf=requestAnimationFrame(()=>this.step(gen))
  }
  stop(){
    this.playGen++;this.playing=false;this.wait=false;this.native.pause();this.mute()
    cancelAnimationFrame(this.raf);clearTimeout(this.timer)
    if(this.doc)this.changed()
  }
}

// Normalized difference pitch estimator. Use a parabolic minimum to avoid
// rounding the period of treble strings to a whole sample.
export function estimate(buffer,rate){
  let sum=0
  for(let i=0;i<buffer.length;i++)sum+=buffer[i]**2
  const rms=Math.sqrt(sum/buffer.length)
  if(rms<.002)return {rms}
  const lo=Math.floor(rate/2200),hi=Math.min(Math.floor(rate/72),Math.floor(buffer.length/2)-2)
  const n=buffer.length-hi-1,diff=new Float32Array(hi+1)
  let total=0,low=1
  for(let lag=1;lag<=hi;lag++){
    let sum=0
    for(let j=0;j<n;j++){
      const d=buffer[j]-buffer[j+lag];sum+=d*d
    }
    total+=sum
    diff[lag]=sum*lag/Math.max(total,1e-12)
    if(lag>=lo){
      if(diff[lag]<diff[low])low=lag
      if(diff[lag-1]<.16&&diff[lag]>diff[lag-1]){low=lag-1;break}
    }
  }
  if(low<lo||diff[low]>.33)return {rms}
  const a=diff[low-1],b=diff[low],c=diff[low+1]??a
  const shift=(a-c)/(2*(a+c-2*b)||1)
  const freq=rate/(low+clamp(shift,-.5,.5))
  const num=69+12*Math.log2(freq/440)
  return {rms,freq,num,pitch:Math.round(num),name:pitch(Math.round(num)),cents:Math.round((num-Math.round(num))*100)}
}

export function matchChord(bins,rate,size,targets){
  let peak=-150
  for(let i=4;i<bins.length&&i*rate/size<1600;i++)peak=Math.max(peak,bins[i])
  if(peak< -64)return false
  const classes=new Set()
  let total=0
  for(const p of targets){
    const n=hz(p)*size/rate,at=Math.round(n), r=Math.max(1,Math.round(n*.023))
    let v=-150
    for(let i=at-r;i<=at+r;i++)v=Math.max(v,bins[i])
    if(v>peak-25&&v> -73){
      total++;classes.add(p%12)
    }
  }
  return total>=Math.min(3,targets.length)&&classes.size>=Math.min(2,new Set(targets.map(p=>p%12)).size)
}
export class Listener{
  constructor(player,callback){this.player=player;this.callback=callback;this.serial=0}
  async open(){
    this.close()
    const serial=this.serial
    await this.player.wake()
    const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,autoGainControl:false,noiseSuppression:false},video:false})
    if(serial!==this.serial){stream.getTracks().forEach(t=>t.stop());return false}
    this.stream=stream
    const ctx=this.player.ctx
    this.source=ctx.createMediaStreamSource(stream)
    this.connect(this.source)
    return true
  }
  connect(input){
    const ctx=this.player.ctx
    this.an=ctx.createAnalyser()
    this.an.fftSize=ctx.sampleRate>65000?8192:4096
    this.an.smoothingTimeConstant=.14
    input.connect(this.an)
    this.data=new Float32Array(this.an.fftSize)
    this.bins=new Float32Array(this.an.frequencyBinCount)
    this.reset()
    this.timer=setInterval(()=>this.poll(),35)
  }
  reset(){this.streak=0;this.last=0;this.quiet=true;this.ignoreUntil=0;this.prior=0;this.rearm=false;this.hitPitch=null}
  poll(){
    const an=this.an,ctx=this.player.ctx
    an.getFloatTimeDomainData(this.data)
    let d=estimate(this.data.subarray(this.data.length/2),ctx.sampleRate)
    const t=performance.now()
    const attack=d.rms>Math.max(.0048,this.prior*1.75)
    this.prior=d.rms
    if(d.rms<.003||attack)this.rearm=true
    const targets=this.targets||[]
    if(!targets.length){this.callback(d,false);return}
    const goal=Math.max(...targets)
    let ok=d.pitch===goal&&Math.abs(d.cents)<47
    if(targets.length>1){
      an.getFloatFrequencyData(this.bins)
      const chord=matchChord(this.bins,ctx.sampleRate,an.fftSize,targets)
      ok=this.strict?chord:ok||chord
    }
    if(t<this.ignoreUntil||goal===this.hitPitch&&!this.rearm)ok=false
    this.streak=ok?this.streak+1:0
    const hit=this.streak>=3
    if(hit){
      this.streak=0;this.ignoreUntil=t+150;this.hitPitch=goal;this.rearm=false
    }
    this.callback(d,hit)
  }
  close(){
    this.serial++
    clearInterval(this.timer)
    this.stream?.getTracks().forEach(track=>track.stop());this.stream=null
    this.source?.disconnect();this.source=null
    this.an?.disconnect();this.an=null
    this.targets=null
  }
}
