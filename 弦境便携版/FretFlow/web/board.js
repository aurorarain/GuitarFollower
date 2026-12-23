import {INST,OPEN,STRINGS,FRETS,clamp,isBlack,pitch,midi} from './music.js'

import {paintKit,pickPad,drawKit} from './kit.js'
// A light 2D stage for ukulele, violin and piano. Static wood, keys and
// strings are painted once per resize into a cached layer; each frame only
// draws markers, so playback costs a few hundred canvas calls.
const TAU=Math.PI*2
const scale=i=>1-2**(-i/12)
function css(name,fallback){
  const v=getComputedStyle(document.body).getPropertyValue(name).trim()
  return v||fallback
}
function noise(g,x,y,w,h,color,count,len,seed=7){
  let s=seed
  const r=()=>{s=s*16807%2147483647;return s/2147483647}
  g.save();g.strokeStyle=color;g.lineWidth=1
  for(let i=0;i<count;i++){
    const yy=y+r()*h,xx=x+r()*w,l=len*(.4+r())
    g.globalAlpha=.08+r()*.18
    g.beginPath();g.moveTo(xx,yy);g.quadraticCurveTo(xx+l*.5,yy+(r()-.5)*3,xx+l,yy+(r()-.5)*2);g.stroke()
  }
  g.restore()
}
export class Board{
  constructor(el,onPick){
    this.el=el;this.onPick=onPick
    this.canvas=document.createElement('canvas');this.canvas.className='board'
    el.appendChild(this.canvas)
    this.g=this.canvas.getContext('2d')
    this.layer=document.createElement('canvas')
    this.notes=[];this.next=[];this.opts={};this.struck=new Map();this.t=0;this.track=[];this.doc=null
    this.observer=new ResizeObserver(()=>this.resize());this.observer.observe(el)
    this.canvas.addEventListener('pointerdown',e=>{if(e.button===0)this.pick(e)})
    this.canvas.addEventListener('pointermove',e=>this.pick(e,true))
    this.canvas.addEventListener('pointerleave',()=>{this.hover=null;this.request()})
  }
  show(on){this.canvas.hidden=!on;if(on){this.el.dataset.render='board';this.resize()}}
  configure(doc,track){
    this.doc=doc;this.track=track||[]
    if(this.id!==INST.id){this.struck.clear();this.hover=null}
    this.kind=INST.kind;this.id=INST.id
    if(this.kind==='keys'){
      const ps=(doc?.notes||[]).map(n=>n[1])
      let lo=ps.length?Math.min(...ps):48,hi=ps.length?Math.max(...ps):84
      lo=Math.max(21,Math.floor((lo-2)/12)*12);hi=Math.min(108,Math.ceil((hi+2)/12)*12)
      while(hi-lo<36){if(lo>24)lo-=12;else hi+=12}
      this.range=[lo,hi]
    }
    this.resize()
  }
  resize(){
    const r=this.el.getBoundingClientRect()
    if(!r.width||!r.height||this.canvas.hidden)return
    this.w=r.width;this.h=r.height
    const dpr=this.dpr=Math.min(2,Math.max(1.25,devicePixelRatio))
    for(const c of [this.canvas,this.layer]){c.width=Math.round(this.w*dpr);c.height=Math.round(this.h*dpr)}
    this.g.setTransform(dpr,0,0,dpr,0,0)
    const lg=this.layer.getContext('2d');lg.setTransform(dpr,0,0,dpr,0,0);lg.clearRect(0,0,this.w,this.h)
    this.accent=css('--gold','#f3cc8d');this.accent2=css('--aqua','#88d9cc')
    if(this.kind==='drums')paintKit(this,lg);else if(this.kind==='keys')this.paintKeys(lg);else this.paintNeck(lg)
    this.request()
  }
  // ---------- stringed instruments ----------
  neckGeometry(){
    const {w,h}=this,bow=this.kind==='bow'
    const bw=this.bw=w>=700&&this.opts.plucking!==false?clamp(w*.24,170,430):0
    const left=bow?w*.07:w*.055,right=w-bw-(bw?14:w*.03)
    const span=bow?1.18:FRETS>=15?1.06:1
    const L=(right-left)/scale(Math.min(FRETS,bow?12:FRETS))*span
    const nh=Math.min(h*.63,(right-left)*(bow?.34:.3)),mid=h*.485,top=mid-nh/2,bottom=mid+nh/2
    const width0=(bottom-top)*(bow?.62:.72),width1=(bottom-top)*(bow?.86:.92)
    const x=f=>left+L*scale(f)
    const edge=(xx,side)=>{const u=(xx-left)/(right-left);return mid+side*(width0+(width1-width0)*clamp(u,0,1))/2}
    const sy=(xx,s)=>{const top=edge(xx,-1),bot=edge(xx,1),pad=(bot-top)*.12;return top+pad+(bot-top-2*pad)*(s-1)/Math.max(1,STRINGS-1)}
    return this.geo={left,right,L,top,bottom,mid,x,edge,sy,bw,bow}
  }
  paintNeck(g){
    const {w,h}=this,G=this.neckGeometry(),{left,right,x,edge,sy,bw,bow}=G
    // Wood
    const path=()=>{g.beginPath();g.moveTo(left,edge(left,-1));g.lineTo(right+6,edge(right,-1));g.lineTo(right+6,edge(right,1));g.lineTo(left,edge(left,1));g.closePath()}
    g.save();g.shadowColor='#0009';g.shadowBlur=22;g.shadowOffsetY=10
    const wood=g.createLinearGradient(0,G.top,0,G.bottom)
    if(bow){wood.addColorStop(0,'#1a1716');wood.addColorStop(.5,'#0c0b0b');wood.addColorStop(1,'#1d1918')}
    else{wood.addColorStop(0,'#3b2417');wood.addColorStop(.5,'#2a170e');wood.addColorStop(1,'#3d2619')}
    path();g.fillStyle=wood;g.fill();g.restore()
    g.save();path();g.clip()
    noise(g,left,G.top,right-left,G.bottom-G.top,bow?'#5b5452':'#a06a45',bow?260:520,90,3)
    const sheen=g.createLinearGradient(0,G.top,0,G.bottom)
    sheen.addColorStop(0,'#ffffff12');sheen.addColorStop(.3,'#ffffff00');sheen.addColorStop(.8,'#00000030')
    g.fillStyle=sheen;g.fillRect(left,G.top-10,right-left+10,G.bottom-G.top+20)
    if(bow){
      // First-position finger tapes, the way beginners mark a violin.
      for(const f of [2,4,5,7]){
        const xx=x(f)-(x(f)-x(f-1))*.42
        g.fillStyle='#e9e2cf2a';g.fillRect(xx-1.5,edge(xx,-1),3,edge(xx,1)-edge(xx,-1))
      }
    }else{
      for(let f=1;f<=FRETS;f++){
        const xx=x(f);if(xx>right)break
        const grad=g.createLinearGradient(xx-2,0,xx+2,0)
        grad.addColorStop(0,'#8f8a84');grad.addColorStop(.5,'#f4f1ea');grad.addColorStop(1,'#6f6a64')
        g.fillStyle=grad;g.fillRect(xx-1.6,edge(xx,-1),3.2,edge(xx,1)-edge(xx,-1))
      }
      for(const f of [5,7,10,12,15]){
        const xx=(x(f)+x(f-1))/2;if(xx>right)continue
        const dots=f===12?[-.22,.22]:[0]
        for(const d of dots){
          const yy=G.mid+d*(edge(xx,1)-edge(xx,-1))
          const pearl=g.createRadialGradient(xx-1,yy-1,0,xx,yy,6)
          pearl.addColorStop(0,'#fffdf2');pearl.addColorStop(1,'#b9c8c0')
          g.fillStyle=pearl;g.beginPath();g.arc(xx,yy,clamp(h*.012,3,6),0,TAU);g.fill()
        }
      }
    }
    g.restore()
    // Nut
    g.fillStyle=bow?'#2b2522':'#efe5cc';g.fillRect(left-7,edge(left,-1)-2,7,edge(left,1)-edge(left,-1)+4)
    // Head stub
    const head=g.createLinearGradient(0,G.top,0,G.bottom)
    head.addColorStop(0,bow?'#6d2f17':'#6b4429');head.addColorStop(1,bow?'#3b170a':'#3c2414')
    g.fillStyle=head;g.beginPath()
    if(bow){g.ellipse(left-24,G.mid,18,(G.bottom-G.top)*.36,0,0,TAU)}
    else g.roundRect(left-38,edge(left,-1)-6,32,edge(left,1)-edge(left,-1)+12,6)
    g.fill()
    // Fret numbers
    g.font='600 '+clamp(Math.round(h*.045),10,14)+'px Manrope';g.textAlign='center';g.textBaseline='middle';g.fillStyle='#9fa3a8'
    if(!bow)for(let f=1;f<=FRETS;f++){const xx=(x(f)+x(f-1))/2;if(xx>right)break;g.fillText(String(f),xx,G.bottom+clamp(h*.06,12,22))}
    else for(const [f,n] of [[2,'1'],[4,'2'],[5,'3'],[7,'4']]){const xx=x(f)-(x(f)-x(f-1))*.42;g.fillText(n+' 指',xx,G.bottom+clamp(h*.06,12,22))}
    // Body
    if(bw)this.paintBody(g)
    // Strings
    for(let s=1;s<=STRINGS;s++){
      const y0=sy(left,s),y1=sy(right,s)
      const thick=bow?.9+s*.32:1+s*.38
      g.strokeStyle=bow?(s===1?'#d8d8d8':'#c7a46d'):'#efe8da';g.lineWidth=thick
      g.beginPath();g.moveTo(left-6,y0);g.lineTo(right,y1);if(bw)g.lineTo(w-6,this.bodyY(s));g.stroke()
      g.font='700 '+clamp(Math.round(h*.042),10,14)+'px Manrope';g.fillStyle='#c5c0b8';g.textAlign='right'
      g.fillText(pitch(OPEN[s],false),left-(bow?46:46),y0)
    }
  }
  bodyY(s){
    const G=this.geo,top=G?G.mid-(G.bottom-G.top)*.42:this.h*.22,bottom=G?G.mid+(G.bottom-G.top)*.42:this.h*.78
    return top+(bottom-top)*(s-1)/Math.max(1,STRINGS-1)
  }
  paintBody(g){
    const {w,h}=this,{bw,bow}=this.geo,x0=w-bw
    g.save();g.beginPath();g.roundRect(x0,6,bw-6,h-12,16);g.clip()
    const wood=g.createRadialGradient(x0+bw*.55,h*.45,10,x0+bw*.5,h*.5,bw*.9)
    if(bow){wood.addColorStop(0,'#c46a26');wood.addColorStop(.55,'#8a3412');wood.addColorStop(1,'#3d1206')}
    else{wood.addColorStop(0,'#e2a764');wood.addColorStop(.6,'#b06c36');wood.addColorStop(1,'#5b3016')}
    g.fillStyle=wood;g.fillRect(x0,0,bw,h)
    noise(g,x0,0,bw,h,bow?'#ffd39a':'#ffe2b8',220,bw*.3,11)
    const cx=x0+bw*.46,cy=h/2
    if(bow){
      // f-holes and bridge
      g.strokeStyle='#1a0a05';g.lineWidth=clamp(h*.012,2,4);g.lineCap='round'
      for(const side of [-1,1]){
        const fx=cx+side*bw*.3
        g.beginPath();g.moveTo(fx-side*6,h*.18);g.bezierCurveTo(fx+side*10,h*.38,fx-side*10,h*.62,fx+side*6,h*.82);g.stroke()
        g.fillStyle='#1a0a05';g.beginPath();g.arc(fx-side*6,h*.18,4,0,TAU);g.arc(fx+side*6,h*.82,4,0,TAU);g.fill()
      }
      g.fillStyle='#e9d7b4';g.beginPath();g.roundRect(cx-5,h*.16,10,h*.68,3);g.fill()
    }else{
      const r=Math.min(bw*.34,h*.36)
      const ring=g.createRadialGradient(cx,cy,r*.9,cx,cy,r*1.3)
      ring.addColorStop(0,'#3a1f0f');ring.addColorStop(.4,'#f3d7a5');ring.addColorStop(.6,'#3a1f0f');ring.addColorStop(1,'#00000000')
      g.fillStyle=ring;g.beginPath();g.arc(cx,cy,r*1.3,0,TAU);g.fill()
      const hole=g.createRadialGradient(cx-r*.2,cy-r*.2,r*.1,cx,cy,r)
      hole.addColorStop(0,'#1b120c');hole.addColorStop(1,'#050302')
      g.fillStyle=hole;g.beginPath();g.arc(cx,cy,r,0,TAU);g.fill()
    }
    g.restore()
    g.strokeStyle='#fff1ce2a';g.lineWidth=1;g.beginPath();g.roundRect(x0+.5,6.5,bw-7,h-13,16);g.stroke()
  }
  pos(n){
    const G=this.geo;if(!G)return [0,0]
    const f=n.f+(this.opts.capo||0)
    const xx=f>0?(G.bow?G.x(f)-(G.x(f)-G.x(f-1))*.42:G.x(f)*.62+G.x(f-1)*.38):G.left-16
    return [xx,G.sy(xx,n.s)]
  }
  // ---------- piano ----------
  keyGeometry(){
    const {w,h}=this,[lo,hi]=this.range||[36,96]
    const whites=[];for(let p=lo;p<=hi;p++)if(!isBlack(p))whites.push(p)
    const kh=clamp(h*.36,64,220),ky=h-kh-4,pad=w*.02,ww=(w-2*pad)/whites.length
    const kx={}
    whites.forEach((p,i)=>kx[p]={x:pad+i*ww,w:ww,black:false})
    for(let p=lo;p<=hi;p++)if(isBlack(p)&&kx[p-1])kx[p]={x:kx[p-1].x+ww*.68,w:ww*.64,black:true}
    return this.geo={kx,ky,kh,ww,pad,lo,hi}
  }
  paintKeys(g){
    const {w,h}=this,G=this.keyGeometry(),{kx,ky,kh}=G
    // Fall area: a soft stage with octave guides
    const sky=g.createLinearGradient(0,0,0,ky)
    sky.addColorStop(0,'#00000000');sky.addColorStop(1,'#0b0d1266')
    g.fillStyle=sky;g.fillRect(0,0,w,ky)
    for(const [p,k] of Object.entries(kx))if(+p%12===0){g.fillStyle='#ffffff0c';g.fillRect(k.x,0,1,ky)}
    // Felt and fall board
    g.fillStyle='#5b1620';g.fillRect(G.pad-4,ky-6,w-2*G.pad+8,6)
    for(const [p,k] of Object.entries(kx)){
      if(k.black)continue
      const grad=g.createLinearGradient(0,ky,0,ky+kh)
      grad.addColorStop(0,'#f2efe8');grad.addColorStop(.85,'#ffffff');grad.addColorStop(1,'#d9d5cc')
      g.fillStyle=grad;g.beginPath();g.roundRect(k.x+.6,ky,k.w-1.2,kh,[0,0,4,4]);g.fill()
      if(+p%12===0){g.fillStyle='#8a8f98';g.font='600 '+clamp(Math.round(kh*.1),9,13)+'px Manrope';g.textAlign='center';g.fillText(pitch(+p),k.x+k.w/2,ky+kh-clamp(kh*.09,8,14))}
    }
    for(const k of Object.values(kx)){
      if(!k.black)continue
      const grad=g.createLinearGradient(0,ky,0,ky+kh*.62)
      grad.addColorStop(0,'#16171b');grad.addColorStop(.9,'#2c2d33');grad.addColorStop(1,'#0c0c0e')
      g.fillStyle=grad;g.beginPath();g.roundRect(k.x,ky,k.w,kh*.62,[0,0,3,3]);g.fill()
      g.fillStyle='#ffffff14';g.fillRect(k.x+k.w*.18,ky+2,k.w*.18,kh*.5)
    }
    const shade=g.createLinearGradient(0,ky,0,ky+14);shade.addColorStop(0,'#0008');shade.addColorStop(1,'#0000')
    g.fillStyle=shade;g.fillRect(G.pad,ky,w-2*G.pad,14)
  }
  // ---------- shared ----------
  set(notes,next,opts,animate=false){
    const relayout=opts.plucking!==this.opts.plucking||opts.capo!==this.opts.capo
    this.opts=opts;this.notes=notes;this.next=next
    if(relayout)this.resize()
    if(animate)this.pluck(opts.strike||notes)
    this.request()
  }
  time(t){this.t=t;if(this.kind==='keys')this.request()}
  pluck(notes){
    const now=performance.now()
    for(const n of notes)this.struck.set(n.k!=null?'k'+n.k:'s'+n.s,now)
    this.bowDir=this.bowDir===1?-1:1
    this.liveUntil=now+520
    this.request()
  }
  request(){if(!this.frame)this.frame=requestAnimationFrame(()=>this.draw(performance.now()))}
  draw(now){
    this.frame=0
    if(!this.w||this.canvas.hidden)return
    const g=this.g
    g.clearRect(0,0,this.w,this.h)
    g.drawImage(this.layer,0,0,this.w,this.h)
    if(this.kind==='drums')drawKit(this,g,now);else if(this.kind==='keys')this.drawKeys(g);else this.drawStrings(g,now)
    if(now<this.liveUntil)this.request()
  }
  marker(g,x,y,r,label,type){
    const solid=type==='now',future=type==='next'
    g.save()
    if(solid){
      const halo=g.createRadialGradient(x,y,r*.8,x,y,r*3)
      halo.addColorStop(0,this.accent+'77');halo.addColorStop(1,this.accent+'00')
      g.fillStyle=halo;g.fillRect(x-r*3,y-r*3,r*6,r*6)
      g.fillStyle=this.accent;g.strokeStyle='#fff6dc';g.lineWidth=1.4
    }else{
      g.fillStyle=future?'#0f2528e8':'#232023d0';g.strokeStyle=future?this.accent2:'#ebd8bb';g.lineWidth=1.6
      if(future)g.setLineDash([3,2])
    }
    g.beginPath();g.arc(x,y,r,0,TAU);g.fill();g.stroke();g.setLineDash([])
    g.fillStyle=solid?'#231a10':future?this.accent2:'#fff'
    g.font='800 '+Math.round(r*(String(label).length>1?.9:1.15))+'px Manrope';g.textAlign='center';g.textBaseline='middle'
    g.fillText(String(label),x,y+.4)
    g.restore()
  }
  label(n){
    const o=this.opts.label
    if(o==='pitch')return n.name||pitch(midi(n),false)
    if(o==='fret')return n.f
    return n.f===0?0:(n.finger||'·')
  }
  drawStrings(g,now){
    const G=this.geo;if(!G)return
    const r=clamp((G.bottom-G.top)/STRINGS*.34,8,19)
    for(let s=1;s<=STRINGS;s++){
      const age=now-(this.struck.get('s'+s)||-9e9)
      if(age<480){
        const k=Math.exp(-age/140),amp=k*3.2
        g.strokeStyle=this.accent;g.globalAlpha=.35+.6*k;g.lineWidth=1.6+2*k
        g.beginPath()
        const held=this.notes.find(n=>n.s===s),x0=held&&held.f?this.pos(held)[0]:G.left
        for(let i=0;i<=24;i++){
          const u=i/24,xx=x0+(G.right-x0)*u,yy=G.sy(xx,s)+Math.sin(u*Math.PI)*amp*Math.sin(age*.09+i)
          i?g.lineTo(xx,yy):g.moveTo(xx,yy)
        }
        g.stroke();g.globalAlpha=1
      }
    }
    if(this.hover)this.marker(g,...this.pos(this.hover),r*.7,this.hover.f,'hover')
    if(this.opts.preview!==false)for(const n of this.next)if(!this.notes.some(q=>q.s===n.s&&q.f===n.f))this.marker(g,...this.pos(n),r*.82,this.label(n),'next')
    for(const n of this.notes)this.marker(g,...this.pos(n),r,this.label(n),'now')
    if(G.bw)this.drawHand(g,now)
  }
  drawHand(g,now){
    const {w,h}=this,{bw,bow}=this.geo,x0=w-bw,cx=x0+bw*.46
    const strike=this.opts.strike||this.notes
    const rr=clamp(h*.04,7,14)
    if(bow&&strike.length){
      // Draw the bow across the sounding string, tilted toward its direction.
      const s=strike.reduce((a,b)=>a+b.s,0)/strike.length
      const y=this.bodyY(s),dir=this.opts.bow||this.bowDir||1
      const len=bw*.95,ang=-.12*dir
      g.save();g.translate(cx-bw*.12,y);g.rotate(ang)
      g.strokeStyle='#efe7d6';g.lineWidth=3;g.beginPath();g.moveTo(-len/2,4);g.lineTo(len/2,4);g.stroke()
      g.strokeStyle='#4a2a16';g.lineWidth=5;g.beginPath();g.moveTo(-len/2,-2);g.lineTo(len/2,-2);g.stroke()
      g.restore()
      g.fillStyle=this.accent;g.font='800 '+clamp(Math.round(h*.06),12,20)+'px Manrope,"Noto Sans SC"';g.textAlign='center'
      g.fillText(dir>0?'⊓ 下弓 →':'∨ 上弓 ←',cx,h*.1)
    }else if(!bow){
      for(const n of strike){
        const y=this.bodyY(n.s),age=now-(this.struck.get('s'+n.s)||-9e9)
        g.fillStyle=this.accent;g.globalAlpha=age<400?1:.85
        g.beginPath();g.arc(cx,y,rr,0,TAU);g.fill();g.globalAlpha=1
        g.fillStyle='#2a1d10';g.font='800 '+Math.round(rr*1.3)+'px Manrope';g.textAlign='center';g.textBaseline='middle';g.fillText(String(n.s),cx,y+.5)
      }
      if((this.opts.tech==='↓'||this.opts.tech==='↑')&&strike.length>1){
        const down=this.opts.tech==='↓',ys=strike.map(n=>this.bodyY(n.s))
        const a=down?Math.max(...ys):Math.min(...ys),b=down?Math.min(...ys):Math.max(...ys),x=cx+bw*.3
        g.strokeStyle=this.accent;g.lineWidth=2.6;g.lineCap='round'
        g.beginPath();g.moveTo(x,a);g.lineTo(x,b);g.moveTo(x-6,b+(down?7:-7));g.lineTo(x,b);g.lineTo(x+6,b+(down?7:-7));g.stroke()
      }
    }
  }
  drawKeys(g){
    const G=this.geo;if(!G)return
    const {kx,ky,kh}=G,t=this.t,window=2.6,fallH=ky-6
    const R=this.accent,L=this.accent2
    // Falling notes over the next few seconds, current notes land on the keys.
    const start=Math.max(0,this.floorTrack(t-4))
    for(let i=start;i<this.track.length;i++){
      const e=this.track[i];if(e.t>t+window)break
      for(const n of e.notes){
        const k=kx[n.k];if(!k)continue
        const end=e.t+(n.d||.4)
        if(end<t)continue
        const y1=ky-(e.t-t)/window*fallH,y0=ky-(end-t)/window*fallH
        const top=Math.max(0,y0),bot=Math.min(ky,y1)
        if(bot<=top)continue
        const color=n.h==='L'?L:R,wid=k.black?k.w:k.w*.82,xx=k.x+(k.w-wid)/2
        g.save();g.shadowColor=color;g.shadowBlur=e.t<=t+.02?16:6
        const grad=g.createLinearGradient(0,top,0,bot);grad.addColorStop(0,color+'99');grad.addColorStop(1,color)
        g.fillStyle=grad;g.beginPath();g.roundRect(xx,top,wid,bot-top,5);g.fill();g.restore()
        if(n.finger&&bot-top>14){
          g.fillStyle='#1d160d';g.font='800 '+clamp(Math.round(wid*.55),9,15)+'px Manrope';g.textAlign='center';g.textBaseline='middle'
          g.fillText(String(n.finger),xx+wid/2,bot-clamp(wid*.45,7,12))
        }
      }
    }
    // Lit keys
    const lit=new Map(this.notes.map(n=>[n.k,n]))
    for(const black of [false,true]){
      for(const [p,k] of Object.entries(kx)){
        if(k.black!==black)continue
        const n=lit.get(+p),hover=this.hover?.k===+p
        if(!n&&!hover)continue
        const color=n?(n.h==='L'?L:R):'#ffffff55'
        const hh=black?kh*.62:kh
        g.save();g.globalAlpha=n?.92:.4;g.fillStyle=color;g.shadowColor=color;g.shadowBlur=n?18:0
        g.beginPath();g.roundRect(k.x+(black?0:.6),ky,k.w-(black?0:1.2),hh,[0,0,4,4]);g.fill();g.restore()
        if(n){
          g.fillStyle='#1b140c';g.font='800 '+clamp(Math.round(k.w*.5),9,16)+'px Manrope';g.textAlign='center';g.textBaseline='middle'
          g.fillText(String(this.opts.label==='pitch'?pitch(+p,false):n.finger||''),k.x+k.w/2,ky+hh-clamp(k.w*.55,9,18))
        }
      }
    }
    if(this.opts.preview!==false)for(const n of this.next){
      const k=kx[n.k];if(!k||lit.has(n.k))continue
      g.save();g.strokeStyle=n.h==='L'?L:R;g.setLineDash([3,2]);g.lineWidth=1.6
      g.beginPath();g.roundRect(k.x+2,ky+3,k.w-4,(k.black?kh*.62:kh)-6,3);g.stroke();g.restore()
    }
    const glow=g.createLinearGradient(0,ky-3,0,ky+3);glow.addColorStop(0,R+'00');glow.addColorStop(.5,R);glow.addColorStop(1,R+'00')
    g.fillStyle=glow;g.fillRect(G.pad,ky-3,this.w-2*G.pad,6)
  }
  floorTrack(t){
    let lo=0,hi=this.track.length
    while(lo<hi){const m=(lo+hi)>>1;if(this.track[m].t<=t)lo=m+1;else hi=m}
    return lo-1
  }
  pick(e,hover=false){
    const G=this.geo;if(!G)return
    const b=this.canvas.getBoundingClientRect(),mx=e.clientX-b.left,my=e.clientY-b.top
    let hit=null
    if(this.kind==='drums')hit=pickPad(G.pads,mx,my)
    else if(this.kind==='keys'){
      if(my>=G.ky){
        const entries=Object.entries(G.kx)
        const black=entries.find(([,k])=>k.black&&my<G.ky+G.kh*.62&&mx>=k.x&&mx<=k.x+k.w)
        const white=entries.find(([,k])=>!k.black&&mx>=k.x&&mx<=k.x+k.w)
        const found=black||white
        if(found)hit={k:+found[0],h:+found[0]>=60?'R':'L'}
      }
    }else if(mx<G.right&&mx>G.left-30){
      const capo=this.opts.capo||0
      let f=0,gap=1e9
      for(let k=0;k<=FRETS;k++){const d=Math.abs(this.pos({s:1,f:k-capo})[0]-mx);if(d<gap){gap=d;f=k}}
      let s=1,best=1e9
      for(let i=1;i<=STRINGS;i++){const d=Math.abs(G.sy(mx,i)-my);if(d<best){best=d;s=i}}
      f-=capo
      if(best<(G.bottom-G.top)/STRINGS*.6&&f>=0)hit={s,f}
    }
    if(hover){
      const key=JSON.stringify(hit),old=JSON.stringify(this.hover)
      if(key!==old){this.hover=hit;this.request()}
      return
    }
    if(hit)this.onPick(hit)
  }
  destroy(){this.observer.disconnect();cancelAnimationFrame(this.frame);this.canvas.remove()}
}
