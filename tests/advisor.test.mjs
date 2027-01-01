import { test } from 'node:test'
import assert from 'node:assert/strict'
import { workspace, change, initializeTools } from '../src/workspace.mjs'
import { dateKey, tasks, classify, dealReview, subscriptionScenario } from '../src/advisor.mjs'
import { analyze, planReview } from '../src/engine.mjs'
import { sampleMarket, simulate, assessMarket } from '../src/market.mjs'
import { provider } from '../services.mjs'

function ask(d, question) {
  change(d, { op: 'chat', question })
  return d.messages.at(-1)
}
function setup(name = 'Morgan Wells') {
  const d = workspace()
  const row = {
    name,
    company: 'Rise Works',
    stage: 'quote',
    product: 'Support service',
    consent: true,
    price: 100,
    cost: 30,
    chance: 65,
    base: 15,
  }
  change(d, { op: 'add', row })
  return { d, row, id: d.customers[0].id }
}
test('backfills separate tools into existing workspaces only once', () => {
  const { d } = setup()
  delete d.library
  initializeTools(d, false)
  change(d, { op: 'article', title: 'Service times', body: '9 to 5' })
  initializeTools(d, false)
  assert.equal(d.library.length, 1)
  assert.equal(d.customers.length, 1)
  assert.equal(d.tasks.length, 0)
})
test('reference answers link to a local entry and abstain on ties, weak matches and archives', () => {
  const d = workspace()
  for (const n of ['North', 'South'])
    change(d, { op: 'article', title: n + ' shipping rules', body: 'Allow five days.' })
  assert.equal(ask(d, 'Library: shipping rules').handoff, true)
  const r = ask(d, 'Library: North shipping rules')
  assert.equal(r.source.title, 'North shipping rules')
  assert.equal(r.reply, 'Allow five days.')
  assert.equal(ask(d, 'Library: unknown subject').handoff, true)
  for (const a of d.library.slice()) change(d, { ...a, op: 'article', archived: true })
  assert.equal(ask(d, 'Library: North shipping rules').handoff, true)
  assert.equal(ask(workspace(), 'What is the refund policy?').handoff, true)
})
test('recognized customer questions retain context and recheck permission on follow-up', () => {
  const { d, row, id } = setup()
  assert.equal(ask(d, 'Who should I focus on first?').customerId, id)
  assert.match(ask(d, 'What about their risk?').reply, /lowest price/)
  assert.match(ask(d, 'Draft a follow-up for them').reply, /Hi Morgan/)
  change(d, { op: 'edit', row: { ...row, consent: false }, id })
  assert.match(ask(d, 'Draft it for them').reply, /Permission needed/)
  assert.equal(ask(d, 'Tell me about Sunrise Works').customerId, undefined)
})
test('ambiguous contacts get a clarification instead of a customer-specific draft', () => {
  const { d, row } = setup()
  change(d, { op: 'add', row: { ...row, name: 'Another Person' } })
  assert.equal(ask(d, 'Draft for Rise Works').route, 'Identity check')
})
test('keyword routing gives opt-outs priority over interest and pricing', () => {
  for (const [text, kind] of [
    ['I love the pricing but unsubscribe me', 'Opt-out'],
    ['STOP', 'Opt-out'],
    ['Do not call again', 'Opt-out'],
    ['I need a refund', 'Human review'],
    ['Maybe next month', 'Timing'],
    ['What is the price?', 'Price concern'],
    ['I am ready', 'Interest'],
    ['Hi there', 'General enquiry'],
  ])
    assert.equal(classify(text).kind, kind)
})
test('a reply revokes approval and contact requires independent resolution, permission and release', () => {
  const { d, row, id } = setup()
  change(d, { op: 'decision', id, state: 'approved', text: 'Test' })
  change(d, { op: 'interaction', id, note: 'Please unsubscribe me' })
  assert.equal(d.customers[0].approvedDraft, undefined)
  assert.equal(d.customers[0].consent, false)
  assert.equal(tasks(d)[0].group, 'Today')
  assert.throws(() => change(d, { op: 'resume', id }), /permission/)
  change(d, { op: 'edit', id, row })
  assert.throws(() => change(d, { op: 'resume', id }), /Resolve/)
  change(d, { op: 'resolve', id: d.tasks[0].id, note: 'Verified using new opt-in.' })
  assert.equal(analyze(d).queue.length, 0)
  change(d, { op: 'resume', id })
  assert.equal(analyze(d).pending.length, 1)
  assert.equal(tasks(d)[0].group, 'Resolved')
})
test('tasks are ordered by UTC due date and duplicate open tasks are rejected', () => {
  const { d, id } = setup()
  const t = { op: 'task', customerId: id, title: 'Quote check', due: dateKey() }
  change(d, t)
  assert.throws(() => change(d, t), /already open/)
  assert.throws(() => change(d, { ...t, due: '2025-02-30' }), /valid due/)
  change(d, { ...t, title: 'Priority', due: '2020-01-01' })
  assert.equal(tasks(d)[0].group, 'Overdue')
  assert.match(ask(d, 'What is due today?').reply, /Priority/)
})
test('open approvals reserve budget until released, repeated scans keep the snapshot', () => {
  const { d, row, id } = setup()
  change(d, { op: 'add', row: { ...row, name: 'Other', company: 'Later' } })
  d.settings.budget = 12
  change(d, { op: 'scan' })
  change(d, { op: 'decision', id, state: 'approved' })
  assert.equal(planReview(d).reserved, 12)
  assert.equal(planReview(d).selected.length, 0)
  assert.throws(() => change(d, { op: 'decision', id: d.customers[1].id, state: 'approved' }), /budget/)
  change(d, { op: 'scan' })
  assert.equal(d.reviews[1].cost, 12)
  assert.equal(d.reviews[0].cost, 0)
  change(d, { op: 'decision', id, state: 'pending' })
  assert.equal(planReview(d).selected.length, 1)
})
test('price floor allows positive lift and preserves gross margin', () => {
  const { d } = setup()
  const c = analyze(d).queue[0],
    r = dealReview(c, d.settings)
  const net = (p) => c.chance * (p - c.cost) - c.base * (c.price - c.cost) - d.settings.outreach
  assert.ok(net(r.minPrice) >= 0.009999)
  assert.ok(net(r.minPrice - 0.01) < 0.01)
  assert.ok((r.minPrice - c.cost) / r.minPrice >= d.settings.margin / 100)
  assert.equal(r.downside, 16)
})
test('subscriber break-even uses fixed costs and includes a no-margin branch', () => {
  const input = { users: 100, cost: 0.03, runs: 200, overhead: 4, fixed: 500 }
  const r = subscriptionScenario(input)
  assert.equal(r.breakEven, 27)
  assert.equal(r.profit, 1400)
  assert.equal(r.fullUsage, 500)
  assert.equal(subscriptionScenario({ ...input, cost: 1 }).breakEven, null)
  assert.throws(() => subscriptionScenario({ ...input, users: -1 }))
  const d = workspace()
  change(d, { op: 'scenario', ...input })
  assert.match(ask(d, 'What is my break-even?').reply, /27 subscribers/)
  assert.deepEqual(d.outcomes, [])
})
test('strategy report independently reruns all three intervals without changing the original run', () => {
  const prices = sampleMarket().slice(0, 60)
  const options = { capital: 1000, bps: 10, stop: 15, holdout: true }
  const runs = simulate(prices, options)
  const result = assessMarket(prices, options, runs)
  assert.equal(result.start, prices[42].date)
  assert.equal(result.stats.hold.relative, 0)
  assert.ok(result.stats.hold.stress < runs.hold.change)
  assert.equal(result.stats.hold.returns.length, 3)
  const first = simulate(prices.slice(22, 48), { ...options, holdout: false })
  assert.equal(result.stats.hold.returns[0], first.hold.change)
  assert.equal(runs.hold.curve.length, 18)
})
test('optional Ollama requests use loopback and never fall back to cloud or include local documents', async () => {
  const d = workspace(true)
  const service = provider({ OLLAMA_MODEL: 'example' }, async (url, init) => {
    assert.equal(url, 'http://127.0.0.1:11434/api/chat')
    assert.equal(init.headers.Authorization, undefined)
    assert.equal(init.redirect, 'error')
    const body = JSON.parse(init.body)
    assert.equal(body.stream, false)
    assert.ok(!init.body.includes('Olivia'))
    assert.ok(!init.body.includes(d.library[0].body))
    return Response.json({ done: true, message: { content: 'Local result' } })
  })
  assert.equal(await service.ask(d, 'Summary', 'ollama'), 'Local result')
  assert.equal(provider({ OLLAMA_MODEL: 'example-cloud' }).ollama, false)
  const down = provider({ OLLAMA_MODEL: 'local' }, async () => {
    throw Error('offline')
  })
  await assert.rejects(down.ask(d, 'Test', 'ollama'), /Cannot reach/)
})
