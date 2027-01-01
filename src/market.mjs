import { check, parseCsv, amount, round } from './engine.mjs'
export const strategies = { trend: 'Trend following', dip: 'Buy the dip', hold: 'Buy and hold' }
export function sampleMarket() {
  let seed = 27,
    close = 100
  return Array.from({ length: 320 }, (_, i) => {
    seed = (seed * 16807) % 2147483647
    close *= 1 + Math.cos(i / 17) * 0.004 + (seed / 2147483647 - 0.48) * 0.043
    return { date: new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10), close: round(close) }
  })
}
export function parsePrices(text) {
  const rows = parseCsv(text)
  check(rows.length >= 60 && rows.length <= 5000, 'Include 60–5,000 closing prices.')
  let last = ''
  return rows.map(({ date, close }) => {
    check(
      /^\d{4}-\d{2}-\d{2}$/.test(date) &&
        Number.isFinite(Date.parse(date)) &&
        date === new Date(date).toISOString().slice(0, 10) &&
        date > last,
      'Use distinct, ascending YYYY-MM-DD dates.'
    )
    check(
      /^\d+(\.\d+)?$/.test(close) && +close >= 0.000001 && +close <= 1e8,
      'Use positive closing prices from 0.000001 to 100,000,000.'
    )
    last = date
    return { date, close: +close }
  })
}
// Signals are decided after yesterday's close and filled at today's close.
// Break ties by staying in cash. Apply both sides of costs, including liquidation.
export function simulate(prices, options) {
  const capital = amount(options.capital),
    friction = amount(options.bps, 500) / 10000
  const stop = amount(options.stop, 100) / 100
  check(capital >= 1 && stop > 0, 'Use at least $1 starting cash and a positive loss limit.')
  const start = options.holdout ? Math.floor(prices.length * 0.7) : 20
  const runs = {}
  for (const key of Object.keys(strategies)) {
    let cash = capital,
      units = 0,
      peak = cash,
      drawdown = 0,
      stopped = false,
      fees = 0
    const curve = [],
      orders = []
    for (let i = start; i < prices.length; i++) {
      const previous = prices[i - 1].close,
        { date, close } = prices[i]
      const avg = (n) => prices.slice(i - n, i).reduce((s, x) => s + x.close, 0) / n
      const slow = avg(20)
      const signal =
        key === 'hold' ||
        (key === 'trend' ? avg(5) > slow : units ? previous < slow : previous < slow * 0.97)
      const buy = signal && !stopped && i < prices.length - 1
      if (buy && !units) {
        units = cash / (close * (1 + friction))
        fees += units * close * friction
        cash = 0
        orders.push({ date, side: 'Buy', close })
      } else if (!buy && units) {
        cash = units * close * (1 - friction)
        fees += units * close * friction
        units = 0
        orders.push({ date, side: 'Sell', close })
      }
      const equity = cash + units * close
      peak = Math.max(peak, equity)
      drawdown = Math.max(drawdown, 1 - equity / peak)
      if (key !== 'hold' && drawdown >= stop) stopped = true
      curve.push({ date, equity: round(equity) })
    }
    check(Number.isFinite(cash) && cash < 1e15, 'The price range produces an unsupported account value.')
    runs[key] = {
      curve,
      orders,
      drawdown,
      stopped,
      fees: round(fees),
      balance: round(cash),
      change: cash / capital - 1,
    }
  }
  return runs
}

// Reset cash and the drawdown high-water mark for each independent test.
// The 20 closes before each block are only used to initialize indicators.
export function assessMarket(prices, options, runs) {
  const start = options.holdout ? Math.floor(prices.length * 0.7) : 20
  const stressedBps = Math.min(500, Math.max(options.bps * 2, options.bps + 10))
  const stress = simulate(prices, { ...options, bps: stressedBps })
  const blocks = Array.from({ length: 3 }, (_, i) => {
    const at = (n) => start + Math.floor(((prices.length - start) * n) / 3)
    return simulate(prices.slice(at(i) - 20, at(i + 1)), { ...options, holdout: false })
  })
  return {
    start: prices[start].date,
    end: prices.at(-1).date,
    stressedBps,
    stats: Object.fromEntries(
      Object.keys(strategies).map((key) => {
        const r = runs[key]
        const returns = blocks.map((b) => b[key].change)
        return [
          key,
          {
            change: r.change,
            relative: r.change - runs.hold.change,
            drawdown: r.drawdown,
            stress: stress[key].change,
            wins: returns.filter((n) => n > 0).length,
            worst: Math.min(...returns),
            returns,
          },
        ]
      })
    ),
  }
}
