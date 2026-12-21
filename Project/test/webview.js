(async()=>{
 const sleep=ms=>new Promise(r=>setTimeout(r,ms)),note=[],sel=s=>document.querySelector(s)
 const msg=(type,data={})=>chrome.webview.postMessage(JSON.stringify({type,...data}))
 const wait=async (fn,time=10000)=>{let t=Date.now();while(!fn()){if(Date.now()-t>time)throw Error('Timeout: '+String(fn));await sleep(30)}}
 const click=(s)=>{const el=sel(s.startsWith('!')?'[data-do="'+s.slice(1)+'"]':s);if(!el)throw Error('No '+s);el.click();return el}
 const input=(s,v,evt='input')=>{let el=sel(s);el.value=v;el.dispatchEvent(new Event(evt,{bubbles:true}))}
 const key=(key,props={})=>document.body.dispatchEvent(new KeyboardEvent('keydown',{key,code:key===' '?'Space':key,bubbles:true,...props}))
 const check=(b,label)=>{if(!b)throw Error('Failed: '+label);note.push(label)}
 const queue=[]
 chrome.webview.addEventListener('message',e=>queue.push(e.data))
 const shot=async(name,delay=160)=>{await sleep(delay);const start=queue.length;msg('shot',{name});await wait(()=>queue.slice(start).some(x=>x.type==='captured'&&x.name===name))}
 try{
 await wait(()=>window.lab?.doc&&lab.neck?.el.dataset.render,5500)
 await document.fonts.ready
 //BODY
 }catch(e){note.push([String(e),e.stack,(document.querySelector('#modal')?.innerText||'').slice(0,250)]);await shot("fail")}
 msg('qaResult',{content:JSON.stringify(note)})
 await sleep(85);msg('quit')
})()
