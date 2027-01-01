import React, { useId, useState, useMemo } from 'react'
import { ArrowDownRight, ArrowUpRight, TrendingUp, HeartHandshake, Mail, RotateCcw } from 'lucide-react'
import { plays, label, money, pct, summary } from './engine.mjs'

export function Orb() {
  const id = useId()
  const lines = Array.from({ length: 116 }, (_, i) => {
    const a = (i / 116) * Math.PI * 2
    const pts = Array.from({ length: 141 }, (_, j) => {
      const t = (j / 140) * Math.PI * 2
      const r = 59 + 14 * Math.cos(3 * t + a) + 5 * Math.sin(2 * a + 2 * t) + 2 * Math.sin(5 * t + a)
      const x = r * Math.cos(t) + 9 * Math.cos(a - t)
      const y = r * Math.sin(t) + 14 * Math.sin(a + t) + 6 * Math.sin(3 * a + t)
      return [100 + x, 100 + y].map((v) => v.toFixed(1)).join(',')
    })
    return (
      <polyline
        key={i}
        points={pts.join(' ')}
        strokeWidth={i % 4 ? 0.65 : 1.25}
        opacity={0.38 + 0.24 * Math.cos(a)}
      />
    )
  })
  return (
    <svg className="orb" viewBox="0 0 200 200" aria-hidden="true">
      <defs>
        <linearGradient id={id} x2=".8" y2=".95">
          <stop stopColor="#8ceaff" />
          <stop offset=".23" stopColor="#15b7ff" />
          <stop offset=".46" stopColor="#2454ff" />
          <stop offset=".72" stopColor="#6438ff" />
          <stop offset="1" stopColor="#eb94ff" />
        </linearGradient>
        <radialGradient id={id + 'c'} cx=".25" cy=".32" r=".76">
          <stop stopColor="#fff" />
          <stop offset=".39" stopColor="#c4f4ff" />
          <stop offset=".7" stopColor="#719bff" />
          <stop offset="1" stopColor="#5d4bff" />
        </radialGradient>
        <filter id={id + 'f'}>
          <feGaussianBlur stdDeviation="6" />
        </filter>
      </defs>
      <circle
        cx="100"
        cy="100"
        r="69"
        opacity=".72"
        filter={'url(#' + id + 'f)'}
        fill={'url(#' + id + 'c)'}
      />
      <g stroke={'url(#' + id + ')'} fill="none" transform="rotate(-28 100 100)">
        {lines}
      </g>
    </svg>
  )
}
export function Brand({ c }) {
  const icons = [
    <g fill="currentColor">
      {Array.from({ length: 10 }, (_, i) => (
        <rect
          key={i}
          x="14"
          y="1"
          width="4"
          height="12"
          rx="1"
          transform={'rotate(' + i * 36 + ' 16 16)'}
        />
      ))}
    </g>,
    <path d="M1 26 12 6l4.5 8-7.2 12zm12 0L23 7l8 19h-8l-1.6-5-2.8 5z" />,
    <g fill="none" stroke="currentColor" strokeWidth="3.4">
      <circle cx="16" cy="16" r="11" />
      <ellipse cx="16" cy="16" rx="16" ry="5.7" transform="rotate(-42 16 16)" />
    </g>,
    <path d="M1 4h9l6 13 6-13h9L17 29h-3z" />,
    <path d="m16 1 16 8-16 8L0 9zm-12 13 12 6 12-6 4 2-16 8-16-8zm0 7 12 6 12-6 4 2-16 8-16-8z" />,
    <path d="M1 26 15 4h7L9 26zm12 0L23 9l8 17z" />,
  ]
  const colors = ['#7352ef', '#1672df', '#f26936', '#1baf89', '#243254', '#4966ef']
  return (
    <span className="customer">
      <span className="avatar" style={{ color: colors[c.brand % 6] }}>
        {c.brand != null ? (
          <svg viewBox="0 0 32 32" fill="currentColor">
            {icons[c.brand % 6]}
          </svg>
        ) : (
          label(c).slice(0, 2).toUpperCase()
        )}
      </span>
      <span>
        <strong>{label(c)}</strong>
        <small>{c.company ? c.name : c.contact || c.product || 'No offer'}</small>
      </span>
    </span>
  )
}
export function Badge({ stage }) {
  const Icon = { expansion: TrendingUp, renewal: HeartHandshake, quote: Mail, inactive: RotateCcw }[stage]
  return (
    <span className={'badge ' + stage}>
      <Icon size={14} />
      {plays[stage].name}
    </span>
  )
}
const dayLabel = (n) =>
  new Date(n).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
