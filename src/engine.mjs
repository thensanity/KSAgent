export const plans = {
  Starter: { price: 0, runs: 15, customers: 50 },
  Pro: { price: 29, runs: 500, customers: 2500 },
}

export const plays = {
  expansion: {
    name: 'Upsell',
    team: 'Expansion',
    signal: 'Ready to upgrade',
    prior: 65,
    base: 20,
    action: 'Offer an upgrade',
  },
  renewal: {
    name: 'Retention',
    team: 'Retention',
    signal: 'Renewal due',
    prior: 78,
    base: 48,
    action: 'Start a renewal conversation',
  },
  quote: {
    name: 'Follow-up',
    team: 'Conversion',
    signal: 'Open quote',
    prior: 56,
    base: 23,
    action: 'Follow up on a quote',
  },
  inactive: {
    name: 'Win-back',
    team: 'Recovery',
    signal: 'Inactive customer',
    prior: 35,
    base: 12,
    action: 'Invite a customer back',
  },
}
export const round = (n) => Math.round(n * 100) / 100
export const money = (n, exact = false) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: exact ? 2 : 0,
    minimumFractionDigits: exact ? 2 : 0,
  }).format(n)
export const pct = (n) => round(n * 100).toLocaleString('en-US', { maximumFractionDigits: 1 }) + '%'
export const sum = (rows, field) => round(rows.reduce((s, x) => s + x[field], 0))
export function check(condition, message) {
  if (!condition) throw Object.assign(new Error(message), { status: 400 })
}
export const label = (c) => c.company || c.name
export function amount(n, max = 10000000) {
  check(
    (typeof n === 'number' || typeof n === 'string') && /^\d+(\.\d{1,2})?$/.test(String(n)) && +n <= max,
    'Enter a non-negative number up to ' + max + ' with at most two decimal places.'
  )
  return +n
}
export function clean(s, limit = 100) {
  check(
    typeof s === 'string' && s.trim().length <= limit && !s.includes('\0'),
    'Check text fields and their lengths.'
  )
  return s.trim()
}
export function customer(raw) {
  const name = clean(raw.name)
  check(name, 'Customer name is required.')
  const stage = clean(raw.stage || 'quote')
  check(Object.hasOwn(plays, stage), 'Use quote, expansion, renewal or inactive as the stage.')
  const c = {
    name,
    stage,
    company: clean(raw.company || ''),
    contact: clean(raw.contact || '', 180),
    product: clean(raw.product || ''),
    consent: raw.consent === true,
  }
  for (const k of ['price', 'cost', 'chance', 'base']) {
    c[k] =
      raw[k] == null || raw[k] === ''
        ? null
        : amount(raw[k], ['chance', 'base'].includes(k) ? 100 : 10000000)
  }
  return c
}

// Treat each play's prior as 12 observations. Never train on drafts or rejected offers.
export function learn(outcomes) {
  const counts = {}
  for (const [stage, play] of Object.entries(plays)) {
    const rows = outcomes.filter((r) => r.stage === stage)
    const group = (control) => {
      const cases = rows.filter((r) => r.control === control)
      const wins = cases.filter((r) => r.won).length
      const prior = control ? play.base : play.prior
      return { n: cases.length, wins, rate: (wins + (12 * prior) / 100) / (cases.length + 12) }
    }
    counts[stage] = { action: group(false), baseline: group(true) }
  }
  return counts
}
export function score(c, model, settings, adjustment = {}) {
  const stats = model[c.stage]
  const chance = c.chance == null ? stats.action.rate : c.chance / 100
  const base = c.base == null ? stats.baseline.rate : c.base / 100
  const price = round(c.price * (1 - (adjustment.discount || 0) / 100))
  const margin = price ? (price - c.cost) / price : 0
  // A discount only applies to the offer. Organic purchases pay full price.
  const value = round(chance * (price - c.cost) - base * (c.price - c.cost) - settings.outreach)
  let reason = ''
  if (!c.consent) reason = 'Permission needed'
  else if (c.paused) reason = 'Human review required'
  else if (!c.price || c.cost == null || !c.product) reason = 'Missing offer details'
  else if (margin * 100 < settings.margin) reason = 'Below margin floor'
  else if (value <= 0) reason = 'No expected gain'
  else if (c.control) reason = 'Control group'
  const status = ['closed', 'dismissed'].includes(c.state) ? c.state : reason ? 'held' : c.state
  return { ...c, price, chance, base, margin, value, status, reason, sample: stats.action.n }
}
export function analyze(data, adjustment) {
  const model = learn(data.outcomes)
  const all = data.customers.map((c) => score(c, model, data.settings, adjustment))
  const queue = all
    .filter((c) => ['pending', 'approved'].includes(c.status))
    .sort((a, b) => b.value - a.value)
  return {
    model,
    all,
    queue,
    pending: queue.filter((c) => c.status === 'pending'),
    held: all.filter((c) => c.status === 'held'),
    value: sum(queue, 'value'),
  }
}
// With one fixed cost per contact, taking the highest positive stressed
// contributions first maximizes this scenario under the budget.
export function planReview(data, analysis = analyze(data)) {
  const { budget = 120, outreach, stress = 10 } = data.settings
  const reserved = round(data.customers.filter((c) => c.state === 'approved').length * outreach)
  const slots = outreach
    ? Math.max(
        0,
        Math.floor((Math.round(budget * 100) - Math.round(reserved * 100)) / Math.round(outreach * 100))
      )
    : analysis.pending.length
  const candidates = analysis.pending
    .map((c) => ({
      ...c,
      downside: round((Math.max(0, c.chance - stress / 100) - c.base) * (c.price - c.cost) - outreach),
    }))
    .filter((c) => c.downside > 0)
    .sort((a, b) => b.downside - a.downside)
  const selected = candidates.slice(0, slots)
  return {
    selected,
    reserved,
    cost: round(outreach * selected.length),
    expected: sum(selected, 'value'),
    downside: sum(selected, 'downside'),
    excluded: analysis.pending.length - candidates.length,
    waiting: candidates.length - selected.length,
  }
}
export function draft(c) {
  const prompt = {
    expansion: 'Would it be useful to compare an upgrade to ' + c.product + ' with what you have today?',
    renewal: 'Would you like to review your renewal for ' + c.product + ' or discuss any changes you need?',
    quote: 'Do you have any questions about the quote for ' + c.product + '?',
    inactive: 'Are you still interested in ' + c.product + '? I’d be happy to catch you up.',
  }
  const latest = c.interactions?.[0]
  if (latest?.kind === 'Price concern')
    prompt[c.stage] =
      'Thanks for sharing your budget concerns about ' +
      c.product +
      '. Which features do you need most? I can check the options that fit.'
  if (latest?.kind === 'Interest')
    prompt[c.stage] =
      'Thanks for your interest in ' +
      c.product +
      '. Would a short walkthrough help you decide on the next step?'
  return (
    'Hi ' +
    c.name.split(' ')[0] +
    ',\n\n' +
    prompt[c.stage] +
    ' The price is ' +
    money(c.price, true) +
    '. I can send a breakdown if that helps.\n\nIf you’d prefer no more follow-ups, just let me know.'
  )
}

