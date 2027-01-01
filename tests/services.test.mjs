import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { provider } from '../services.mjs'
import { workspace } from '../src/workspace.mjs'

test('Stripe test checkout creates a subscription and requires verified payment and active status', async () => {
  assert.throws(() => provider({ STRIPE_TEST_SECRET: 'sk_live_invalid' }), /sandbox/)
  const d = workspace()
  const env = { STRIPE_TEST_SECRET: 'sk_test_fake' }
  const origin = 'http://127.0.0.1:5186'
  let status = 'open',
    owner = 'one',
    payment = 'unpaid'
  const stripe = provider(env, async (url, p) => {
    const json = (obj) => Response.json({ livemode: false, ...obj })
    if (url.endsWith('/checkout/sessions')) {
      assert.equal(p.method, 'POST')
      assert.equal(p.body.get('mode'), 'subscription')
      assert.equal(p.body.get('line_items[0][price_data][unit_amount]'), '2900')
      assert.equal(p.body.get('subscription_data[metadata][workspace]'), 'one')
      return json({ id: 'cs_test_FAKE', url: 'https://checkout.stripe.com/test' })
    }
    if (url.endsWith('/cs_test_FAKE'))
      return json({
        status,
        client_reference_id: owner,
        payment_status: payment,
        amount_total: 2900,
        currency: 'usd',
        subscription: 'sub_mock',
        url: 'https://checkout.stripe.com/test',
      })
    assert.ok(url.endsWith('/subscriptions/sub_mock'))
    return json({
      metadata: { workspace: owner },
      status: p.method === 'DELETE' ? 'canceled' : 'active',
      items: {
        data: [
          { quantity: 1, price: { unit_amount: 2900, currency: 'usd', recurring: { interval: 'month' } } },
        ],
      },
    })
  })
  assert.equal(await stripe.checkout('one', origin, d), 'https://checkout.stripe.com/test')
  await stripe.refresh('one', d)
  assert.equal(d.plan, 'Starter')
  owner = 'two'
  status = 'complete'
  await assert.rejects(stripe.refresh('one', d), /mismatch/)
  owner = 'one'
  await assert.rejects(stripe.refresh('one', d), /Payment not confirmed/)
  payment = 'paid'
  await stripe.refresh('one', d)
  assert.equal(d.plan, 'Pro')
  assert.equal(d.subscription, 'sub_mock')
  await stripe.refresh('one', d, true)
  assert.equal(d.plan, 'Starter')
  assert.equal(d.subscription, undefined)
})
test('cloud requests use aggregate metrics without contact records or conversation history', async () => {
  const d = workspace(true)
  d.messages.push({ question: 'private previous question' })
  const ai = provider({ OPENAI_API_KEY: 'placeholder', OPENAI_MODEL: 'example' }, async (url, init) => {
    assert.equal(url, 'https://api.openai.com/v1/responses')
    const payload = JSON.parse(init.body)
    assert.equal(payload.store, false)
    assert.equal(JSON.parse(payload.input).context.eligible, 16)
    for (const value of [
      'Olivia',
      'Lumina Labs',
      '@example.com',
      'private previous question',
      'placeholder',
    ])
      assert.ok(!init.body.includes(value))
    return Response.json({
      status: 'completed',
      output: [{ content: [{ type: 'output_text', text: 'A reply' }] }],
    })
  })
  assert.equal(await ai.ask(d, 'How many opportunities?'), 'A reply')
})
test('local API isolates accounts, rejects stale updates, rolls back invalid imports and gates cloud access', async (t) => {
  const origin = 'http://127.0.0.1:5291'
  const child = spawn(process.execPath, ['server.mjs'], {
    env: { ...process.env, KS_DB: ':memory:', PORT: 5291, OPENAI_API_KEY: '', STRIPE_TEST_SECRET: '' },
    stdio: ['ignore', 'pipe', 'inherit'],
    windowsHide: true,
  })
  t.after(() => child.kill())
  await once(child.stdout, 'data')
  const send = async (body, cookie = '', from = origin) => {
    const resp = await fetch(origin + '/api', {
      method: 'POST',
      headers: { cookie, origin: from, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    return { ...(await resp.json()), cookie: resp.headers.get('set-cookie')?.split(';')[0] || cookie }
  }
  const register = (email) => send({ op: 'register', email, password: 'test fixture password' })
  const update = (a, body) => send({ ...body, idWorkspace: a.idWorkspace, version: a.version }, a.cookie)
  assert.match((await send({ op: 'load' }, '', 'http://other.test')).error, /directly/)
  const a = await register('first@example.com')
  const b = await register('second@example.com')
  assert.equal(a.data.customers.length, 0)
  const next = await update(a, { op: 'add', row: { name: 'Customer A' } })
  assert.equal(next.data.customers[0].name, 'Customer A')
  assert.match((await update(a, { op: 'scan' })).error, /changed/)
  const bad = await update(next, { op: 'import', text: 'name\nFirst\nFirst' })
  assert.match(bad.error, /Duplicate/)
  assert.equal((await send({ op: 'load' }, a.cookie)).data.customers.length, 1)
  assert.equal((await send({ op: 'load' }, b.cookie)).data.customers.length, 0)
  assert.match(
    (await update(b, { op: 'edit', id: next.data.customers[0].id, row: { name: 'fake' } })).error,
    /not found/
  )
  assert.match((await update(b, { op: 'cloud', question: 'Test?' })).error, /configured/)
  assert.match((await update(b, { op: 'checkout' })).error, /test key/)
  const signedOut = await send({ op: 'logout' }, a.cookie)
  assert.equal(signedOut.demo, true)
  assert.match((await update(next, { op: 'scan' })).error, /expired/)
})
