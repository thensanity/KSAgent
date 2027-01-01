import React, { useEffect, useState, useMemo } from 'react'
import { createRoot } from 'react-dom/client'
import {
  LayoutDashboard,
  Sparkles,
  Target,
  Users,
  ChartCandlestick,
  Boxes,
  History,
  CreditCard,
  Settings2,
  ChevronsUpDown,
  Search,
  Bell,
  PanelLeft,
  Menu,
  Building2,
  ArrowUpRight,
  X,
  Check,
  FlaskConical,
  Inbox as InboxIcon,
  BookOpen,
} from 'lucide-react'
import { Inbox, Library, TaskForm, ReplyForm, Article } from './workbench.jsx'
import { tasks } from './advisor.mjs'
import { analyze, plans } from './engine.mjs'
import { Brand } from './graphics.jsx'
import {
  Context,
  List,
  Review,
  CustomerForm,
  ImportDialog,
  Overview,
  Button,
  Dialog,
  go,
  useApp,
} from './ui.jsx'
import { Assistant, Market, Agents, Activity, Settings, Billing, Auth } from './pages.jsx'
import '@fontsource-variable/dm-sans/index.css'
import './style.css'
const routes = {
  overview: ['Overview', LayoutDashboard, Overview],
  assistant: ['AI assistant', Sparkles, Assistant],
  inbox: ['Inbox', InboxIcon, Inbox],
  library: ['Knowledge library', BookOpen, Library],
  opportunities: ['Opportunities', Target, List],
  customers: ['Customers', Users, () => <List contacts />],
  market: ['Market lab', ChartCandlestick, Market],
  agents: ['Agent team', Boxes, Agents],
  activity: ['Activity log', History, Activity],
  billing: ['Billing', CreditCard, Billing],
  settings: ['Settings', Settings2, Settings],
}
const modals = {
  task: TaskForm,
  reply: ReplyForm,
  article: Article,
  review: Review,
  customer: CustomerForm,
  import: ImportDialog,
  auth: Auth,
  search: SearchDialog,
}
const route = () => (Object.hasOwn(routes, location.hash.slice(1)) ? location.hash.slice(1) : 'overview')
function SearchDialog() {
  const [q, set] = useState('')
  const { a, open } = useApp()
  const matches = Object.keys(routes).filter((k) => routes[k][0].toLowerCase().includes(q.toLowerCase()))
  const people = a.all
    .filter((c) =>
      [c.name, c.company, c.contact, c.product].join(' ').toLowerCase().includes(q.toLowerCase())
    )
    .slice(0, 6)
  return (
    <Dialog title="Quick search">
      <div className="searchbox">
        <Search size={17} />
        <input
          autoFocus
          aria-label="Search pages or customers"
          value={q}
          placeholder="Search pages or customers"
          onChange={(e) => set(e.target.value)}
        />
      </div>
      <div className="results">
        {matches.map((k) => {
          const [name, Icon] = routes[k]
          return (
            <button
              key={k}
              onClick={() => {
                open(null)
                go(k)
              }}
            >
              <Icon size={17} />
              {name}
            </button>
          )
        })}
        {people.map((c) => (
          <button key={c.id} onClick={() => open({ type: 'review', id: c.id })}>
            <Brand c={c} />
          </button>
        ))}
        {!people.length && !matches.length && <p>No results.</p>}
      </div>
    </Dialog>
  )
}
function Sidebar({ page }) {
  const { a, d, account, open } = useApp()
  const item = (k) => {
    const [name, Icon] = routes[k]
    return (
      <a
        key={k}
        href={'#' + k}
        className={'nav ' + (page === k ? 'active' : '')}
        aria-current={page === k ? 'page' : undefined}
      >
        <Icon size={18} />
        {name}
        {k === 'opportunities' && <span>{a.queue.length}</span>}
        {k === 'inbox' && <span>{d.tasks.filter((t) => !t.closed).length}</span>}
      </a>
    )
  }
  return (
    <>
      <a className="logo" href="#overview">
        <img src="/mark.svg" width="35" alt="" />
        KSAgent
      </a>
      <button
        className="workspace"
        onClick={() => (account.demo ? open({ type: 'auth', register: true }) : go('settings'))}
      >
        <span className="building">
          <Building2 size={18} />
        </span>
        <span>
          <b>{account.demo ? 'Northstar' : account.email.split('@')[0]}</b>
          <small>{account.demo ? 'Demo workspace' : 'My workspace'}</small>
        </span>
        <ChevronsUpDown size={15} />
      </button>
      <nav>
        <small>Workspace</small>
        {['overview', 'assistant', 'inbox', 'opportunities', 'customers', 'market'].map(item)}
        <small>Manage</small>
        {['agents', 'library', 'activity', 'billing'].map(item)}
      </nav>
      <div className="sidefoot">
        <a href="#billing" className="usage">
          <div className="between">
            <b>{d.plan} plan</b>
            <ArrowUpRight size={15} />
          </div>
          <div className="track">
            <i style={{ width: Math.min(100, (d.used / plans[d.plan].runs) * 100) + '%' }} />
          </div>
          <small>
            {d.used} / {plans[d.plan].runs} runs used
          </small>
        </a>
        {item('settings')}
      </div>
    </>
  )
}
function App() {
  const [page, setPage] = useState(route)
  const [account, set] = useState(null)
  const [modal, setModal] = useState(null)
  const [waiting, busy] = useState(false)
  const [error, fail] = useState('')
  const [toast, say] = useState('')
  const [mobile, show] = useState(false)
  const [collapse, hide] = useState(false)
  const [name, , Page] = routes[page]
  const d = account?.data
  const a = useMemo(() => (d ? analyze(d) : null), [d])
  function open(next) {
    fail('')
    setModal(next)
    show(false)
  }
  async function run(payload, message) {
    if (waiting) return false
    busy(true)
    fail('')
    try {
      const res = await fetch('/api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, version: account?.version, idWorkspace: account?.idWorkspace }),
      })
      const result = await res.json()
      if (!res.ok) throw Error(result.error)
      if (result.url) {
        location.assign(result.url)
        return true
      }
      set(result)
      if (message) {
        open(null)
        say(message)
      }
      return true
    } catch (e) {
      fail(e.message || 'Cannot reach the local server.')
      return false
    } finally {
      busy(false)
    }
  }
  useEffect(() => {
    run({ op: 'load' })
    function change() {
      setPage(route())
      open(null)
      window.scrollTo(0, 0)
    }
    function shortcut(e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        open({ type: 'search' })
      }
      if (e.key === 'Escape') show(false)
    }
    window.addEventListener('hashchange', change)
    window.addEventListener('keydown', shortcut)
    return () => {
      window.removeEventListener('hashchange', change)
      window.removeEventListener('keydown', shortcut)
    }
  }, [])
  useEffect(() => {
    if (account && location.search.includes('checkout=')) {
      const ok = location.search.includes('checkout=success')
      history.replaceState(null, '', '/#billing')
      setPage('billing')
      if (ok && account.stripe) run({ op: 'refresh' }, 'Subscription checked')
      else say('Checkout closed. No change to your plan.')
    }
  }, [account])
  useEffect(() => {
    document.title = 'KSAgent · ' + name
  }, [name])
  useEffect(() => {
    if (toast) {
      const id = setTimeout(() => say(''), 4200)
      return () => clearTimeout(id)
    }
  }, [toast])
  if (!account)
    return (
      <div className="empty">
        {error || 'Opening KSAgent…'}
        {error && <Button onClick={() => location.reload()}>Retry</Button>}
      </div>
    )
  const Modal = modals[modal?.type]
  return (
    <Context.Provider value={{ account, d, a, run, open, waiting, error }}>
      <div className={'layout ' + (collapse ? 'collapsed ' : '') + (mobile ? 'mobile-open' : '')}>
        {mobile && <button className="shade" onClick={() => show(false)} aria-label="Close navigation" />}
        <aside
          onClick={(e) => {
            if (e.target.closest('a')) show(false)
          }}
        >
          <Sidebar page={page} />
        </aside>
        <div className="main">
          <header>
            <button className="icon desktop" aria-label="Toggle sidebar" onClick={() => hide(!collapse)}>
              <PanelLeft size={18} />
            </button>
            <button className="icon mobile" aria-label="Menu" onClick={() => show(true)}>
              <Menu size={21} />
            </button>
            <span className="divider" />
            <button className="header-search" onClick={() => open({ type: 'search' })}>
              <Search size={17} />
              Search anything...<kbd>Ctrl K</kbd>
            </button>
            <div className="spacer" />
            {account.demo && (
              <button className="demo" onClick={() => open({ type: 'auth', register: true })}>
                <FlaskConical size={14} />
                Demo data
              </button>
            )}
            <a className="icon bell" href="#inbox" aria-label="Due tasks">
              <Bell size={19} />
              {tasks(d).some((t) => ['Overdue', 'Today'].includes(t.group)) && <i />}
            </a>
            <button
              title={account.demo ? 'Sign in' : account.email}
              aria-label="Account"
              className="profile"
              onClick={() => (account.demo ? open({ type: 'auth' }) : go('settings'))}
            >
              {account.demo ? 'JD' : account.email.slice(0, 2).toUpperCase()}
            </button>
          </header>
          <main>
            {error && !Modal && (
              <div className="alert between" role="alert">
                {error}
                <button onClick={() => fail('')}>
                  <X size={16} />
                </button>
              </div>
            )}
            <Page key={page} />
          </main>
        </div>
        {Modal && <Modal key={modal.type + modal.id} {...modal} />}
        {toast && !Modal && (
          <div className="toast" role="status">
            <Check size={17} />
            {toast}
          </div>
        )}
        {waiting && <div className="loading" />}
      </div>
    </Context.Provider>
  )
}
createRoot(document.getElementById('root')).render(<App />)
