# Agent research and implementation map

Reviewed January 1, 2027. This is a selection of relevant public product documentation and open-source projects. The implementation is original. The links explain the ideas that informed its design. They do not imply compatibility, endorsement or a connection to any vendor account.

## Sales and support

| Reference | Pattern studied | KSAgent implementation |
| --- | --- | --- |
| [HubSpot Breeze prospecting](https://knowledge.hubspot.com/prospecting/configure-prospecting-agent) | Prospect selection and outreach review | Score one eligible offer per customer. Reserve contact cost on approval and surface a suggested draft. |
| [Salesforce Agentforce Engagement](https://help.salesforce.com/s/articleView?id=sales.sales_agent_sdr_intro.htm&language=en_US&type=5) | Qualification and follow-up | Customer signals determine which play applies. A new reply invalidates an old approval. |
| [Gong deal review](https://www.gong.io/prompt-library/run-a-deal-reality-check) | Challenge assumptions before pursuing an opportunity | The deal coach estimates downside, a break-even conversion rate and a minimum price. |
| [Intercom Fin procedures](https://www.intercom.com/help/en/articles/13449439-building-fin-procedures) | Route sensitive requests to a person | Explicit sales pauses, a dated review task, documented resolution and a separate release step. |
| [Zapier Agents](https://help.zapier.com/hc/en-us/articles/24393442652557-Build-an-agent-in-Zapier-Agents) | Agent instructions, knowledge and actions | An account-specific library and review queue. Reference text remains inert. |
| [Perplexity](https://www.perplexity.ai/en-GB/hub/blog/getting-started-with-perplexity) | Follow-up questions and traceable sources | Reference links include the matched title and terms. An updated article is flagged in older responses. |

## Reasoning, coordination and reliability

| Reference | Pattern studied | KSAgent implementation |
| --- | --- | --- |
| [Anthropic, Building effective agents](https://www.anthropic.com/research/building-effective-agents) | Routing and evaluation | Specialized calculations handle customer, pricing, task, market and subscription questions. Financial checks run outside model output. |
| [Microsoft Copilot Studio](https://learn.microsoft.com/microsoft-copilot-studio/guidance/standard-harness-overview) | Combining authored workflows and model assistance | Users choose Workspace, Ollama or OpenAI. Only application code handles state changes. |
| [LangGraph](https://docs.langchain.com/oss/python/langgraph/overview) | Durable workflows and human checkpoints | SQLite preserves approvals, holds, tasks and outcomes across restarts. |
| [CrewAI Flows](https://docs.crewai.com/en/concepts/flows) | Routing from shared workflow state | Sales checks consume a common analysis, and the planner records a snapshot of each stage. |
| [OpenAI Agents SDK tracing](https://openai.github.io/openai-agents-python/tracing/) | Trace a run through its stages | Saved runs show counts from intake to review, the assumptions used, reserved funds and both profit estimates. |
| [ChatGPT agent confirmations](https://deploymentsafety.openai.com/chatgpt-agent/user-confirmations) | Human confirmation of consequential actions | Draft approval, opt-out recovery and cancellation all require explicit user actions. No model can send a message, submit a trade or change an account. |
| [Google ADK evaluation](https://adk.dev/evaluate/) and [n8n evaluations](https://docs.n8n.io/advanced-ai/evaluations/overview/) | Repeatable checks for different routes and decisions | Test fixtures cover opt-out precedence, multiple matches, wrong-account data, weak knowledge matches and future-price handling. |
| [Ollama Chat API](https://docs.ollama.com/api/chat) | Explicit model calls | A configured account can request a completion from a fixed loopback service with aggregate metrics only. |

## Market research

| Reference | Pattern studied | KSAgent implementation |
| --- | --- | --- |
| [TradingAgents](https://github.com/TauricResearch/TradingAgents) | Review competing views on risk | A separate numerical stress test challenges the base result with increased friction and independent intervals. |
| [QuantConnect reports](https://www.quantconnect.com/docs/v2/cloud-platform/backtesting/report) | Evaluate performance against a benchmark | Compare returns, costs, fill count, drawdown and benchmark differences. Store recent results separately from sales. |

## Boundaries

The product implements selected behaviors using local calculations, search and workflow rules. The four sales roles are specialized rules with learned outcome rates. They do not run four independent language models. The model adapters are optional and read-only. Web research was used during development. The app does not crawl public sites, collect leads, install agent marketplaces, or run arbitrary tools from retrieved content.

For evaluation, see [the advisor tests](../tests/advisor.test.mjs), [calculation tests](../tests/engine.test.mjs), [service tests](../tests/services.test.mjs) and [browser workflow](../tests/browser.mjs).
