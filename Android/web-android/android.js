// 弦境 FretFlow · 安卓精简版的“外壳”。
// 电脑版由 C# 外壳通过 chrome.webview 收发消息；这里用同样的消息协议在页面内实现：
// 曲库存在 IndexedDB，导入弦境工程（.fretflow）或 score.json，导出交给安卓原生层保存到「下载/弦境」。
// 不含离线自动识别（音频扒谱）、AI 校对和软件内更新。
'use strict'
;(()=>{
const A=window.FretFlowAndroid||null
const VERSION='2.2.0 安卓精简版'
const RELEASES='https://github.com/aurorarain/GuitarFollower/releases/latest'
const STEMS=['original.mp3','guitar.mp3','backing.mp3']
const AUDIO=/\.(mp3|mp4|m4a|m4v|wav|aac|flac|wma|webm|mov|mkv|avi|ogg|opus|aiff?|ape|flv|3gp|amr)$/i
const listeners=[]
const post=m=>setTimeout(()=>listeners.forEach(f=>{try{f({data:m})}catch(e){console.error(e)}}),0)

// ---------- viewport: use a two-row phone layout in portrait ----------
let win=null   // real window size in dp from the Android side (split screen, floating window)
window.ffFit=(w,h)=>{if(w>0&&h>0){win=[w,h];fit()}}
function fit(){
  const meta=document.querySelector('meta[name=viewport]')
  if(!meta)return
  if(!win&&A&&A.size){const s=String(A.size()).split(',').map(Number);if(s[0]>0&&s[1]>0)win=s}
  const [sw,sh]=win||[screen.width,screen.height],portrait=sh>=sw
  const [minW,minH]=portrait?(sh>=sw*1.35&&sw<620?[608,1010]:[800,1080]):[980,600]
  const s=Math.min(sw/minW,sh/minH,1)
  meta.setAttribute('content','width='+Math.round(sw/s)+', user-scalable=no')
}
fit()
addEventListener('orientationchange',()=>setTimeout(fit,150))
addEventListener('resize',()=>{clearTimeout(fit.t);fit.t=setTimeout(fit,150)})

// ---------- storage ----------
let dbp
const db=()=>dbp||(dbp=new Promise((ok,no)=>{
  const r=indexedDB.open('fretflow',1)
  r.onupgradeneeded=()=>{const d=r.result;d.createObjectStore('songs',{keyPath:'id'});d.createObjectStore('files')}
  r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)
}))
async function tx(store,mode,fn){
  const d=await db()
  return new Promise((ok,no)=>{
    const t=d.transaction(store,mode),r=fn(t.objectStore(store));let out
    if(r)r.onsuccess=()=>{out=r.result}
    t.oncomplete=()=>ok(out);t.onerror=()=>no(t.error);t.onabort=()=>no(t.error)
  })
}
const getSong=id=>tx('songs','readonly',s=>s.get(id))
const putSong=v=>tx('songs','readwrite',s=>s.put(v))
const allSongs=()=>tx('songs','readonly',s=>s.getAll())
const getFile=k=>tx('files','readonly',s=>s.get(k))
const putFile=(k,b)=>tx('files','readwrite',s=>s.put(b,k))
const newId=()=>(crypto.randomUUID?crypto.randomUUID():String(Date.now())+Math.random()).replace(/[^0-9a-f]/gi,'').slice(0,32)
const stamp=()=>{const d=new Date(),p=n=>String(n).padStart(2,'0');return d.getFullYear()+'.'+p(d.getMonth()+1)+'.'+p(d.getDate())+' '+p(d.getHours())+':'+p(d.getMinutes())}
const safe=n=>(String(n||'').replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_').trim().replace(/^\.+|\.+$/g,'').slice(0,80))||'FretFlow'

// Recorded parts of imported projects are served from IndexedDB in place of the desktop's local host.
const AUDIO_HOST='https://audio.fretflow.local/'
const realFetch=window.fetch.bind(window)
window.fetch=async(input,init)=>{
  const url=typeof input==='string'?input:input?.url||''
  if(url.startsWith(AUDIO_HOST)){
    const [id,file]=url.slice(AUDIO_HOST.length).split('/')
    const b=await getFile(id+'/'+file).catch(()=>null)
    return b?new Response(b,{status:200,headers:{'Content-Type':'audio/mpeg'}}):new Response('',{status:404})
  }
  return realFetch(input,init)
}

// ---------- zip ----------
const CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})()
function crc32(u8){let c=0xFFFFFFFF;for(let i=0;i<u8.length;i++)c=CRC[(c^u8[i])&255]^(c>>>8);return (c^0xFFFFFFFF)>>>0}
async function unzip(u8,wanted){
  const v=new DataView(u8.buffer,u8.byteOffset,u8.byteLength)
  let e=-1
  for(let i=u8.length-22;i>=Math.max(0,u8.length-65558);i--)if(v.getUint32(i,true)===0x06054b50){e=i;break}
  if(e<0)throw Error('不是有效的弦境工程文件。')
  const count=v.getUint16(e+10,true);let p=v.getUint32(e+16,true)
  const out={},dec=new TextDecoder()
  for(let k=0;k<count;k++){
    if(v.getUint32(p,true)!==0x02014b50)throw Error('工程文件已损坏。')
    const crc=v.getUint32(p+16,true),method=v.getUint16(p+10,true),csize=v.getUint32(p+20,true),usize=v.getUint32(p+24,true)
    const nl=v.getUint16(p+28,true),el=v.getUint16(p+30,true),cl=v.getUint16(p+32,true),lho=v.getUint32(p+42,true)
    const name=dec.decode(u8.subarray(p+46,p+46+nl))
    p+=46+nl+el+cl
    if(!wanted.includes(name))continue
    if(usize>(name==='score.json'?16777216:134217728))throw Error('工程内的文件过大。')
    const start=lho+30+v.getUint16(lho+26,true)+v.getUint16(lho+28,true)
    const raw=u8.subarray(start,start+csize)
    if(method===0)out[name]=raw
    else if(method===8)out[name]=new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer())
    else throw Error('不支持这种压缩方式的工程文件。')
    if(out[name].length!==usize||crc32(out[name])!==crc)throw Error('工程文件已损坏，请重新导出。')
  }
  return out
}
function zip(entries){
  const enc=new TextEncoder(),parts=[],central=[];let off=0
  for(const {name,data} of entries){
    const n=enc.encode(name),crc=crc32(data),h=new DataView(new ArrayBuffer(30))
    h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x0800,true);h.setUint16(8,0,true)
    h.setUint16(10,0,true);h.setUint16(12,0x21,true);h.setUint32(14,crc,true);h.setUint32(18,data.length,true);h.setUint32(22,data.length,true)
    h.setUint16(26,n.length,true);h.setUint16(28,0,true)
    parts.push(new Uint8Array(h.buffer),n,data)
    const c=new DataView(new ArrayBuffer(46))
    c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x0800,true);c.setUint16(10,0,true)
    c.setUint16(12,0,true);c.setUint16(14,0x21,true);c.setUint32(16,crc,true);c.setUint32(20,data.length,true);c.setUint32(24,data.length,true)
    c.setUint16(28,n.length,true);c.setUint32(42,off,true)
    central.push(new Uint8Array(c.buffer),n)
    off+=30+n.length+data.length
  }
  const size=central.reduce((a,b)=>a+b.length,0),end=new DataView(new ArrayBuffer(22))
  end.setUint32(0,0x06054b50,true);end.setUint16(8,entries.length,true);end.setUint16(10,entries.length,true)
  end.setUint32(12,size,true);end.setUint32(16,off,true)
  const all=[...parts,...central,new Uint8Array(end.buffer)],u8=new Uint8Array(all.reduce((a,b)=>a+b.length,0))
  let q=0;for(const b of all){u8.set(b,q);q+=b.length}
  return u8
}

