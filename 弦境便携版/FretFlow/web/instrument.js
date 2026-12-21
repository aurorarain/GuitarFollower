import * as T from './vendor/three.module.min.js'
import {clamp} from './music.js'

// Local object coordinates for the Sculta asset are Y-up. Offsets are applied
// before the model is rotated into the player's horizontal coordinate frame.
const views={whole:[350,-26,1170,-.38,.10,.113],head:[-74,-4,243,-.38,-.27,.14],
  neck:[126,-5,333,-.54,.31,.034],body:[590,-35,735,-.44,-.19,.14],bridge:[630,-8,319,-.60,.16,.07]}
function offset(name){
  if(/^(back|innerBack|ribs|strapButton|endBlock|neckBlock)/.test(name))return [0,-80,0]
  if(/^(xBrace)/.test(name))return [0,-38,0]
  if(/^(soundboard|rimBand|outer|innerDark|seam)/.test(name))return [0,6,0]
  if(/^(tile|rosette|tideDot|ray|pickguard)/.test(name))return [0,53,0]
  if(/^(pin|bridge|endCap)/.test(name))return [0,64,0]
  if(/^(string|lead|tail)/.test(name))return [0,121,0]
  if(/^(board|trim|sideLine|purfling|heel$)/.test(name))return [0,30,0]
  if(/^(fret|moon|halo|dot|marker|nutBar)/.test(name))return [0,74,0]
  if(/^(peg|gear|tuner|retainer|spacer|coverDisk)/.test(name))return [0,-64,0]
  if(/^(cap|inset|bolt|screw|ring|washer|base|collar|coil)/.test(name))return [0,55,0]
  if(/^(headtop|crown|crest|sun|rail|cover)/.test(name))return [0,23,0]
  return [0,-12,0]
}
export class Instrument {
  constructor(el,neck){
    this.el=el
    this.neck=neck;this.scene=new T.Scene()
    this.camera=new T.PerspectiveCamera(30,2,.35,6000)
    this.r=new T.WebGLRenderer({canvas:el,alpha:true,antialias:true})
    this.r.setPixelRatio(Math.min(2,devicePixelRatio))
    this.pivot=new T.Group()
    this.scene.add(this.pivot)
    this.model=neck.model.clone(true);this.pivot.add(this.model)
    this.entries=[];this.lines=[]
    this.model.traverse(o=>{
      if(!o.isMesh)return
      this.entries.push({o,origin:o.position.clone(),shift:new T.Vector3(...offset(o.name)),mat:o.material})
    })
    this.wire=new T.MeshBasicMaterial({wireframe:true,color:0xe3bd7d,transparent:true,opacity:.6})
    this.studio=false;this.turn=false;this.view='whole';this.split=0;this.targetSplit=0
    this.ready=false;this.lastTime=0;this.draw=this.draw.bind(this)
    this.observer=new ResizeObserver(()=>this.size())
    this.observer.observe(el)
    this.pose=views.whole.slice();this.goal=this.pose.slice()
    el.onpointerdown=e=>{if(e.button!==0)return;el.setPointerCapture(e.pointerId);this.hold={x:e.clientX,y:e.clientY,a:this.pose[3],b:this.pose[4],z:this.pose[5]};this.autorotate(false);el.classList.add('grabbed')}
    el.onpointerup=el.onpointercancel=()=>{this.hold=null;el.classList.remove('grabbed')}
    el.onpointermove=e=>{
      if(!this.hold)return
      const dx=e.clientX-this.hold.x,dy=e.clientY-this.hold.y
      this.goal[3]=this.hold.a+dy*.011
      this.goal[4]=this.hold.b+dx*.006
      this.request()
    }
    el.onwheel=e=>{e.preventDefault();this.goal[2]=clamp(this.goal[2]*Math.exp(e.deltaY*.001),125,1700);this.request()}
    el.ondblclick=()=>this.focus('whole')
    this.size()
  }
  size(){
    const w=this.el.clientWidth,h=this.el.clientHeight
    if(!w||!h)return
    this.r.setSize(w,h,false);this.camera.aspect=w/h;this.camera.updateProjectionMatrix()
    this.ready=true;this.request()
  }
  autorotate(turn=!this.turn){this.turn=turn;document.querySelector('[data-do="turn"]')?.classList.toggle('active',turn);this.request()}
  focus(key){
    this.view=key
    this.goal=views[key].slice()
    this.autorotate(false)
    const r=document.querySelector('#focusViews')
    for(const b of r.querySelectorAll('button'))b.classList.toggle('active',b.dataset.n===key)
    this.request()
  }
  expand(){
    this.targetSplit=1-this.targetSplit
    if(this.targetSplit){this.focus('whole');this.goal[3]=-.83;this.goal[2]=1280}
    else this.focus('whole')
    this.request()
    return this.targetSplit
  }
  wireframe(){
    this.studio=!this.studio
    for(const {o,mat} of this.entries)o.material=this.studio?this.wire:mat
    this.request()
    return this.studio
  }
  request(){
    if(!this.dead&&!this.raf)this.raf=requestAnimationFrame(this.draw)
  }
  draw(t){
    this.raf=0
    if(!this.ready||this.dead)return
    const dt=Math.min(.1,(t-this.lastTime)/1000)
    this.lastTime=t
    const k=1-Math.exp(-10*dt)
    if(this.turn)this.goal[3]+=dt*.31
    const a=this.pose.map((v,i)=>v+(this.goal[i]-v)*(this.hold?.61:k))
    this.pose=a
    this.split+=k*(this.targetSplit-this.split)
    const [x,z,width,rx,ry,rz]=a
    this.model.position.set(-x,0,-z)
    this.pivot.rotation.set(rx,ry,rz,'ZXY')
    const ar=this.camera.aspect
    this.camera.position.z=width/(2*Math.min(ar,2.05)*Math.tan(Math.PI/12))
    for(const {o,origin,shift} of this.entries)o.position.copy(origin).addScaledVector(shift,this.split)
    this.r.render(this.scene,this.camera)
    if(this.turn||this.hold||Math.abs(this.split-this.targetSplit)>.001||a.some((v,i)=>Math.abs(this.goal[i]-v)>.0001))this.request()
  }
  destroy(){
    this.dead=true;cancelAnimationFrame(this.raf);this.observer.disconnect()
    this.wire.dispose();this.r.dispose();this.r.forceContextLoss()
  }
}