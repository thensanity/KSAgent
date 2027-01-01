import React, { useState, useContext, createContext, useEffect, useRef } from 'react'
import {
  X,
  ArrowUp,
  ChevronDown,
  Sparkles,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Download,
  Plus,
  Search,
  Upload,
  CheckCheck,
} from 'lucide-react'
import { money, pct, plays, importCustomers, csv, draft, label } from './engine.mjs'
import { Brand, Badge, Orb, Performance } from './graphics.jsx'
import { dealReview } from './advisor.mjs'

export const Context = createContext()
export const useApp = () => useContext(Context)
export function go(path) {
  location.hash = path
}
export function download(filename, rows) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['\uFEFF' + csv(rows)], { type: 'text/csv' }))
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
export function Button({ children, icon: Icon, primary = false, className = '', ...props }) {
  return (
    <button className={'btn ' + (primary ? 'primary ' : '') + className} {...props}>
      {Icon && <Icon size={16} />}
      {children}
    </button>
  )
}
export function Field({ label, children, ...props }) {
  return (
    <label className="field">
      {label}
      {children || <input {...props} />}
    </label>
  )
}
export function Title({ name, sub, children }) {
  return (
    <div className="page-title between">
      <div>
        <h1>{name}</h1>
        {sub && <p>{sub}</p>}
      </div>
      <div className="row wrap">{children}</div>
    </div>
  )
}
export function Dialog({ title, children }) {
  const { open, error } = useApp()
  const ref = useRef(null)
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={() => open(null)}
      onClick={(e) => {
        if (e.target === ref.current) open(null)
      }}
    >
      <div className="modal">
        <div className="between modalhead">
          <h2>{title}</h2>
          <button className="icon" aria-label="Close" onClick={() => open(null)}>
            <X size={19} />
          </button>
        </div>
        {children}
        {error && (
          <div role="alert" className="alert">
            {error}
          </div>
        )}
      </div>
    </dialog>
  )
}
export function Prompt({ onAsk, cloud = false }) {
  const [question, set] = useState('')
  const { waiting } = useApp()
  return (
    <form
      className="prompt"
      onSubmit={async (e) => {
        e.preventDefault()
        if (question.trim() && (await onAsk(question))) set('')
      }}
    >
      <Sparkles size={18} />
      <input
        aria-label="Ask KSAgent"
        maxLength={1200}
        placeholder={cloud ? 'Ask the cloud model…' : 'Ask KSAgent…'}
        value={question}
        onChange={(e) => set(e.target.value)}
      />
      <button disabled={waiting} aria-label="Send question">
        <ArrowUp size={18} />
      </button>
    </form>
  )
}
export function Overview() {
  const { d, a, run, waiting } = useApp()
  const [days, setDays] = useState(30)
  return (
    <>
      <Title name="Overview">
        <label className="btn dropdown">
          <svg
            viewBox="0 0 24 24"
            width="16"
            height="16"
            stroke="currentColor"
            fill="none"
            strokeWidth="1.8"
          >
            <rect x="3" y="5" width="18" height="16" rx="2" />
            <path d="M3 10h18M8 2v6M16 2v6" />
          </svg>
          Last {days} days
          <ChevronDown size={14} />
          <select aria-label="Period" value={days} onChange={(e) => setDays(+e.target.value)}>
            {[7, 30, 90].map((n) => (
              <option value={n} key={n}>
                Last {n} days
              </option>
            ))}
          </select>
        </label>
        <Button
          primary
          icon={Sparkles}
          disabled={waiting}
          onClick={async () => {
            if (await run({ op: 'scan' })) go('agents')
          }}
        >
          Run agents
        </Button>
      </Title>
      <div className="hero">
        <Performance d={d} days={days} />
        <section className="card briefing">
          <div className="between">
            <h3>
              <Sparkles size={17} /> Agent briefing
            </h3>
            <span className="online">
              <i />
              Local
            </span>
          </div>
          <div className="art">
            <Orb />
          </div>
          <p>
            {a.queue.length ? (
              <>
                I found{' '}
                <strong>
                  {a.queue.length} {a.queue.length === 1 ? 'opportunity' : 'opportunities'}
                </strong>{' '}
                worth an estimated <strong>{money(a.value, true)}</strong> in extra profit.
              </>
            ) : (
              'Add customer offers to estimate profit and plan your next follow-up.'
            )}
          </p>
          <Prompt
            onAsk={async (question) => {
              if (!(await run({ op: 'chat', question }))) return false
              go('assistant')
              return true
            }}
          />
        </section>
      </div>
      <List overview />
    </>
  )
}
export function List({ overview = false, contacts = false }) {
  const { a, d, open } = useApp()
  const [filter, setFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const source = contacts ? a.all : a.queue
  const data = source.filter(
    (c) =>
      (filter === 'all' || c.status === filter || c.stage === filter) &&
      [c.name, c.company, c.contact, c.product].join(' ').toLowerCase().includes(search.toLowerCase())
  )
  const limit = overview ? 5 : 12
  const current = Math.max(0, Math.min(page, Math.ceil(data.length / limit) - 1))
  const rows = data.slice(current * limit, (current + 1) * limit)
  const filters = contacts
    ? {
        all: 'All customers',
        held: 'On hold',
        pending: 'Pending',
        approved: 'Approved',
        dismissed: 'Dismissed',
        closed: 'Closed',
      }
    : {
        all: 'All opportunities',
        pending: 'Pending',
        approved: 'Approved',
        ...Object.fromEntries(Object.entries(plays).map(([k, p]) => [k, p.name])),
      }
  const status = (c) =>
    ({ pending: 'Pending', approved: 'Approved', held: c.reason, closed: 'Closed', dismissed: 'Dismissed' }[
      c.status
    ])
  const exportRows = () =>
    download('ksagent-' + (contacts ? 'customers' : 'opportunities') + '.csv', [
      [
        'name',
        'company',
        'contact',
        'stage',
        'product',
        'price',
        'cost',
        'consent',
        'chance',
        'base',
        'status',
        'estimated_lift_usd',
      ],
      ...data.map((c) => [
        c.name,
        c.company,
        c.contact,
        c.stage,
        c.product,
        c.price,
        c.cost,
        c.consent,
        +(c.chance * 100).toFixed(2),
        +(c.base * 100).toFixed(2),
        status(c),
        ['pending', 'approved'].includes(c.status) ? c.value : '',
      ]),
    ])
  return (
    <>
      {!overview && (
        <Title
          name={contacts ? 'Customers' : 'Opportunities'}
          sub={
            contacts
              ? d.customers.length + ' customers · ' + a.held.length + ' on hold'
              : a.queue.length +
                ' eligible offers · ' +
                money(a.value, true) +
                ' estimated incremental profit'
          }
        >
          <Button icon={Download} onClick={exportRows}>
            Export
          </Button>
          {contacts && (
            <Button icon={Upload} onClick={() => open({ type: 'import' })}>
              Import CSV
            </Button>
          )}
          <Button primary icon={Plus} onClick={() => open({ type: 'customer' })}>
            Add customer
          </Button>
        </Title>
      )}
      <section className="card table-card">
        {overview ? (
          <div className="between list-top">
            <h2>Top opportunities</h2>
            <a href="#opportunities">
              View all <ArrowRight size={16} />
            </a>
          </div>
        ) : (
          <div className="between list-top">
            <div className="searchbox">
              <Search size={16} />
              <input
                aria-label="Search customers"
                value={search}
                placeholder="Search customers…"
                onChange={(e) => {
                  setPage(0)
                  setSearch(e.target.value)
                }}
              />
            </div>
            <select
              aria-label="Filter"
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value)
                setPage(0)
              }}
            >
              {Object.entries(filters).map(([k, n]) => (
                <option key={k} value={k}>
                  {n}
                </option>
              ))}
            </select>
          </div>
        )}
        {rows.length ? (
          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>{contacts ? 'Offer' : 'Opportunity'}</th>
                  <th className="optional">{contacts ? 'Permission' : 'Win chance'}</th>
                  <th>{contacts ? 'Status' : 'Est. profit'}</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <Brand c={c} />
                    </td>
                    <td>{contacts ? c.product || '—' : <Badge stage={c.stage} />}</td>
                    <td className="optional">
                      {contacts ? (
                        c.consent ? (
                          'Confirmed'
                        ) : (
                          'Missing'
                        )
                      ) : (
                        <span className="meter">
                          <span>
                            <i style={{ width: c.chance * 100 + '%' }} />
                          </span>
                          {pct(c.chance)}
                        </span>
                      )}
                    </td>
                    <td>
                      {contacts ? status(c) : <strong className="profit">{money(c.value, true)}</strong>}
                    </td>
                    <td>
                      <Button className="small" onClick={() => open({ type: 'review', id: c.id })}>
                        {contacts ? 'View' : c.status === 'approved' ? 'Outcome' : 'Review'}
                        <ChevronRight size={14} />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">
            {source.length ? 'No matching records.' : 'No eligible records yet.'}
            <Button icon={Plus} onClick={() => open({ type: 'customer' })}>
              Add customer
            </Button>
          </div>
        )}
        {!overview && data.length > limit && (
          <div className="between paging">
            <small>
              {current * limit + 1}–{current * limit + rows.length} of {data.length}
            </small>
            <div className="row">
              <Button aria-label="Previous" disabled={!current} onClick={() => setPage(current - 1)}>
                <ChevronLeft size={16} />
              </Button>
              <Button
                aria-label="Next"
                disabled={(current + 1) * limit >= data.length}
                onClick={() => setPage(current + 1)}
              >
                <ChevronRight size={16} />
              </Button>
            </div>
          </div>
        )}
      </section>
    </>
  )
}
export function CustomerForm({ id }) {
  const { d, run, waiting } = useApp()
  const c = d.customers.find((c) => c.id === id) || {}
  const [stage, set] = useState(c.stage || 'quote')
  return (
    <Dialog title={id ? 'Edit customer' : 'Add customer'}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          const row = Object.fromEntries(new FormData(e.currentTarget))
          row.consent = !!row.consent
          run({ op: id ? 'edit' : 'add', id, row }, 'Customer saved')
        }}
      >
        <div className="two">
          <Field name="name" label="Full name" defaultValue={c.name} required maxLength="100" />
          <Field name="company" label="Company" defaultValue={c.company} maxLength="100" />
        </div>
        <Field name="contact" label="Email or phone (optional)" defaultValue={c.contact} maxLength="180" />
        <div className="two">
          <Field label="Customer signal">
            <select name="stage" value={stage} onChange={(e) => set(e.target.value)}>
              {Object.entries(plays).map(([k, p]) => (
                <option key={k} value={k}>
                  {p.signal}
                </option>
              ))}
            </select>
          </Field>
          <Field name="product" label="Product or service" defaultValue={c.product} />
          {['price', 'cost', 'chance', 'base'].map((name, i) => (
            <Field
              key={name}
              name={name}
              type="number"
              min="0"
              max={i >= 2 ? 100 : 10000000}
              step=".01"
              label={['Price ($)', 'Direct cost ($)', 'Win with offer (%)', 'Without offer (%)'][i]}
              placeholder={i >= 2 ? 'Automatic' : ''}
              defaultValue={c[name] ?? ''}
            />
          ))}
        </div>
        <small>
          Blank percentages use the agent’s estimates from prior assumptions and recorded outcomes. Include
          the price, cost and product to qualify.
        </small>
        <label className="check">
          <input type="checkbox" name="consent" defaultChecked={c.consent} /> I have permission to contact
          this customer about this offer.
        </label>
        <Button primary disabled={waiting}>
          Save customer
        </Button>
      </form>
    </Dialog>
  )
}
export function ImportDialog() {
  const { run, waiting } = useApp()
  const [preview, set] = useState({})
  async function load(file) {
    try {
      if (!file || file.size > 1000000) throw Error('Select a CSV under 1 MB.')
      const text = await file.text()
      const rows = importCustomers(text)
      set({ text, rows })
    } catch (e) {
      set({ error: e.message })
    }
  }
  return (
    <Dialog title="Import customers">
      <div className="stack">
        <p>
          Upload a UTF-8 CSV with one customer per row. Relay’s name and phone export is supported.
          Customers without permission or complete offer details stay on hold.
        </p>
        <Button
          icon={Download}
          onClick={() =>
            download('customer-template.csv', [
              [
                'name',
                'company',
                'contact',
                'stage',
                'product',
                'price',
                'cost',
                'consent',
                'chance',
                'base',
              ],
              [
                'Example Customer',
                'Example Co',
                'test@example.com',
                'quote',
                'Service',
                500,
                210,
                false,
                50,
                22,
              ],
            ])
          }
        >
          Download CSV template
        </Button>
        <Field label="Customer CSV" type="file" accept=".csv" onChange={(e) => load(e.target.files[0])} />
        {preview.error && <div className="alert">{preview.error}</div>}
        {preview.rows && (
          <>
            <p>
              {preview.rows.length} records · {preview.rows.filter((c) => c.consent).length} with permission
            </p>
            {preview.rows.slice(0, 3).map((r, i) => (
              <Brand key={i} c={r} />
            ))}
            <Button
              primary
              disabled={waiting}
              onClick={() => run({ op: 'import', text: preview.text }, 'Customers imported')}
            >
              Import {preview.rows.length} customers
            </Button>
          </>
        )}
      </div>
    </Dialog>
  )
}
export function Review({ id }) {
  const { a, d, open, run, waiting } = useApp()
  const c = a.all.find((x) => x.id === id)
  const [won, setWon] = useState(true)
  const [copied, setCopied] = useState(false)
  const [text, setText] = useState(() => c.approvedDraft || draft(c))
  const eligible = ['pending', 'approved'].includes(c.status)
  const review = dealReview(c, d.settings)
  const control = c.reason === 'Control group' && c.status === 'held'
  const history = d.outcomes.filter((o) => o.customerId === id)
  const decide = (state) =>
    run(
      { op: 'decision', state, id, text },
      state === 'approved' ? 'Approved for manual follow-up. Nothing sent.' : 'Opportunity updated'
    )
  return (
    <Dialog title="Customer review">
      <div className="stack">
        <div className="between">
          <Brand c={c} />
          <Button className="small" onClick={() => open({ type: 'customer', id })}>
            Edit details
          </Button>
        </div>
        <div className="between">
          <Badge stage={c.stage} />
          <small>
            {c.product} {c.price ? money(c.price, true) : ''}
          </small>
        </div>
        <div className="row wrap">
          <Button className="small" onClick={() => open({ type: 'reply', id })}>
            Record reply
          </Button>
          <Button
            className="small"
            onClick={() => open({ type: 'task', customerId: id, title: 'Follow up with ' + label(c) })}
          >
            Add task
          </Button>
          {c.paused && (
            <Button
              className="small"
              disabled={waiting || !c.consent}
              onClick={() => run({ op: 'resume', id }, 'Hold cleared')}
            >
              Clear hold
            </Button>
          )}
        </div>
        {c.paused && (
          <small>
            Outreach paused. Resolve the reply in Inbox, verify permission and clear the hold separately.
          </small>
        )}
        {c.interactions?.length > 0 && (
          <details>
            <summary>Reply history · {c.interactions[0].kind}</summary>
            {c.interactions.map((m) => (
              <div key={m.at} className="inset">
                <b>{m.kind}</b> · {new Date(m.at).toLocaleDateString()}
                <p>{m.note}</p>
                <small>{m.action}</small>
              </div>
            ))}
          </details>
        )}
        {eligible ? (
          <>
            <div className="inset stack">
              <div className="between">
                <strong>Estimated incremental profit</strong>
                <b className="profit">{money(c.value, true)}</b>
              </div>
              <p>
                ({pct(c.chance)} with offer − {pct(c.base)} without) × {money(c.price - c.cost, true)}{' '}
                contribution − {money(d.settings.outreach, true)} outreach.
              </p>
              <small>
                {plays[c.stage].signal} · {pct(c.margin)} margin ·{' '}
                {d.customers.find((x) => x.id === id).chance != null
                  ? 'Custom win estimate'
                  : c.sample + ' past outreach outcomes plus a starting assumption'}
              </small>
              <details>
                <summary>Stress test and discount limit</summary>
                <p>
                  At a {d.settings.stress} percentage point drop in win rate, estimated extra profit is{' '}
                  {money(review.downside, true)}. Break-even win rate is {pct(review.breakEven)}.
                </p>
                <p>
                  Minimum offer price {money(review.minPrice, true)} · Maximum discount{' '}
                  {money(review.discount, true)}. This keeps modeled lift positive and meets the margin
                  floor at unchanged win rates.
                </p>
              </details>
            </div>
            <Field
              label={c.status === 'approved' ? 'Approved follow-up' : 'Suggested message · manual review'}
            >
              <textarea
                rows={5}
                readOnly={c.status === 'approved'}
                maxLength={2000}
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
            </Field>
            <small>
              {c.contact || 'No contact details'} ·{' '}
              {c.status === 'approved' ? 'Undo approval to revise.' : 'Approval saves your draft.'} Nothing
              sends automatically.
            </small>
            {c.status === 'pending' ? (
              <div className="row">
                <Button disabled={waiting} onClick={() => decide('dismissed')}>
                  Dismiss
                </Button>
                <Button disabled={waiting} primary icon={CheckCheck} onClick={() => decide('approved')}>
                  Approve for follow-up
                </Button>
              </div>
            ) : (
              <div className="row">
                <Button
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(text)
                      setCopied(true)
                    } catch {
                      setCopied('error')
                    }
                  }}
                >
                  {copied === 'error' ? 'Select and copy manually' : copied ? 'Copied' : 'Copy draft'}
                </Button>
                <Button onClick={() => decide('pending')}>Undo approval</Button>
              </div>
            )}
          </>
        ) : (
          <div className="inset">
            <b>{c.status === 'held' ? c.reason : 'Opportunity ' + c.status}</b>
            {c.state === 'approved' && (
              <Button className="small" onClick={() => decide('pending')}>
                Release reserved budget
              </Button>
            )}
            {control && (
              <p>
                Leave this customer uncontacted and log whether they purchase during the same observation
                period.
              </p>
            )}
          </div>
        )}
        {['closed', 'dismissed'].includes(c.status) && (
          <Button onClick={() => run({ op: 'reopen', id }, 'Reopened for review')}>
            Reopen opportunity
          </Button>
        )}
        {(c.status === 'approved' || control) && (
          <form
            className="stack rule"
            onSubmit={(e) => {
              e.preventDefault()
              run(
                { op: 'outcome', id, won, ...Object.fromEntries(new FormData(e.currentTarget)) },
                'Outcome recorded'
              )
            }}
          >
            <h3>Record actual outcome</h3>
            <select
              aria-label="Result"
              value={won ? 'win' : 'loss'}
              onChange={(e) => setWon(e.target.value === 'win')}
            >
              <option value="win">Won</option>
              <option value="loss">No sale</option>
            </select>
            <div className="two" key={String(won)}>
              <Field
                type="number"
                min={won ? 0.01 : 0}
                step=".01"
                required
                readOnly={!won}
                name="revenue"
                label="Revenue ($)"
                defaultValue={won ? c.price : 0}
              />
              <Field
                type="number"
                min="0"
                step=".01"
                required
                name="cost"
                label="All costs incl. outreach ($)"
                defaultValue={Number(((won ? c.cost : 0) + (control ? 0 : d.settings.outreach)).toFixed(2))}
              />
            </div>
            <Button primary disabled={waiting}>
              Save outcome
            </Button>
          </form>
        )}
        {history.map((r) => (
          <small key={r.id}>
            {new Date(r.at).toLocaleDateString()} · {r.won ? 'Won' : 'No sale'} · {money(r.profit, true)}{' '}
            contribution
          </small>
        ))}
      </div>
    </Dialog>
  )
}
