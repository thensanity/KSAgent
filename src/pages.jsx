import React, { useState, useEffect, useRef } from 'react'
import {
  Sparkles,
  ArrowUpRight,
  Play,
  Download,
  FlaskConical,
  ShieldCheck,
  Settings2,
  Check,
  LogIn,
  LogOut,
  LockKeyhole,
  CircleCheck,
  ArrowRight,
} from 'lucide-react'
import { Title, Button, Field, Prompt, useApp, go, Dialog, download } from './ui.jsx'
import { Orb, Badge, Graph } from './graphics.jsx'
import { money, pct, plays, plans, sum, planReview, label } from './engine.mjs'
import { strategies, sampleMarket } from './market.mjs'
import { Economics, MarketReview, ReviewHistory, Sources } from './workbench.jsx'

export function Assistant() {
  const { d, account, run, waiting } = useApp()
  const [mode, setMode] = useState('chat')
  const end = useRef(null)
  useEffect(() => {
    if (d.messages.length) end.current.scrollIntoView({ block: 'nearest' })
  }, [d.messages.length, waiting])
  const ask = (question) => run({ op: mode, question })
  const prompts = [
    'Which customer should I focus on first?',
    'What if we discount 10%?',
    'Show recorded profit',
    'Draft a follow-up for the top customer',
    'Compare market simulations',
    'Why are customers on hold?',
    'Build an outreach plan',
    'What is due today?',
    'What is the refund policy?',
  ]
  return (
    <>
      <Title name="AI assistant" sub="Ask about customer offers, profit scenarios or market results.">
        <a href="#billing">
          {d.used} of {plans[d.plan].runs} runs
        </a>
      </Title>
      <div className="card chat">
        <div className="thread">
          {!d.messages.length && (
            <div className="intro">
              <Orb />
              <h2>What would you like to explore?</h2>
              <p>Workspace mode checks your records and answers from approved references.</p>
            </div>
          )}
          {d.messages.map((m, i) => (
            <div key={i} className="turn">
              <div className="question">{m.question}</div>
              <div className="answer">
                <h3>
                  <Sparkles size={16} /> KSAgent{' '}
                  <small>{m.cloud ? 'Cloud · Verify before use' : m.route || 'Local'}</small>
                </h3>
                {m.reply}
                <Sources message={m} />
              </div>
            </div>
          ))}
          {waiting && <p>Checking your question…</p>}
          <div ref={end} />
        </div>
        <div className="chips">
          {prompts.map((q) => (
            <button key={q} disabled={waiting} onClick={() => ask(q)}>
              {q}
              <ArrowUpRight size={14} />
            </button>
          ))}
        </div>
        <Prompt onAsk={ask} cloud={mode === 'cloud'} />
        <div className="row wrap">
          <select
            value={mode}
            disabled={waiting}
            aria-label="Assistant mode"
            onChange={(e) => setMode(e.target.value)}
          >
            <option value="chat">Workspace</option>
            {account.ollama && <option value="ollama">Ollama</option>}
            {account.cloud && d.plan === 'Pro' && <option value="cloud">OpenAI</option>}
          </select>
          <small>
            {mode === 'cloud'
              ? 'Questions and aggregate metrics go to OpenAI. API costs can apply. Omit private details.'
              : mode === 'ollama'
              ? 'Questions and aggregate metrics go to your Ollama service. Verify the model’s response.'
              : 'One run per question. Use “Library:” for a reference lookup.'}
          </small>
          <a href="#library">Manage knowledge</a>
        </div>
      </div>
    </>
  )
}
export function Market() {
  const { d, run, waiting } = useApp()
  const [file, setFile] = useState(null)
  const [error, setError] = useState('')
  const [selected, select] = useState('trend')
  const result = d.market
  const v = result?.options || { capital: 10000, bps: 12, stop: 15, holdout: true }
  const colors = ['#345fff', '#0bb28c', '#929fbb']
  const test = async (e) => {
    e.preventDefault()
    setError('')
    const fields = Object.fromEntries(new FormData(e.currentTarget))
    if (file && (!file.size || file.size > 1000000)) return setError('Choose a non-empty file up to 1 MB.')
    try {
      await run(
        { op: 'market', ...fields, holdout: !!fields.holdout, text: file ? await file.text() : '' },
        'Simulation completed'
      )
    } catch {
      setError('Cannot read this file.')
    }
  }
  return (
    <>
      <Title name="Market lab" sub="Compare two long-only strategies with a buy-and-hold benchmark.">
        <Button
          icon={Download}
          onClick={() =>
            download('sample-prices.csv', [
              ['date', 'close'],
              ...sampleMarket().map((p) => [p.date, p.close]),
            ])
          }
        >
          Sample CSV
        </Button>
      </Title>
      <section className="card block stack">
        <h2>
          <FlaskConical size={19} /> Simulation only
        </h2>
        <p>
          Use synthetic prices or upload 60–5,000 chronological closing prices with date and close columns.
          No brokerage connection, orders or real funds.
        </p>
        <form className="stack" onSubmit={test}>
          <div className="formline">
            <Field
              label="Prices (optional CSV)"
              type="file"
              accept=".csv"
              onChange={(e) => setFile(e.target.files[0])}
            />
            <Field
              label="Starting cash ($)"
              name="capital"
              type="number"
              min="1"
              max="10000000"
              step=".01"
              defaultValue={v.capital}
              required
            />
            <Field
              label="Cost per side (bps)"
              type="number"
              min="0"
              max="500"
              name="bps"
              step=".01"
              defaultValue={v.bps}
              required
            />
            <Field
              label="Drawdown stop (%)"
              type="number"
              name="stop"
              min=".01"
              max="100"
              step=".01"
              defaultValue={v.stop}
              required
            />
          </div>
          <div className="between wrap">
            <label className="check">
              <input type="checkbox" name="holdout" defaultChecked={v.holdout} />
              Evaluate only the last 30% of dates
            </label>
            <Button icon={Play} primary disabled={waiting}>
              Run simulation
            </Button>
          </div>
          {error && <div className="alert">{error}</div>}
        </form>
      </section>
      {result && (
        <section className="card block stack">
          <div className="between wrap">
            <h2>Simulated equity</h2>
            <small>
              {result.source} · {money(v.capital, true)} start · {v.bps} bps · {v.stop}% stop ·{' '}
              {v.holdout ? 'Final 30%' : 'Full period'}
            </small>
          </div>
          <div className="legendlist">
            {Object.keys(strategies).map((k, i) => (
              <span key={k}>
                <i style={{ background: colors[i] }} />
                {strategies[k]}
              </span>
            ))}
          </div>
          <div className="marketGraph">
            <Graph
              fit
              dates={result.runs.trend.curve.map((c) => c.date)}
              sets={Object.entries(result.runs).map(([k, r], i) => ({
                name: strategies[k],
                color: colors[i],
                data: r.curve.map((x) => x.equity),
                dashed: i === 2,
              }))}
            />
          </div>
          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  {['Strategy', 'Ending cash', 'Return', 'Max drawdown', 'Costs', 'Fills'].map((x) => (
                    <th key={x}>{x}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Object.entries(result.runs).map(([k, r]) => (
                  <tr key={k}>
                    <td>
                      {strategies[k]}
                      {r.stopped && <small>Stopped</small>}
                    </td>
                    <td>{money(r.balance, true)}</td>
                    <td>{pct(r.change)}</td>
                    <td>{pct(r.drawdown)}</td>
                    <td>{money(r.fees, true)}</td>
                    <td>{r.orders.length}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="row wrap">
            <select
              aria-label="Trade log strategy"
              value={selected}
              onChange={(e) => select(e.target.value)}
            >
              {Object.keys(strategies).map((k) => (
                <option key={k} value={k}>
                  {strategies[k]}
                </option>
              ))}
            </select>
            <Button
              icon={Download}
              onClick={() =>
                download(selected + '-fills.csv', [
                  ['date', 'side', 'close'],
                  ...result.runs[selected].orders.map((o) => [o.date, o.side, o.close]),
                ])
              }
            >
              Export fills
            </Button>
          </div>
        </section>
      )}
      <div className="card block stack">
        <h2>Strategy rules</h2>
        <p>
          <b>Trend following</b> holds when the 5-close average exceeds the 20-close average.{' '}
          <b>Buy the dip</b> enters 3% below the 20-close average and exits when the price recovers to that
          average.
        </p>
        <p>
          Signals and drawdown stops fill at the following close. Stops pause the strategy for the remaining
          dates. Buy and hold stays invested. All positions close on the final date. Costs apply on both
          sides. One basis point is 0.01%.
        </p>
        <small>
          Historical and synthetic results cannot predict future returns. This simplified test uses
          fractional units and omits taxes, interest and unreported dividends.
        </small>
      </div>
      <MarketReview />
    </>
  )
}
export function Agents() {
  const { d, a, run, waiting, open } = useApp()
  const plan = planReview(d, a)
  const group = (control) => d.outcomes.filter((r) => r.control === control)
  return (
    <>
      <Title
        name="Agent team"
        sub="Each sales agent evaluates one customer signal. A shared margin check reviews all offers."
      >
        <Button
          primary
          icon={Sparkles}
          disabled={waiting}
          onClick={() => run({ op: 'scan' }, 'Review complete')}
        >
          Run agents
        </Button>
      </Title>
      {d.report && (
        <div className="card block report">
          <h3>
            <CircleCheck size={18} />
            Last agent review · {new Date(d.report.at).toLocaleString()}
          </h3>
          <p>{d.report.text}</p>
          <small>
            Selected {d.report.items.length} offers costing {money(d.report.cost, true)}.{' '}
            {d.report.stale
              ? 'Customer data or settings changed since this run. The plan below reflects current records.'
              : ''}
          </small>
        </div>
      )}
      <section className="card block stack">
        <div className="between wrap">
          <h2>Outreach plan</h2>
          <a href="#settings">
            Edit assumptions <Settings2 size={14} />
          </a>
        </div>
        <p>
          Review {plan.selected.length} pending offers for {money(plan.cost, true)} of your{' '}
          {money(d.settings.budget, true)} budget per batch. {plan.excluded} fail the stress test and{' '}
          {plan.waiting} fall outside this budget. Open approvals reserve {money(plan.reserved, true)}. No
          messages are sent.
        </p>
        <div className="two">
          <div className="inset">
            <small>Estimated extra profit</small>
            <h2>{money(plan.expected, true)}</h2>
          </div>
          <div className="inset">
            <small>Win rates down {d.settings.stress} percentage points</small>
            <h2>{money(plan.downside, true)}</h2>
          </div>
        </div>
        {plan.selected.length > 0 && (
          <div className="row wrap">
            <Button primary onClick={() => open({ type: 'review', id: plan.selected[0].id })}>
              Review {label(plan.selected[0]).slice(0, 22)}
            </Button>
            <Button
              icon={Download}
              onClick={() =>
                download('outreach-plan.csv', [
                  ['company', 'name', 'action', 'expected_usd', 'stress_usd'],
                  ...plan.selected.map((c) => [
                    c.company,
                    c.name,
                    plays[c.stage].action,
                    c.value,
                    c.downside,
                  ]),
                ])
              }
            >
              Export plan
            </Button>
          </div>
        )}
      </section>
      <ReviewHistory />
      <div className="agentgrid">
        {Object.entries(plays).map(([key, play]) => {
          const rows = a.queue.filter((c) => c.stage === key)
          const { action, baseline } = a.model[key]
          return (
            <section className="card stack block" key={key}>
              <div className="between">
                <h2>{play.team}</h2>
                <Badge stage={key} />
              </div>
              <p>
                {play.action} · {play.signal.toLowerCase()}
              </p>
              <h2>
                {money(sum(rows, 'value'), true)} <small>estimated · {rows.length} eligible</small>
              </h2>
              <small>
                Model estimate {pct(action.rate)} vs {pct(baseline.rate)} without contact. Based on{' '}
                {action.n} outreach and {baseline.n} control outcomes, plus starting assumptions of{' '}
                {play.prior}% and {play.base}% weighted as 12 outcomes each.
              </small>
            </section>
          )
        })}
      </div>
      <section className="card block stack">
        <h2>
          <ShieldCheck size={18} />
          Margin and permission checks
        </h2>
        <p>
          {a.held.length} held · Minimum margin {d.settings.margin}% · {money(d.settings.outreach, true)}{' '}
          cost per attempt. Personal win estimates override model estimates.
        </p>
        <div className="row">
          <a href="#customers">
            Review customers <ArrowRight size={15} />
          </a>
          <a href="#settings">
            Edit rules <Settings2 size={14} />
          </a>
        </div>
      </section>
      <section className="card block stack">
        <h2>Outreach experiment</h2>
        <p>
          Mean recorded contribution per completed opportunity, including losses. Track both groups over the
          same time window. Different offers, missing outcomes and small samples can distort the comparison.
        </p>
        <div className="two">
          {[false, true].map((b) => {
            const rows = group(b)
            return (
              <div key={String(b)} className="inset">
                <small>
                  {b ? 'Control · no contact' : 'Outreach'} · {rows.length} results
                </small>
                <h2>{rows.length ? money(sum(rows, 'profit') / rows.length, true) : 'No results'}</h2>
              </div>
            )
          })}
        </div>
      </section>
    </>
  )
}
export function Billing() {
  const { account, d, run, waiting } = useApp()
  const [users, setUsers] = useState(100)
  const [cost, setCost] = useState(0.03)
  const [overhead, setOverhead] = useState(4)
  const [runs, setRuns] = useState(200)
  const unit = plans.Pro.price - cost * runs - overhead
  const [confirm, setConfirm] = useState(false)
  return (
    <>
      <Title name="Billing" sub="Sandbox subscriptions · No real payments or payouts." />
      <div className="agentgrid">
        {Object.entries(plans).map(([k, p]) => (
          <section key={k} className="card block stack">
            <div className="between">
              <h2>{k}</h2>
              {d.plan === k && (
                <span className="badge renewal">
                  <Check size={15} />
                  Current plan
                </span>
              )}
            </div>
            <h1>
              {money(p.price)} <small>/ month</small>
            </h1>
            <p>
              {p.runs} agent runs per UTC month · {p.customers.toLocaleString()} customers
            </p>
            <small>
              Includes local assistant questions, sales reviews and market simulations.{' '}
              {k === 'Pro' ? 'Optional cloud chat with a configured server model.' : 'Local mode only.'}
            </small>
            {d.plan === k ? (
              <b>{d.used} runs used this month</b>
            ) : account.stripe ? (
              k === 'Pro' &&
              !account.subscribed && (
                <Button disabled={waiting} primary onClick={() => run({ op: 'checkout' })}>
                  Open Stripe test checkout
                </Button>
              )
            ) : (
              <Button
                primary={k === 'Pro'}
                disabled={waiting}
                onClick={() => run({ op: 'plan', plan: k }, 'Test plan changed. No money collected.')}
              >
                Simulate {k} plan
              </Button>
            )}
          </section>
        ))}
      </div>
      <section className="card block stack">
        <h2>{account.stripe ? 'Stripe test mode' : 'Local plan simulator'}</h2>
        <p>
          {account.stripe
            ? 'Refresh after checkout to verify the subscription. Test cancellation ends Pro access immediately.'
            : 'Try both plans on this computer. No card is needed. Signed-in accounts can test hosted checkout when the server has a Stripe test key.'}
        </p>
        {account.stripe && (
          <div className="row wrap">
            <Button disabled={waiting} onClick={() => run({ op: 'refresh' }, 'Subscription checked')}>
              Refresh status
            </Button>
            {account.subscribed && (
              <Button
                disabled={waiting}
                onClick={async () => {
                  if (confirm) {
                    await run({ op: 'cancel' }, 'Sandbox subscription canceled')
                    setConfirm(false)
                  } else setConfirm(true)
                }}
              >
                {confirm ? 'Confirm immediate cancellation' : 'Cancel test subscription'}
              </Button>
            )}
          </div>
        )}
      </section>
      <section className="card block stack">
        <h2>Subscription profit calculator</h2>
        <p>
          Model monthly Pro revenue against your estimated costs. Change the assumptions to see how usage
          affects margin.
        </p>
        <div className="two">
          {[
            [users, setUsers, 'Pro subscribers', 1000000],
            [runs, setRuns, 'Runs per subscriber', plans.Pro.runs],
            [cost, setCost, 'Cost per run ($)', 100],
            [overhead, setOverhead, 'Other costs per subscriber ($)', 10000],
          ].map(([v, set, label, max], i) => (
            <Field
              key={label}
              type="number"
              step={i < 2 ? 1 : 0.001}
              min="0"
              max={max}
              value={v}
              label={label}
              onChange={(e) =>
                set(
                  e.target.value === ''
                    ? ''
                    : Math.min(max, Math.max(0, i < 2 ? Math.floor(+e.target.value) : +e.target.value))
                )
              }
            />
          ))}
        </div>
        <div className="two">
          <div className="inset">
            <small>Estimated monthly contribution</small>
            <h2>{money(unit * users, true)}</h2>
          </div>
          <div className="inset">
            <small>Per subscriber · {pct(unit / plans.Pro.price)} margin</small>
            <h2>{money(unit, true)}</h2>
          </div>
        </div>
        <Economics users={users} runs={runs} cost={cost} overhead={overhead} />
        <small>
          Illustrative USD inputs only. Include processing fees, acquisition, refunds, support and free
          usage in per-subscriber costs. Include hosting in fixed costs. Taxes are excluded unless
          allocated.
        </small>
      </section>
    </>
  )
}
export function Settings() {
  const { d, run, open, account, waiting } = useApp()
  return (
    <>
      <Title name="Settings" />
      <section className="card block stack">
        <h2>Workspace</h2>
        <p>
          {account.demo
            ? 'You’re exploring a temporary demo. Create a separate empty workspace to use your own data.'
            : account.email + ' · Local account stored on this computer'}
        </p>
        <div className="row">
          {account.demo ? (
            <>
              <Button icon={LogIn} onClick={() => open({ type: 'auth' })}>
                Sign in
              </Button>
              <Button primary onClick={() => open({ type: 'auth', register: true })}>
                Create account
              </Button>
            </>
          ) : (
            <Button icon={LogOut} onClick={() => run({ op: 'logout' }, 'Signed out')}>
              Sign out
            </Button>
          )}
        </div>
      </section>
      <form
        className="card block stack"
        onSubmit={(e) => {
          e.preventDefault()
          run({ op: 'settings', ...Object.fromEntries(new FormData(e.currentTarget)) }, 'Rules saved')
        }}
      >
        <h2>Customer rules</h2>
        <div className="two">
          <Field
            type="number"
            step=".01"
            min="0"
            max="100"
            required
            label="Minimum margin (%)"
            name="margin"
            defaultValue={d.settings.margin}
          />
          <Field
            type="number"
            step=".01"
            min="0"
            required
            label="Cost per contact ($)"
            name="outreach"
            defaultValue={d.settings.outreach}
          />
          <Field
            type="number"
            step=".01"
            min="0"
            required
            label="Outreach budget per batch ($)"
            name="budget"
            defaultValue={d.settings.budget}
          />
          <Field
            type="number"
            step=".01"
            min="0"
            max="100"
            required
            label="Stress test drop (percentage points)"
            name="stress"
            defaultValue={d.settings.stress}
          />
          <Field
            type="number"
            step=".01"
            min="0"
            max="50"
            required
            label="Random control group (%)"
            name="holdout"
            defaultValue={d.settings.holdout}
          />
        </div>
        <p>
          New customers are randomly assigned to the control group at this rate. They remain uncontacted so
          you can log organic purchases in Customers. Saving rules returns approved offers to review.
        </p>
        <Button primary disabled={waiting}>
          Save rules
        </Button>
      </form>
      <section className="card block stack">
        <h2>
          <LockKeyhole size={18} />
          Data and services
        </h2>
        <p>
          Records and questions are stored locally in SQLite. The app never sends outreach or places trades.
          All amounts are USD.
        </p>
        <p>
          Assistant · Workspace{account.ollama ? ' · Ollama' : ''}
          {account.cloud ? ' · OpenAI available on Pro' : ''}
          <br />
          Billing · {account.stripe ? 'Stripe test mode' : 'Local simulation'}
        </p>
      </section>
    </>
  )
}
export function Activity() {
  const { d } = useApp()
  return (
    <>
      <Title name="Activity log" sub="The last 500 workspace events.">
        <Button
          icon={Download}
          onClick={() =>
            download('outcomes.csv', [
              ['time_utc', 'customer', 'stage', 'control', 'won', 'revenue', 'cost', 'profit'],
              ...d.outcomes.map((o) => [
                new Date(o.at).toISOString(),
                o.name,
                o.stage,
                o.control,
                o.won,
                o.revenue,
                o.cost,
                o.profit,
              ]),
            ])
          }
        >
          Export outcomes
        </Button>
      </Title>
      <div className="card events">
        {d.log.length ? (
          d.log.map((r, i) => (
            <div key={i} className="event">
              <CircleCheck size={18} />
              <span>
                <strong>{r.title}</strong>
                <small>{r.detail}</small>
              </span>
              <small>{new Date(r.at).toLocaleString()}</small>
            </div>
          ))
        ) : (
          <div className="empty">Events appear here as you use KSAgent.</div>
        )}
      </div>
    </>
  )
}
export function Auth({ register = false }) {
  const { run, waiting } = useApp()
  const [signup, setSignup] = useState(register)
  return (
    <Dialog title={signup ? 'Create a local account' : 'Sign in to KSAgent'}>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault()
          if (
            await run(
              { op: signup ? 'register' : 'login', ...Object.fromEntries(new FormData(e.currentTarget)) },
              'Workspace opened'
            )
          )
            go('overview')
        }}
      >
        <p>
          {signup
            ? 'Start with an empty Starter workspace. Demo data stays separate.'
            : 'Use an account created on this computer.'}
        </p>
        <Field type="email" label="Email" name="email" autoComplete="username" required />
        <Field
          type="password"
          label="Password · 10 characters minimum"
          name="password"
          autoComplete={signup ? 'new-password' : 'current-password'}
          minLength="10"
          maxLength="128"
          required
        />
        <Button primary disabled={waiting}>
          {signup ? 'Create account' : 'Sign in'}
        </Button>
        <button type="button" className="link" onClick={() => setSignup(!signup)}>
          {signup ? 'Already have an account? Sign in' : 'Create an account'}
        </button>
      </form>
    </Dialog>
  )
}
