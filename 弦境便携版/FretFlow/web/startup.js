'use strict'
window.send=(type,data={},extra)=> {
  const msg=JSON.stringify({type,...data})
  if(extra)chrome.webview.postMessageWithAdditionalObjects(msg,extra)
  else chrome.webview.postMessage(msg)
}
window.addEventListener('error',e=>send('log',{message:[e.message,e.filename,e.lineno,e.colno,e.error?.stack].join(' ')}))
window.addEventListener('unhandledrejection',e=>send('log',{message:e.reason?.stack||String(e.reason)}))
