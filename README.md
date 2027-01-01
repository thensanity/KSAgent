# KSAgent

**KSAgent helps a small business decide which customers to follow up with and measure what happened.** It combines sales and retention workflows, a searchable reference library, and an inbox for human review. A separate market lab runs simulations. The billing sandbox estimates whether subscription revenue can cover usage costs.

Built with React, Node.js and SQLite. A model key is optional. All demo figures below are fictional.

![KSAgent dashboard showing the demo account, historical contribution and ranked offers](docs/dashboard.png)

[Agent research and design decisions](docs/agent-research.md) · [Automated tests](tests/) · [Continuous integration](.github/workflows/quality.yml)

## Try the demo in five minutes

1. Choose **Run agents**. Open **Review history** to see how many offers cleared each check and how much budget is available.
2. Open **AI assistant** and ask “Who should I focus on first?” Then ask “What about their risk?” Follow **Review customer** to see the minimum price and stress test.
3. Use **Record reply** and enter “Please unsubscribe me”. Check **Inbox** and **Customers**. The account should have a review task and no sales permission.
4. Ask “Library: refund policy”. Open the reference attached to the reply. A question without a reliable match can be queued for review.
5. Run a **Market lab** simulation and save a projection in **Billing**. The example figures stay separate from recorded sales.

## Start