// ---------- import ----------
function checkScore(text){
  let d
  try{d=JSON.parse(text)}catch{throw Error('无法读取这个文件。请导入电脑版弦境导出的「弦境工程 .fretflow」。')}
  const ok=d&&d.version===1&&d.duration>0&&d.duration<=1201&&d.bpm>=20&&d.bpm<=360&&Array.isArray(d.notes)&&Array.isArray(d.segments)&&Array.isArray(d.chords)
  if(!ok)throw Error('无法识别此版本的弦境工程。')
  return d
}
async function importBytes(name,u8){
  if(AUDIO.test(name)){notice(true);post({type:'dismiss'});return null}
  let text,files={}
  if(u8[0]===0x50&&u8[1]===0x4b){
    files=await unzip(u8,['score.json',...STEMS])
    if(!files['score.json'])throw Error('工程里没有谱面（score.json）。')
    text=new TextDecoder().decode(files['score.json'])
  }else text=new TextDecoder().decode(u8)
  const d=checkScore(text),id=newId()
  const {validDoc}=await import('./music.js')
  if(!validDoc(d))throw Error('谱面不完整，请检查音符或鼓号后重新导入。')
  for(const s of STEMS)if(files[s])await putFile(id+'/'+s,new Blob([files[s]],{type:'audio/mpeg'}))
  await putSong({id,score:text,archived:false,time:Date.now(),
    meta:{id,title:d.title||safe(name),bpm:d.bpm,duration:d.duration,instrument:d.instrument||'guitar',saved:stamp()}})
  post({type:'score',id,data:text})
  return id
}
function choose(){
  const input=document.createElement('input')
  input.type='file'
  input.style.display='none'
  document.body.appendChild(input)
  input.addEventListener('change',async()=>{
    const f=input.files[0];input.remove()
    if(!f)return post({type:'dismiss'})
    try{await importBytes(f.name,new Uint8Array(await f.arrayBuffer()))}
    catch(e){post({type:'error',message:e.message||String(e)})}
  })
  input.addEventListener('cancel',()=>{input.remove();post({type:'dismiss'})})
  input.click()
}

