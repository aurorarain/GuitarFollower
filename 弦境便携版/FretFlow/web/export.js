import {midi,pitch,transpose,fmt,MODES,OPEN,STRINGS,INST,floorIdx,clamp,rightHand,shape,jianpu} from './music.js'
import {DRUMS,DRUM,drumLanes} from './drums.js'
const xml=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'})[c])
const ns=(doc,c)=>transpose(c.name,-doc.capo)
const ppq=960
function header(d,m){
  return [INST.name+' · '+MODES[m]+(d.arrangement?' · '+d.arrangement:''),INST.kind==='drums'?'鼓身 ●　镲片 ×':d.capo?transpose(d.key||'C',-d.capo)+' 指法 · 实调 '+d.key:d.key,d.meter+'/4',d.bpm+' BPM',d.capo?'变调夹 '+d.capo+' 品':INST.tuning,fmt(d.duration)].join('   ·   ')
}
function bars(doc,track){
  const out=[],len=doc.meter*60/doc.bpm
  let i=0,c=0,s=0
  function measure(a,b,num){
    const row={a,b,num,notes:[],chords:[],segs:[]}
    while(i<track.length&&track[i].t<b-.00018)row.notes.push(track[i++])
    while(c<doc.chords.length&&doc.chords[c].t<b-.00018)row.chords.push(doc.chords[c++])
    while(s<doc.segments.length&&doc.segments[s].t<b-.00018)row.segs.push(doc.segments[s++])
    out.push(row)
  }
  if(doc.offset>.0002){
    for(let t=0;t<doc.offset-.0002;t+=len)measure(t,Math.min(t+len,doc.offset),0)
  }
  for(let t=doc.offset,n=1;t<doc.duration-.0002;t+=len,n++)measure(t,Math.min(doc.duration,t+len),n)
  return out
}
// Draw dense passages as additional systems, keeping attacks distinguishable.
function systems(d,track){
  const rows=[]
  for(const bar of bars(d,track)){
    const notes=bar.notes
    const n=Math.max(1,Math.ceil(notes.length/17),Math.ceil(bar.chords.length/7))
    for(let k=0;k<n;k++){
      const a=bar.a+(bar.b-bar.a)*k/n,b=bar.a+(bar.b-bar.a)*(k+1)/n
      const take=xs=>xs.filter(e=>e.t>=a-.00018&&e.t<b-.00018)
      const events=take(notes),chords=take(bar.chords),segs=take(bar.segs)
      const units=Math.max(8,events.length*1.1,chords.length*3.1)
      let last=rows.at(-1)
      if(!last||last.units+units>31||last.parts.length>=3||segs.length)rows.push(last={units:0,parts:[]})
      last.parts.push({a,b,k,events,chords,segs,units,num:bar.num})
      last.units+=units
    }
  }
  return rows
}
function drumRow(d,row,mode){
  const pads=drumLanes(mode),gap=117/pads.length,base=31+gap/2
  const svg=['<svg viewBox="0 0 860 165" xmlns="http://www.w3.org/2000/svg">']
  const line=(x,y,X,Y,color)=>svg.push('<path d="M'+x+' '+y+'L'+X+' '+Y+'" stroke="'+color+'"/>')
  const label=(x,y,s)=>svg.push('<text x="'+x+'" y="'+y+'" fill="#394149" font-size="11">'+xml(s)+'</text>')
  pads.forEach((p,j)=>{label(1,base+gap*j+4,p.name);line(43,base+gap*j,855,base+gap*j,'#b1b5b6')})
  let left=43
  for(const {a,b,events,segs,num,units} of row.parts){
    const width=812*units/row.units
    const X=t=>left+10+(width-16)*(t-a)/(b-a)
    label(left+3,16,(num?'#'+num:'起拍')+'   '+(segs[0]?.name||'').slice(0,14))
    line(left,26,left,149,'#626971')
    for(let i=0;i<(b-a)*d.bpm/60-.001;i++)line(X(a+i*60/d.bpm),26,X(a+i*60/d.bpm),149,'#dadbdd')
    for(const e of events)for(const n of e.notes){
      const p=DRUM[n.k],x=X(e.t),y=base+gap*pads.indexOf(p),r=2+n.v*3
      if(p.metal)svg.push('<path stroke-width="2.1" stroke="#203531" d="M'+(x-r)+' '+(y-r)+'l'+(2*r)+' '+(2*r)+'m0 '+(-2*r)+'l'+(-2*r)+' '+(2*r)+'"/>')
      else svg.push('<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="#212836"/>')
    }
    left+=width
  }
  line(855,26,855,149,'#626971')
  return svg.join('')+'</svg>'
}
function svgRow(d,row){
  const text=(x,y,s,c='#27313a',size=14,weight=550,anchor='middle')=>'<text x="'+x+'" y="'+y+'" fill="'+c+'" text-anchor="'+anchor+'" dominant-baseline="central" font-size="'+size+'" font-weight="'+weight+'">'+xml(s)+'</text>'
  const line=(x,y,end,h,col='#9ca1a7',w=1)=>'<path d="M'+x+' '+y+'L'+end+' '+h+'" stroke="'+col+'" stroke-width="'+w+'"/>'
  const keys=INST.kind==='keys',bow=INST.kind==='bow',lines=keys?2:STRINGS
  const ys=s=>45+(s-1)*85/(lines-1)
  const first=row.parts[0],end=856
  let out=['<svg viewBox="0 0 860 165" xmlns="http://www.w3.org/2000/svg">']
  for(let s=1;s<=lines;s++)out.push(text(10,ys(s),keys?(s===1?'右':'左'):pitch(OPEN[s]+d.capo,false),'#606973',12,500),line(28,ys(s),end,ys(s)))
  const center=d.notes.length?d.notes.map(n=>n[1]).sort((a,b)=>a-b)[d.notes.length>>1]:66
  let left=28
  if(!first.chords.length||first.chords[0].t>first.a+.025)out.push(text(left+5,23,'('+ns(d,d.chords[floorIdx(d.chords,first.a)])+')','#8b8b8b',14,520,'start'))
  for(const {a,b,k,events,chords,segs,num,units} of row.parts){
    const w=828*units/row.units
    out.push(line(left,45,left,130,'#70777d',1.35),text(left+2,149,(num||'起')+(k?'…':''),'#70777d',10,550,'start'))
    const rel=t=>clamp((t-a)/(b-a),0,1)
    let chordRight=left
    for(const c of chords){
      const x=Math.max(chordRight,left+7+rel(c.t)*(w-50)),name=ns(d,c)
      out.push(text(x,23,name,'#885218',17,740,'start'));chordRight=x+name.length*10+9
    }
    if(segs.length)out.push(text(left+w-6,9,segs.map(s=>s.name).join(' · ').slice(0,26),'#47746c',12,650,'end'))
    const space=Math.min(26,(w-25)/Math.max(1,events.length))
    let prev=left
    events.forEach((e,i)=>{
      const ex=left+23+rel(e.t)*(w-37)
      const x=Math.min(left+w-13-(events.length-i-1)*space,Math.max(ex,prev+space))
      if(keys){
        for(const h of ['R','L']){
          const ns=e.notes.filter(n=>n.h===h).sort((a,b)=>b.k-a.k)
          if(!ns.length)continue
          const top=h==='R'?ns[0]:ns.at(-1),label=pitch(top.k)+(ns.length>1?'+'+(ns.length-1):'')
          const y=ys(h==='R'?1:2),wide=label.length*7+6
          out.push('<rect x="'+(x-wide/2)+'" y="'+(y-8)+'" width="'+wide+'" height="16" rx="3" fill="white"/>',text(x,y,label,'#121618',11.5,700))
          if(top.finger)out.push(text(x,y+(h==='R'?-15:15),top.finger,'#8a5a1c',10,700))
        }
      }else for(const n of e.notes){
        const y=ys(n.s),label=bow?n.finger??0:n.f,wide=String(label).length>1?22:15
        out.push('<rect x="'+(x-wide/2)+'" y="'+(y-7.8)+'" width="'+wide+'" height="15.6" rx="2" fill="white"/>',text(x,y,label,n.c<.54?'#ac5f1f':'#121618',15,690))
      }
      if(bow){const n=e.notes[0],j=jianpu(midi(n),d.key,center);out.push(text(x,30,j.d+(j.oct>0?'˙'.repeat(j.oct):j.oct<0?'.'.repeat(-j.oct):''),'#27313a',12,700))}
      const pick=e.tech||(keys||bow?'':e.notes.length===1?rightHand(e.notes[0].s):'•')
      out.push(text(x,149,pick,'#535e66',11,550));prev=x
    })
    left+=w
  }
  out.push(line(end,45,end,130,'#52575e',1.5),'</svg>')
  return out.join('')
}
function chordSheet(d,room){
  if(INST.kind!=='fret')return ''
  const grips=[...new Set(d.chords.map(c=>ns(d,c)))]
  const shown=grips.slice(0,room>=3?10:5)
  if(!shown.length||room<2)return ''
  const width=860
  let art=[]
  const label=(x,y,value,size=15,color='#24303a')=>'<text text-anchor="middle" dominant-baseline="central" font-size="'+size+'" font-weight="650" fill="'+color+'" x="'+x+'" y="'+y+'">'+xml(value)+'</text>'
  shown.forEach((name,index)=>{
    const notes=shape(name,d.easy), high=Math.max(...notes.map(n=>n.f))
    const start=high>5?Math.min(...notes.filter(n=>n.f).map(n=>n.f)):1
    const x0=40+(index%5)*172,y0=66+Math.floor(index/5)*178
    art.push(label(x0+46,y0-46,name,21,'#86521e'))
    const N=STRINGS,x=s=>x0+(N-s)*92.5/(N-1), y=f=>y0+(f-start+.5)*18
    for(let n=0;n<Math.max(N,6);n++){
      if(n<N)art.push('<path d="M'+x(N-n)+' '+y0+' v90" fill="none" stroke="#747c83" stroke-width="1"/>')
      if(n<6)art.push('<path d="M'+x0+' '+(y0+n*18)+' h92.5" fill="none" stroke="#747c83" stroke-width="1"/>')
      const on=n<N&&notes.find(t=>t.s===N-n)
      if(n<N&&!on?.f)art.push(label(x(N-n),y0-15,on?'○':'×',15,'#565e68'))
    }
    if(start===1)art.push('<path d="M'+x0+' '+y0+' h92.5" fill="none" stroke="#303b43" stroke-width="3.3"/>')
    else art.push(label(x0-20,y0+10,start+'fr',11))
    for(let k=1;k<=4;k++){
      const ns=notes.filter(n=>n.finger===k)
      if(ns.length>1)art.push('<path d="M'+x(ns[0].s)+' '+y(ns[0].f)+' H'+x(ns.at(-1).s)+'" fill="none" stroke="#b79563" stroke-width="10"/>')
    }
    for(const n of notes){
      if(!n.f)continue
      art.push('<circle cx="'+x(n.s)+'" cy="'+y(n.f)+'" r="8.6" fill="#27323d"/>',label(x(n.s),y(n.f),n.finger,12,'#ffffff'))
    }
  })
  return '<div class="gripPrint"><h3>和弦按法'+(shown.length<grips.length?' · 前 '+shown.length+' 个':'')+'</h3>'+
    '<p>从左到右是 '+STRINGS+' 至 1 弦。○ 为空弦，× 不弹。圆点内是左手指号，连线表示横按。'+(d.capo?'从变调夹处算 0 品。':'')+'</p>'+
    '<svg viewBox="0 0 '+width+' '+178*Math.ceil(shown.length/5)+'" xmlns="http://www.w3.org/2000/svg">'+art.join('')+'</svg></div>'
}
function print(d,track,mode){
  const rows=systems(d,track)
  const pages=[],pageSize=7,total=Math.ceil(rows.length/pageSize)
  let i=0
  for(let k=0;k<total;k++){
    const filling=rows.length-i
    const count=Math.min(pageSize,k===total-2?Math.max(5,filling-4):filling)
    const chords=k===total-1?chordSheet(d,pageSize-count):''
    pages.push('<section class="printPage"><h2><span style="float:right;color:#a47029;font-size:14px">弦境  /  '+(1+k)+' · '+total+'</span>'+xml(d.title)+'</h2><p>'+xml(header(d,mode))+'</p>'+
      rows.slice(i,i+count).map(r=>INST.kind==='drums'?drumRow(d,r,mode):svgRow(d,r)).join('')+chords+'</section>')
    i+=count
  }
  document.querySelector('#printout').innerHTML=pages.join('')
  return ''
}
function txt(d,track,mode){
  if(INST.kind==='drums'){
    const rows=[d.title,header(d,mode),'每格为十六分音符，重击用大写，细节见本节实际时间与力度。']
    for(const {a,b,num,notes,segs} of bars(d,track)){
      rows.push('',(num?'#'+num:'起拍')+'   '+fmt(a,true)+'   '+(segs[0]?.name||''))
      for(const p of drumLanes(mode)){
        const grid=Array(Math.max(1,Math.round((b-a)*d.bpm/15))).fill('-')
        for(const e of notes)for(const n of e.notes)if(n.k===p.k){
          const j=clamp(Math.round((e.t-a)*d.bpm/15),0,grid.length-1)
          grid[j]=grid[j]!=='-'?'+':p.metal?n.v>=.72?'X':'x':n.v>=.72?'O':'o'
        }
        rows.push(p.abbr+' |'+grid.join('').replace(/(.{4})/g,'$1|')+'  '+p.name)
      }
      for(const e of notes)rows.push(e.t.toFixed(4)+'s  '+e.notes.map(n=>DRUM[n.k].abbr+' '+Math.round(100*n.v)+'%').join(' / '))
    }
    return rows.join('\r\n')
  }
  const keys=INST.kind==='keys',lines_=keys?2:STRINGS
  const rows=[d.title,'弦境  FretFlow   /   '+header(d,mode),'',keys?'上行右手、下行左手，音名后的数字是指法。':INST.kind==='bow'?'由上到下为 E A D G 弦，数字为左手指法，0 表示空弦。':'由上到下为 1 至 '+STRINGS+' 弦，0 表示空弦。品位从变调夹起算。','']
  for(const {a,b,notes,chords,num,segs} of bars(d,track)){
    if(segs.length)rows.push('〈 '+segs.map(s=>s.name).join(' · ')+' 〉')
    rows.push((num?'#'+num:'起拍')+'  '+fmt(a,true)+'    '+(chords.length?chords:[d.chords[floorIdx(d.chords,a)]]).map(c=>ns(d,c)).join('   →   '))
    if(keys){
      for(const h of ['R','L'])rows.push((h==='R'?'右 ':'左 ')+notes.filter(e=>e.notes.some(n=>n.h===h)).map(e=>e.notes.filter(n=>n.h===h).map(n=>pitch(n.k)+(n.finger?'('+n.finger+')':'')).join('+')).join('  '))
      rows.push('');continue
    }
    const lines=Array.from({length:lines_+1},(_,i)=>(i?pitch(OPEN[i]+d.capo,false):'').padEnd(2)+(i?'|':' '))
    let col=0
    for(const e of notes){
      const at=Math.max(col,Math.round((e.t-a)/(b-a)*d.meter*12))
      for(let s=1;s<=lines_;s++){
        const n=e.notes.find(n=>n.s===s)
        lines[s]+='-'.repeat(at-col)+(n?String(INST.kind==='bow'?n.finger??0:n.f):'').padEnd(3,'-')
      }
      lines[0]+=' '.repeat(at-col)+(e.tech||'').padEnd(3)
      col=at+3
    }
    rows.push(...lines.map((l,i)=>i?l.padEnd(Math.max(d.meter*12+3,col+3),'-')+'|':l.trimEnd()),'')
  }
  return rows.join('\r\n')
}
function midiFile(d,track){
  const word=n=>[n>>8&255,n&255],long=n=>[...word(n>>>16),...word(n)]
  const varLen=n=>{const a=[n&127];while(n>>>=7)a.unshift(n&127|128);return a}
  const ascii=s=>[...new TextEncoder().encode(s)]
  const tempo=Math.round(6e7/d.bpm),tick=t=>Math.max(0,Math.round(t*d.bpm/60*ppq))
  const events=[],last={}
  const add=(t,priority,data)=>{const e={t,priority,data};events.push(e);return e}
  add(0,-3,[255,81,3,tempo>>16&255,...word(tempo)])
  add(0,-3,[255,88,4,d.meter,2,24,8])
  for(const s of d.segments){
    const label=ascii(s.name)
    add(tick(s.t),-1,[255,6,...varLen(label.length),...label])
  }
  const drums=INST.kind==='drums'
  if(!drums)for(let s=0;s<Math.max(2,STRINGS);s++)add(0,-2,[192+s,INST.midi])
  for(const e of track){
    for(const n of e.notes){
      const s=drums?9:n.k!=null?(n.h==='L'?1:0):n.s-1,p=midi(n,d.capo),voice=n.k!=null?s+'-'+p:s
      const start=tick(e.t),dur=e.tech==='×'?.075:n.d||.45
      const end=Math.max(start+1,tick(Math.min(d.duration,e.t+dur)))
      if(last[voice])last[voice].t=Math.min(last[voice].t,start)
      add(start,1,[144+s,p,clamp(Math.round((n.v??88/127)*127),1,127)])
      last[voice]=add(end,0,[128+s,p,0])
    }
  }
  events.sort((a,b)=>a.t-b.t||a.priority-b.priority)
  let data=[],prev=0
  for(const e of events){data.push(...varLen(e.t-prev),...e.data);prev=e.t}
  data.push(...varLen(Math.max(0,tick(d.duration)-prev)),255,47,0)
  const a=[...ascii('MThd'),...long(6),...word(0),...word(1),...word(ppq),...ascii('MTrk'),...long(data.length)].concat(data)
  let bin=''
  for(let i=0;i<a.length;i+=12000)bin+=String.fromCharCode(...a.slice(i,i+12000))
  return btoa(bin)
}