On Windows, double-click **Start KSAgent.cmd** and keep its terminal open. The launcher builds from source if required. The app uses the default browser at [127.0.0.1:5186](http://127.0.0.1:5186). Install Node.js 22.13 or newer with npm. No model download is required.

From a fresh clone, run the following commands in the project directory.

```sh
npm ci
npm run dev
```

Use `npm start` with an existing build. After editing code, restart with `npm run dev`. Press Ctrl+C in the server terminal to stop.

1. Explore the **Northstar demo**. All customer names, permissions, amounts, and historical outcomes are examples. They do not represent earned income. Demo work is temporary.
2. Select **Demo data → Create account** to open an empty local workspace. Use **Settings** to change accounts and set the contact cost, minimum gross margin, batch budget, stress assumption and optional control group. Sign in through the avatar.
3. In **Customers**, add a record or download the template from **Import CSV**. Use one current offer per customer. For an upgrade, enter the extra revenue and direct cost of the upgrade. Confirm permission only where it exists. The app never sends a message.
4. **Run agents** to evaluate every customer. **Agent team** shows a budgeted shortlist and how the estimates change under stress. **Opportunities** also shows eligible offers outside this shortlist.
5. **Review** an offer, revise the draft and approve it. Open **Outcome** to copy the approved message for manual use. Check permission again before using it. After the observation period record a sale or loss with the actual revenue and total relevant costs, including outreach, refunds and fees. Approving an offer books no revenue. Use **Activity log → Export outcomes** to reconcile records.
6. Use **AI assistant** for questions like “What if we discount 10%?”, “Build an outreach plan”, “Draft a message for Lumina Labs” or “Show recorded profit”. Local mode recognizes specific questions and uses workspace calculations and message templates. General model chat is optional.
7. Use **Billing** to simulate changing plans and estimate contribution per subscriber. Starter allows 15 runs and 50 customers. The illustrative $29/month Pro plan allows 500 runs and 2,500 customers. Successful scans, questions and simulations each use one run. Usage resets per calendar month in UTC. The customer limit includes closed records. Downgrading keeps existing data.

## How profit is estimated

Each customer has one active signal. Expansion, retention, quote follow-up and win-back have separate estimates. The local Bayesian model combines an initial win-rate assumption weighted as 12 outcomes with wins and losses recorded for that signal. It learns separate rates for outreach and control customers. A manual rate overrides the corresponding model rate. The starting rates are illustrative and uncalibrated.

**Expected incremental contribution** = (win rate with contact − win rate without contact) × (price − direct cost) − contact cost.

A discount scenario lowers the price with contact only and keeps both rates constant. The planner subtracts the stress assumption in percentage points from the win rate with contact. It ranks pending offers by their remaining positive contribution. Open approvals reserve a fixed per-contact cost against the budget until released, edited or closed. The budget limits concurrent commitments. Track actual spending separately in outcomes.

Rows with missing data, absent permission, inadequate margin, nonpositive gain or control assignment are held. The optional control percentage randomly assigns new customers at creation and keeps the assignment when reopened. Record purchases and non-purchases for eligible controls without contacting them. Choose the same observation period and complete both groups. The displayed group comparison is descriptive. Selection, differing prices and missing results can bias it.

The overview sums recorded revenue less entered costs, including organic sales. It uses UTC dates. It does not determine which sales outreach caused or subtract unentered overhead. Market returns, subscription projections and pending offers never enter this ledger. Profit is uncertain and some customers may be uneconomic to contact.

## CSV and data

UTF-8 customer CSV files up to 1 MB can contain `name,company,contact,stage,product,price,cost,consent,chance,base`. Use `quote`, `renewal`, `expansion` or `inactive` for stage. The default is quote. Chance and base are optional percentages from 0 to 100. Use true or false for consent. Blank consent is false. Name is required. Contact may instead be supplied as phone or email. Relay contact exports are supported, including its escaped phone prefix. Review and complete the offer and permissions separately. A bad row or duplicate rejects the entire import.

**Market lab** uses synthetic data or an uploaded CSV with 60–5,000 rows and ascending unique `date,close` values. Use YYYY-MM-DD and positive prices. Signals use earlier closing prices and fill at the following close. Choose the final 30% of dates or the entire series after a 20-period warm-up. Costs apply to both sides. Drawdown stops apply to active strategies. All positions close on the last date. The stress test repeats the simulation at the larger of twice the cost and the original cost plus 10 basis points, capped at 500 basis points. It also compares three independently initialized intervals. Only the latest simulation retains detailed fills and curves. Ten summaries are available for comparison. The app has no broker connection or live order execution.

The server binds to loopback. Each account has separate local data stored in `ksagent.sqlite` alongside the project. The file contains readable customer records, messages and session tokens. It is not encrypted by the app. Protect the computer and database backups. Stop the server before copying the database. Sessions last seven days. Email addresses are identifiers only. There is no email verification, password recovery or hosting configuration. Do not expose this local build publicly.

## Optional services

Copy `.env.example` to `.env` and restart after changing the configuration. Keep secrets out of the browser, chat and version control. By default no provider is required.

- **Workspace** is the default mode. It handles built-in intents, sales calculations, single-customer follow-ups, reply classification and extractive answers. The last 40 questions and answers stay in the local database.
- **Ollama**. Start your own local server with an installed model. Set `OLLAMA_ACCOUNT_EMAIL` and `OLLAMA_MODEL`, restart KSAgent and select Ollama in AI assistant. The server posts only to [the Ollama chat endpoint](https://docs.ollama.com/api/chat) at `127.0.0.1:11434`. Choose a local model and [disable Ollama cloud features](https://docs.ollama.com/faq) if you require offline operation. No automatic provider fallback occurs.
- **OpenAI**. Register a local account first. Set `OPENAI_ACCOUNT_EMAIL` to that account and supply `OPENAI_API_KEY` and `OPENAI_MODEL` for a Responses API model your key can access. Explicitly select OpenAI in that account’s Pro workspace. The default cap is 10 attempts across the installation per UTC day, including failures. Set `OPENAI_DAILY_LIMIT=0` to disable requests. This cap limits requests only. API charges can apply.
- Both model modes receive the question and aggregate metrics. They do not receive the customer list, stored articles or chat history. Anything typed into a question is included. Keep personal information out of model prompts. Model responses cannot execute actions.
- **Stripe**. Optionally supply `STRIPE_TEST_SECRET` beginning with `sk_test_`. Local simulated upgrades are disabled for registered accounts when Stripe is configured. Billing then opens [Stripe Checkout](https://docs.stripe.com/api/checkout/sessions/create) for a sandbox monthly subscription. The app checks the [Checkout Session](https://docs.stripe.com/api/checkout/sessions/retrieve) and [subscription](https://docs.stripe.com/api/subscriptions/retrieve) after return or manual refresh. It checks active subscriptions on subsequent requests at five-minute intervals. Test cancellation ends access immediately. No real card, live checkout or payout is supported. A production service would also need managed hosting, identity and privacy controls, verified payment events, reconciliation and refund handling.

## Working with customer replies

**Knowledge library** stores up to 100 short entries per account. Workspace search ranks matching words with extra weight for titles and less common terms. It returns one approved entry with a source link or suggests human review. Use “Library:” to force a lookup. Archived records stay available for audit. Reference text is never executed.

**Inbox** tracks personal reminders and customer reviews. A recorded reply invalidates an approved draft. Keywords flag pricing questions, support issues, requests to wait, interest and opt-outs. Human judgment is essential. Manually pause outreach or revoke permission if the classifier misses a request. Resolve the linked review before clearing a hold. An opt-out also requires newly confirmed permission. The inbox keeps up to 500 open tasks and 100 completed tasks. Each customer retains the latest 12 replies.

**Agent team** stores 20 review snapshots. **Billing** saves 10 monthly scenarios with fixed expenses and a full-usage comparison. Neither runs recurring jobs. The app never automatically sends customer messages, charges cards or trades.

## Project layout

| Location | Responsibility |
| --- | --- |
| [engine.mjs](src/engine.mjs) | Bayesian estimates, unit economics, margin checks and CSV |
| [advisor.mjs](src/advisor.mjs) | Local search, task routing, conversation context and coaching |
| [workspace.mjs](src/workspace.mjs) | State transitions and approval checks |
| [market.mjs](src/market.mjs) | Simulation and sensitivity tests |
| [server.mjs](server.mjs) and [services.mjs](services.mjs) | Local sessions, SQLite and optional service adapters |
| [src](src/) | React dashboard and account workflows |

## Verification

Run `npm test` for the calculation, API, account isolation and mocked provider tests. Run `npm run test:browser` for the production build and desktop/mobile workflow checks. The browser tests launch headless Chrome or a Playwright browser. Set `BROWSER_PATH` if Chrome is installed elsewhere. Tests use in-memory databases and no customer accounts, broker connections or external model calls. Screenshots go to `test-results/`.
