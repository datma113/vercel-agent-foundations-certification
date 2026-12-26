# Ship It Shop — Store Agents

Two AI agents for the Ship It Shop storefront, built for the Vercel **Agent Foundations** certification on the provided starter:

- **Shopping agent** (storefront chat, robot icon in the header): finds products, explains them, and files returns.
- **Store admin agent** (`/admin`): investigates support, returns, inventory and sales, computes results in Vercel Sandbox, and keeps persistent memory.

**Live demo:** <https://vercel-agent-foundations-certificat-eta-six.vercel.app>

Both use the **AI SDK** (`WorkflowAgent`) with **AI Elements** chat UIs, route model calls through **Vercel AI Gateway**, and run as **durable Vercel Workflows**.

## Setup

Prerequisites: Node.js LTS (22+), [pnpm](https://pnpm.io) ≥ 11, the Vercel CLI.

```bash
pnpm install
vercel link                  # select the existing project
vercel env pull .env.local   # API_BASE_URL, BYPASS_SECRET and a VERCEL_OIDC_TOKEN
pnpm dev
```

- Storefront: <http://localhost:3000>. Open the shopping chat with the robot icon in the header.
- Admin: <http://localhost:3000/admin>. The demo password is in the assignment instructions.

The local OIDC token expires after 12 hours; run `vercel env pull .env.local` again, or set `AI_GATEWAY_API_KEY` instead. On Vercel, the deployment authenticates to AI Gateway with OIDC automatically.

## Environment variables

All variables are server-only. None use the `NEXT_PUBLIC_` prefix except the public site URL, and `.env*` files are gitignored.

| Variable | Required | Description |
| --- | --- | --- |
| `BYPASS_SECRET` | Yes | Deployment-protection bypass for the store API, sent with every API request. Prepopulated by the Deploy button. |
| `API_BASE_URL` | No | Store API base URL. Prepopulated by the Deploy button; defaults to the Swag Store API. |
| `VERCEL_OIDC_TOKEN` | Local only | Written by `vercel env pull`; authenticates AI Gateway and Vercel Sandbox locally. |
| `AI_GATEWAY_API_KEY` | Optional | AI Gateway key, used instead of OIDC when set (add it in Vercel for Development, Preview and Production). |
| `NEXT_PUBLIC_SITE_URL` | No | Public site URL for metadata. Defaults to `http://localhost:3000`. |

## Architecture

```
app/api/chat/route.ts                 POST: start a shopping turn (workflow) and stream it
app/api/chat/[id]/stream/route.ts     GET: reconnect to a running shopping turn
app/api/admin/chat/route.ts           POST: start an admin turn (admin-only)
app/api/admin/chat/[id]/stream/...    GET: reconnect to a running admin turn (admin-only)
lib/workflows/chat-flow.ts            shopping agent workflow (WorkflowAgent)
lib/workflows/admin-chat-flow.ts      admin agent workflow; loads memory first
lib/workflows/return-flow.ts          background return: notify → pre-authorize → file
lib/tools.ts                          shopping tools
lib/admin-tools.ts                    back-office, bash and memory tools (admin only)
lib/agent.ts, lib/admin-agent.ts      instructions and UI message types
lib/sandbox.ts                        the admin's persistent, network-isolated sandbox
lib/tool-result.ts                    shared success/failure contract and retry policy
components/chat/                      shared chat shell and durable useChat hook
components/agent/, components/admin/  generative UI for each agent's tool results
```

### Two separate agents

Each agent has its own route, workflow, tool set, chat UI and browser storage. Back-office tools, `bash` and memory exist only in `adminTools`, and `/api/admin/*` is protected by `proxy.ts` like the dashboard. The starter only guarded `/admin/*` and scoped the admin cookie to `/admin`, which left the admin chat API open. The cookie is now scoped to `/` so it reaches the API, and the proxy returns `401` there.

### Tools and failure handling

Every tool returns a discriminated union: `{ ok: true, … }` or `{ ok: false, reason, error }` (`lib/tool-result.ts`). The UI and the model can tell real data from failures, and instructions forbid presenting a failure as success.

- Inputs are validated with Zod: bounded lengths and limits, the API's enum values, and date formats.
- **Transient errors** (network, 429, 5xx) are rethrown so the workflow step retries. On the last attempt they become an "unavailable" result instead of failing the conversation.
- **Client errors** (404, 4xx) return immediately with a clear message, e.g. "No order matches 12345".
- Error messages never include request URLs, because the API client appends the bypass secret to them.
- If a model call still fails after its retries, the workflow writes an error part before closing the stream (`preventClose` + `closeChatStream`), so the chat shows an error instead of silently ending.

### Shopping agent

| Tool | Behaviour |
| --- | --- |
| `searchProducts` | Text and/or category search; no filters browses the catalog. Unknown categories are rejected with the valid list. |
| `getAllCategories` | Categories from the API, never a hard-coded list. |
| `getProductDetails` | Product plus live stock. Missing stock doesn't hide the product. |
| `returnOrder` | Looks the order up and checks it is `fulfilled` **before** starting the return workflow, so ineligible orders (e.g. `44444`, paid) are never confirmed. |

**Returns** run in `returnFlow`, started by `returnOrder` so the chat confirms right away. Each side effect is its own step: getting the order, notifying the customer, pre-authorizing the refund, and filing the return. When filing fails (orders ending in `01` fail twice with 503), only that step retries; the recorded notification and pre-authorization are not repeated. `start()` uses a hook token `return:<orderId>`, so one return per order can be in flight: a retried tool step or a repeated request gets the existing run.

**Generative UI**: product results render as a grid of cards (image, name, formatted price, link to the product page), product details as a card with gallery, stock badge, description and tags, and returns as a confirmation card. Every tool shows a progress row while running and explains failures or empty results.

### Durable chat and recovery

Each user turn runs `chatFlow` / `adminChatFlow` as a workflow. Model calls and tool calls are separate steps, retried on transient failure and replayed from the event log if the function is interrupted. The client uses `WorkflowChatTransport`:

- A dropped connection reconnects from the last received chunk index.
- On page refresh, `useDurableChat` restores the finished messages from `localStorage` and reconnects to the stored run id. Half-streamed replies are never saved, so the resumed run replays once with no duplicate output, and nothing is sent to the model again.

### Store admin agent

- **Back-office tools** (`getSupportTickets`, `getReturnsHistory`, `getInventoryStock`, `getSalesAnalytics`) support all the API helper filters and return their metadata (date window, totals, pagination). They are read-only, and the agent is told it cannot change inventory, resolve tickets or issue refunds.
- **Catalog context**: the admin agent also has `searchProducts` and `getAllCategories`, to identify products before combining back-office data.
- **Sandbox computation**: each back-office result is saved as JSON in the sandbox (`/vercel/sandbox/data`). The model sees a preview and computes totals, rates and joins with `python3` through the `bash` tool, instead of retyping rows or doing arithmetic itself. The sandbox has `networkPolicy: "deny-all"` and no environment secrets, so generated commands can't reach the network or credentials.
- **Execution feedback**: commands render as a terminal with running, done and failed states and their output.

### Persistent memory

Memory is a Markdown file, `/vercel/sandbox/memories.md`, in the same persistent named sandbox used for computation. Named sandboxes snapshot on stop and resume on next use.

- `adminChatFlow` reads it in application code (`loadAdminContext`, a workflow step) before the agent starts, and adds it to the instructions. A missing file means "no memory yet", and an unreachable sandbox is reported to the agent rather than failing the chat.
- The agent adds to it with `saveMemory`, which appends a dated line and skips duplicates on retry. It saves preferences, corrections and business context, never store figures, which are always fetched fresh.

### Model

`lib/ai-config.ts` sets the model per agent, as AI Gateway model ids. Both use `openai/gpt-5.2`, which supports tool use and is available on the AI Gateway tier used here. Turns are capped with `stopWhen: isStepCount(...)`.

## Verified scenarios

- Product search, category discovery and product details render as cards.
- Return for order `70001`: `fileReturnStep` ran 3 times (two 503s), while notify and pre-authorization ran once each (`npx wf inspect steps -r <runId>`).
- Return for `44444` (paid) is refused with an explanation; a second request for the same order reuses the running return.
- Interrupted stream: the chunks received before the cut plus the resumed chunks equal a full replay, with no duplicates.
- "Which products have the highest return rates?" joins returns and sales in the sandbox.
- A preference saved in one conversation is applied in a new one.
- `/api/admin/*` returns `401` without the admin session.

## Scripts

| Command | Description |
| --- | --- |
| `pnpm dev` | Start the dev server |
| `pnpm build` | Production build |
| `pnpm start` | Serve the production build |
| `npx wf inspect runs` | Inspect workflow runs and steps locally |