// ---------- library ----------
async function list(archived){
  const songs=(await allSongs()).filter(s=>!!s.archived===archived).sort((a,b)=>b.time-a.time).map(s=>s.meta)
  post({type:'library',songs,archived})
}
async function load(id){
  const s=await getSong(id)
  if(!s)post({type:'missing'})
  else post({type:'score',id:s.id,data:s.score})
}

// ---------- export ----------
function b64(u8){let s='';for(let i=0;i<u8.length;i+=32768)s+=String.fromCharCode.apply(null,u8.subarray(i,i+32768));return btoa(s)}
function saveBytes(name,u8){
  if(!A){
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([u8]));a.download=name;a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),4000);return name
  }
  const err=A.begin(name)
  if(err)throw Error(err)
  const step=786432
  for(let i=0;i<u8.length;i+=step)if(!A.chunk(b64(u8.subarray(i,i+step)))){A.end();throw Error('保存失败，手机空间可能不足。')}
  return A.end()
}
const KIND={original:'原声',guitar:'分轨',backing:'伴奏'}
async function exportDoc(m){
  const enc=new TextEncoder(),title=safe(m.title)
  try{
    let where
    if(m.format==='fretflow'){
      const entries=[{name:'score.json',data:enc.encode(m.content)}]
      if(m.id&&m.id!=='demo')for(const s of STEMS){const b=await getFile(m.id+'/'+s);if(b)entries.push({name:s,data:new Uint8Array(await b.arrayBuffer())})}
      where=saveBytes(title+'.fretflow',zip(entries))
    }else if(m.format==='txt'){
      const body=enc.encode(m.content),u8=new Uint8Array(body.length+3);u8.set([0xEF,0xBB,0xBF]);u8.set(body,3)
      where=saveBytes(title+'.txt',u8)
    }else if(m.format==='musicxml')where=saveBytes(title+'.musicxml',enc.encode(m.content))
    else if(m.format==='mid')where=saveBytes(title+'.mid',Uint8Array.from(atob(m.content),c=>c.charCodeAt(0)))
    else if(m.format==='pdf'){
      if(A){window.ffPrinted=()=>post({type:'exported',ok:false});A.print(title);return}
      window.print();post({type:'exported',ok:false});return
    }else if(KIND[m.format]){
      const b=await getFile(m.id+'/'+m.format+'.mp3')
      if(!b)throw Error('这首曲子没有'+KIND[m.format]+'录音。')
      where=saveBytes(title+' - '+KIND[m.format]+'.mp3',new Uint8Array(await b.arrayBuffer()))
    }else return
    post({type:'exported',ok:true,filename:where})
  }catch(e){post({type:'exported',ok:false});post({type:'error',message:e.message||String(e)})}
}

