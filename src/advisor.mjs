import { check, clean, label, money, pct, plans, round } from './engine.mjs'

// Keep reference material in the account's local database. No HTML rendering,
// URL loads or execution of document text. Article matches are extractive.
const ignore = new Set(
  'i a an the in is are how why what your to for can our do we it of this there their that me my please does have about who and on where when with show find tell you us they get much'.split(
    ' '
  )
)
function terms(text) {
  return [
    ...new Set(
      (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [])
        .filter((t) => !ignore.has(t))
        .map((t) => (t.length > 4 ? t.replace(/s$/, '') : t))
    ),
  ]
}
export function searchLibrary(articles, question) {
  const q = terms(question)
  if (!q.length) return []
  const docs = articles
    .filter((x) => !x.archived)
    .map((a) => ({ a, title: terms(a.title), body: terms(a.body) }))
  const weight = q.map(
    (t) =>
      1 +
      Math.log(
        (docs.length + 1) / (1 + docs.filter((d) => d.title.includes(t) || d.body.includes(t)).length)
      )
  )
  return docs
    .flatMap(({ a, title, body }) => {
      const hits = q.filter((t) => title.includes(t) || body.includes(t))
      const score = q.reduce(
        (n, t, i) => n + weight[i] * (title.includes(t) ? 3 : body.includes(t) ? 1 : 0),
        0
      )
      const exact = title.length && title.every((t) => q.includes(t))
      if (!exact && (hits.length / q.length < 0.5 || (hits.length === 1 && !title.includes(hits[0]))))
        return []
      return [{ ...a, score, hits }]
    })
    .sort((a, b) => b.score - a.score)
}
export function saveArticle(d, p) {
  d.library ??= []
  const title = clean(p.title, 90)
  const body = clean(p.body, 1800)
  check(title && body, 'Provide a title and an approved answer.')
  const index = d.library.findIndex((x) => x.id === p.id)
  check(!p.id || index >= 0, 'Article not found.')
  check(index >= 0 || d.library.length < 100, 'This library holds up to 100 entries.')
  check(
    !d.library.some((x) => x.id !== p.id && x.title.toLowerCase() === title.toLowerCase()),
    'Use a unique title.'
  )
  const row = { id: p.id || crypto.randomUUID(), title, body, at: Date.now(), archived: !!p.archived }
  if (index >= 0) d.library[index] = row
  else d.library.unshift(row)
  return row
}
export function dateKey(now = Date.now()) {
  return new Date(now).toISOString().slice(0, 10)
}
export function tasks(d) {
  const today = dateKey()
  return (d.tasks || [])
    .map((t) => ({
      ...t,
      group: t.closed ? 'Resolved' : t.due < today ? 'Overdue' : t.due === today ? 'Today' : 'Upcoming',
    }))
    .sort((a, b) => Number(!!a.closed) - Number(!!b.closed) || a.due.localeCompare(b.due) || b.at - a.at)
}
export function taskAction(d, p) {
  d.tasks ??= []
  if (p.op === 'resolve') {
    const t = d.tasks.find((x) => x.id === p.id)
    check(t && !t.closed, 'This task is already resolved or no longer available.')
    const note = clean(p.note, 600)
    check(note, 'Record how you handled this task.')
    t.closed = Date.now()
    t.outcome = note
    return t
  }
  const title = clean(p.title, 140),
    note = clean(p.note || '', 800)
  const due = clean(p.due, 10)
  check(title, 'Provide a task title.')
  check(
    /^\d{4}-\d{2}-\d{2}$/.test(due) && Number.isFinite(Date.parse(due)) && dateKey(due) === due,
    'Choose a valid due date.'
  )
  const c = d.customers.find((x) => x.id === p.customerId)
  check(!p.customerId || c, 'Customer not found.')
  check(
    !d.tasks.some((t) => !t.closed && t.customerId === (c?.id || null) && t.title === title),
    'This task is already open.'
  )
  check(d.tasks.filter((t) => !t.closed).length < 500, 'Resolve a few tasks before adding more.')
  const t = { id: crypto.randomUUID(), at: Date.now(), title, note, customerId: c?.id || null, due }
  d.tasks.unshift(t)
  const history = d.tasks
    .filter((x) => x.closed)
    .sort((a, b) => b.closed - a.closed)
    .slice(0, 100)
  d.tasks = [...d.tasks.filter((x) => !x.closed), ...history]
  return t
}