function line(ys) {
  const x = (i) => (i * 1000) / (ys.length - 1)
  return ys
    .map((y, i) =>
      i === 0
        ? 'M0 ' + y
        : 'C' +
          (x(i - 1) + 0.42 * x(1)) +
          ' ' +
          ys[i - 1] +
          ' ' +
          (x(i) - 0.42 * x(1)) +
          ' ' +
          y +
          ' ' +
          x(i) +
          ' ' +
          y
    )
    .join(' ')
}
export function Graph({ dates, sets, format = money, fit = false, integer = false }) {
  const id = useId()
  const [cursor, setCursor] = useState(null)
  const data = sets.flatMap((s) => s.data)
  const max = Math.max(1, ...data),
    min = fit ? Math.min(max * 0.99, ...data) : Math.min(0, ...data)
  const base = 10 ** Math.floor(Math.log10((max - min) / 4))
  const tick = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map((n) => n * base).find((s) => s * 4 >= max - min)
  const step = integer ? Math.ceil(tick) : tick
  const low = Math.floor(min / step) * step
  const count = Math.ceil((max - low) / step)
  const y = (n) => 200 - ((n - low) / (step * count)) * 200
  const idx = cursor == null ? dates.length - 1 : Math.min(cursor, dates.length - 1)
  const xpos = (idx / (dates.length - 1)) * 100
  const short = (n) =>
    integer
      ? String(n)
      : Math.abs(n) >= 1000 && step >= 100
      ? '$' + +(n / 1000).toFixed(1) + 'k'
      : step < 1
      ? money(n, true)
      : format(n)
  const paths = useMemo(() => sets.map((s) => line(s.data.map(y))), [sets, low, step, count])
  return (
    <div
      className="graph"
      role="img"
      aria-label={sets.map((s) => s.name + ' ending at ' + format(s.data.at(-1))).join(', ')}
    >
      {Array.from({ length: count + 1 }, (_, i) => (
        <div className="gridline" key={i} style={{ bottom: (i / count) * 100 + '%' }}>
          <span>{short(low + i * step)}</span>
        </div>
      ))}
      <svg width="100%" height="100%" viewBox="0 0 1000 200" preserveAspectRatio="none">
        <defs>
          <linearGradient id={id} x2="0" y2="1">
            <stop stopColor="#3262ff" stopOpacity=".2" />
            <stop offset="1" stopColor="#3262ff" stopOpacity=".012" />
          </linearGradient>
        </defs>
        <path d={paths[0] + ' L1000 200 L0 200 Z'} fill={'url(#' + id + ')'} />
        {sets.map((s, i) => (
          <path
            key={s.name}
            d={paths[i]}
            fill="none"
            stroke={s.color}
            strokeWidth={s.dashed ? 2 : 2.6}
            strokeDasharray={s.dashed ? '5 6' : undefined}
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
      <div className="dates">
        {[0, 0.2, 0.4, 0.6, 0.8, 1].map((p) => (
          <span key={p}>{dates[Math.round(p * (dates.length - 1))]}</span>
        ))}
      </div>
      <div className="dates compact-dates">
        {[0, 0.5, 1].map((p) => (
          <span key={p}>{dates[Math.round(p * (dates.length - 1))]}</span>
        ))}
      </div>
      <div
        className="hoverchart"
        onPointerMove={(e) => {
          const b = e.currentTarget.getBoundingClientRect()
          setCursor(Math.max(0, Math.round(((e.clientX - b.left) / b.width) * (dates.length - 1))))
        }}
        onPointerLeave={() => setCursor(null)}
      >
        <div className={'guide ' + (cursor == null ? 'last' : '')} style={{ left: xpos + '%' }}>
          <i style={{ top: y(sets[0].data[idx]) / 2 + '%' }} />
          {cursor != null && (
            <div className={'chart-tip ' + (xpos > 52 ? 'flip' : '')}>
              <b>{dates[idx]}</b>
              {sets.map((s) => (
                <span key={s.name}>
                  {s.name} <b>{format(s.data[idx])}</b>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
export function Performance({ d, days }) {
  const [metric, setMetric] = useState('profit')
  const { current, previous } = summary(d.outcomes, days)
  const diff = previous[metric] > 0 ? (current[metric] - previous[metric]) / previous[metric] : null
  const fmt = metric === 'wins' ? (n) => String(n) : (n) => money(n)
  const Arrow = diff < 0 ? ArrowDownRight : ArrowUpRight
  return (
    <section className="card performance">
      <div className="between chart-head">
        <div className="tabs">
          {Object.entries({ profit: 'Profit', revenue: 'Revenue', wins: 'Deals won' }).map(([k, name]) => (
            <button key={k} className={metric === k ? 'selected' : ''} onClick={() => setMetric(k)}>
              {name}
            </button>
          ))}
        </div>
        <span className="legend">
          <i /> Previous period
        </span>
      </div>
      <div className="chart-value">
        <strong>{fmt(current[metric])}</strong>
        {diff != null && (
          <span className={'change ' + (diff < 0 ? 'red' : '')}>
            <Arrow size={15} />
            {pct(Math.abs(diff))}
          </span>
        )}
      </div>
      <small>
        {metric === 'profit'
          ? 'Recorded contribution before overhead'
          : metric === 'revenue'
          ? 'Recorded sales'
          : 'Recorded wins'}{' '}
        · Last {days} days
      </small>
      <Graph
        integer={metric === 'wins'}
        dates={current.series.map((r) => dayLabel(r.at))}
        format={fmt}
        sets={[
          { name: 'Current', color: '#335fff', data: current.series.map((x) => x[metric]) },
          { name: 'Previous', color: '#a2afca', data: previous.series.map((x) => x[metric]), dashed: true },
        ]}
      />
    </section>
  )
}
