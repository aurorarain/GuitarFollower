import * as T from './vendor/three.module.min.js'
import {GLTFLoader} from './vendor/GLTFLoader.js'

const fret = i => 642*(1-2**(-i/12))
const stringY = (x,s) => (3.5-s)*(7.28+.00642*x)
const clamp = (n,a,b)=>Math.max(a,Math.min(b,n))
const TAU=2*Math.PI
const vertexShader = /* glsl */ `
varying vec3 pos;
varying vec3 n;
uniform float stringNo;
uniform float time;
uniform float struck;
uniform float pressed;
void main(){
  vec3 v=position;
  if(stringNo>0.0&&v.x>pressed){
    float alive=max(time-struck,0.);
    float u=(v.x-pressed)/(642.-pressed);
    v.z+=.99*exp(-6.0*alive)*sin(u*3.14159)*sin(alive*(82.+stringNo*6.));
  }
  pos=vec3(v.x,-v.z,v.y);
  n=normalize(normalMatrix*normal);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(v,1.);
}
`
const fragmentShader = /* glsl */ `
varying vec3 pos;
varying vec3 n;
uniform float kind;
uniform float stringNo;
uniform float time;
uniform float struck;
uniform float seed;
float rand(vec2 p){
  vec3 a=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  a+=dot(a,a.yzx+33.33);
  return fract((a.x+a.y)*a.z);
}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(rand(i),rand(i+vec2(1,0)),f.x),mix(rand(i+vec2(0,1)),rand(i+1.),f.x),f.y);
}
float sq(float v){return v*v;}
float bell(float x,float mid,float width){return exp(-sq((x-mid)/width));}
void main(){
  vec3 N=normalize(n);
  float x=pos.x,y=pos.y;
  vec3 L=normalize(vec3(-.28,.69,.84));
  float sun=max(dot(L,N),0.);
  float rim=pow(1.-max(N.z,0.),3.);
  vec3 light=mix(vec3(.87,.92,1.),vec3(1.,.84,.62),.52+.42*sin(x*.021+y*.012+.4));
  float room=.75+.22*sin(x*.029+y*.02)+.09*sin(x*.051-y*.019);
  vec3 c=vec3(.1);
  if(kind<4.){
    vec2 w=vec2(x,y);
    w.y+=1.2*noise(w*vec2(.02,.18))+.70*sin(x*.048+y*.16)+.25*sin(x*.031-y*.5);
    float ribbon=noise(w*vec2(.007,.37));
    float grain=noise(w*vec2(.049,2.5));
    float streak=noise(w*vec2(.076,6.));
    float pore=pow(noise(w*vec2(.49,2.7)),5.);
    float v=.21*ribbon+.17*grain+.14*streak-.30*pore;
    if(kind==1.)c=mix(vec3(.066,.032,.030),vec3(.366,.187,.113),v+.025);
    if(kind==2.)c=mix(vec3(.032,.024,.021),vec3(.145,.062,.029),v);
    if(kind==3.)c=mix(vec3(.11,.043,.018),vec3(.48,.208,.086),v*1.6);
    c*=.61+.44*sun;
    c+=vec3(.082,.079,.079)*(.4+.65*room)*(.65+.35*ribbon);
    float edge=22.25+x*.01525-abs(y);
    float ss=(y+1.38)/(.00642*x+7.28)+2.5;
    float shadow=abs(ss-floor(ss+.5));
    if(abs(ss-2.5)<2.8 && x>=0.&&x<470.)c*=1.-.48*exp(-shadow*shadow*86.);
    if(x>0. && x<470.){
      float k=-12.*log2(max(1.-x/642.,.001));
      float fr=642.*(1.-exp2(-floor(k+.5)/12.));
      c*=1.-.48*bell(x-fr,.75,1.45);
      c*=1.-.28*bell(edge,1.,2.1);
      c*=1.-.24*bell(x,0.,4.5);
      c+=vec3(.065,.048,.036)*bell(y,23.,8.)*room;
    }else{
      float u=clamp(floor((-x-15.)/36.),0.,2.);
      float d=length(vec2(x+33.+36.*u,abs(y)-(22.75-2.05*u)));
      c*=1.-.88*bell(d,0.,8.5);
      c+=vec3(.12,.10,.075)*bell(x+y*.4,-15.,32.);
    }
    c+=vec3(.01,.018,.036)*bell(x,286.,85.);
  }else if(kind<8.){
    // Bright strip lights reflected in the crowns, winding and machine heads.
    vec3 r=reflect(vec3(0.,0.,-1.),N);
    float f=kind==4.?r.x:r.y;
    float a=sin(r.x*8.+r.y*3.+x*.022+y*.039)*.5+.5;
    float spec=.10+.21*sun+.20*room+.13*a;
    spec+=.48*bell(f,-.46,.27)+.36*bell(f,.44,.21)+.44*bell(f,.84,.13);
    spec-=.34*bell(f,-.10,.18);
    spec=mix(spec,.14+.70*max(0.,r.y*.5+.5),rim*.31);
    vec3 metal=vec3(.94,.96,1.);
    if(kind==4.){metal=vec3(.94,.93,.91);spec+=.19*bell(y,12.,15.)+.26*bell(y,-27.,5.);}
    if(kind==5.){metal=vec3(1.,.76,.38); spec*=.75+.14*sin(y*.6-x*.41); spec+=.22*pow(a,4.)+.08*sun;}
    if(kind==6.||kind==7.){
      if(kind==7.){
        metal=vec3(1.,.736,.41);
        float period=max(.02,fwidth(x));
        spec*=.95+.18*cos(x*8.5+f*2.)*(1.-smoothstep(.36,.67,period));
      }else{spec+=.22;}
      spec+=.17*bell(x,34.,44.)+.21*bell(x,238.,39.);
    }
    c=mix(light,vec3(1.),.53)*metal*spec;
    c+=.34*smoothstep(.91,1.1,spec);
    if(stringNo>0.)c+=vec3(.99,.62,.20)*.72*exp(-5.*max(0.,time-struck));
  }else if(kind==8.){
    c=vec3(.98,.92,.78)*(.61+.40*sun);
    c*=1.-.17*bell(fract(y/9.65),.5,.075);
  }else if(kind==9.){
    float m=noise(pos.xy*.62);
    c=mix(vec3(.53,.67,.64),vec3(1.,.95,.81),m+.16);
    c+=.12*sin(vec3(2.,.8,.5)*pos.y+pos.x*2.+m);
  }else if(kind==10.)c=vec3(.85,.65,.38)*(.5+.43*sun)+.12*room;
  else if(kind==11.)c=vec3(.04,.034,.03)+.12*sun+.2*rim;
  else if(kind==12.||kind==13.||kind==15.){
    float body=pow(max(0.,length(vec2((x-625.)/245.,y/198.))),1.6);
    float d=length(vec2(x-526.,y));
    float offset=y+.67*sin(.027*x+.026*y)+noise(vec2(x*.013,y*.06))*.7;
    if(kind==13.&&abs(N.z)<.7) offset=pos.z+.82*sin(x*.046);
    float grain=noise(vec2(x*.021,offset*2.4));
    float streak=noise(vec2(x*.016,offset*.38));
    float ring=noise(vec2(x*.004,offset*1.11));
    float pores=noise(vec2(x*.16,offset*5.4));
    float curl=sin(x*.15+offset*.075+1.2*streak+sin(x*.062+offset*.022));
    float shade=.21*grain+.22*streak+.14*ring+.06*curl+.085*pores;
    if(kind==13.)c=mix(vec3(.061,.022,.021),vec3(.54,.211,.088),shade);
    else c=mix(vec3(.57,.275,.099),vec3(1.,.827,.49),shade+.14);
    if(kind==12.){
      c=mix(c,vec3(.23,.051,.02),.88*smoothstep(.34,1.18,body));
      c+=vec3(.18,.12,.064)*bell(y+x*.27,131.,32.);
      float v=(y+2.9)/(7.28+.00642*x)+2.5;
      if(abs(v-2.5)<2.82&&x<647.)c*=1.-.28*bell(fract(v+.5),.5,.112);
      c*=1.-.38*bell(d,48.5,3.);
      c*=1.-.15*bell(d,54.,7.);
      c*=1.-.35*bell(x,631.,16.)*bell(y,0.,76.);
    }
    c*=.54+.43*sun;
    if(kind==13.)c+=vec3(.09,.085,.103)*(.65+rim)*room;
  }else if(kind==14.){
    float f=noise(vec2(x,y)*.57)+.25*noise(vec2(x,y)*3.);
    c=mix(vec3(.032,.198,.19),vec3(.54,.881,.78),f*f*.68);
    c+=.08*sin(vec3(.32,.61,.21)*y+x*.9+f);
  }else c=vec3(.05,.022,.015);
  if(pos.z< -25.&&x>355.&&length(vec2(x-526.,y))<67.)c*=.42;
  if(x>350.&&pos.z< -6.&&pos.z> -32.&&kind==15.)c*=.27;
  if(kind==2.&&x>470.)c+=vec3(.086,.022,.009)*noise(pos.xy*.2);
  c*=.93+.074*room;
  gl_FragColor=vec4(c,1.);
}
`
const types={ebony:1,veneer:2,mahogany:3,silver:4,gold:5,steel:6,bronze:7,nut:8,pearl:9,binding:10,black:11,cedar:12,rosewood:13,ocean:14,spruce:15,inside:16}
const time={value:0}
export class Neck {
  constructor(el,onPick) {
    this.el=el; this.onPick=onPick
    this.canvas=el.querySelector('.markers')
    this.ctx=this.canvas.getContext('2d')
    this.gl=el.querySelector('.wood')
    this.notes=[];this.next=[];this.opts={};this.strings={}
    this.scene=new T.Scene()
    this.pivot=new T.Group()
    this.scene.add(this.pivot)
    this.camera=new T.OrthographicCamera(-1,1,1,-1,1,1800)
    this.camera.position.z=800
    this.bCamera=this.camera.clone();this.bScene=new T.Scene()
    this.bPivot=new T.Group();this.bScene.add(this.bPivot)
    this.frame=0; this.shift=0; this.slide=0
    this.observer=new ResizeObserver(()=>this.resize())
    this.observer.observe(el)
    this.canvas.addEventListener('pointerdown',e=>{
      if(e.button===0)this.pick(e)
    })
    this.canvas.addEventListener('pointermove',e=>this.pick(e,true))
    this.canvas.addEventListener('pointerleave',()=>{this.hover=null;this.pegHover=0;this.request()})
    this.init()
  }
  async init(){
    try{
      this.renderer=new T.WebGLRenderer({canvas:this.gl,antialias:true,alpha:true,powerPreference:'low-power'})
      const asset=await new GLTFLoader().loadAsync('./assets/midnight.glb')
      const model=asset.scene
      model.rotation.x=Math.PI/2
      const materials={}
      model.traverse(o=>{
        if(!o.isMesh)return
        const m=o.material.name
        const stringNo=o.name.match(/^string([1-6])$/)?.[1]
        const key=stringNo?o.name:m
        if(!materials[key]) materials[key]=new T.ShaderMaterial({vertexShader,fragmentShader,uniforms:{
          time,kind:{value:types[m]||11},stringNo:{value:+stringNo||0},
          struck:{value:-20},pressed:{value:0},seed:{value:0}
        }})
        o.material=materials[key]
        if(stringNo)this.strings[stringNo]=o.material.uniforms
      })
      this.body=model.clone(true);this.bPivot.add(this.body)
      this.pivot.add(model)
      this.model=model; this.el.dataset.render='sculta'
      this.resize()
    }catch(e){
      console.error(e);this.el.dataset.render='canvas';this.fallback=true;this.resize()
    }
  }
  resize(){
    const rect=this.el.getBoundingClientRect()
    if(!rect.width||!rect.height)return
    this.w=rect.width;this.h=rect.height
    const dpr=Math.min(2,Math.max(1.25,devicePixelRatio))
    this.canvas.width=Math.round(this.w*dpr)
    this.canvas.height=Math.round(this.h*dpr)
    this.ctx.setTransform(dpr,0,0,dpr,0,0)
    if(this.renderer){
      this.renderer.setPixelRatio(dpr)
      this.renderer.setSize(this.w,this.h,false)
    }
    this.layout();this.request(true)
  }
  layout(){
    const {w,h,opts}=this
    if(!w)return
    const bw=this.bw=(!this.fallback&&opts.plucking!==false&&w>=860)?clamp(Math.min(w*.21,h*1.32),152,425):0
    const nw=this.nw=w-bw
    const left=-67+Math.min(this.shift,this.maxShift??180), right=Math.min(480,329+this.shift*.95)
    this.cx=(left+right)*.5;this.k=nw/(right-left)
    this.tilt=opts.flat?0:-.37
    this.angle=opts.flat?0:.011
    this.yScale=clamp((h-48)/(56*this.k*Math.cos(this.tilt)),.27,2)
    this.pivot.rotation.order='ZXY'
    this.pivot.rotation.set(this.tilt,0,this.angle)
    this.pivot.position.x=-this.cx;this.pivot.position.y=-this.cx*Math.sin(this.angle)+6/this.k
    this.pivot.scale.y=this.yScale
    this.pivot.scale.z=Math.min(1,this.yScale)
    this.pivot.updateMatrixWorld(true)
    const cam=this.camera
    cam.left=-nw/(2*this.k);cam.right=-cam.left;cam.top=h/(2*this.k);cam.bottom=-cam.top
    cam.updateProjectionMatrix();cam.updateMatrixWorld()
    if(bw){
      const cam=this.bCamera,zoom=this.bk=h/119
      this.bPivot.rotation.order='ZXY'
      this.bPivot.rotation.set(opts.flat?0:-.18,0,opts.flat?0:-.032)
      this.bPivot.position.set(-526,opts.flat?0:16,0);this.bPivot.updateMatrixWorld(true)
      cam.left=-bw/(2*zoom);cam.right=-cam.left;cam.top=h/(2*zoom);cam.bottom=-cam.top
      cam.updateProjectionMatrix();cam.updateMatrixWorld()
    }
    this.gl.style.transform=opts.mirror?'scaleX(-1)':''
  }
  point(x,y,z=3.4) {
    const v=new T.Vector3(x,y,z).applyMatrix4(this.pivot.matrixWorld).project(this.camera)
    const x0=(1+v.x)*this.nw/2
    return [this.opts.mirror?this.w-x0:x0,(1-v.y)*this.h/2]
  }
  handPoint(x,s){
    const v=new T.Vector3(x,stringY(x,s),4.6).applyMatrix4(this.bPivot.matrixWorld).project(this.bCamera)
    const x0=this.nw+(1+v.x)*this.bw/2
    return [this.opts.mirror?this.w-x0:x0,(1-v.y)*this.h/2]
  }
  pos(f,s) {
    const x=f>0?fret(f)*.61+fret(f-1)*.39:-10
    return this.point(x,stringY(x,s))
  }
  pick(e,hover=false){
    if(!this.w)return
    const b=this.canvas.getBoundingClientRect(), mx=e.clientX-b.left, my=e.clientY-b.top
    const u=this.opts.mirror?this.w-mx:mx
    if(this.bw&&u>=this.nw){
      this.hover=null
      const bodyX=526+(u-this.nw-this.bw/2)/this.bk
      const s=[1,2,3,4,5,6].sort((a,b)=>Math.abs(this.handPoint(bodyX,a)[1]-my)-Math.abs(this.handPoint(bodyX,b)[1]-my))[0]
      if(Math.abs(this.handPoint(bodyX,s)[1]-my)<this.h*.065){
        if(hover){this.pegHover=s;this.request()}
        else this.onPick(this.notes.find(n=>n.s===s)||{s,f:0},true)
      }else{this.pegHover=0;this.request()}
      return
    }
    if(this.pegHover){this.pegHover=0;this.request()}
    const x=this.cx+(u-this.nw/2)/this.k
    let f=0
    while(f<23&&x>fret(f)) f++
    let best=1e8,s=1
    for(let i=1;i<=6;i++){
      const gap=Math.abs(this.point(x,stringY(x,i))[1]-my)
      if(gap<best){best=gap;s=i}
    }
    f-=this.opts.capo||0
    if(x< -18||f+(this.opts.capo||0)>22||f<0||best>this.h*.09){
      if(this.hover){this.hover=null;this.request()}
      return
    }
    if(hover){
      if(this.hover?.s!==s||this.hover?.f!==f){this.hover={s,f};this.request()}
    }else this.onPick({s,f})
  }
  set(notes,next,opts,animate=false){
    this.opts=opts;this.notes=notes;this.next=next
    let hi=Math.max(1,...notes.map(n=>n.f+(opts.capo||0)))
    let goal=hi>=12?Math.max(4,(fret(hi)+14-329)/.95):0
    const lo=Math.min(hi,...notes.map(n=>n.f+(opts.capo||0)))
    this.maxShift=Math.min(182,lo?fret(lo-1)+49:35)
    if(goal!==this.goal){
      this.goal=goal
      if(animate&&!opts.reduced){this.slide=performance.now();this.was=this.shift}
      else{this.shift=goal;this.slide=0}
    }
    this.layout()
    if(animate)this.pluck(opts.strike||notes)
    this.request(true)
  }
  pluck(notes){
    if(this.opts.reduced)return
    for(const {s,f} of notes){
      const mat=this.strings[s]
      if(!mat)continue
      mat.struck.value=performance.now()/1000;mat.pressed.value=fret(f+(this.opts.capo||0))
    }
    this.liveUntil=performance.now()+540
    this.request(true)
  }
  request(scene=false){
    this.dirty=this.dirty||scene
    if(!this.frame)this.frame=requestAnimationFrame(t=>this.draw(t))
  }
  draw(t){
    this.frame=0
    if(!this.w)return
    if(this.slide){
      const a=clamp((t-this.slide)/285,0,1)
      this.shift=this.was+(this.goal-this.was)*a*a*(3-2*a)
      if(a>=1)this.slide=0
      this.layout();this.dirty=true
    }
    time.value=t/1000
    if(this.model&&(this.dirty||t<this.liveUntil)){
      const r=this.renderer
      r.setScissorTest(true)
      r.setViewport(0,0,this.nw,this.h);r.setScissor(0,0,this.nw,this.h);r.render(this.scene,this.camera)
      if(this.bw){
        r.setViewport(this.nw,0,this.bw,this.h);r.setScissor(this.nw,0,this.bw,this.h)
        r.render(this.bScene,this.bCamera)
      }
      r.setScissorTest(false)
    }
    this.dirty=false
    const {ctx:g,w,h,opts}=this
    g.clearRect(0,0,w,h)
    if(this.fallback)this.drawFlat(g)
    g.textBaseline='middle';g.textAlign='center'
    g.save();g.beginPath();g.rect(opts.mirror?this.bw:0,0,this.nw,h);g.clip()
    const capo=opts.capo||0
    const radius=clamp((h-43)/77*4.22,8.5,18.5)
    const fp=clamp(Math.round(h*.052),10,15)
    if(capo){
      const a=fret(capo)-3.7
      const [x,y]=this.point(a,23+a*.01525,4),[,y2]=this.point(a,-23-a*.01525,4)
      g.fillStyle='#e4bd78';g.strokeStyle='#3f2d17';g.lineWidth=2;g.beginPath();g.roundRect(x-5,y-3,10,y2-y+7,5);g.fill();g.stroke()
    }
    for(let f=0;f<=22;f++){
      const x=f? (fret(f)+fret(f-1))/2:-10
      const [px,py]=this.point(x,-23-x*.01525,-7)
      if(px<6||px>w-6)continue
      g.font=(f===capo?'800 ':'600 ')+fp+'px Manrope'
      g.fillStyle=f===capo?'#f3ce8f':'#a5a2a0'
      if(f>=capo)g.fillText(f===capo&&capo?'夹 '+capo+' · 0':String(f-capo),px,Math.min(h-10,py+fp*1.06))
    }
    const mark=(note,type)=>{
      const {f,s,finger}=note
      const [x,y]=this.pos(f+capo,s),solid=type==='now',future=type==='next'
      let r=radius*(solid?1:future?.82:.67)
      if(x<0||x>w)return
      g.save()
      if(solid){
        const halo=g.createRadialGradient(x,y,r*.8,x,y,r*3.25)
        halo.addColorStop(0,'rgba(255,171,71,.46)');halo.addColorStop(1,'rgba(246,166,76,0)')
        g.fillStyle=halo;g.fillRect(x-r*3.3,y-r*3.3,r*6.6,r*6.6)
        g.lineWidth=1.05;g.strokeStyle='rgba(255,217,148,.83)';g.beginPath();g.arc(x,y,r+3.4,0,TAU);g.stroke()
        const gold=g.createLinearGradient(x-r,y-r,x+r,y+r)
        gold.addColorStop(0,'#fff3ce');gold.addColorStop(.52,'#ffd38a');gold.addColorStop(1,'#eba854')
        g.fillStyle=gold;g.strokeStyle='#fff0c5';g.lineWidth=1.4
      }else{
        g.fillStyle=future?'rgba(15,37,40,.91)':'#232023c9';g.strokeStyle=future?'#85dacb':'#ebd8bb';g.lineWidth=1.6
        if(future)g.setLineDash([3,2])
      }
      g.beginPath();g.arc(x,y,r,0,TAU);g.fill();g.stroke();g.setLineDash([])
      g.fillStyle=solid?'#342414':future?'#abf6e6':'#fff'
      const label=type==='hover'||opts.label==='fret'?f:opts.label==='pitch'?note.name||f:f===0?0:finger||'·'
      g.font='800 '+Math.round(r*(String(label).length>1?.92:1.18))+'px Manrope, sans-serif'
      g.fillText(String(label),x,y+.22)
      g.restore()
    }
    if(this.hover)mark(this.hover,'hover')
    if(opts.preview!==false)this.next.filter(v=>!this.notes.some(q=>q.f===v.f&&q.s===v.s)).forEach(n=>mark(n,'next'))
    this.notes.forEach(n=>mark(n,'now'))
    g.restore()
    if(this.bw)this.drawPicking(g)
    if(t<this.liveUntil||this.slide)this.request()
  }
  drawPicking(g){
    const {h,w,nw,bw,opts}=this,edge=opts.mirror?bw:nw
    g.save()
    g.beginPath();g.rect(opts.mirror?0:nw,0,bw,h);g.clip()
    let fade=g.createLinearGradient(0,0,0,h)
    for(const [k,v] of [[0,.36],[.23,.09],[.52,.045],[.79,.09],[1,.45]])fade.addColorStop(k,'rgba(10,11,13,'+v+')')
    g.fillStyle=fade;g.fillRect(0,0,w,h)
    const r=clamp(h*.039,6,15)
    const now=performance.now()/1000
    for(let s=1;s<=6;s++){
      const n=(opts.strike||this.notes).find(n=>n.s===s)
      const [x,y]=this.handPoint(526,s)
      const age=now-(this.strings[s]?.struck.value||-5)
      if(n||this.pegHover===s||age<.48){
        const a=this.handPoint(443,s),b=this.handPoint(610,s)
        const bright=Math.exp(Math.min(0,-age*7))
        g.lineWidth=n?1.66+bright*2:1
        g.shadowColor='#ffb35b';g.shadowBlur=n?6:2;g.strokeStyle=n?'#fed294':'#c89c6d'
        g.beginPath();g.moveTo(...a);g.lineTo(...b);g.stroke();g.shadowBlur=0
        if(n||this.pegHover===s){
          g.beginPath();g.arc(x,y,r,0,TAU);g.fillStyle=n?'#ffda98':'#fef4e2';g.fill()
          g.font='800 '+Math.round(r*1.37)+'px Manrope';g.fillStyle='#302212'
          g.fillText(String(s),x,y+.25)
        }
      }
    }
    if((opts.tech==='↓'||opts.tech==='↑')&&opts.strike?.length){
      const a=opts.strike.map(n=>n.s),down=opts.tech==='↓'
      const lo=Math.min(...a),hi=Math.max(...a)
      // The treble strings are at the top in the player's view.
      const [x,y]=this.handPoint(553,down?hi:lo),[,end]=this.handPoint(553,down?lo:hi)
      const dir=down?-1:1
      const tail=y-dir*5,head=end+dir*7
      g.save();g.shadowBlur=6;g.shadowColor='#0a1116'
      g.beginPath();g.moveTo(x,tail);g.lineTo(x,head);g.moveTo(x-5,head-6*dir);g.lineTo(x,head);g.lineTo(x+5,head-6*dir)
      g.strokeStyle='#ffc976';g.lineWidth=2.35;g.lineCap='round';g.lineJoin='round';g.stroke()
      const age=now-(this.strings[a[0]]?.struck.value||-5)
      if(age>=0&&age<.35){
        const t=clamp(age/.21,0,1)
        g.fillStyle='#fff4c6';g.globalAlpha=1-clamp((age-.21)/.13,0,1)
        g.beginPath();g.arc(x,tail+(head-tail)*t,4,0,TAU);g.fill()
      }
      g.restore()
    }
    g.restore()
    const grad=g.createLinearGradient(edge-12,0,edge+12,0)
    grad.addColorStop(0,'#10141900');grad.addColorStop(.5,'#0e1116bd');grad.addColorStop(1,'#10141900')
    g.fillStyle=grad;g.fillRect(edge-12,0,24,h)
    g.fillStyle='#14181c';g.fillRect(edge-6,0,12,h)
    g.strokeStyle='#fff1ce2a';g.lineWidth=1;g.strokeRect((opts.mirror?0:nw+6)+.5,.5,bw-7,h-1)
  }
  drawFlat(g){
    const path=(pts,col,l)=>{
      g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.strokeStyle=col;g.lineWidth=l;g.stroke()
    }
    const r=g.createLinearGradient(0,0,0,this.h)
    r.addColorStop(0,'#261914');r.addColorStop(.6,'#4e3026');r.addColorStop(1,'#180e0c')
    const p=(x,y)=>this.point(x,y,0)
    const pts=[p(-150,35),p(0,30.5),p(500,39),p(500,-39),p(0,-30.5),p(-150,-35)]
    g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fillStyle=r;g.fill();g.strokeStyle='#977046';g.stroke()
    for(let i=0;i<23;i++){
      const f=fret(i),b=22.25+f*.01525
      path([p(f,-b),p(f,b)],i?'#beb6a9':'#f7e9cd',i?3:9)
      if([3,5,7,9,12,15,17,19,21].includes(i)){
        g.fillStyle='#e5cfb0';g.beginPath();g.arc(...p((f+fret(i-1))*.5,0),4,0,TAU);g.fill()
      }
    }
    for(let s=1;s<=6;s++)path([this.point(-150,stringY(0,s)),this.point(0,stringY(0,s)),this.point(500,stringY(500,s))],s>2?'#e7bb7f':'#eee9e2',.7+.29*s)
  }
}
