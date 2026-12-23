import {DRUM} from './drums.js'
import {clamp} from './music.js'

// Geometry, chrome and lathe marks are baked into Board.layer on resize.
const tau=2*Math.PI
function disk(g,r,fill,stroke,width=1,x=0,y=0){
  g.beginPath();g.arc(x,y,r,0,tau)
  if(fill){g.fillStyle=fill;g.fill()}
  if(stroke){g.strokeStyle=stroke;g.lineWidth=width;g.stroke()}
}
function ramp(v,colors){
  colors.forEach((c,i)=>v.addColorStop(i/(colors.length-1),c))
  return v
}
function metal(g,angle,colors){
  return ramp(g.createConicGradient(angle,0,0),colors)
}
function head(g,r,k){
  const edge=metal(g,.35,['#495463','#d3d6d9','#48505c','#202633','#a7b6bd','#f9f7eb','#535a61','#8a9297','#343948','#495463'])
  disk(g,r,'#16181b',edge,r*.069)
  disk(g,r*.945,edge,'#161a1f',r*.03)
  disk(g,r*.91,'#1d1e1f')
  const base=k===38?['#eee8df','#c6c2b9','#a4a29a','#857f76']:k===36?['#373940','#22232b','#10151e','#070c14']:['#6a777d','#4c555c','#343945','#131720']
  const skin=ramp(g.createRadialGradient(-r*.14,-r*.29,0,0,0,r*.9),base)
  disk(g,r*.888,skin,'#161b20',1)
  disk(g,r*.83,null,'#fff4db4a',r*.012)
  disk(g,r*.79,null,'#0a0c112b',r*.012)
  g.save()
  for(let i=0;i<10;i++){
    g.rotate(tau/10)
    disk(g,r*.052,'#10151a','#f7f4df66',.7,0,-r*.958)
    disk(g,r*.032,'#c1c5c6',null,1,0,-r*.964)
    g.fillStyle='#444c53';g.fillRect(-r*.015,-r*.977,r*.03,r*.029)
  }
  g.restore()
  if(k===36){
    g.font='800 '+r*.13+'px Manrope';g.fillStyle='#e9e4d598';g.fillText('F R E T F L O W',0,-r*.56)
    disk(g,r*.096,'#0b0c12','#70797c',r*.019,r*.39,r*.48)
  }else{
    let seed=9249
    const rand=()=>{seed=seed*16807%2147483647;return seed/2147483647}
    g.fillStyle='#12172220'
    for(let i=0;i<550;i++){
      const a=rand()*tau,d=rand()**.63*r*.8
      g.fillRect(d*Math.cos(a),d*Math.sin(a),.9,.8)
    }
  }
}
function cymbal(g,r,k){
  const edge=metal(g,k*.19,['#8c5e2d','#e7bc7d','#916037','#f9d198','#af773f','#734926','#eabe7d','#9d6a34','#f4d094','#8c5e2d'])
  disk(g,r,'#432e21','#594230',1.5,0,r*.045)
  disk(g,r,edge,'#ffe3ac',r*.016)
  for(let i=0;i<34;i++)disk(g,r*(.30+i*.020),null,i%3?'#41220f47':'#fff1cd77',r*.008)
  disk(g,r*.9,null,'#53320e9a',r*.016)
  disk(g,r*.28,metal(g,1,['#edc495','#5a381e','#d7ab6c','#77502c','#edc495']),'#6a481f',1)
  disk(g,r*.124,'#292220','#efd8af',r*.018)
  disk(g,r*.065,'#b6b5ac','#10141a',r*.016)
  g.rotate(-.25)
  g.fillStyle='#27180c99';g.font='italic 800 '+r*.15+'px Manrope'
  g.fillText(DRUM[k].abbr,0,-r*.60)
}
function layout(w,h){
  // Compact stages retain full finger targets. A taller stage uses a drummer's view.
  const flat=w/h>5.05,rows=flat?1:2
  const ry=h/(2*rows+.32),rx=Math.min(w/(flat?18.1:9.4),ry*(flat?1.35:1.47))
  const step=Math.min((w-12)/(flat?8:4.17),rx*2.32)
  const yStep=Math.min(h*.48,ry*2.32)
  const ids=flat?[[46,42,49,38,36,48,41,51]]:[[46,49,48,51],[42,38,36,41]]
  const pads=[]
  ids.forEach((row,j)=>row.forEach((k,i)=>{
    const x=w*.5+step*(i-(row.length-1)*.5+(flat?0:j?.074:-.074))
    const y=h*.49+(flat?0:(j-.5)*yStep)
    const size=({49:1.01,51:1.035,48:.885,38:1,36:1.04,41:.94,42:.88,46:.87})[k]
    const r=Math.min(rx,ry*1.36,step*.446)*size
    pads.push({...DRUM[k],x,y,r,sy:Math.min(1,ry/Math.min(rx,ry*1.36,step*.446))})
  }))
  return pads
}
export function paintKit(b,g){
  const pads=layout(b.w,b.h)
  b.geo={pads}
  g.save();g.textAlign='center';g.textBaseline='middle'
  // Short tubes and tension collars between the pieces.
  for(const p of pads){
    const q=pads.find(o=>o.x>p.x&&Math.abs(o.y-p.y)<1)
    if(!q)continue
    const y=p.y+p.r*.12
    g.fillStyle=ramp(g.createLinearGradient(0,y-4,0,y+4),['#252733','#aeada4','#525861','#151820'])
    g.fillRect(p.x,y-4,q.x-p.x,8)
    g.fillStyle='#828285';g.fillRect((p.x+q.x)/2-5,y-6,10,12)
    g.fillStyle='#303340';g.fillRect((p.x+q.x)/2-3,y-6,6,12)
  }
  for(const {k,x,y,r,sy,metal:brass} of pads){
    g.save();g.translate(x,y);g.scale(1,sy)
    g.shadowColor='#000b';g.shadowBlur=Math.min(24,r*.3);g.shadowOffsetY=r*.11
    disk(g,r,'#0b0d14');g.shadowColor='transparent'
    if(brass)cymbal(g,r,k)
    else head(g,r,k)
    g.restore()
  }
  g.restore()
}
export function pickPad(pads,x,y){
  const pad=pads?.find(p=>Math.hypot((x-p.x)/p.r,(y-p.y)/(p.r*p.sy))<=1.08)
  return pad?{k:pad.k}:null
}
export function drawKit(b,g,now){
  g.save();g.textAlign='center';g.textBaseline='middle'
  for(const p of b.geo.pads){
    const {k,x,y,r,sy,key,name,metal}=p
    const live=b.notes.some(n=>n.k===k),next=b.opts.preview&&b.next.some(n=>n.k===k)
    const hover=b.hover?.k===k,age=now-(b.struck.get('k'+k)??-9999)
    const ring=clamp(1-age/340,0,1),hot=ring>0&&!b.opts.reduced
    const tint=b.accent
    g.save();g.translate(x,y);g.scale(1,sy)
    if(live||hover||hot){
      g.shadowBlur=live?12:6;g.shadowColor=live?tint:'#f3e7d3'
      disk(g,r*1.012,live?'#ff8c6b24':'#ffffff17',live?tint:'#ffeecc',live?3:1.5)
      g.shadowBlur=0
    }
    if(next){g.setLineDash([5,4]);disk(g,r*(live?.78:1.012),null,b.accent2,2.2);g.setLineDash([])}
    if(hot){
      g.globalAlpha=ring*.78;disk(g,r*(.98-.71*ring),null,'#fff4cb',1.3+ring*2)
      g.globalAlpha=ring*.31;disk(g,r*.89,'#fff1bc');g.globalAlpha=1
    }
    g.restore()
    const text=clamp(Math.min(r*(b.w<760?.34:.267),r*sy*.36),11,b.w<760?21:19)
    const wide=r>52,hh=text*(wide?2.36:1.65),ww=text*(wide?3.94:4.82)
    const cy=y+(metal?r*sy*.36:0)
    g.fillStyle=live?tint:'#10141bee'
    g.beginPath();g.roundRect(x-ww/2,cy-hh/2,ww,hh,Math.min(10,hh*.3));g.fill()
    g.fillStyle=live?'#221311':'#fff1dd'
    g.font='650 '+text+'px "Microsoft YaHei UI",sans-serif'
    g.fillText(wide?name:name+' '+key,x,cy-(wide?text*.41:0),ww-5)
    if(wide){
      g.fillStyle=live?'#682c1f':p.color;g.font='800 '+(text*.88)+'px Manrope,sans-serif'
      g.fillText(key,x,cy+text*.56)
    }
    if(hot&&k!==36&&age<150){
      const a=age/150,sign=x<b.w/2?-1:1
      g.save();g.globalAlpha=1-a*a
      g.translate(x+sign*r*.5,y-r*sy*(.26+.65*a));g.rotate(-sign*(.36+a*.21))
      g.fillStyle=ramp(g.createLinearGradient(-3,0,3,0),['#8d572e','#ffebc0','#ba8351'])
      g.beginPath();g.roundRect(-2.8,0,5.6,r*.96,3);g.fill();disk(g,3.8,'#ffe4b9')
      g.restore()
    }
  }
  g.restore()
}