// ---------- host messages ----------
let fullscreen=false
async function handle(m){
  switch(m.type){
    case 'ready':
      post({type:'version',local:VERSION})
      post({type:'window',maximized:false,fullscreen:false})
      if(m.id&&m.id!=='demo'){const s=await getSong(m.id);if(s&&!s.archived){post({type:'score',id:s.id,data:s.score});break}}
      post({type:'missing'});break
    case 'open':await load(m.id);break
    case 'save':
      if(m.id&&m.id!=='demo'){
        const s=await getSong(m.id)
        if(s){s.score=m.content;s.time=Date.now();s.meta={id:m.id,title:m.title,bpm:m.bpm,duration:m.duration,instrument:m.instrument,saved:stamp()};await putSong(s)}
      }
      post({type:'saved',id:m.id});break
    case 'library':await list(m.view==='archive');break
    case 'archive':case 'restore':{
      const s=await getSong(m.id);if(s){s.archived=m.type==='archive';s.time=Date.now();await putSong(s)}
      await list(false);break
    }
    case 'pick':choose();break
    case 'drop':case 'analyze':notice(true);post({type:'dismiss'});break
    case 'cancel':post({type:'cancelled'});break
    case 'export':await exportDoc(m);break
    case 'aiStatus':post({type:'aiStatus',configured:false});break
    case 'aiSave':case 'aiAsk':
      post({type:'aiStatus',configured:false})
      post({type:'error',message:'安卓精简版暂不支持 AI 校对。'});break
    case 'updateCheck':
      // The app itself stays offline: the release page opens in the phone's browser.
      if(!m.quiet)post({type:'update',info:{state:'manual',message:'安卓精简版不在应用内下载更新。点「打开发布页」查看有没有新版本，下载其中的安卓压缩包，解压后安装 APK 即可覆盖旧版本。',page:RELEASES}})
      break
    case 'openRelease':if(A&&m.url)A.openUrl(m.url);break
    case 'full':fullscreen=!fullscreen;post({type:'window',maximized:false,fullscreen});break
    case 'close':case 'quit':if(A)A.exit();break
    case 'log':console.log('[FretFlow]',m.message);break
  }
}
window.chrome=window.chrome||{}
window.chrome.webview={
  postMessage:s=>{let m;try{m=typeof s==='string'?JSON.parse(s):s}catch{return}handle(m).catch(e=>{console.error(e);post({type:'error',message:e.message||String(e)})})},
  postMessageWithAdditionalObjects:s=>window.chrome.webview.postMessage(s),
  addEventListener:(t,f)=>{if(t==='message')listeners.push(f)},
  removeEventListener:(t,f)=>{const i=listeners.indexOf(f);if(i>=0)listeners.splice(i,1)}
}

