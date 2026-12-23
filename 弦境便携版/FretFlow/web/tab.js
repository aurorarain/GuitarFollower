import {floorIdx,clamp,transpose,fmt,OPEN,STRINGS,INST,pitch,midi,rightHand,round,jianpu,isBlack} from './music.js'

import {drumLanes} from './drums.js'
function size(canvas){
  const rect=canvas.getBoundingClientRect(),w=rect.width,h=rect.height
  if(!w||!h)return {}
  const pixel=Math.max(1.25,Math.min(devicePixelRatio,2))
  if(canvas.width!==Math.round(w*pixel)||canvas.height!==Math.round(h*pixel)){
    canvas.width=Math.round(w*pixel);canvas.height=Math.round(h*pixel)
  }
  const g=canvas.getContext('2d')
  g.setTransform(pixel,0,0,pixel,0,0);g.clearRect(0,0,w,h)
  g.textAlign='center';g.textBaseline='middle'
  return {g,w,h}
}
function line(g,x1,y1,x2,y2,col,l=1){
  g.beginPath();g.strokeStyle=col;g.lineWidth=l;g.moveTo(x1,y1);g.lineTo(x2,y2);g.stroke()
}
function rounded(g,x,y,w,h,r,color){
  g.fillStyle=color;g.beginPath();g.roundRect(x,y,w,h,r);g.fill()
}
function gradient(g,x0,x1,colors){
  const grad=g.createLinearGradient(x0,0,x1,0)
  colors.forEach(([a,c])=>grad.addColorStop(a,c));return grad
}

function median(doc){
  const ps=(doc?.notes||[]).map(n=>n[1]).sort((a,b)=>a-b)
  return ps.length?ps[ps.length>>1]:66
}

