lab.study(3);lab.applyMode('strum')
lab.player.volume(0)
check(lab.neck.el.dataset.render==='sculta','三维渲染就绪')
for (const [w,h] of [[865,558],[1024,625],[1280,720],[1440,900],[1536,960]]){
  let ratio=devicePixelRatio
  msg('qaSize',{width:Math.round(w*ratio),height:Math.round(h*ratio)})
  await wait(()=>Math.abs(innerWidth-w)<3&&Math.abs(innerHeight-h)<3)
  await shot('size'+w,305)
  const inspect=(root)=>{
   const r=sel(root).getBoundingClientRect()
   return [...sel(root).querySelectorAll('button, input')].filter(el=>el.offsetWidth).filter(el=>{
     const e=el.getBoundingClientRect();return e.left<r.left-1||e.right>r.right+1||e.top<r.top-1||e.bottom>r.bottom+1
   }).map(el=>el.dataset.do||el.id||'button')
  }
  const excess=['#topbar','#hero','#sheet','footer'].map(inspect)
  check(!excess.flat().length,`${w}×${h} 工具栏均在窗口内`);note.push([w,h,ratio,excess,sel('#stage').clientHeight,sel('#tab').clientHeight,document.body.scrollHeight])
  if(w<1290){
    click('!practice');await shot('phrase'+w);click('!hide')
    click('!library');await shot('library'+w);click('!dismiss')
    click('!edit');lab.selectNote(0,5);await shot('note'+w);click('!hide');click('!edit')
    click('!chord');await shot('grip'+w);click('!hide')
  }
}
click('!exhibit');await shot('model',580);click('!separate');await shot('separated',1150);click('!wire');await shot('mesh',360);click('!dismiss')
check(!sel('#entire')||!sel('#modal').open,'退出三维浏览')
