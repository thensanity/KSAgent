import React, { useState } from 'react'
import {
  Plus,
  CheckCheck,
  ArrowRight,
  BookOpen,
  MessageSquareText,
  Clock3,
  ShieldCheck,
  ChevronRight,
  Download,
  Search,
  ClipboardList,
  FileText,
  CalendarClock,
} from 'lucide-react'
import { Title, Button, Field, Dialog, useApp, download } from './ui.jsx'
import { money, pct, label, plans } from './engine.mjs'
import { tasks, classify, dateKey, subscriptionScenario } from './advisor.mjs'
import { strategies } from './market.mjs'
const stamp = (at) => new Date(at).toLocaleString()
const fields = (e) => Object.fromEntries(new FormData(e.currentTarget))

export function Inbox() {
  const { d, open } = useApp()
  const [filter, setFilter] = useState('Open')
  const rows = tasks(d)
  const customers = new Map(d.customers.map((c) => [c.id, c]))
  const filters = ['Open', 'Overdue', 'Today', 'Upcoming', 'Resolved']
  const filtered = (k) => rows.filter((t) => (k === 'Open' ? !t.closed : t.group === k))
  const visible = filtered(filter)
  return (
    <>
      <Title name="Inbox" sub="Track follow-ups and questions that need a person. Due dates use UTC.">
        <Button
          icon={Download}
          onClick={() =>
            download('ksagent-tasks.csv', [
              ['due', 'status', 'title', 'customer', 'note', 'resolution'],
              ...visible.map((t) => [
                t.due,
                t.group,
                t.title,
                t.customerId ? label(customers.get(t.customerId)) : '',
                t.note,
                t.outcome,
              ]),
            ])
          }
        >
          Export
        </Button>
        <Button icon={Plus} primary onClick={() => open({ type: 'task' })}>
          New task
        </Button>
      </Title>
      <section className="card">
        <div className="filters">
          {filters.map((k) => (
            <button key={k} aria-pressed={filter === k} onClick={() => setFilter(k)}>
              {k} <b>{filtered(k).length}</b>
            </button>
          ))}
        </div>
        {visible.map((t) => (
          <div className="task" key={t.id}>
            <span className={'task-symbol ' + t.group}>
              {t.closed ? (
                <CheckCheck size={19} />
              ) : t.group === 'Upcoming' ? (
                <CalendarClock size={19} />
              ) : (
                <Clock3 size={19} />
              )}
            </span>
            <div className="taskbody">
              <div className="row wrap">
                <h3>{t.title}</h3>
                <small>
                  {t.group} · {t.due}
                </small>
              </div>
              {t.note && <p>{t.note}</p>}
              {t.closed && (
                <small>
                  Resolved {stamp(t.closed)} · {t.outcome}
                </small>
              )}
              {t.customerId && (
                <button className="link" onClick={() => open({ type: 'review', id: t.customerId })}>
                  {label(customers.get(t.customerId))}
                  <ChevronRight size={14} />
                </button>
              )}
            </div>
            {!t.closed && (
              <Button className="small" onClick={() => open({ type: 'task', id: t.id })}>
                Resolve
              </Button>
            )}
          </div>
        ))}
        {!visible.length && (
          <div className="empty">
            <ClipboardList size={25} />
            No tasks in this view.
            <a href="#assistant">
              Ask the assistant <ArrowRight size={16} />
            </a>
          </div>
        )}
      </section>
    </>
  )
}
export function TaskForm({ id, customerId, title = '', note = '' }) {
  const { run, d, waiting } = useApp()
  const item = d.tasks.find((t) => t.id === id)
  return (
    <Dialog title={item ? 'Resolve task' : 'New task'}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          run(
            { op: item ? 'resolve' : 'task', id, ...fields(e) },
            item ? 'Task resolved' : 'Task added to Inbox'
          )
        }}
      >
        {item ? (
          <>
            <div className="inset stack">
              <b>{item.title}</b>
              <p>{item.note}</p>
            </div>
            <Field label="Resolution">
              <textarea required name="note" maxLength={600} placeholder="What did you check or change?" />
            </Field>
            <small>Resolving a task leaves any customer hold in place until you explicitly clear it.</small>
          </>
        ) : (
          <>
            <Field
              label="Task title"
              name="title"
              required
              defaultValue={title.slice(0, 140)}
              maxLength={140}
            />
            <Field label="Related customer">
              <select name="customerId" defaultValue={customerId || ''}>
                <option value="">No customer</option>
                {d.customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {label(c)} {c.company ? '· ' + c.name : ''}
                  </option>
                ))}
              </select>
            </Field>
            <Field type="date" label="Due date (UTC)" name="due" required defaultValue={dateKey()} />
            <Field label="Notes">
              <textarea name="note" maxLength={800} defaultValue={note.slice(0, 800)} />
            </Field>
          </>
        )}
        <Button primary disabled={waiting}>
          {item ? 'Save resolution' : 'Add to inbox'}
        </Button>
      </form>
    </Dialog>
  )
}