export class Tab {
  constructor(tab,wave,handlers){
    this.tab=tab;this.wave=wave;this.handlers=handlers
    this.zoom=1
    this.observer=new ResizeObserver(()=>this.redraw())
    this.observer.observe(tab);this.observer.observe(wave)
    document.fonts.ready.then(()=>this.redraw())
    for(const el of [tab,wave]){
      const isWave=el===wave
      const space=(e)=>{
        const rect=el.getBoundingClientRect()
        let x=e.clientX-rect.left,y=e.clientY-rect.top
        return {x,y,t:clamp(isWave?x/rect.width*this.doc.duration:(x-(this.drag?.origin??this.origin))/this.pps,0,this.doc.duration)}
      }
      el.addEventListener('pointerdown',e=>{
        if(e.button!==0||!this.doc)return
        const p=space(e)
        if(!isWave&&p.x<this.left-5&&INST.kind!=='keys'){
          const s=INST.kind==='drums'?this.drumAt(p.y):clamp(1+Math.round((p.y-this.top)/this.gap),1,STRINGS)
          this.handlers.string(s);return
        }
        el.setPointerCapture(e.pointerId)
        this.drag={...p,origin:this.origin,wave:isWave,shift:e.shiftKey,moved:false}
        this.hover=null
      })
      el.addEventListener('pointermove',e=>{
        if(!this.doc)return
        const p=space(e)
        if(!this.drag){
          this.hover={...p,wave:isWave}
          this.redraw()
          return
        }
        const d=this.drag
        if(!d.moved&&Math.abs(p.x-d.x)>4){d.moved=true;this.handlers.pause()}
        if(d.moved){
          if(isWave||d.shift){
            this.pending=[Math.min(d.t,p.t),Math.max(d.t,p.t)]
            this.redraw()
          }else this.handlers.seek(p.t)
        }
      })
      el.addEventListener('pointerleave',()=>{this.hover=null;this.redraw()})
      el.addEventListener('pointerup',e=>{
        const d=this.drag;if(!d)return
        const p=space(e)
        this.drag=null;this.hover=null
        if(this.pending){
          const [a,b]=this.pending;this.pending=null
          if(b-a>.18)this.handlers.loop(round(a),round(b))
          else this.handlers.seek(p.t)
        }else if(isWave||d.moved)this.handlers.seek(p.t)
        else {
          const s=INST.kind==='drums'?this.drumAt(p.y):INST.kind==='keys'?this.keyAt(p.y):clamp(1+Math.round((p.y-this.top)/this.gap),1,STRINGS)
          const near=this.targets.filter(n=>Math.abs(n.x-p.x)<(INST.kind==='drums'?clamp(this.pps*6/this.doc.bpm,4,12):14)&&Math.abs(n.y-p.y)<this.gap*.65&&(INST.kind!=='drums'||n.s===s))
            .sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y))[0]
          if(near)this.handlers.note(near.i,near.s,e)
          else if(this.edit&&p.y>this.top-this.gap*.6&&p.y<this.top+this.gap*(INST.kind==='keys'?this.lanes:INST.kind==='drums'?this.pads.length-.5:STRINGS-.4))this.handlers.add(INST.kind==='drums'?this.gridTime(p.t):p.t,s,e)
          else this.handlers.seek(p.t)
        }
        this.redraw()
      })
      el.addEventListener('pointercancel',()=>{this.pending=null;this.drag=null;this.redraw()})
      el.addEventListener('wheel',e=>{
        if(!this.doc)return
        e.preventDefault()
        if(e.ctrlKey||e.altKey)this.handlers.zoom(e.deltaY>0?-.15:.15)
        else this.handlers.seek(this.t+(e.deltaX||e.deltaY)*.005*(60/this.doc.bpm))
      },{passive:false})
    }
  }
  set(doc,track){
    this.doc=doc;this.track=track;this.center=median(doc)
    for(const el of [this.wave,this.tab])el.setAttribute('aria-valuemax',doc.duration)
    this.high=Math.max(.001,...doc.wave)
    this.redraw()
  }
  update(options){
    Object.assign(this,options)
    this.redraw()
  }
  redraw(){
    if(!this.doc||!this.track||!Number.isFinite(this.t)||this.queued)return
    this.queued=requestAnimationFrame(()=>{
      this.queued=0
      this.drawTab();this.drawWave()
    })
  }
  drumAt(y){return this.pads[clamp(Math.round((y-this.top)/this.gap),0,this.pads.length-1)].k}
  gridTime(t){
    const q=15/this.doc.bpm,zero=this.doc.offset
    return clamp(zero+Math.round((t-zero)/q)*q,0,this.doc.duration-.01)
  }
  drawDrums(){
    const {g,w,h}=size(this.tab)
    if(!g)return
    const {doc,t,track,zoom}=this
    const pads=this.pads=drumLanes(doc.practiceMode),beat=60/doc.bpm
    const phone=w<735
    const left=this.left=phone?80:w<950?69:87
    const pps=this.pps=clamp((w-left-30)/(beat*(phone?6.5:10.5)),64,500)*zoom
    const origin=this.origin=this.drag&&!this.drag.wave?this.drag.origin:Math.min(left+24,w*.27-t*pps)
    const X=v=>origin+v*pps
    const start=clamp(h*.13,17,32),gap=this.gap=(h-start-5)/pads.length
    const top=this.top=start+gap*.5
    const font=clamp(gap*.66,9,phone?18:14)
    const from=Math.max(0,(left-origin-12)/pps),to=Math.min(doc.duration,(w-origin+18)/pps)
    this.targets=[]
    this.tab.setAttribute('aria-valuenow',round(t));this.tab.setAttribute('aria-valuetext',fmt(t,true))
    pads.forEach((p,i)=>{
      const y=top+gap*i
      g.fillStyle=i%2?'#ffffff03':'#ffffff09';g.fillRect(left,y-gap*.5,w-left,gap)
      g.fillStyle=p.color;g.font='600 '+font+'px "Microsoft YaHei UI",sans-serif';g.fillText(p.name,left*.41,y)
      g.fillStyle='#969fac';g.font='750 '+(font*.91)+'px Manrope,sans-serif';g.fillText(p.key,left*.84,y)
    })
    g.save();g.beginPath();g.rect(left,0,w-left,h);g.clip()
    const loop=this.pending||this.loop
    if(loop){
      const [a,b]=loop.map(X)
      g.fillStyle='#ffa98e14';g.fillRect(a,0,b-a,h)
      for(const x of [a,b])line(g,x,0,x,h,'#ffae84aa',1.5)
    }
    for(let u=Math.ceil((from-doc.offset)*4/beat-.001);u<=(to-doc.offset)*4/beat+.001;u++){
      const x=X(doc.offset+u*beat/4),bar=u%(4*doc.meter)===0
      if(u%4===0){
        line(g,x,start-2,x,h,bar?'#faf4e94a':'#faf4e91e',bar?1.4:1)
        if(u>=0&&(bar||beat*pps>36)){
          g.font='650 '+clamp(start*.56,10,phone?17:14)+'px Manrope'
          g.fillStyle=bar?'#ffa48b':'#aeb3bd'
          g.fillText(bar?'#'+(1+u/(4*doc.meter)):1+u/4%doc.meter,x,start*.5)
        }
      }else if(beat*pps>33)line(g,x,start,x,h,u%2?'#ffffff09':'#fff1de13')
    }
    const rows=new Map(pads.map((p,i)=>[p.k,i]))
    for(let i=floorIdx(track,from);i<track.length&&track[i].t<=to;i++){
      const e=track[i],x=X(e.t),active=Math.abs(t-e.t)<.069
      for(const n of e.notes){
        const j=rows.get(n.k),p=pads[j]
        if(!p)continue
        const y=top+gap*j,r=clamp(Math.min(gap*.38,beat*pps*.10),2.5,10)*(.6+.4*n.v)
        this.targets.push({x,y,s:n.k,i})
        g.globalAlpha=active?1:e.t<t?.42:.51+.49*n.v
        const color=active?'#fff6dc':p.color
        if(p.metal){
          const q=.79*r
          g.lineCap='round'
          line(g,x-q,y-q,x+q,y+q,color,clamp(r*.47,1.7,3.4))
          line(g,x-q,y+q,x+q,y-q,color,clamp(r*.47,1.7,3.4))
        }else rounded(g,x-r,y-r*.8,2*r,r*1.6,r*.52,color)
        g.globalAlpha=1
        if(n.c<.54){g.fillStyle='#ffb858';g.beginPath();g.arc(x+r+2,y-r*.74,2,0,Math.PI*2);g.fill()}
      }
    }
    const play=X(t)
    g.fillStyle='#ff957119';g.fillRect(play-6,start,12,h)
    line(g,play,start-4,play,h,'#ffac96',1.7)
    if(this.hover&&!this.hover.wave&&this.hover.x>left&&this.edit){
      const x=X(this.gridTime(this.hover.t)),y=top+gap*rows.get(this.drumAt(this.hover.y))
      g.fillStyle='#ffdfbc';g.font='600 15px Manrope';g.fillText('+',x,y)
    }
    if(X(doc.duration)<w)line(g,X(doc.duration),start,X(doc.duration),h,'#e8dac280',2)
    g.restore()
  }
  drawTab(){
    if(INST.kind==='drums')return this.drawDrums()
    if(INST.kind==='keys')return this.drawRoll()
    const {g,w,h}=size(this.tab)
    if(!g)return
    const accent=getComputedStyle(document.body).getPropertyValue('--gold').trim()||'#fad398'
    const bow=INST.kind==='bow',lines=STRINGS
    const center=this.center??=median(this.doc)
    const {doc,track,zoom,t}=this
    const beat=60/doc.bpm,bar=beat*doc.meter
    const left=this.left=w<1050?46:59,right=w-26
    const top=this.top=clamp(h*(bow?.3:.215),25,bow?78:55)+(lines<6?clamp(h*.04,4,18):0),bottom=h-clamp(h*.195,22,52)-(lines<6?clamp(h*.04,4,18):0)
    const gap=this.gap=(bottom-top)/(lines-1)
    const font=clamp(gap*.78,11,19)
    const pps=this.pps=clamp((right-left-28)/(beat*11.6),65,400)*zoom
    const x0=left+clamp(w*.025,24,46)
    const origin=this.origin=this.drag&&!this.drag.wave?this.drag.origin:Math.min(x0,w*.255-t*pps)
    const X=time=>origin+time*pps
    const playX=X(t)
    this.targets=[]
    const from=Math.max(0,(left-origin)/pps-.15),to=(w-origin)/pps+.2
    this.tab.setAttribute('aria-valuenow',round(t));this.tab.setAttribute('aria-valuetext',fmt(t,true))
    const loop=this.pending||this.loop
    g.save()
    g.beginPath();g.rect(left-2,0,w-left+2,h);g.clip()
    if(loop){
      const [a,b]=loop.map(X)
      g.fillStyle='#edad4810';g.fillRect(a,0,b-a,h)
      for(const x of [a,b])line(g,x,0,x,h,'#ebbf7596',1.25)
    }
    let first=Math.max(0,Math.floor((from-doc.offset)/beat))
    const markerH=clamp(font*.81,10,14)
    for(let i=first;i<=Math.ceil((to-doc.offset)/beat);i++){
      const at=doc.offset+i*beat
      if(at>doc.duration+.001)break
      const x=X(at),strong=i%doc.meter===0
      if(strong){
        line(g,x,top-1,x,bottom+1,'#a6afbd6e',1.1)
        g.fillStyle='#9ca3ad';g.font='600 '+Math.max(10,markerH-.7)+'px Manrope'
        g.fillText(String(1+Math.floor(i/doc.meter)).padStart(2,'0'),x,bottom+(h-bottom)*.5)
      }else{
        line(g,x,top,x,bottom,'#aeb7cb1b',.9)
        line(g,x,bottom+4,x,bottom+7,'#aeb7cb44')
      }
      if(beat*pps>56)line(g,x+beat*pps*.5,bottom+4,x+beat*pps*.5,bottom+6,'#aeb7cb36')
    }
    if(doc.offset>0&&from<doc.offset){
      g.fillStyle='#a4aab2';g.font='500 11px "Noto Sans SC"'
      if(doc.offset*pps>52)g.fillText('自由拍',X(doc.offset/2),bottom+(h-bottom)*.5)
    }
    for(let s=1;s<=lines;s++){
      const y=top+(s-1)*gap
      line(g,left,y,Math.min(w,X(doc.duration)),y,'#a2b1c354',.8+(s-1)*.09)
    }
    const xa=Math.max(left,playX-48),xb=playX+48
    g.fillStyle=gradient(g,xa,xb,[[0,'#76dfd200'],[.5,'#76dfd20e'],[1,'#76dfd200']])
    g.fillRect(xa,0,xb-xa,h)
    let lastChord=-150
    g.textAlign='left'
    const activeChord=floorIdx(doc.chords,t+.02)
    for(let i=floorIdx(doc.chords,from);i<doc.chords.length;i++){
      const c=doc.chords[i]
      if(c.t>to)break
      const x=Math.max(left+5,X(c.t)+4)
      const name=transpose(c.name,-doc.capo)
      if(x<lastChord+18)continue
      g.font='750 '+(bow?clamp(font*.85,11,16):clamp(font+1,13,21))+'px Manrope'
      g.fillStyle=i===activeChord?'#f6d197':i<activeChord?'#878f9a':'#e4e6e9'
      if(i===activeChord&&x<playX+8&&x>playX-25&&playX>left+50){
        g.fillText(name,playX+12,top*(bow?.24:.43))
        lastChord=playX+12+g.measureText(name).width
      }else{g.fillText(name,x,top*(bow?.24:.43));lastChord=x+g.measureText(name).width}
    }
    g.textAlign='center'
    const active=this.index
    const y0=top-Math.min(gap*.56,13),y1=bottom+Math.min(gap*.55,14)
    g.save()
    g.shadowColor='#6ff6e4';g.shadowBlur=13
    line(g,playX,y0-1,playX,y1,'#7df5df',1.7)
    line(g,playX,y0-1,playX,y1,'#b4ffed90',.8)
    g.beginPath();g.moveTo(playX-5,y0-8);g.lineTo(playX+5,y0-8);g.lineTo(playX,y0);g.closePath();g.fillStyle='#94f9e8';g.fill()
    g.restore()
    let used=Array(lines+1).fill(-90),lastTip=-30,lastJp=-30
    for(let i=Math.max(0,floorIdx(track,from)-1);i<track.length&&track[i].t<to;i++){
      const e=track[i],activeNote=i===active,passed=i<active
      const x=X(e.t)
      if(x<left-16)continue
      const hovered=this.hover&&!this.hover.wave&&Math.abs(this.hover.x-x)<10
      for(const n of e.notes){
        const y=top+(n.s-1)*gap
        this.targets.push({x,y,i,s:n.s})
        const txt=String(bow?n.finger??0:n.f)
        const w0=(txt.length===1?.92:1.37)*font+3,h0=font+3
        if(x-used[n.s]<w0*.78&&!activeNote&&!hovered)continue
        used[n.s]=x
        const sel=hovered&&Math.abs(y-this.hover.y)<gap*.62
        const unsure=!e.suggested&&n.c<.54
        rounded(g,x-w0*.5,y-h0*.5,w0,h0,5,
          activeNote?accent:sel?'#494744':e.suggested?'#20242a':'#1a1f26')
        g.font=(activeNote?'800 ':'660 ')+font+'px Manrope'
        g.fillStyle=activeNote?'#2b2014':passed?'#788391':unsure?'#efb77b':'#f2f3f1'
        g.fillText(txt,x,y+.1)
        if(unsure){
          g.fillStyle='#f2ae67';g.beginPath();g.arc(x+w0*.5,y-h0*.4,2,0,2*Math.PI);g.fill()
        }
        if(e.tech&&['H','P','/','~'].includes(e.tech)&&i>0&&n===e.notes[0]){
          const last=X(track[i-1].t)
          if(x-last>26&&x-last<190){
            const y2=y-h0*.45
            g.beginPath();g.moveTo(last+3,y2);g.quadraticCurveTo((last+x)*.5,y2-gap*.67,x-3,y2)
            g.strokeStyle='#dbb776';g.lineWidth=1;g.stroke()
            g.font='650 10px Manrope';g.fillStyle='#f8cf8a';g.fillText(e.tech,(x+last)*.5,y2-gap*.39-3)
          }
        }
      }
      if(bow&&x-lastJp>16){
        const n=e.notes.reduce((a,b)=>midi(a)>midi(b)?a:b),j=jianpu(midi(n,doc.capo),doc.key,center)
        const jy=top*.7
        g.font='700 '+clamp(font*1.05,12,20)+'px Manrope';g.fillStyle=activeNote?accent:passed?'#77808c':'#e8e6df'
        g.fillText(j.d,x,jy)
        for(let o=0;o<Math.abs(j.oct);o++){g.beginPath();g.arc(x+(j.d.length>1?3:0),jy+(j.oct>0?-1:1)*(font*.62+o*4.5),1.7,0,2*Math.PI);g.fill()}
        g.font='600 '+clamp(font*.62,9,12)+'px Manrope';g.fillStyle='#8f97a3';g.fillText(pitch(OPEN[n.s],false),x,bottom+(h-bottom)*.5-clamp(h*.06,8,14)+(this.showPicking?0:8))
        lastJp=x
      }
      const timeInBar=Math.abs(e.t-doc.offset-Math.round((e.t-doc.offset)/bar)*bar)
      if(x-lastTip>20&&timeInBar*pps>15){
        const tip=e.tech||(!this.showPicking?'':e.notes.length===1?rightHand(e.notes[0].s):'•')
        g.font='650 '+clamp(markerH,10,14)+'px Manrope,"Noto Sans SC"';g.fillStyle=e.tech?'#e3c088':passed?'#626b78':'#9ba3ae'
        g.fillText(tip,x,bottom+(h-bottom)*.5);lastTip=x
      }
    }
    if(this.hover&&!this.hover.wave&&this.hover.x>left){
      const hx=this.hover.x
      line(g,hx,top-5,hx,bottom+5,'#ffffff44')
      if(this.edit){
        const s=clamp(Math.round((this.hover.y-top)/gap),0,5)
        g.font='600 13px Manrope';g.fillStyle='#f1c782'
        if(!this.targets.some(n=>Math.abs(n.x-hx)<14&&n.s===s+1))g.fillText('+',hx,top+gap*s)
      }
    }
    if(X(doc.duration)<w)line(g,X(doc.duration)+4,top,X(doc.duration)+4,bottom,'#adb5c477',2.5)
    g.fillStyle=gradient(g,w-36,w,[[0,'#181c2300'],[1,'#181c23']]);g.fillRect(w-36,0,36,h)
    g.restore()
    for(let s=1;s<=lines;s++){
      const y=top+(s-1)*gap
      g.font='700 '+clamp(font*.82,10,14)+'px Manrope'
      g.fillStyle=track[active]?.notes.some(n=>n.s===s)?'#f8d39b':'#b6bcc5'
      g.fillText(pitch(OPEN[s]+doc.capo,false),left*.52,y)
    }
  }
  keyAt(y){return clamp(Math.round(this.hiKey-(y-this.top)/this.lane),this.loKey,this.hiKey)}
  // Piano roll: one lane per key, bars as long as each note, both hands.
  drawRoll(){
    const {g,w,h}=size(this.tab)
    if(!g)return
    const {doc,track,zoom,t}=this
    const css=getComputedStyle(document.body),R=css.getPropertyValue('--gold').trim()||'#f3cc8d',L=css.getPropertyValue('--aqua').trim()||'#88d9cc'
    const beat=60/doc.bpm
    const ks=track.flatMap(e=>e.notes.map(n=>n.k))
    const lo=this.loKey=Math.min(...ks,60)-2,hi=this.hiKey=Math.max(...ks,72)+2
    const left=this.left=w<1050?50:62,right=w-26
    const top=this.top=clamp(h*.17,22,44),bottom=h-clamp(h*.12,16,34)
    const lane=this.lane=(bottom-top)/(hi-lo+1)
    this.lanes=hi-lo+1;this.gap=lane
    const pps=this.pps=clamp((right-left-28)/(beat*11.6),65,400)*zoom
    const x0=left+clamp(w*.025,24,46)
    const origin=this.origin=this.drag&&!this.drag.wave?this.drag.origin:Math.min(x0,w*.255-t*pps)
    const X=time=>origin+time*pps,Y=k=>top+(hi-k)*lane
    const playX=X(t)
    this.targets=[]
    const from=Math.max(0,(left-origin)/pps-.15),to=(w-origin)/pps+.2
    this.tab.setAttribute('aria-valuenow',round(t));this.tab.setAttribute('aria-valuetext',fmt(t,true))
    g.save();g.beginPath();g.rect(left-2,0,w-left+2,h);g.clip()
    for(let k=lo;k<=hi;k++){
      if(isBlack(k)){g.fillStyle='#00000026';g.fillRect(left,Y(k)-lane/2,w-left,lane)}
      if(k%12===0)line(g,left,Y(k)+lane/2,w,Y(k)+lane/2,'#ffffff18')
    }
    const loop=this.pending||this.loop
    if(loop){const [a,b]=loop.map(X);g.fillStyle='#edad4810';g.fillRect(a,0,b-a,h);for(const x of [a,b])line(g,x,0,x,h,'#ebbf7596',1.25)}
    for(let i=Math.max(0,Math.floor((from-doc.offset)/beat));i<=Math.ceil((to-doc.offset)/beat);i++){
      const at=doc.offset+i*beat;if(at>doc.duration+.001)break
      const x=X(at),strong=i%doc.meter===0
      line(g,x,top,x,bottom,strong?'#a6afbd55':'#aeb7cb14',strong?1.1:.9)
      if(strong){g.fillStyle='#9ca3ad';g.font='600 11px Manrope';g.fillText(String(1+Math.floor(i/doc.meter)).padStart(2,'0'),x,bottom+(h-bottom)*.55)}
    }
    g.textAlign='left'
    const activeChord=floorIdx(doc.chords,t+.02)
    let lastChord=-150
    for(let i=floorIdx(doc.chords,from);i<doc.chords.length;i++){
      const c=doc.chords[i];if(c.t>to)break
      const x=Math.max(left+5,X(c.t)+4);if(x<lastChord+18)continue
      g.font='750 15px Manrope';g.fillStyle=i===activeChord?R:i<activeChord?'#878f9a':'#e4e6e9'
      g.fillText(c.name,x,top*.5);lastChord=x+g.measureText(c.name).width
    }
    g.textAlign='center'
    const active=this.index
    for(let i=Math.max(0,floorIdx(track,from)-4);i<track.length&&track[i].t<to;i++){
      const e=track[i],x=X(e.t),now=i===active,passed=i<active
      for(const n of e.notes){
        const y=Y(n.k),len=Math.max(6,(n.d||.3)*pps-2),color=n.h==='L'?L:R
        if(x+len<left)continue
        this.targets.push({x:x+Math.min(len,14)/2,y,i,s:n.k})
        g.globalAlpha=passed?.38:1
        const hh=Math.max(4,lane*.86)
        g.fillStyle=now?color:color+'b0';g.beginPath();g.roundRect(x,y-hh/2,len,hh,Math.min(4,hh/2));g.fill()
        if(!e.suggested&&n.c<.54){g.fillStyle='#f2ae67';g.beginPath();g.arc(x+len,y-hh/2,2.2,0,7);g.fill()}
        if(hh>=9&&len>14){g.fillStyle='#1b140c';g.font='800 '+clamp(hh*.82,8,13)+'px Manrope';g.fillText(String(n.finger||''),x+7,y+.5)}
        g.globalAlpha=1
      }
    }
    g.save();g.shadowColor=L;g.shadowBlur=12
    line(g,playX,top-6,playX,bottom+4,'#7df5df',1.7);g.restore()
    if(this.hover&&!this.hover.wave&&this.edit&&this.hover.x>left){
      const k=this.keyAt(this.hover.y);g.fillStyle='#f1c782';g.font='600 13px Manrope';g.fillText('+ '+pitch(k),this.hover.x,Y(k))
    }
    g.fillStyle=gradient(g,w-36,w,[[0,'#181c2300'],[1,'#181c23']]);g.fillRect(w-36,0,36,h)
    g.restore()
    g.font='700 10px Manrope';g.fillStyle='#b6bcc5'
    for(let k=lo;k<=hi;k++)if(k%12===0||lane>=11&&!isBlack(k)&&(k%12===5||k%12===7))g.fillText(pitch(k),left*.5,Y(k))
  }
  drawWave(){    const {g,w,h}=size(this.wave)
    if(!g)return
    const {doc,t}=this
    const loop=this.pending||this.loop
    const ratio=w/doc.duration
    this.wave.setAttribute('aria-valuenow',round(t))
    if(loop){g.fillStyle='#e9b86c18';g.fillRect(loop[0]*ratio,0,(loop[1]-loop[0])*ratio,h)}
    const now=t*ratio
    // The bars only change with size, song, loop or theme: paint them once into
    // two cached layers (played and upcoming) and reveal the played part.
    const accent=getComputedStyle(document.body).getPropertyValue('--gold').trim()||'#e6bf84'
    const key=[w,h,doc.wave.length,this.high,loop?.join(),accent].join('|')
    if(this.waveKey!==key||this.waveDoc!==doc){
      this.waveKey=key;this.waveDoc=doc
      const pixel=this.wave.width/w
      this.waveLayers=[accent,'#59626d'].map(color=>{
        const c=document.createElement('canvas');c.width=this.wave.width;c.height=this.wave.height
        const q=c.getContext('2d');q.setTransform(pixel,0,0,pixel,0,0)
        for(let x=1;x<w;x+=3){
          const n=doc.wave[Math.floor(x/w*doc.wave.length)]||0
          const amp=clamp((n/this.high)**.72,.065,1)*h*.82
          const inside=loop&&x>=loop[0]*ratio&&x<loop[1]*ratio
          rounded(q,x,(h-amp)*.5,1.85,Math.max(amp,1.6),.85,inside?'#c8a778':color)
        }
        return c
      })
    }
    const [played,rest]=this.waveLayers
    g.drawImage(rest,0,0,w,h)
    const cut=clamp(now,0,w),px=this.wave.width/w
    if(cut>0)g.drawImage(played,0,0,cut*px,this.wave.height,0,0,cut,h)
    doc.segments.forEach(({t})=>line(g,t*ratio,0,t*ratio,h,'#ffffff27'))
    if(loop)loop.forEach((v,i)=>{
      const x=v*ratio
      line(g,x,0,x,h,'#f1bf78',2)
      rounded(g,x-(i?15:0),0,15,15,2,'#f1bf78')
      g.fillStyle='#291e13';g.font='750 10px Manrope';g.fillText(i?'B':'A',x+(i?-7.5:7.5),7.5)
    })
    const x=clamp(now,2,w-2)
    line(g,x,0,x,h,'#f7d499',1.8)
    g.fillStyle='#ffe0aa';g.beginPath();g.arc(x,4,3,0,2*Math.PI);g.fill()
    if(this.hover?.wave){
      const {x,t}=this.hover
      line(g,x,0,x,h,'#ffffff99')
      rounded(g,clamp(x-22,0,w-44),0,44,18,4,'#363b44')
      g.fillStyle='#efefef';g.textAlign='center';g.font='bold 11px Manrope'
      g.fillText(fmt(t),clamp(x,22,w-22),9)
    }
  }
}
