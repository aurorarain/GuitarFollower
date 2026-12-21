// First run: find the update, reject a corrupted download, stage a good one.
const step=@STEP@
const states=()=>queue.filter(m=>m.type==='update').map(m=>m.info?.state||m.state)
if(step===1){
  await wait(()=>lab.appVersion==='2.1.0')
  click('!help');click('!update')
  await wait(()=>states().includes('available'),15000)
  check(lab.updateInfo.changed===3&&lab.updateInfo.version==='2.1.1','发现 2.1.1，3 个文件有变化')
  await shot('update-available',200)
  click('!updateDownload')
  await wait(()=>states().includes('error'),15000)
  check(sel('#modal').textContent.includes('校验失败'),'损坏的更新包被拒绝')
  click('!updateCheck');await wait(()=>states().filter(s=>s==='available').length>=2,15000)
  click('!updateDownload')
  await wait(()=>states().includes('ready'),15000)
  await shot('update-ready',200)
  check(!!sel('[data-do=updateRestart]'),'下载校验完成，提示重启')
}else{
  // Second run: the launcher has applied the staged files before the page opened.
  await wait(()=>lab.appVersion==='2.1.1',8000)
  await wait(()=>sel('#toast').textContent.includes('已更新到弦境 2.1.1'),8000)
  check(true,'重启后提示已更新')
}
