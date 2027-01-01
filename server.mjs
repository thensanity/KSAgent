import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { DatabaseSync } from 'node:sqlite'
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { change, chat, record, workspace, month, uid, initializeTools } from './src/workspace.mjs'
import { clean, check, plans } from './src/engine.mjs'
import { provider } from './services.mjs'

const port = Number(process.env.PORT || 5186)
const db = new DatabaseSync(process.env.KS_DB || 'ksagent.sqlite')
db.exec(`
  CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT UNIQUE,salt TEXT,hash BLOB,version INTEGER DEFAULT 0,data TEXT);
  CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,id TEXT,expires INTEGER);
  CREATE TABLE IF NOT EXISTS calls(day TEXT PRIMARY KEY,n INTEGER);
  DELETE FROM sessions WHERE expires<unixepoch()*1000;
  DELETE FROM users WHERE email IS NULL AND id NOT IN (SELECT id FROM sessions);
`)
const lookup = db.prepare('SELECT * FROM users WHERE id=?')
const service = provider()
const busy = new Set()
const hash = promisify(scrypt)
const authAttempts = []
const day = 86400000
const types = {
  html: 'text/html;charset=utf-8',
  css: 'text/css',
  js: 'text/javascript',
  svg: 'image/svg+xml',
  woff2: 'font/woff2',
  ico: 'image/x-icon',
}
function send(res, obj) {
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(obj))
}
function session(res, id, old) {
  const token = randomBytes(32).toString('hex')
  db.prepare('DELETE FROM sessions WHERE token=?').run(old)
  db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(token, id, Date.now() + 7 * day)
  res.setHeader('Set-Cookie', 'ks=' + token + '; HttpOnly; SameSite=Lax; Max-Age=604800; Path=/')
}
function createUser(email = null, salt = null, key = null) {
  const id = uid()
  db.prepare('INSERT INTO users(id,email,salt,hash,data) VALUES (?,?,?,?,?)').run(
    id,
    email,
    salt,
    key,
    JSON.stringify(workspace(!email))
  )
  return lookup.get(id)
}
async function api(req, res, origin) {
  check(
    req.method === 'POST' &&
      req.headers.origin === origin &&
      req.headers['content-type'] === 'application/json',
    'Please open KSAgent directly on this computer.'
  )
  let raw = ''
  req.setEncoding('utf8')
  for await (const chunk of req) {
    raw += chunk
    check(raw.length <= 2100000, 'Request too large.')
  }
  let p
  try {
    p = JSON.parse(raw)
  } catch {
    check(false, 'Invalid request.')
  }
  check(p && typeof p.op === 'string', 'Specify an operation.')
  const token = req.headers.cookie?.match(/(?:^|; )ks=([a-f0-9]{64})(?:;|$)/)?.[1] || ''
  const active = db.prepare('SELECT id FROM sessions WHERE token=? AND expires>?').get(token, Date.now())
  let user = active && lookup.get(active.id)
  if (['login', 'register'].includes(p.op)) {
    while (authAttempts[0] < Date.now() - 60000) authAttempts.shift()
    check(authAttempts.length < 16, 'Too many attempts. Try again in a minute.')
    authAttempts.push(Date.now())
    const email = clean(p.email, 180).toLowerCase()
    check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 'Enter a valid email address.')
    check(
      typeof p.password === 'string' && p.password.length >= 10 && p.password.length <= 128,
      'Use 10–128 characters for your password.'
    )
    const find = db.prepare('SELECT * FROM users WHERE email=?')
    const known = find.get(email)
    const salt = known?.salt || randomBytes(16).toString('hex')
    const key = await hash(p.password, salt, 64)
    if (p.op === 'login') {
      check(known && timingSafeEqual(known.hash, key), 'Check your email or password.')
      user = known
    } else {
      check(!find.get(email), 'That email is already in use.')
      user = createUser(email, salt, key)
    }
    session(res, user.id, token)
    p = { op: 'load' }
  }
  if (p.op === 'logout' || (!user && p.op === 'load')) {
    user = createUser()
    session(res, user.id, token)
    p = { op: 'load' }
  }
  check(user, 'Session expired. Reload to sign in.')
  const { id, email } = user
  check(!busy.has(id), 'Another request is running. Please retry shortly.')
  busy.add(id)
  try {
    const d = JSON.parse(user.data)
    const demo = !email
    initializeTools(d, demo)
    const cloud = service.ai && !demo && email === process.env.OPENAI_ACCOUNT_EMAIL?.trim().toLowerCase()
    const ollama =
      service.ollama && !demo && email === process.env.OLLAMA_ACCOUNT_EMAIL?.trim().toLowerCase()
    let version = user.version,
      url
    if (p.op !== 'load')
      check(
        p.version === version && p.idWorkspace === id,
        'The workspace has changed. Reload before continuing.'
      )
    if (d.month !== month()) {
      d.month = month()
      d.used = 0
    }
    // A local plan simulation must never act as a paid Stripe entitlement.
    if (!demo && service.billing && !d.subscription) d.plan = 'Starter'
    if (
      !demo &&
      d.subscription &&
      p.op !== 'refresh' &&
      p.op !== 'cancel' &&
      (!service.billing || Date.now() - d.checked > 300000)
    ) {
      d.plan = 'Starter'
      if (service.billing)
        try {
          await service.refresh(id, d)
        } catch {
          d.plan = 'Starter'
        }
    }
    if (p.op === 'plan') {
      check(
        demo || (!service.billing && !d.subscription && !d.checkout),
        'Use Stripe test checkout for this workspace.'
      )
      check(Object.hasOwn(plans, p.plan), 'Choose a valid plan.')
      d.plan = p.plan
      record(d, 'Sandbox plan changed', d.plan + ' · No payment taken')
    } else if (['checkout', 'refresh', 'cancel'].includes(p.op)) {
      check(!demo && service.billing, 'Set a Stripe test key and sign in first.')
      if (p.op === 'checkout') url = await service.checkout(id, origin, d)
      else {
        await service.refresh(id, d, p.op === 'cancel')
        record(d, 'Sandbox subscription checked', d.plan)
      }
    } else if (p.op === 'ollama') {
      check(
        ollama && d.used < plans[d.plan].runs,
        'An enabled local model and remaining runs are required.'
      )
      const q = clean(p.question, 1200)
      chat(d, q, await service.ask(d, q, 'ollama'), 'Ollama')
    } else if (p.op === 'cloud') {
      check(
        cloud && d.plan === 'Pro' && d.used < plans.Pro.runs,
        'A configured model and available Pro runs are required.'
      )
      const today = new Date().toISOString().slice(0, 10)
      const limit = Number(process.env.OPENAI_DAILY_LIMIT || 10)
      check(
        (db.prepare('SELECT n FROM calls WHERE day=?').get(today)?.n || 0) < limit,
        'Daily provider request limit reached.'
      )
      db.prepare('INSERT INTO calls VALUES(?,1) ON CONFLICT(day) DO UPDATE SET n=n+1').run(today)
      const q = clean(p.question, 1200)
      chat(d, q, await service.ask(d, q))
    } else if (p.op !== 'load') change(d, p)
    const next = JSON.stringify(d)
    if (user.data !== next) {
      check(
        db
          .prepare('UPDATE users SET data=?,version=version+1 WHERE id=? AND version=?')
          .run(next, id, version).changes === 1,
        'Please reload the workspace.'
      )
      version++
    }
    const { subscription, checkout, cycle, ...data } = d
    send(res, {
      idWorkspace: id,
      email,
      demo,
      version,
      data,
      url,
      cloud,
      ollama,
      stripe: !demo && service.billing,
      subscribed: !!subscription,
      pendingCheckout: !!checkout,
    })
  } finally {
    busy.delete(id)
  }
}
createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
  )
  res.setHeader('Referrer-Policy', 'no-referrer')
  try {
    check(['127.0.0.1:' + port, 'localhost:' + port].includes(req.headers.host), 'Invalid host.')
    const origin = 'http://' + req.headers.host
    const path = new URL(req.url, origin).pathname
    if (path === '/api') return await api(req, res, origin)
    const file = path === '/' ? 'index.html' : path.slice(1)
    if (!/^(?:index\.html|mark\.svg|assets\/[\w.-]+)$/.test(file)) {
      res.statusCode = 404
      return res.end()
    }
    const bytes = await readFile(new URL('./dist/' + file, import.meta.url))
    res.setHeader('Content-Type', types[file.split('.').pop()] || 'application/octet-stream')
    res.end(bytes)
  } catch (e) {
    res.statusCode = e.status || 500
    send(res, {
      error: e.status ? e.message : 'Request failed. Check the local server or configured service.',
    })
  }
}).listen(port, '127.0.0.1', () => console.log('KSAgent is ready at http://127.0.0.1:' + port))
