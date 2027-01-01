import { spawn } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'

const url = 'http://127.0.0.1:' + Number(process.env.PORT || 5186)
async function ready() {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(1500), redirect: 'error' })
    if (res.ok && (await res.text()).includes('<title>KSAgent')) return true
    throw new Error('This port is occupied by another application. Set a different PORT in .env.')
  } catch (e) {
    if (e.cause?.code === 'ECONNREFUSED') return false
    throw e
  }
}
if (!(await ready())) {
  await import('./server.mjs')
  await delay(500)
  if (!(await ready())) throw new Error('Could not open KSAgent at ' + url)
  console.log('Keep this terminal open while using KSAgent. Press Ctrl+C to stop.')
}
console.log(url)
if (process.platform === 'win32')
  spawn('rundll32.exe', ['url.dll,FileProtocolHandler', url], {
    windowsHide: true,
    stdio: 'ignore',
  }).unref()
