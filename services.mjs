import { plans, analyze, check, clean, summary } from './src/engine.mjs'
import { uid, month } from './src/workspace.mjs'

export function provider(env = process.env, request = fetch) {
  const billing = !!env.STRIPE_TEST_SECRET
  if (billing && !env.STRIPE_TEST_SECRET.startsWith('sk_test_'))
    throw Error('Only Stripe sandbox keys are accepted.')
  const ai = !!(env.OPENAI_API_KEY && env.OPENAI_MODEL)
  const ollama = !!env.OLLAMA_MODEL && !/cloud/i.test(env.OLLAMA_MODEL)
  async function stripe(path, fields, token, method = 'POST') {
    const res = await request('https://api.stripe.com/v1/' + path, {
      method: fields ? method : 'GET',
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
      headers: {
        Authorization: 'Bearer ' + env.STRIPE_TEST_SECRET,
        ...(token ? { 'Idempotency-Key': token } : {}),
      },
      body: fields ? new URLSearchParams(fields) : undefined,
    })
    check(res.ok, 'Stripe test request failed. Check your sandbox key and try again.')
    const obj = await res.json()
    check(obj.livemode === false, 'Only Stripe test data is supported.')
    return obj
  }
  async function checkout(id, origin, d) {
    check(!d.subscription, 'Manage the current subscription before starting another.')
    if (d.checkout) {
      const active = await stripe('checkout/sessions/' + d.checkout)
      if (active.status === 'open') return active.url
      check(active.status === 'expired', 'Refresh subscription status to confirm the previous checkout.')
    }
    const session = await stripe(
      'checkout/sessions',
      {
        mode: 'subscription',
        client_reference_id: id,
        success_url: origin + '/?checkout=success#billing',
        cancel_url: origin + '/?checkout=cancel#billing',
        'line_items[0][quantity]': 1,
        'line_items[0][price_data][currency]': 'usd',
        'line_items[0][price_data][recurring][interval]': 'month',
        'line_items[0][price_data][unit_amount]': plans.Pro.price * 100,
        'line_items[0][price_data][product_data][name]': 'KSAgent Pro (test)',
        'subscription_data[metadata][workspace]': id,
      },
      id + '-checkout-' + (d.checkout || d.cycle || 'start')
    )
    check(
      session.url?.startsWith('https://checkout.stripe.com/') && /^cs_test_/.test(session.id),
      'Invalid test checkout response.'
    )
    d.checkout = session.id
    return session.url
  }
  async function refresh(id, d, cancel = false) {
    if (!d.subscription && d.checkout) {
      const s = await stripe('checkout/sessions/' + d.checkout)
      check(s.client_reference_id === id, 'Workspace mismatch.')
      if (s.status !== 'complete') return
      check(
        s.payment_status === 'paid' &&
          s.amount_total === plans.Pro.price * 100 &&
          s.currency === 'usd' &&
          /^sub_/.test(s.subscription),
        'Payment not confirmed.'
      )
      d.subscription = s.subscription
      delete d.checkout
    }
    if (!d.subscription) return
    const path = 'subscriptions/' + d.subscription
    let sub = await stripe(path)
    check(sub.metadata?.workspace === id, 'Subscription mismatch.')
    if (cancel && sub.status !== 'canceled') sub = await stripe(path, {}, uid(), 'DELETE')
    const items = sub.items?.data || []
    const item = items[0]
    d.plan =
      sub.status === 'active' &&
      items.length === 1 &&
      item.quantity === 1 &&
      item.price.currency === 'usd' &&
      item.price.unit_amount === plans.Pro.price * 100 &&
      item.price.recurring?.interval === 'month'
        ? 'Pro'
        : 'Starter'
    d.checked = Date.now()
    if (['canceled', 'incomplete_expired'].includes(sub.status)) {
      delete d.subscription
      d.cycle = uid()
    }
  }
  async function ask(d, input, mode = 'cloud') {
    const question = clean(input, 1200)
    check((mode === 'ollama' ? ollama : ai) && question, 'Configure a model and enter a question.')
    const { queue, held, value } = analyze(d)
    const { series, ...stats } = summary(d.outcomes).current
    const market =
      d.market &&
      Object.fromEntries(
        Object.entries(d.market.runs).map(([k, r]) => [k, { change: r.change, drawdown: r.drawdown }])
      )
    const context = {
      stats,
      market,
      estimatedLift: value,
      eligible: queue.length,
      held: held.length,
      plan: d.plan,
      month: month(),
      tasksDue:
        d.tasks?.filter((t) => !t.closed && t.due <= new Date().toISOString().slice(0, 10)).length || 0,
      rules: d.settings,
      marketSource: d.market?.source,
    }
    const instructions =
      'You are KSAgent. Help a small business plan its sales, retention and operations. Use only supplied workspace figures for claims about this account. Stats are last 30 days USD contribution before overhead. Estimated lift is uncertain. Trading data is hypothetical, possibly synthetic. No investment recommendations. You cannot transact, change records, or send messages. Use concise plain text.'
    const message = JSON.stringify({ context, question })
    if (mode === 'ollama') {
      const remote = await request('http://127.0.0.1:11434/api/chat', {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(60000),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: env.OLLAMA_MODEL,
          stream: false,
          options: { num_predict: 900 },
          messages: [
            { role: 'system', content: instructions },
            { role: 'user', content: message },
          ],
        }),
      }).catch(() => null)
      check(
        remote?.ok,
        'Cannot reach the configured Ollama model. Check your local service or use Workspace mode.'
      )
      const out = await remote.json()
      check(
        out.done &&
          out.done_reason !== 'length' &&
          typeof out.message?.content === 'string' &&
          out.message.content.trim(),
        'Ollama did not complete an answer.'
      )
      return out.message.content.trim().slice(0, 5000)
    }
    const res = await request('https://api.openai.com/v1/responses', {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(30000),
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + env.OPENAI_API_KEY },
      body: JSON.stringify({
        store: false,
        model: env.OPENAI_MODEL,
        max_output_tokens: 900,
        instructions,
        input: message,
      }),
    })
    check(res.ok, 'The AI provider declined the request. Try the local assistant.')
    const body = await res.json()
    const text = body.output?.flatMap((o) => o.content || []).find((o) => o.type === 'output_text')?.text
    check(body.status === 'completed' && text?.trim(), 'Incomplete response. Try a shorter question.')
    return text.trim().slice(0, 5000)
  }
  return { billing, ai, ollama, checkout, refresh, ask }
}
