// Tiny CDP driver: node cdp.mjs <url> <width> <height> <waitExpr> [shot.png] [evalAfter]
const [,, url, w, h, waitExpr, shot, after] = process.argv
const list = await (await fetch('http://127.0.0.1:9333/json/list')).json()
const page = list.find(t => t.type === 'page')
const ws = new WebSocket(page.webSocketDebuggerUrl)
let n = 0; const pending = new Map()
const call = (method, params = {}) => new Promise((ok, no) => { const id = ++n; pending.set(id, { ok, no }); ws.send(JSON.stringify({ id, method, params })) })
ws.onmessage = e => {
  const m = JSON.parse(e.data)
  if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); if (m.error) p.no(Error(m.error.message)); else p.ok(m.result) }
  else if (m.method === 'Runtime.consoleAPICalled') console.error('console:', m.params.args.map(a => a.value ?? a.description).join(' '))
  else if (m.method === 'Runtime.exceptionThrown') console.error('exception:', m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text)
}
await new Promise(r => ws.onopen = r)
await call('Runtime.enable')
await call('Emulation.setDeviceMetricsOverride', { width: +w, height: +h, deviceScaleFactor: 1, mobile: false, screenWidth: +w, screenHeight: +h })
await call('Page.enable')
await call('Page.navigate', { url })
const ev = async x => (await call('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true })).result.value
for (let i = 0; i < 120; i++) { await new Promise(r => setTimeout(r, 500)); try { if (await ev(waitExpr)) break } catch {} }
if (after) console.log(await ev(after))
if (shot && shot !== '-') { const r = await call('Page.captureScreenshot', { format: 'png' }); (await import('fs')).writeFileSync(shot, Buffer.from(r.data, 'base64')) }
ws.close()
