import {
  analyze,
  clean,
  check,
  customer,
  amount,
  label,
  money,
  pct,
  planReview,
  plans,
  plays,
  round,
  summary,
  importCustomers,
  draft,
} from './engine.mjs'
import { sampleMarket, parsePrices, simulate, strategies, assessMarket } from './market.mjs'
import {
  saveArticle,
  taskAction,
  interaction,
  customerMatch,
  contextualAnswer,
  supportAnswer,
  subscriptionScenario,
  dateKey,
} from './advisor.mjs'

export const month = () => new Date().toISOString().slice(0, 7)
export const uid = () => crypto.randomUUID()
export function initializeTools(d, demo = false) {
  if (d.library) return
  d.library = []
  d.tasks = []
  d.scenarios = []
  d.marketHistory = []
  d.reviews = []
  if (!demo) return
  saveArticle(d, {
    title: 'Refund policy',
    body: 'For this demo business, submit a refund request within 14 days of purchase. Include the invoice number. A team member will review the request before confirming eligibility.',
  })
  saveArticle(d, {
    title: 'Onboarding checklist',
    body: 'For a new team, confirm the project owner and preferred start date, then arrange a 30-minute walkthrough. Send the setup checklist after the call.',
  })
  saveArticle(d, {
    title: 'Support hours',
    body: 'The demo support team is available Monday through Friday, 09:00–17:00 UTC, excluding holidays.',
  })
  if (d.customers[0])
    taskAction(d, {
      title: 'Review the upgrade proposal',
      customerId: d.customers[0].id,
      note: 'Compare expected lift with the downside estimate before approval.',
      due: dateKey(),
    })
}
const fixture = [
  ['Olivia Bennett', 'Lumina Labs', 'expansion', 'Enterprise plan', 2400, 410, 82, 23],
  ['James Wilson', 'Northwind', 'renewal', 'Annual membership', 3200, 700, 78, 39],
  ['Mia Chen', 'Orbit Studio', 'quote', 'Design package', 1890, 300, 74, 22],
  ['Lucas Meyer', 'Vertex', 'inactive', 'Strategy session', 1950, 350, 61, 14],
  ['Emma Garcia', 'Layers', 'expansion', 'Team bundle', 1430, 220, 79, 25],
  ['Noah Carter', 'BluePeak', 'quote', 'Custom onboarding', 1580, 430, 73, 22],
  ['Avery Kim', 'Forma', 'renewal', 'Support plan', 2090, 510, 82, 48],
  ['Zoe Adams', 'Greenhouse', 'expansion', 'Additional seats', 1340, 280, 68, 26],
  ['Daniel Brooks', 'Sierra Co.', 'inactive', 'Service package', 1900, 580, 49, 18],
  ['Sam Patel', 'Aster', 'quote', 'Launch package', 980, 150, 63, 19],
  ['Ava Park', 'Phase', 'renewal', 'Annual subscription', 830, 140, 81, 35],
  ['Leo Smith', 'Arcway', 'quote', 'Premium support', 1080, 350, 66, 30],
  ['Ivy Brown', 'Echo', 'inactive', 'Team plan', 750, 100, 58, 22],
  ['Ryan Davis', 'Vista', 'quote', 'Brand workshop', 900, 350, 53, 14],
  ['Claire Wong', 'Stellar', 'expansion', 'Training', 650, 260, 68, 28],
  ['Aria Jones', 'Pine', 'inactive', 'Annual plan', 900, 300, 40, 18],
  ['Theo King', 'Indigo', 'renewal', 'Team plan', 1250, 180, 79, 45],
  ['Ethan Reed', 'Oak', 'expansion', 'Support plan', 500, 470, 72, 16],
]
export function workspace(demo = false) {
  const d = {
    customers: [],
    outcomes: [],
    log: [],
    messages: [],
    settings: { outreach: 12, margin: 25, holdout: 0, budget: 120, stress: 10 },
    plan: demo ? 'Pro' : 'Starter',
    month: month(),
    used: 0,
    market: null,
  }
  if (!demo) {
    initializeTools(d)
    return d
  }
  const now = Date.now()
  fixture.forEach(([name, company, stage, product, price, cost, chance, base], i) => {
    const c = customer({
      name,
      company,
      stage,
      product,
      price,
      cost,
      chance,
      base,
      consent: i !== 16,
      contact: name.split(' ')[0].toLowerCase() + '@example.com',
    })
    d.customers.push({ ...c, id: uid(), control: false, state: 'pending', brand: i })
  })
  let seed = 119
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const names = [
    'Ari',
    'Alex',
    'Jordan',
    'Lex',
    'Drew',
    'Robin',
    'Billie',
    'Francis',
    'Remy',
    'Taylor',
    'Cleo',
    'Morgan',
    'Eli',
    'Jules',
    'Beau',
    'Max',
  ]
  const surnames = [
    'Reed',
    'Clark',
    'Hill',
    'Santos',
    'Cruz',
    'Finch',
    'Choi',
    'Singh',
    'Young',
    'Ali',
    'Wood',
    'Cole',
    'Khan',
    'Tran',
    'Liu',
    'Hall',
    'Dunn',
    'Kim',
  ]
  for (let i = 0; i < 240; i++) {
    const src = d.customers[i % 16]
    const name = names[i % 16] + ' ' + surnames[Math.floor(i / 16)]
    const c = {
      ...src,
      name,
      company: '',
      contact: '',
      id: uid(),
      brand: null,
      state: 'closed',
      control: i % 7 === 0,
    }
    const days = Math.floor(i / 2)
    const won = random() < (c.control ? c.base : c.chance) / 100
    const revenue = won ? Math.round((300 + random() * 1450) * (days < 30 ? 1.18 : 1)) : 0
    const cost = Math.round(revenue * (0.2 + random() * 0.28)) + (c.control ? 0 : 12)
    d.customers.push(c)
    d.outcomes.push({
      id: uid(),
      customerId: c.id,
      name,
      won,
      revenue,
      cost,
      profit: revenue - cost,
      stage: c.stage,
      control: c.control,
      at: now - days * 86400000 - (i % 2) * 500,
    })
  }
  d.log.push({
    at: now,
    title: 'Sample workspace ready',
    detail: 'Fictional customers and outcomes loaded.',
  })
  initializeTools(d, true)
  return d
}
export function record(d, title, detail) {
  d.log.unshift({ at: Date.now(), title, detail })
  d.log = d.log.slice(0, 500)
}
function charge(d) {
  check(d.used < plans[d.plan].runs, 'Monthly run limit reached. Check your plan in Billing.')
  d.used++
}
function add(d, rows) {
  check(
    d.customers.length + rows.length <= plans[d.plan].customers,
    'This import exceeds your plan’s customer limit.'
  )
  const key = (c) => (c.contact || c.name + '|' + c.company).toLowerCase().trim()
  const seen = new Set(d.customers.map(key))
  for (const c of rows) {
    check(!seen.has(key(c)), 'Duplicate contact for ' + label(c) + '. Please edit the existing record.')
    seen.add(key(c))
    d.customers.push({
      ...c,
      id: uid(),
      state: 'pending',
      control: Math.random() * 100 < d.settings.holdout,
    })
  }
}
export function answer(d, question) {
  const q = question.toLowerCase()
  const analysis = analyze(d)
  const { queue, held, value } = analysis
  const stats = summary(d.outcomes).current
  const top = queue[0]
  const hits = customerMatch(analysis.all, q)
  if (hits.length > 1) return 'Multiple customers match. Review the exact record in Customers.'
  const named = hits[0]
  const match = named || top
  const discount = q.match(/(\d+(?:\.\d+)?)\s*%/)
  if (/discount|price cut|% off/.test(q) && discount) {
    const n = amount(discount[1], 100)
    const scenario = analyze(d, { discount: n })
    return (
      'At ' +
      n +
      '% off, ' +
      scenario.queue.length +
      ' offers still qualify. Estimated incremental profit changes from ' +
      money(value, true) +
      ' to ' +
      money(scenario.value, true) +
      '. This assumes the same conversion rates and full price without outreach. No offers changed.'
    )
  }
  if (/market|trading|stock|backtest|drawdown|trend|dip|strategy/.test(q)) {
    if (!d.market)
      return 'Open Market lab to compare trend following and buying dips against buy and hold. Use sample prices or upload a date,close CSV. No orders are placed.'
    return (
      'Last simulation (' +
      d.market.source +
      '). ' +
      Object.entries(d.market.runs)
        .map(
          ([k, v]) =>
            strategies[k] + ' returned ' + pct(v.change) + ' with ' + pct(v.drawdown) + ' maximum drawdown.'
        )
        .join(' ') +
      ' These results only describe the dates tested.'
    )
  }
  if (/budget|stress|action plan|outreach plan|downside/.test(q)) {
    const r = planReview(d, analysis)
    return r.selected.length
      ? 'Review ' +
          r.selected.length +
          ' pending offers for ' +
          money(r.cost, true) +
          ' in contact costs. Estimated additional profit is ' +
          money(r.expected, true) +
          ', or ' +
          money(r.downside, true) +
          ' if win rates drop by ' +
          d.settings.stress +
          ' percentage points. Start with ' +
          r.selected.slice(0, 3).map(label).join(', ') +
          '. These assumptions are editable in Settings.'
      : 'No pending offer passes both the budget and downside checks. Review costs and assumptions in Settings.'
  }
  if (/subscription|quota|usage|billing|my plan|pro plan|starter plan/.test(q))
    return (
      'You’re on ' +
      d.plan +
      '. You have used ' +
      d.used +
      ' of ' +
      plans[d.plan].runs +
      ' runs this UTC month. Pro costs $29 per month in test mode. No money is collected.'
    )
  if (named) {
    if (!queue.includes(named))
      return (
        label(named) +
        ' is outside the active queue. Reason: ' +
        (named.status === 'held' ? named.reason : named.status) +
        '. Review their record under Customers.'
      )
    if (!/draft|write|email|message/.test(q))
      return (
        label(named) +
        ' · ' +
        plays[named.stage].action +
        ' for ' +
        named.product +
        ' at ' +
        money(named.price, true) +
        '. Estimated extra profit is ' +
        money(named.value, true) +
        ' from a ' +
        pct(named.chance) +
        ' win estimate versus ' +
        pct(named.base) +
        ' without contact, after ' +
        money(d.settings.outreach, true) +
        ' outreach cost.'
      )
  }
  if (/held|block|skip|permission|excluded|control/.test(q)) {
    const reasons = [...new Set(held.map((c) => c.reason))]
    return held.length
      ? held.length +
          ' customers are on hold. ' +
          reasons.map((r) => r + ' (' + held.filter((c) => c.reason === r).length + ')').join(', ') +
          '. Review details in Customers before taking action.'
      : 'There are no held customers.'
  }
  if (/draft|write|email|message/.test(q)) {
    if (!match) return 'No eligible opportunity for a draft.'
    if (!named && !/top|first|best|highest/.test(q))
      return 'Specify the full name or company of an eligible customer, or ask for a draft for the top customer.'
    return 'Draft for ' + label(match) + ' · Review permission and pricing before use.\n\n' + draft(match)
  }
  if (/actual|earned|realized|recorded|30 days|revenue|sales|win rate/.test(q))
    return (
      'Over 30 days you recorded ' +
      money(stats.revenue, true) +
      ' in sales and ' +
      money(stats.revenue - stats.profit, true) +
      ' in costs, leaving ' +
      money(stats.profit, true) +
      ' in contribution from ' +
      stats.wins +
      ' wins across ' +
      stats.count +
      ' outcomes. This excludes unreported overhead.'
    )
  if (
    /opportun|customer|focus|profit|prioriti|next|best|top|help|who|recommend|highest|first|grow/.test(q)
  ) {
    if (!top)
      return 'There are no qualifying offers. Add a customer with a product, price, direct cost and confirmed permission, or check held customers.'
    return (
      queue.length +
      ' eligible opportunities add up to ' +
      money(value, true) +
      ' in estimated incremental profit. Start with ' +
      label(top) +
      ' for ' +
      top.product +
      '. ' +
      plays[top.stage].action +
      ' at ' +
      money(top.price, true) +
      '. The ' +
      pct(top.chance) +
      ' vs ' +
      pct(top.base) +
      ' baseline implies ' +
      money(top.value, true) +
      ' after contact costs. These are estimates.'
    )
  }
  return 'I can check the current opportunity queue, calculate profit, draft a follow-up, model a discount, review market results or explain billing. Try “What if we discount 10%?”'
}
export function chat(d, question, reply, provider = 'Cloud') {
  charge(d)
  const meta = reply ? { route: provider } : contextualAnswer(d, question, analyze(d))
  const response = reply || meta.reply || answer(d, meta.query || question)
  if (!reply && response.startsWith('I can check the current opportunity'))
    Object.assign(meta, supportAnswer(d, question))
  const { query, ...details } = meta
  d.messages = [
    ...d.messages,
    { question, reply: response, ...details, at: Date.now(), cloud: !!reply && provider === 'Cloud' },
  ].slice(-40)
  record(d, 'Assistant answered', meta.route)
}
export function change(d, p) {
  const c = d.customers.find((r) => r.id === p.id)
  if (['edit', 'decision', 'outcome', 'reopen', 'interaction', 'resume'].includes(p.op))
    check(c, 'Customer not found.')
  switch (p.op) {
    case 'article': {
      const source = saveArticle(d, p)
      record(d, source.archived ? 'Reference archived' : 'Reference saved', source.title)
      break
    }
    case 'task':
    case 'resolve': {
      const task = taskAction(d, p)
      record(d, p.op === 'task' ? 'Task queued' : 'Task resolved', task.title)
      break
    }
    case 'interaction': {
      const entry = interaction(d, c, p)
      record(d, 'Reply recorded', label(c) + ' · ' + entry.kind)
      break
    }
    case 'resume': {
      check(c.paused && c.consent, 'Confirm permission in customer details before lifting the hold.')
      check(
        !d.tasks.some((t) => t.customerId === c.id && !t.closed && t.title === 'Review customer reply'),
        'Resolve the reply in Inbox first.'
      )
      c.paused = false
      record(d, 'Hold cleared', label(c))
      break
    }
    case 'scenario': {
      const scenario = subscriptionScenario(p)
      d.scenarios = [{ ...scenario, at: Date.now() }, ...d.scenarios].slice(0, 10)
      record(d, 'Subscription projection saved', money(scenario.profit, true) + ' estimated monthly profit')
      break
    }
    case 'add':
    case 'import': {
      const rows = p.op === 'add' ? [customer(p.row)] : importCustomers(p.text)
      add(d, rows)
      record(d, 'Customers added', rows.length + ' new records checked.')
      break
    }
    case 'edit': {
      const updated = customer(p.row)
      check(
        !updated.contact ||
          !d.customers.some(
            (x) => x.id !== c.id && x.contact.toLowerCase() === updated.contact.toLowerCase()
          ),
        'This contact is already registered.'
      )
      Object.assign(c, updated)
      delete c.approvedDraft
      if (c.state === 'approved') c.state = 'pending'
      record(d, 'Customer updated', label(c))
      break
    }
    case 'reopen':
      check(['dismissed', 'closed'].includes(c.state), 'This opportunity is already open.')
      c.state = 'pending'
      record(d, 'Opportunity reopened', label(c))
      break
    case 'decision': {
      const row = analyze(d).queue.find((x) => x.id === c.id)
      check(
        (row || (c.state === 'approved' && p.state === 'pending')) &&
          ['dismissed', 'approved', 'pending'].includes(p.state),
        'This opportunity needs review.'
      )
      if (p.state === 'approved') {
        const pendingCost =
          d.settings.outreach *
          (1 + d.customers.filter((x) => x.id !== c.id && x.state === 'approved').length)
        check(
          round(pendingCost) <= d.settings.budget,
          'Open approvals would exceed the outreach budget. Record an outcome, undo an approval or update the budget.'
        )
        c.approvedDraft = clean(p.text ?? draft(row), 2000)
        check(c.approvedDraft, 'Enter a follow-up message before approving.')
      } else delete c.approvedDraft
      c.state = p.state
      record(d, 'Opportunity ' + p.state, label(c) + ' · ' + plays[c.stage].name)
      break
    }
    case 'outcome': {
      const row = analyze(d).all.find((x) => x.id === c.id)
      check(
        row.status === 'approved' || (row.reason === 'Control group' && c.state === 'pending'),
        'Approve the opportunity first.'
      )
      const revenue = amount(p.revenue),
        cost = amount(p.cost)
      check(
        p.won === true ? revenue > 0 : p.won === false && revenue === 0,
        'Enter revenue for a win or zero for a loss.'
      )
      d.outcomes.unshift({
        id: uid(),
        customerId: c.id,
        name: label(c),
        won: p.won,
        revenue,
        cost,
        profit: round(revenue - cost),
        stage: c.stage,
        control: c.control,
        at: Date.now(),
      })
      c.state = 'closed'
      delete c.approvedDraft
      record(
        d,
        p.won ? 'Sale recorded' : 'Loss recorded',
        label(c) + ' · ' + money(revenue - cost, true) + ' contribution'
      )
      break
    }
    case 'settings': {
      d.settings = {
        margin: amount(p.margin, 100),
        outreach: amount(p.outreach),
        holdout: amount(p.holdout, 50),
        budget: amount(p.budget),
        stress: amount(p.stress, 100),
      }
      for (const row of d.customers)
        if (row.state === 'approved') {
          row.state = 'pending'
          delete row.approvedDraft
        }
      record(d, 'Rules updated', 'Open approvals returned for review.')
      break
    }
    case 'scan': {
      charge(d)
      const a = analyze(d)
      const r = planReview(d, a)
      const report =
        'Checked ' +
        a.all.length +
        ' customers. ' +
        a.queue.length +
        ' eligible, ' +
        a.held.length +
        ' held, ' +
        money(a.value, true) +
        ' estimated incremental profit.'
      record(d, 'Agent review complete', report)
      d.report = {
        at: Date.now(),
        text: report,
        items: r.selected.map((c) => ({ id: c.id, downside: c.downside, expected: c.value })),
        cost: r.cost,
        downside: r.downside,
        expected: r.expected,
        waiting: r.waiting,
        excluded: r.excluded,
        trace: [
          ['Customer records', a.all.length, 'All records'],
          ['Eligibility', a.held.length, 'On hold'],
          ['Offer scoring', a.pending.length, 'Pending review'],
          ['Downside check', r.excluded, 'Excluded by stress test'],
          ['Budget check', r.waiting, 'Outside the remaining budget'],
          ['Manual review', r.selected.length, 'Selected for review'],
        ],
      }
      d.reviews = [
        {
          at: d.report.at,
          trace: d.report.trace,
          expected: r.expected,
          downside: r.downside,
          cost: r.cost,
          rules: { ...d.settings },
          reserved: r.reserved,
        },
        ...d.reviews,
      ].slice(0, 20)
      break
    }
    case 'chat': {
      const q = clean(p.question, 1200)
      check(q, 'Enter a question.')
      chat(d, q)
      break
    }
    case 'market': {
      charge(d)
      const prices = p.text ? parsePrices(p.text) : sampleMarket()
      const options = {
        capital: amount(p.capital),
        bps: amount(p.bps, 500),
        stop: amount(p.stop, 100),
        holdout: p.holdout === true,
      }
      const runs = simulate(prices, options)
      const review = assessMarket(prices, options, runs)
      const snapshot = {
        source: p.text ? 'Uploaded CSV' : 'Synthetic sample',
        at: Date.now(),
        options,
        review,
      }
      d.market = { ...snapshot, runs }
      d.marketHistory = [snapshot, ...d.marketHistory].slice(0, 10)
      record(
        d,
        'Market simulation',
        d.market.source +
          ' · ' +
          prices.length +
          ' prices · ' +
          (options.holdout ? 'Final 30%' : 'Full period')
      )
      break
    }
    default:
      check(false, 'Unknown operation.')
  }
  if (
    d.report &&
    [
      'add',
      'import',
      'edit',
      'reopen',
      'decision',
      'outcome',
      'settings',
      'interaction',
      'resume',
    ].includes(p.op)
  )
    d.report.stale = true
}