// ---------- the lite notice ----------
function notice(audio){
  let el=document.getElementById('ffNotice')
  if(!el){el=document.createElement('div');el.id='ffNotice';document.body.appendChild(el)}
  el.innerHTML='<div class="ffCard" role="dialog" aria-modal="true">'+
    '<h2>'+(audio?'安卓精简版不支持离线自动识别':'弦境 · 安卓精简版')+'</h2>'+
    (audio?'<p>手机上不能把音频或视频自动扒成谱。请在电脑版弦境扒好后，用「导出 → 弦境工程」得到 <b>.fretflow</b> 文件，传到手机上再导入。</p>':'')+
    '<ul>'+
    '<li><b>可以用</b>：内置曲目、吉他 / 钢琴 / 小提琴 / 尤克里里 / 架子鼓，鼓垫点按跟练无需麦克风、慢速与循环练习、节拍器、听弹跟练（需要麦克风权限）、改谱和导出。</li>'+
    '<li><b>导入谱子</b>：支持电脑版导出的弦境工程 <b>.fretflow</b>（里面的原声和分轨会一起导入）和谱面 <b>score.json</b>。</li>'+
    '<li><b>不支持离线自动识别</b>：手机的算力和电量不适合在本机运行分离和识谱模型。如果需要的人多，以后会接入 AI 在线识别。</li>'+
    '<li><b>小窗和后台</b>：支持分屏、小窗（拖动边缘调整大小）；播放时切到别的应用或锁屏会继续播放，通知栏可以暂停。听弹跟练在后台会关闭麦克风。</li>'+
    '<li><b>更新</b>：点「?」→「检查更新」→「打开发布页」会在手机浏览器里打开 GitHub 发布页，下载新版本覆盖安装即可，应用本身不联网。</li>'+
    '<li><b>暂不支持</b>：AI 校对、应用内自动下载更新。</li>'+
    '</ul><div class="ffBtns"><button type="button" id="ffOk">知道了</button></div></div>'
  el.hidden=false
  el.querySelector('#ffOk').onclick=()=>{el.hidden=true;localStorage.setItem('ffLiteSeen','1')}
}
window.ffPause=()=>{const b=document.getElementById('play');if(b&&b.classList.contains('is-playing'))b.click()}
window.ffBack=()=>{
  const n=document.getElementById('ffNotice')
  if(n&&!n.hidden){n.hidden=true;return true}
  const pop=document.getElementById('float')
  if(document.querySelector('dialog[open]')||(pop&&!pop.hidden)){
    document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));return true
  }
  return false
}
function relabel(root){
  root.querySelectorAll('button[data-do=pick]').forEach(b=>{
    for(const n of b.childNodes)if(n.nodeType===3&&n.textContent.includes('导入'))n.textContent=n.textContent.replace(/导入扒谱|导入(?!谱子)/,'导入谱子')
    b.title='导入弦境工程（.fretflow）或 score.json · 不支持离线自动识别'
  })
}
document.addEventListener('DOMContentLoaded',()=>{
  document.documentElement.classList.add('android')
  relabel(document)
  const pick=document.querySelector('header button[data-do=pick], button[data-do=pick]')
  if(pick){
    const chip=document.createElement('button')
    chip.type='button';chip.className='ffLite';chip.innerHTML='精简版<span> · 不含离线识别</span>';chip.title='不支持离线自动识别，查看精简版说明'
    chip.addEventListener('click',e=>{e.stopPropagation();notice(false)})
    const group=pick.parentElement?.querySelector('[data-do=importOptions]')?pick.parentElement:pick
    group.after(chip)
  }
  const modal=document.querySelector('dialog')
  if(modal)new MutationObserver(()=>relabel(modal)).observe(modal,{childList:true,subtree:true})
  if(!localStorage.getItem('ffLiteSeen'))setTimeout(()=>notice(false),900)
  // tell the Android side when audio plays, so leaving the app keeps it going
  const play=document.getElementById('play')
  if(play&&A&&A.playing){
    let last=false
    new MutationObserver(()=>{const on=play.classList.contains('is-playing');if(on!==last){last=on;A.playing(on)}}).observe(play,{attributes:true,attributeFilter:['class']})
  }
})
// for the self-test page
window.__ffLite={unzip,zip,crc32,importBytes,getSong,getFile,allSongs,handle}
})()
