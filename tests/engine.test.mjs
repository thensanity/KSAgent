import test from 'node:test'
import assert from 'node:assert/strict'
import { analyze, importCustomers, csv, parseCsv, summary, planReview, learn } from '../src/engine.mjs'
import { workspace, change, answer } from '../src/workspace.mjs'
import { sampleMarket, parsePrices, simulate } from '../src/market.mjs'

function setup(overrides = {}) {
  const d = workspace()
  const row = {
    name: 'Kelly Driver',
    company: 'Downtown',
    product: 'Plan A',
    consent: true,
    stage: 'quote',
    price: 1000,
    cost: 300,
    chance: 65,
    base: 30,
    ...overrides,
  }
  change(d, { op: 'add', row })
  return { d, row, id: d.customers[0].id }
}
test('incremental profit subtracts organic purchases and all contact costs', () => {
  const { d } = setup()
  assert.equal(analyze(d).value, 233)
  assert.equal(analyze(d, { discount: 10 }).value, 168)
  assert.equal(analyze(d, { discount: 40 }).queue.length, 0)
  assert.match(answer(d, 'What if I discount 10%?'), /168.00/)
  assert.equal(d.customers[0].price, 1000)
  assert.match(answer(d, 'Write a message for Downtown'), /Hi Kelly/)
  assert.match(answer(d, 'Tell me about Downtown'), /233.00/)
})
test('declines permission, missing offer, low margin and negative lift cases', () => {
  for (const edit of [
    { consent: false },
    { cost: null },
    { product: '' },
    { price: 0 },
    { cost: 810 },
    { base: 70 },
  ]) {
    const { d, id } = setup(edit)
    assert.equal(analyze(d).queue.length, 0)
    assert.throws(() => change(d, { op: 'decision', id, state: 'approved' }))
    assert.doesNotMatch(answer(d, 'Draft an email for Kelly Driver'), /Hi Kelly/)
  }
})
test('stable control assignment and adaptive rates distinguish organic outcomes', () => {
  const { d, id } = setup({ chance: null, base: null })
  d.customers[0].control = true
  const before = learn([]).quote
  assert.equal(analyze(d).held[0].reason, 'Control group')
  change(d, { op: 'outcome', id, won: true, revenue: 1000, cost: 300 })
  assert.equal(learn(d.outcomes).quote.action.rate, before.action.rate)
  assert.ok(learn(d.outcomes).quote.baseline.rate > before.baseline.rate)
  change(d, { op: 'reopen', id })
  assert.equal(d.customers[0].control, true)
  assert.equal(analyze(d).queue.length, 0)
})
test('approval persists a reviewed draft and is invalidated by consent changes', () => {
  const { d, id, row } = setup()
  change(d, { op: 'decision', id, state: 'approved', text: 'A reviewed draft' })
  assert.equal(d.customers[0].approvedDraft, 'A reviewed draft')
  change(d, { op: 'edit', row: { ...row, consent: false }, id })
  assert.equal(d.customers[0].approvedDraft, undefined)
  assert.throws(() => change(d, { op: 'outcome', id, won: true, revenue: 12, cost: 4 }))
})
test('only completed manual outcomes count once, including losses', () => {
  const { d, id } = setup()
  const loss = { op: 'outcome', id, won: false, revenue: 0, cost: 15.07 }
  assert.throws(() => change(d, loss))
  change(d, { op: 'decision', id, state: 'approved' })
  assert.throws(() => change(d, { ...loss, revenue: 10 }))
  assert.equal(summary(d.outcomes).current.profit, 0)
  change(d, loss)
  assert.throws(() => change(d, loss))
  assert.equal(summary(d.outcomes).current.profit, -15.07)
  assert.equal(analyze(d).queue.length, 0)
  assert.ok(learn(d.outcomes).quote.action.rate < learn([]).quote.action.rate)
})
test('budget limits stress-tested picks, even for fractional dollar costs', () => {
  const { d, row } = setup()
  d.settings = { ...d.settings, budget: 0.3, outreach: 0.1 }
  for (const n of [98, 33, 84, 90]) change(d, { op: 'add', row: { ...row, name: 'Buyer ' + n, chance: n } })
  const r = planReview(d)
  assert.deepEqual(
    r.selected.map((x) => x.name),
    ['Buyer 98', 'Buyer 90', 'Buyer 84']
  )
  assert.equal(r.cost, 0.3)
  assert.equal(r.excluded, 1)
  assert.equal(r.waiting, 1)
  assert.equal(r.expected - r.downside, 210)
  assert.match(answer(d, 'Create an outreach plan'), /Review 3 pending/)
  change(d, { op: 'scan' })
  assert.equal(d.report.items.length, 3)
  assert.equal(d.used, 1)
  assert.equal(d.outcomes.length, 0)
  d.settings.budget = 0
  assert.equal(planReview(d).selected.length, 0)
})
test('CSV imports quoted values, omits assumed permission and escapes formula cells', () => {
  const [c] = importCustomers('\uFEFFname,phone\r\n"Smith, Jo","\'+55500000"\r\n')
  assert.equal(c.contact, '+55500000')
  assert.equal(c.name, 'Smith, Jo')
  assert.equal(c.consent, false)
  assert.throws(() => importCustomers('name,consent\nJane,maybe'))
  assert.throws(() => importCustomers('name,price\nJen,-12'))
  assert.throws(() => importCustomers('name,stage\nJim,constructor'))
  assert.throws(() => parseCsv('name,name\nx,y'))
  assert.throws(() => parseCsv('name\n"unterminated'))
  assert.equal(parseCsv(csv([['name'], ['=SUM(2)']]))[0].name, "'=SUM(2)")
})
test('synthetic outcomes stay in demo and limits are enforced', () => {
  assert.ok(workspace(true).outcomes.length)
  const d = workspace()
  assert.equal(d.outcomes.length, 0)
  for (let i = 0; i < 15; i++) change(d, { op: 'chat', question: 'Profit?' })
  assert.throws(() => change(d, { op: 'scan' }), /limit/)
  assert.equal(d.used, 15)
})
test('closing price validation and chronological split', () => {
  const p = sampleMarket()
  const text = csv([['Date', 'Close'], ...p.map((x) => [x.date, x.close])])
  assert.deepEqual(parsePrices(text), p)
  assert.throws(() => parsePrices(text.replace(p[1].date, p[0].date)))
  assert.throws(() => parsePrices(text.replace(p[0].date, '2025-02-30')))
  const r = simulate(p, { capital: 10000, bps: 10, stop: 10, holdout: true })
  assert.equal(r.trend.curve.length, 96)
  assert.equal(r.hold.orders.length, 2)
})
test('signals use prior closes and drawdown stops fill one bar later', () => {
  const prices = sampleMarket()
    .slice(0, 60)
    .map((p, i) => ({ ...p, close: i < 21 ? 100 + i : i === 21 ? 80 : 75 }))
  const { trend } = simulate(prices, { capital: 1200, bps: 0, stop: 10 })
  assert.equal(trend.stopped, true)
  assert.deepEqual(trend.orders, [
    { date: prices[20].date, side: 'Buy', close: 120 },
    { date: prices[22].date, side: 'Sell', close: 75 },
  ])
  assert.equal(trend.balance, 750)
  const changed = prices.map((p, i) => (i === 20 ? { ...p, close: 1 } : p))
  assert.equal(simulate(changed, { capital: 1200, bps: 0, stop: 10 }).trend.orders[0].side, 'Buy')
})
test('flat prices lose only transaction costs and cannot become recorded profit', () => {
  const prices = sampleMarket().map((p) => ({ ...p, close: 100 }))
  const runs = simulate(prices, { capital: 1010, bps: 100, stop: 5 })
  assert.equal(runs.hold.balance, 990)
  assert.equal(runs.hold.fees, 20)
  assert.equal(runs.dip.orders.length, 0)
  const d = workspace()
  change(d, { op: 'market', capital: 1000, bps: 10, stop: 5 })
  assert.equal(d.outcomes.length, 0)
  assert.match(answer(d, 'Compare trading results'), /Synthetic sample/)
})