export function summary(outcomes, days = 30, now = Date.now()) {
  const end = Math.floor(now / 86400000)
  function window(back) {
    const start = end - days + 1 - back
    const rows = outcomes.filter(
      (r) => Math.floor(r.at / 86400000) >= start && Math.floor(r.at / 86400000) < start + days
    )
    const wins = rows.filter((r) => r.won).length
    const totals = { profit: sum(rows, 'profit'), revenue: sum(rows, 'revenue'), wins, count: rows.length }
    const series = []
    let running = { profit: 0, revenue: 0, wins: 0 }
    for (let i = 0; i < days; i++) {
      const day = start + i
      const items = rows.filter((r) => Math.floor(r.at / 86400000) === day)
      running = {
        profit: round(running.profit + sum(items, 'profit')),
        revenue: round(running.revenue + sum(items, 'revenue')),
        wins: running.wins + items.filter((r) => r.won).length,
      }
      series.push({ ...running, at: day * 86400000 })
    }
    return { ...totals, series }
  }
  return { current: window(0), previous: window(days) }
}

export function parseCsv(input) {
  check(typeof input === 'string' && input.length <= 1000000, 'Upload a CSV under 1 MB.')
  const text = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n') + '\n'
  const rows = []
  let field = '',
    row = [],
    quote = false,
    closed = false
  for (let i = 0; i < text.length; i++) {
    const x = text[i]
    if (quote) {
      if (x !== '"') field += x
      else if (text[i + 1] === '"') {
        field += '"'
        i++
      } else {
        quote = false
        closed = true
      }
    } else if (x === ',' || x === '\n') {
      row.push(field.trim())
      field = ''
      closed = false
      if (x === '\n') {
        if (row.some(Boolean)) rows.push(row)
        row = []
      }
    } else if (x === '"' && !field && !closed) quote = true
    else {
      check(!closed && x !== '"', 'Invalid CSV quoting.')
      field += x
    }
  }
  check(!quote && rows.length >= 2, 'Include a header and at least one complete row.')
  const headers = rows.shift().map((h) => h.toLowerCase())
  check(
    headers.every(Boolean) && new Set(headers).size === headers.length,
    'Check for missing or duplicate column names.'
  )
  return rows.map((values, i) => {
    check(values.length === headers.length, 'CSV column mismatch in row ' + (i + 2) + '.')
    return Object.fromEntries(headers.map((k, j) => [k, values[j]]))
  })
}

export function importCustomers(text) {
  return parseCsv(text).map((r, i) => {
    try {
      check(
        ['', 'true', 'false', 'yes', 'no', '0', '1'].includes((r.consent || '').toLowerCase()),
        'Invalid consent value.'
      )
      return customer({
        ...r,
        contact: r.contact || r.email || r.phone?.replace(/^'\+/, '+'),
        consent: /^(true|yes|1)$/i.test(r.consent),
      })
    } catch (e) {
      throw Object.assign(Error('Row ' + (i + 2) + ': ' + e.message), { status: 400 })
    }
  })
}
export function csv(rows) {
  return rows
    .map((row) =>
      row
        .map((x) => {
          const s = typeof x === 'string' ? x.replace(/^(\s*[=+@\-\t\r\n])/, "'$1") : String(x ?? '')
          return '"' + s.replaceAll('"', '""') + '"'
        })
        .join(',')
    )
    .join('\r\n')
}