export function ReplyForm({ id }) {
  const { d, run, open, waiting } = useApp()
  const c = d.customers.find((c) => c.id === id)
  const [text, set] = useState('')
  const analysis = classify(text.trim())
  return (
    <Dialog title="Record customer reply">
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          run(
            {
              op: 'interaction',
              id,
              ...fields(e),
              pause: e.currentTarget.elements.pause.checked,
              optOut: e.currentTarget.elements.optOut.checked,
            },
            'Reply saved. Review it in Inbox.'
          )
        }}
      >
        <h3>{label(c)}</h3>
        <Field label="Customer reply">
          <textarea
            name="note"
            required
            value={text}
            maxLength={800}
            onChange={(e) => set(e.target.value)}
            placeholder="Paste a reply without sensitive details…"
          />
        </Field>
        {text.trim() && (
          <div className="inset stack">
            <h3>
              <MessageSquareText size={17} />
              {analysis.kind}
            </h3>
            <p>{analysis.action}</p>
          </div>
        )}
        <Field label="Review date (UTC)" type="date" name="due" required defaultValue={dateKey()} />
        <label className="check">
          <input
            name="pause"
            type="checkbox"
            key={String(analysis.hold)}
            defaultChecked={analysis.hold}
            disabled={analysis.hold}
          />
          Pause sales outreach pending review
        </label>
        <label className="check">
          <input
            name="optOut"
            type="checkbox"
            key={analysis.kind}
            defaultChecked={analysis.kind === 'Opt-out'}
            disabled={analysis.kind === 'Opt-out'}
          />
          Revoke contact permission
        </label>
        <small>
          This local keyword check can miss requests. Confirm the classification before saving. Opt-outs
          revoke permission. New replies invalidate open approvals.
        </small>
        <div className="row">
          <Button type="button" onClick={() => open({ type: 'review', id })}>
            Back
          </Button>
          <Button primary disabled={waiting}>
            Save reply
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
export function Library() {
  const { d, open } = useApp()
  const [q, set] = useState('')
  const [archived, setArchived] = useState(false)
  const articles = d.library.filter(
    (r) =>
      r.archived === archived && (r.title + ' ' + r.body).toLowerCase().includes(q.trim().toLowerCase())
  )
  return (
    <>
      <Title name="Knowledge library" sub="Give the local assistant approved answers to reference.">
        <Button primary icon={Plus} onClick={() => open({ type: 'article' })}>
          New reference
        </Button>
      </Title>
      <section className="card block stack">
        <div className="between wrap">
          <h2>
            <BookOpen size={18} />
            Business references
          </h2>
          <label className="check">
            <input type="checkbox" checked={archived} onChange={(e) => setArchived(e.target.checked)} />
            Show archived only
          </label>
        </div>
        <div className="searchbox">
          <Search size={17} />
          <input
            aria-label="Search references"
            value={q}
            placeholder="Search titles or content…"
            onChange={(e) => set(e.target.value)}
          />
        </div>
        <small>
          Ask “Library: refund policy” in local chat. The assistant quotes the best matching entry and links
          back here. It flags ties and weak matches for review. Cloud chat does not receive this library.
        </small>
      </section>
      {articles.length ? (
        <div className="agentgrid">
          {articles.map((row) => (
            <article key={row.id} className="card block stack reference">
              <h2>
                <FileText size={18} />
                {row.title}
              </h2>
              <p>{row.body}</p>
              <div className="between wrap">
                <small>Updated {stamp(row.at)}</small>
                <Button className="small" onClick={() => open({ type: 'article', id: row.id })}>
                  Edit reference
                </Button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="card empty">No matching references.</div>
      )}
    </>
  )
}
export function Article({ id }) {
  const { d, run, waiting } = useApp()
  const row = d.library.find((r) => r.id === id)
  return (
    <Dialog title={row ? 'Edit reference' : 'New reference'}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          run(
            { op: 'article', id, ...fields(e), archived: e.currentTarget.elements.archived.checked },
            'Reference saved'
          )
        }}
      >
        <Field label="Title" name="title" defaultValue={row?.title} maxLength={90} required />
        <Field label="Approved answer">
          <textarea name="body" rows={8} defaultValue={row?.body} maxLength={1800} required />
        </Field>
        <label className="check">
          <input name="archived" type="checkbox" defaultChecked={row?.archived} />
          Archive and exclude from future answers
        </label>
        <small>Use verified business information. Anyone using this account can read these answers.</small>
        <Button primary disabled={waiting}>
          Save reference
        </Button>
      </form>
    </Dialog>
  )
}
export function Sources({ message: m }) {
  const { d, open } = useApp()
  const source = m.source && d.library.find((r) => r.id === m.source.id)
  return (
    <div className="citations">
      {source && (
        <button onClick={() => open({ type: 'article', id: source.id })}>
          <BookOpen size={14} />
          {source.title}
          {source.archived ? ' · archived' : source.at !== m.source.at ? ' · updated since answer' : ''}
        </button>
      )}
      {m.customerId && (
        <button onClick={() => open({ type: 'review', id: m.customerId })}>
          Review customer <ArrowRight size={14} />
        </button>
      )}
      {m.page && (
        <a href={'#' + m.page}>
          Open {m.page} <ArrowRight size={14} />
        </a>
      )}
      {m.handoff && (
        <>
          <button
            onClick={() => open({ type: 'task', title: 'Research a customer question', note: m.question })}
          >
            Queue for review <ArrowRight size={14} />
          </button>
          <a href="#library">Open library</a>
        </>
      )}
      {m.evidence && <small>Matched terms · {m.evidence}</small>}
    </div>
  )
}
export function ReviewHistory() {
  const { d } = useApp()
  const [chosen, set] = useState('')
  const r = d.reviews.find((x) => String(x.at) === chosen) || d.reviews[0]
  if (!r) return null
  return (
    <section className="card block stack">
      <div className="between wrap">
        <h2>
          <ShieldCheck size={18} />
          Review history
        </h2>
        <select aria-label="Saved review" value={r.at} onChange={(e) => set(e.target.value)}>
          {d.reviews.map((x, i) => (
            <option key={x.at} value={x.at}>
              {i === 0 ? 'Latest · ' : ''}
              {stamp(x.at)}
            </option>
          ))}
        </select>
      </div>
      <div className="trace">
        {r.trace.map(([name, n, detail]) => (
          <div key={name}>
            <b>{name}</b>
            <strong>{n}</strong>
            <small>{detail}</small>
          </div>
        ))}
      </div>
      <p>
        {money(r.expected, true)} estimated lift · {money(r.downside, true)} stressed lift ·{' '}
        {money(r.reserved, true)} already reserved · {money(r.cost, true)} proposed against{' '}
        {money(r.rules.budget, true)} total.
      </p>
      <small>
        Margin floor {r.rules.margin}% · {money(r.rules.outreach, true)} per contact · {r.rules.stress}{' '}
        point drop in win rates. This is a saved snapshot.
      </small>
    </section>
  )
}
export function MarketReview() {
  const { d } = useApp()
  const [chosen, set] = useState('')
  const x = d.marketHistory.find((x) => String(x.at) === chosen) || d.marketHistory[0]
  if (!x) return null
  const { review: r } = x
  return (
    <section className="card block stack">
      <div className="between wrap">
        <h2>
          <ShieldCheck size={18} />
          Strategy stress test
        </h2>
        <select aria-label="Simulation history" value={x.at} onChange={(e) => set(e.target.value)}>
          {d.marketHistory.map((item, i) => (
            <option key={item.at} value={item.at}>
              {i === 0 ? 'Latest · ' : ''}
              {stamp(item.at)}
            </option>
          ))}
        </select>
      </div>
      <p>
        {x.source} from {r.start} to {r.end}. This test compares {x.options.bps} bps per side with{' '}
        {r.stressedBps} bps and checks consistency across three independent intervals at the original cost.
      </p>
      <div className="tablewrap">
        <table>
          <thead>
            <tr>
              {[
                'Strategy',
                'Return',
                'Vs. benchmark',
                'Higher cost',
                'Positive intervals',
                'Worst interval',
              ].map((t) => (
                <th key={t}>{t}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Object.entries(r.stats).map(([k, s]) => (
              <tr key={k}>
                <td>{strategies[k]}</td>
                <td>{pct(s.change)}</td>
                <td>{k === 'hold' ? 'Benchmark' : roundPoints(s.relative)}</td>
                <td>{pct(s.stress)}</td>
                <td>{s.wins} / 3</td>
                <td>{pct(s.worst)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <small>
        Each interval starts in cash with 20 earlier closes to initialize signals and liquidates at the end.
        Differences are in percentage points. The benchmark is buy and hold. Tiny samples can be misleading.
      </small>
      <Button
        icon={Download}
        onClick={() =>
          download('strategy-stress.csv', [
            [
              'strategy',
              'from',
              'to',
              'base_return',
              'difference',
              'stress_return',
              'interval_1',
              'interval_2',
              'interval_3',
            ],
            ...Object.entries(r.stats).map(([k, s]) => [
              strategies[k],
              r.start,
              r.end,
              s.change,
              s.relative,
              s.stress,
              ...s.returns,
            ]),
          ])
        }
      >
        Export stress test
      </Button>
    </section>
  )
}
function roundPoints(value) {
  return (100 * value).toFixed(2) + ' pp'
}

export function Economics({ users, cost, overhead, runs }) {
  const { d, run, waiting } = useApp()
  const [fixed, set] = useState(500)
  const input = { users, cost, overhead, runs, fixed }
  let scenario
  try {
    scenario = subscriptionScenario(input)
  } catch {}
  return (
    <>
      <Field
        type="number"
        step=".01"
        min="0"
        max="10000000"
        label="Fixed monthly costs ($)"
        value={fixed}
        onChange={(e) => set(e.target.value)}
      />
      {scenario ? (
        <>
          <div className="two">
            <div className="inset">
              <small>After fixed costs</small>
              <h2>{money(scenario.profit, true)}</h2>
            </div>
            <div className="inset">
              <small>Break-even volume</small>
              <h2>
                {scenario.breakEven === null ? 'No positive margin' : scenario.breakEven + ' subscribers'}
              </h2>
            </div>
          </div>
          <p>
            At the full {plans.Pro.runs} runs per subscriber, the same volume would leave{' '}
            {money(scenario.fullUsage, true)} after costs.
          </p>
          <Button disabled={waiting} onClick={() => run({ op: 'scenario', ...input }, 'Scenario saved')}>
            Save scenario
          </Button>
        </>
      ) : (
        <p>Check all five inputs. Use up to three decimal places.</p>
      )}
      {d.scenarios.length > 0 && (
        <div className="stack rule">
          <h3>Saved projections</h3>
          {d.scenarios.map((row) => (
            <div key={row.at} className="between wrap">
              <small>
                {stamp(row.at)} · {row.users} subscribers × {row.runs} runs at ${row.cost}/run ·{' '}
                {money(row.overhead, true)} each + {money(row.fixed, true)} fixed
              </small>
              <b>{money(row.profit, true)}</b>
            </div>
          ))}
        </div>
      )}
    </>
  )
}