const rules = [
  [
    'Opt-out',
    /\b(unsubscribe|opt[ -]?out|remove me|no more (?:messages|emails|calls)|stop(?: messaging| calling| sending| emailing| contacting| texting)? me|(?:do not|don't|never) (?:contact|call|message|email|text)|stop contacting|stop emailing)\b|^stop[.! ]*$/i,
    'Stop outreach. Confirm permission separately before resuming.',
  ],
  [
    'Human review',
    /\b(refund|cancel|fraud|complaint|lawyer|chargeback|angry|manager|human agent|unhappy|dispute)\b/i,
    'Pause selling. Review the request and document a resolution before resuming.',
  ],
  [
    'Price concern',
    /\b(expensive|cheaper|price|budget|cost|discount|afford|pricing)\b/i,
    'Ask which features matter most and check the margin before changing price.',
  ],
  [
    'Timing',
    /\b(later|next (?:month|quarter|week)|not now|busy|circle back|delay|postpone)\b/i,
    'Agree on a time to revisit the offer. Hold the draft until then.',
  ],
  [
    'Interest',
    /\b(interested|ready|sign up|go ahead|book|demo|trial|proceed)\b/i,
    'Confirm the requested next step and review the offer.',
  ],
]
export function classify(text) {
  const [kind, , action] = rules.find(([, re]) => re.test(text)) || [
    'General enquiry',
    null,
    'Review the question before drafting a reply.',
  ]
  return { kind, action, hold: ['Opt-out', 'Human review', 'Timing'].includes(kind) }
}
export function interaction(d, c, p) {
  const note = clean(p.note, 800)
  check(note, 'Paste a customer reply first.')
  const match = classify(p.optOut === true ? 'unsubscribe' : note)
  // A user can escalate any message. A softer classification never undoes a hold.
  const hold = match.hold || p.pause === true
  const entry = { at: Date.now(), note, ...match, hold }
  c.interactions = [entry, ...(c.interactions || [])].slice(0, 12)
  if (c.state === 'approved') c.state = 'pending'
  delete c.approvedDraft
  if (match.kind === 'Opt-out') c.consent = false
  if (hold) c.paused = true
  if (!d.tasks?.some((x) => x.customerId === c.id && !x.closed && x.title === 'Review customer reply')) {
    taskAction(d, {
      title: 'Review customer reply',
      customerId: c.id,
      note: match.action,
      due: p.due || dateKey(),
    })
  }
  return entry
}
export function dealReview(c, settings) {
  const spread = c.price - c.cost
  const breakEven = spread > 0 ? c.base + settings.outreach / spread : Infinity
  const downside = round(
    (Math.max(0, c.chance - settings.stress / 100) - c.base) * spread - settings.outreach
  )
  const floor =
    c.chance > 0 && settings.margin < 100
      ? Math.max(
          c.cost / (1 - settings.margin / 100),
          c.cost + (c.base * spread + settings.outreach + 0.01) / c.chance
        )
      : Infinity
  const minPrice = Number.isFinite(floor) ? Math.ceil(floor * 100) / 100 : null
  return {
    breakEven,
    downside,
    minPrice,
    discount: minPrice !== null ? Math.max(0, round(c.price - minPrice)) : 0,
  }
}
export function subscriptionScenario(row) {
  const fields = { users: 1e6, runs: plans.Pro.runs, cost: 100, overhead: 1e4, fixed: 1e7 }
  const values = {}
  for (const [k, max] of Object.entries(fields)) {
    const v = String(row[k])
    check(
      /^\d+(?:\.\d{1,3})?$/.test(v) &&
        +v <= max &&
        (!['users', 'runs'].includes(k) || Number.isInteger(+v)),
      'Check your scenario inputs.'
    )
    values[k] = +v
  }
  const { users, runs, cost, overhead, fixed } = values
  const unitMillis = plans.Pro.price * 1000 - Math.round(cost * 1000) * runs - Math.round(overhead * 1000)
  const unit = unitMillis / 1000
  const breakEven = unitMillis > 0 ? Math.ceil(Math.round(fixed * 1000) / unitMillis) : null
  const profit = round(unit * users - fixed)
  return {
    ...values,
    unit,
    profit,
    breakEven,
    fullUsage: round((plans.Pro.price - cost * plans.Pro.runs - overhead) * users - fixed),
  }
}
export function customerMatch(customers, question) {
  const normalize = (s) =>
    ' ' +
    s
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim() +
    ' '
  const q = normalize(question)
  const hits = customers.filter((c) =>
    [c.name, c.company].some((name) => name?.length >= 2 && q.includes(normalize(name)))
  )
  return hits
}
export function supportAnswer(d, question) {
  const q = question.replace(/^(?:policy|library|knowledge)\s*:\s*/i, '').trim()
  const [best, next] = searchLibrary(d.library || [], q)
  if (!best || next?.score === best.score)
    return {
      route: 'Human review',
      reply: best
        ? 'More than one reference matches equally well. Ask a more specific question or assign this for review.'
        : 'I couldn’t find a reliable match in the workspace library. Add an approved answer or queue this question for review.',
      handoff: true,
    }
  return {
    route: 'Knowledge',
    reply: best.body,
    source: { id: best.id, title: best.title, at: best.at },
    evidence: best.hits.slice(0, 8).join(', '),
  }
}
export function contextualAnswer(d, q, analysis) {
  if (/^(?:policy|library|knowledge)\s*:/i.test(q)) return supportAnswer(d, q)
  if (/\b(inbox|overdue|due today|my tasks|open tasks)\b/i.test(q)) {
    const rows = tasks(d).filter((t) => !t.closed)
    const due = rows.filter((x) => ['Today', 'Overdue'].includes(x.group))
    return {
      route: 'Inbox',
      page: 'inbox',
      reply:
        rows.length +
        ' open tasks, ' +
        due.length +
        ' due or overdue.' +
        (rows.length ? ' Next up is “' + rows[0].title + '” on ' + rows[0].due + ' UTC.' : ''),
    }
  }
  const hits = customerMatch(analysis.all, q)
  if (hits.length > 1)
    return {
      route: 'Identity check',
      reply: 'Multiple customers match. Open the exact customer record to avoid mixing accounts.',
      page: 'customers',
    }
  const last = d.messages.at(-1)
  const followup = /\b(their|them|they|that customer|this customer|what about it|for her|for him)\b/i.test(
    q
  )
  const c = hits[0] || (followup && analysis.all.find((x) => x.id === last?.customerId))
  if (c) {
    const ref = { customerId: c.id, route: 'Deal coach' }
    if (!analysis.queue.includes(c))
      return {
        ...ref,
        reply:
          label(c) +
          ' is outside the active queue. ' +
          (c.status === 'held' ? c.reason : c.status) +
          '. Review the customer record.',
      }
    if (/\b(risk|critic|challenge|break.?even|minimum price|lowest price|margin)\b/i.test(q)) {
      const review = dealReview(c, d.settings)
      return {
        ...ref,
        reply:
          label(c) +
          ' needs a win rate above ' +
          pct(review.breakEven) +
          ' to cover contact costs and organic sales. A drop of ' +
          d.settings.stress +
          ' percentage points leaves ' +
          money(review.downside, true) +
          ' estimated lift. The lowest price that clears both checks is ' +
          money(review.minPrice, true) +
          ' assuming constant conversion.',
      }
    }
    if (/\b(reply|objection|concern|history|said)\b/i.test(q) && c.interactions?.length) {
      const m = c.interactions[0]
      return { ...ref, reply: label(c) + ' · ' + m.kind + '. ' + m.action + '\nLatest note: ' + m.note }
    }
    return { ...ref, query: hits.length ? q : q + ' ' + c.name }
  }
  if (/\b(break.?even|subscriber economics)\b/i.test(q) && d.scenarios?.length) {
    const x = d.scenarios[0]
    return {
      route: 'Billing',
      page: 'billing',
      reply:
        'The latest saved scenario estimates ' +
        money(x.profit, true) +
        ' after entered costs. ' +
        (x.breakEven === null
          ? 'At these costs, adding subscribers produces no additional profit.'
          : 'Break-even volume is ' + x.breakEven + ' subscribers.'),
    }
  }
  if (/\b(market|trading|stock|backtest|drawdown|strategy|simulation)\b/i.test(q))
    return { route: 'Market lab', page: 'market' }
  if (/\b(billing|subscription|quota|usage)\b/i.test(q)) return { route: 'Billing', page: 'billing' }
  if (/\b(budget|stress|plan|downside)\b/i.test(q)) return { route: 'Planner', page: 'agents' }
  if (/\b(policy|terms|refunds?|support|hours|onboarding|delivery|shipping|warranty)\b/i.test(q))
    return supportAnswer(d, q)
  if (/\b(top|opportunit\w*|prioriti\w*|focus|first|highest|next|best)\b/i.test(q) && analysis.queue[0])
    return { route: 'Sales', customerId: analysis.queue[0].id }
  return { route: 'Workspace', page: 'overview' }
}