function kitInstruments(){
  const id=p=>'P1-I'+p.k
  return '<part-list><score-part id="P1"><part-name>Drum Kit</part-name>'+
    DRUMS.map(p=>'<score-instrument id="'+id(p)+'"><instrument-name>'+p.name+'</instrument-name></score-instrument>').join('')+
    DRUMS.map(p=>'<midi-instrument id="'+id(p)+'"><midi-channel>10</midi-channel><midi-unpitched>'+(p.k+1)+'</midi-unpitched></midi-instrument>').join('')+
    '</score-part></part-list><part id="P1">'
}
function musicxml(d,track){
  const drums=INST.kind==='drums'
  const keys=INST.kind==='keys',bow=INST.kind==='bow'
  const out=['<?xml version="1.0" encoding="UTF-8"?>','<score-partwise version="4.0"><work><work-title>'+xml(d.title)+'</work-title></work>',
    drums?kitInstruments():'<part-list><score-part id="P1"><part-name>'+xml(INST.en)+'</part-name><score-instrument id="P1-I1"><instrument-name>'+xml(INST.en)+'</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>'+(INST.midi+1)+'</midi-program></midi-instrument></score-part></part-list><part id="P1">']
  function spell(p,prefix=''){
    const pc=pitch(p,false),alter=pc.length===1?'':pc[1]==='#'?1:-1
    return '<'+prefix+'step>'+pc[0]+'</'+prefix+'step>'+(alter?'<'+prefix+'alter>'+alter+'</'+prefix+'alter>':'')+'<'+prefix+'octave>'+Math.floor(p/12-1)+'</'+prefix+'octave>'
  }
  const measures=bars(d,track)
  measures.forEach(({a,b,num,notes,chords,segs},idx)=>{
    const tick=t=>Math.round((t-a)*ppq*d.bpm/60)
    const len=Math.max(1,tick(b))
    out.push('<measure number="'+(num||'0-'+(idx+1))+'"'+(len!==ppq*d.meter?' implicit="yes"':'')+'>')
    if(!idx){
      out.push('<attributes><divisions>'+ppq+'</divisions><time><beats>'+d.meter+'</beats><beat-type>4</beat-type></time>')
      if(drums)out.push('<clef><sign>percussion</sign><line>2</line></clef>')
      else if(keys)out.push('<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>')
      else if(bow)out.push('<clef><sign>G</sign><line>2</line></clef>')
      else{
        out.push('<clef><sign>TAB</sign><line>5</line></clef><staff-details><staff-lines>'+STRINGS+'</staff-lines>')
        for(let i=1;i<=STRINGS;i++)out.push('<staff-tuning line="'+i+'">'+spell(OPEN[STRINGS+1-i],'tuning-')+'</staff-tuning>')
        if(d.capo)out.push('<capo>'+d.capo+'</capo>')
        out.push('</staff-details>')
      }
      out.push('</attributes><direction><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>'+d.bpm+'</per-minute></metronome></direction-type><sound tempo="'+d.bpm+'"/></direction>')
    }
    for(const s of drums?segs:[...segs,...chords])out.push('<direction placement="above"><direction-type><words>'+xml(s.name&&s.c!=null?ns(d,s):s.name)+'</words></direction-type><offset>'+Math.max(0,tick(s.t))+'</offset></direction>')
    const voice=(events,v,staff)=>{
      let cursor=0
      const move=duration=>{if(duration>0)out.push('<forward><duration>'+duration+'</duration>'+(staff?'<staff>'+staff+'</staff>':'')+'</forward>')}
      if(!events.length){out.push('<note><rest measure="yes"/><duration>'+len+'</duration><voice>'+v+'</voice>'+(staff?'<staff>'+staff+'</staff>':'')+'</note>');return}
      events.forEach((e,i)=>{
        const t=clamp(tick(e.t),cursor,len-1)
        move(t-cursor)
        const maxTime=i+1<events.length?Math.min(len,tick(events[i+1].t)):len
        const dur=drums?Math.max(1,maxTime-t):clamp(Math.round(Math.max(...e.notes.map(n=>n.d||.45))*ppq*d.bpm/60),1,Math.max(1,maxTime-t))
        e.notes.forEach((n,k)=>{
          if(drums){
            const p=DRUM[n.k]
            out.push('<note dynamics="'+Math.round(n.v*12700/90)+'">'+(k?'<chord/>':'')+
              '<unpitched><display-step>'+p.staff[0]+'</display-step><display-octave>'+p.staff[1]+'</display-octave></unpitched>'+
              '<duration>'+dur+'</duration><instrument id="P1-I'+p.k+'"/><voice>1</voice>'+
              (p.metal?'<notehead>'+(p.k===46?'circle-x':'x')+'</notehead>':'')+'</note>')
            return
          }
          const tech=keys?(n.finger?'<notations><technical><fingering>'+n.finger+'</fingering></technical></notations>':''):
            bow?(n.finger!=null?'<notations><technical><fingering>'+n.finger+'</fingering><string>'+n.s+'</string></technical></notations>':''):
            '<notations><technical><string>'+n.s+'</string><fret>'+n.f+'</fret>'+(n.finger?'<fingering>'+n.finger+'</fingering>':'')+'</technical></notations>'
          out.push('<note>'+(k?'<chord/>':'')+'<pitch>'+spell(midi(n,d.capo))+'</pitch><duration>'+dur+'</duration><voice>'+v+'</voice>'+(staff?'<staff>'+staff+'</staff>':'')+tech+'</note>')
        })
        cursor=t+dur
      })
      move(len-cursor)
    }
    if(keys){
      const part=h=>notes.map(e=>({...e,notes:e.notes.filter(n=>n.h===h)})).filter(e=>e.notes.length)
      voice(part('R'),1,1)
      out.push('<backup><duration>'+len+'</duration></backup>')
      voice(part('L'),2,2)
    }else voice(notes,1,0)
    out.push('</measure>')
  })
  return out.join('\n')+'\n</part></score-partwise>'
}
export function exportScore(kind,d,track,mode){
  if(kind==='fretflow')return JSON.stringify(d)
  if(kind==='txt')return txt(d,track,mode)
  if(kind==='mid')return midiFile(d,track)
  if(kind==='pdf')return print(d,track,mode)
  if(kind==='musicxml')return musicxml(d,track)
  return ''
}

