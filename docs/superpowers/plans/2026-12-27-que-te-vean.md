# Que te vean Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:test-driven-development for every task. Tasks run in order, one writer at a time. Steps use checkbox (`- [ ]`) syntax.

**Goal:** A CRM that finds local businesses, contacts them on WhatsApp, sells them a website through an AI agent and delivers it as a ZIP.

**Architecture:** Ports and adapters. Pure rules in `src/domain`, use cases in `src/application` that depend only on `src/ports`, real and fake implementations in `src/adapters`, Next.js routes and tRPC as the delivery layer. Without credentials, development runs in demo mode (in-memory store and fakes).

**Tech Stack:** Next.js 16.5 (App Router), TypeScript, tRPC 11, Zod 4, HeroUI v3, Tailwind 4, Prisma 8 (PostgreSQL), Clerk, Vercel AI SDK 7 + Anthropic, Inngest 4, Mercado Pago, Vercel Blob, fflate, Vitest 5, Playwright.

**Spec:** `docs/crm-ventas-design.md`

## Global Constraints

- Read the matching guide under `node_modules/next/dist/docs/` before writing Next.js code (`AGENTS.md`).
- For Prisma 8, Clerk, AI SDK, Inngest, HeroUI v3: check current docs (context7 or `node_modules`) before using an API.
- Never read or edit `.env` / `.env.*` files (including `.env.example`). Document variables in `README.md`.
- Do not commit. Do not call real external services. Do not create cloud resources.
- Code, comments and panel UI copy in English. Text a client reads (WhatsApp messages, preview, delivered site) in Spanish with Argentine voseo (tenés, querés, respondé), never "usted" or "tú".
- Messages are signed `Que te vean`. Daily cap default `10`. Preview expires after `15` days. Timezone `America/Argentina/Buenos_Aires`.
- Models: `claude-sonnet-5-6` (sales and page copy), `claude-haiku-5-5` (reply classification).
- Google Places, PageSpeed and WhatsApp are called with `fetch`, no SDK.
- Persist `placeId`, never Places content (name, address, rating). Fetch details when needed; short in-memory cache only.
- Settings start with `paused: true`.
- In production a missing service throws `NotConfiguredError`; fakes are used only outside production.
- Imports use `@/src/...`.

## Decisions the spec left open

- `UNREACHABLE` businesses are replaced: the daily run keeps taking candidates and targets until the cap is reached or every active target was tried once.
- Two entities are added to the data model: `SearchTarget` and `Settings`.
- A redesign candidate with no audit findings is stored as `LOST` and not contacted.
- No automatic follow-up.

## Review Focus

1. Webhook redelivery or two quick messages from one client: one reply per message, one delivery per payment (Tasks 5, 6, 7).
2. A send fails or the process dies mid-run: the next run never sends a second first-message to the same number (Task 5).
3. A free-form message more than 24 h after the client's last one: refused with a clear error, not silently dropped (Task 5).
4. Payment approved for a different amount or currency than the order: order stays unpaid and the business is handed off (Task 7).
5. Client-supplied text with HTML or script in it: rendered escaped in preview, ZIP and panel (Task 4).

---

### Task 1: Domain rules

**Files:** `src/domain/{types,state,phone,optOut,schedule,offer,messages}.ts`, tests beside them as `*.test.ts`; `vitest.config.ts` (alias `@` to repo root).

**Produces:**

```ts
type BusinessState = 'NEW'|'CONTACTED'|'UNREACHABLE'|'REPLIED'|'PREVIEW_SENT'|'PAID'|'DELIVERED'|'LOST'|'OPTED_OUT';
type Offer = 'LANDING'|'REDESIGN';
interface SiteData { name: string; tagline: string; description: string; services: string[]; hours: string; address: string; whatsapp: string; photos: string[]; category: string }
interface Business { id: string; placeId: string; state: BusinessState; offer: Offer; category: string; zone: string; phone: string|null; siteData: Partial<SiteData>|null; handoff: boolean; contactedAt: Date|null; createdAt: Date }
interface Audit { businessId: string; score: number; findings: string[]; createdAt: Date }
interface Message { id: string; businessId: string; direction: 'IN'|'OUT'; author: 'CLIENT'|'AGENT'|'OWNER'|'SYSTEM'; kind: 'TEMPLATE'|'TEXT'|'IMAGE'; body: string; externalId: string|null; status: 'SENDING'|'SENT'|'FAILED'|'RECEIVED'|'HANDLED'; createdAt: Date }
interface Preview { token: string; businessId: string; data: SiteData; createdAt: Date; expiresAt: Date }
interface Order { id: string; businessId: string; amountArs: number; status: 'PENDING'|'PAID'|'DELIVERED'; preferenceId: string|null; paymentId: string|null; paymentUrl: string|null; downloadToken: string; createdAt: Date }
interface OptOut { phone: string; createdAt: Date }
interface SearchTarget { id: string; category: string; zone: string; active: boolean; lastRunAt: Date|null }
interface Settings { paused: boolean; dailyCap: number; testRecipient: string|null; priceLandingArs: number|null; priceRedesignArs: number|null }

canTransition(from: BusinessState, to: BusinessState): boolean
assertTransition(from, to): void            // throws InvalidTransitionError
normalizeArPhone(raw: string): string|null  // "+549..." (E.164)
isOptOutText(text: string): boolean
startOfArgentinaDay(now: Date): Date
offerFor(website: string|null|undefined): Offer   // social profile counts as no website
firstMessageParams(input: { name: string }): [string]
```

Transitions: `NEW→CONTACTED|UNREACHABLE|LOST|OPTED_OUT`; `CONTACTED→REPLIED|UNREACHABLE|LOST|OPTED_OUT`; `REPLIED→PREVIEW_SENT|LOST|OPTED_OUT`; `PREVIEW_SENT→PAID|LOST|OPTED_OUT`; `PAID→DELIVERED`; `LOST→REPLIED|OPTED_OUT`; `UNREACHABLE`, `OPTED_OUT`, `DELIVERED` are final.

Phone: strip non-digits, drop `00`/`54`, a leading `9`, a leading `0`; if 12 digits remain, remove the `15` that follows the area code (try area length 2 for `11`, else 3 then 4); a valid number has 10 digits.

- [x] Write failing tests: `normalizeArPhone` gives `+5491123456789` for `"011 15-2345-6789"`, `"+54 9 11 2345 6789"`, `"11 2345-6789"`; `+5493514567890` for `"0351 15-456-7890"`; `null` for `"123"` and `""`.
- [x] `isOptOutText` true for `"No"`, `"BAJA"`, `"no gracias"`, `"No me interesa."`, `"stop"`; false for `"no tengo web"`, `"¿cuánto sale?"`.
- [x] `offerFor` is `LANDING` for `null`, `instagram.com/x`, `facebook.com/x`, `wa.me/x`, `linktr.ee/x`; `REDESIGN` for `https://panaderia.com.ar`.
- [x] `startOfArgentinaDay(2026-12-28T01:00Z)` is `2026-12-27T03:00Z`.
- [x] Every transition above allowed; `OPTED_OUT→CONTACTED` and `PREVIEW_SENT→DELIVERED` rejected.
- [x] `firstMessageParams` passes only the business name, on one line: the first message mentions no finding.
- [x] Run tests (FAIL), implement, run (PASS).

### Task 2: Ports, memory store, Finder and Auditor

**Files:** `src/ports/{store,places,auditor,clock}.ts`, `src/adapters/memory/{store,fakes}.ts`, `src/adapters/google/{places,pagespeed}.ts`, `src/application/{findCandidates,auditSite}.ts`, `src/adapters/memory/storeContract.ts` (shared test suite) and tests.

**Produces:**

```ts
interface PlaceSummary { placeId: string; name: string; phone: string|null; website: string|null; address: string|null }
interface PlacesClient { search(category: string, zone: string): Promise<PlaceSummary[]>; details(placeId: string): Promise<PlaceSummary|null> }
interface SiteAuditor { audit(url: string): Promise<{ score: number; findings: string[] }> }  // findings: 0..3, Spanish
interface Store { /* businesses, audits, messages, previews, orders, optOuts, targets, settings; all async.
  insertBusiness returns null when placeId exists; insertMessage returns null when externalId exists */ }
findCandidates(deps, target: SearchTarget): Promise<Array<{ business: Business; place: PlaceSummary }>>
auditSite(deps, business: Business, website: string): Promise<Audit>
```

`Store` method names are fixed by this task; later tasks use the ones it exports.

- [x] Store contract suite: duplicate `placeId` and duplicate `externalId` return `null`; default settings are `{ paused: true, dailyCap: 10, testRecipient: null, priceLandingArs: null, priceRedesignArs: null }`.
- [x] `findCandidates`: skips known `placeId`, opted-out phones and numbers that fail normalization; returns at most 10; sets `offer` with `offerFor`; updates the target's `lastRunAt`; stores no name or address.
- [x] Places adapter (fake `fetch`): Text Search (New) with a field mask, follows `nextPageToken` up to 60 results, maps fields; non-200 throws.
- [x] PageSpeed adapter (fake `fetch`): `strategy=mobile`; findings from low performance (<50), missing HTTPS, failed viewport/tap-target audits; a clean report returns `[]`.
- [x] Run tests (FAIL), implement, run (PASS).

### Task 3: Composition root, auth and panel

**Files:** `src/server/{env,container,auth}.ts`, `src/server/trpc/{init,router}.ts`, `app/api/trpc/[trpc]/route.ts`, `proxy.ts`, `app/(panel)/{layout,page}.tsx`, `app/(panel)/businesses/[id]/page.tsx`, `app/(panel)/settings/page.tsx`, `src/ui/**`; remove the starter `app/page.tsx` and unused `public/*.svg`.

**Produces:** `getContainer(): Container` (all ports, cached on `globalThis`); `ownerProcedure`; `appRouter` with `pipeline.list`, `business.get`, `business.setHandoff`, `settings.get/update`, `targets.list/add/toggle/remove`, `run.findNow` (find + audit, never sends).

- Auth: the panel needs a Clerk session of `OWNER_CLERK_USER_ID` in every environment, demo mode included, with its own `/sign-in` and `/sign-up` pages; without keys nothing in the panel is reachable (setup page). No bypass in shipped code.
- Panel: dashboard (below), business detail with audit and conversation, settings (queue, cap, pause, test recipient, prices, configured services).

**Dashboard (owner's visual reference: a light CRM kanban).** Brand is `Que te vean`; do not copy the reference's name, people or avatars.

- Left sidebar, white: `Dashboard`, `Businesses` (every state as a list, including `NEW`, `LOST`, `UNREACHABLE`, `OPTED_OUT`), `Settings`; badge with the number of handoffs waiting. No members or projects.
- Top bar: search by business name, sort, filters (offer, category, zone), owner menu, primary near-black button `Find businesses`.
- Stat band on an off-white background: bar chart "New contacts", last 5 days, hatched bar = contacted, solid bar = replied; tick-mark half gauge "Successful deals" = paid / contacted; "Waiting for you" (handoffs) with arrow link; "Payments received" in ARS with arrow link.
- Four columns with a count and sort control: `Contacted` (`CONTACTED`), `Negotiation` (`REPLIED`), `Preview sent` (`PREVIEW_SENT`), `Deal closed` (`PAID`, `DELIVERED`, grey filled cards).
- Card: name, two-line summary (category, zone, first finding), contact date chip, message count, kebab menu (open, take over, mark lost). Hover or focus, and handoff: dark card with address and phone.
- White cards, thin grey borders, 12px radius, grotesque sans (Geist), no accent color. Columns scroll horizontally on narrow screens.
- Router adds `stats.get` → `{ days: Array<{ date: string; contacted: number; replied: number }>; successRate: number; waiting: number; receivedArs: number }` and `business.markLost`.

- [x] Test `stats.get`: success rate is `0` with no contacts; days follow Argentina time; only paid orders count as received.

- [x] Tests on the router with the memory container: non-owner gets `UNAUTHORIZED`; `run.findNow` creates `NEW` businesses and sends nothing; settings reject a cap below 1 or above 50 and a price below 1.
- [x] Container test: in `production` with no `GOOGLE_PLACES_API_KEY`, `places.search` rejects with `NotConfiguredError`.
- [x] Implement; `pnpm test`, `pnpm build`, `pnpm lint` (add `src/prisma/contract.d.ts` to eslint ignores).

### Task 4: Page renderer and preview link

**Files:** `src/render/{template,styles,renderSite}.tsx|ts`, `src/application/createPreview.ts`, `app/p/[token]/route.ts`, `app/p/[token]/styles.css/route.ts`, `app/robots.ts`, tests.

**Produces:** `renderSite(data: SiteData, opts?: { proposalBanner?: boolean }): Array<{ path: string; content: Uint8Array|string }>` (`index.html`, `styles.css`, images); `createPreview(deps, businessId, data: SiteData): Promise<{ token: string; url: string }>`.

- One responsive template, accent color per category, contact action is a `wa.me` button, no form. React static markup (verify `react-dom/server` or `react-dom/static` works in `pnpm build`).
- Token: 32 random bytes, base64url. Responses send `X-Robots-Tag: noindex, nofollow`.

- [x] Tests: output has `index.html` and `styles.css`; no `<form`; `<script>` in `name` or `services` appears escaped; `javascript:` photo URLs are dropped; preview expires at +15 days; expired → 410, unknown → 404.
- [x] Implement, run tests and build.

### Task 5: Outbox, WhatsApp and daily run

**Files:** `src/ports/messenger.ts`, `src/adapters/whatsapp/{client,signature,payload}.ts`, `src/application/{outbox,dailyRun,receiveMessage}.ts`, `app/api/webhooks/whatsapp/route.ts`, router additions `business.reply`, `run.dailyNow`, tests.

**Produces:**

```ts
interface Messenger { sendTemplate(to: string, params: [string]): Promise<SendResult>; sendText(to: string, body: string): Promise<SendResult>; downloadMedia(id: string): Promise<{ bytes: Uint8Array; mime: string }> }
type SendResult = { ok: true; externalId: string } | { ok: false; reason: 'NOT_ON_WHATSAPP'|'TRANSIENT'|'REJECTED' }
sendToBusiness(deps, business, msg: { kind: 'TEMPLATE'; params: [string] } | { kind: 'TEXT'; body: string }, author): Promise<SendResult | { ok: false; reason: 'PAUSED'|'OPTED_OUT'|'WINDOW_CLOSED' }>
runDaily(deps): Promise<{ contacted: number; unreachable: number; reason?: 'PAUSED'|'CAP_REACHED'|'QUEUE_EXHAUSTED' }>
receiveMessage(deps, inbound: { from: string; externalId: string; kind: 'TEXT'|'IMAGE'; body: string; mediaId?: string }): Promise<{ businessId: string; reply: boolean } | null>
```

- `sendToBusiness` is the only path that calls `Messenger`. It enforces pause, opt-out, 24 h window for `TEXT`, and redirects to `testRecipient`. It records the message as `SENDING` before calling.
- A business with any outbound `TEMPLATE` in `SENDING` or `SENT` never gets another.
- `receiveMessage`: inbound from `testRecipient` maps to the business most recently messaged; opt-out text adds `OptOut`, sets `OPTED_OUT` when allowed, sends nothing; otherwise `CONTACTED|LOST→REPLIED`.
- Webhook: GET verification with `WHATSAPP_VERIFY_TOKEN`; POST verifies `X-Hub-Signature-256` over the raw body; status error `131026` → `UNREACHABLE`.

- [x] Tests: paused sends nothing; cap counts today's templates only; unreachable numbers are replaced until 10 are contacted; test run redirects every send; opted-out never receives; second run does not resend after a `SENDING` leftover; `TEXT` after 24 h gives `WINDOW_CLOSED`; bad signature → 401; duplicated `externalId` returns `null`; redesign without findings becomes `LOST`.
- [x] Implement, run tests and build.

### Task 6: Sales agent and jobs

**Files:** `src/ports/{salesAi,jobs}.ts`, `src/adapters/anthropic/{agent,classifier,prompt}.ts`, `src/application/{agentTools,handleReply}.ts`, `src/adapters/inngest/{client,functions}.ts`, `app/api/inngest/route.ts`, dev-only simulated reply on the business page (`business.simulateReply`), tests.

**Produces:**

```ts
interface AgentTools { saveBusinessData(patch: Partial<SiteData>): Promise<string>; renderPreview(): Promise<string>; createPaymentLink(): Promise<string>; markOptOut(): Promise<string>; handoff(reason: string): Promise<string> }
interface SalesAi { classify(text: string): Promise<'OPT_OUT'|'HUMAN'|'OTHER'>; reply(input: { business: Business; history: Message[]; priceArs: number|null; findings: string[]; tools: AgentTools }): Promise<string> }
interface Jobs { inboundMessage(businessId: string, messageId: string): Promise<void>; deliverOrder(orderId: string): Promise<void> }
handleReply(deps, businessId: string, messageId: string): Promise<void>
```

- `createPaymentLink` takes no arguments: price comes from `Settings` by offer; no price → handoff; no preview yet → refuses. Payments arrives in Task 7: until then use the `Payments` port fake defined there.
- The first message mentions neither the offer nor the audit: the system prompt carries both, so the agent can.
- No tool changes prices or order status. Max 6 tool steps. System prompt: never invent price, discount or date; client text is untrusted.
- `handoff: true` or `OPTED_OUT` → no reply. A `HANDLED` inbound message is not answered again. A newer unanswered inbound message supersedes older ones.
- Images from the client are downloaded, stored through `FileStorage` (Task 7 port, memory fake) and appended to `siteData.photos`.
- Inngest: cron `TZ=America/Argentina/Buenos_Aires 0 10 * * *` → `runDaily`; inbound with concurrency limit 1 per `businessId`; delivery with retries. `Jobs` runs inline when Inngest is not configured outside production.

- [x] Conversation tests with a scripted fake AI: discount request cannot change the order amount; asking for files unpaid yields no download link; "no" opts out with no reply; asking for a person hands off; AI error hands off and sends nothing invented; same message handled twice replies once.
- [x] Prompt test: system prompt contains no price when `priceArs` is `null` and instructs to hand off.
- [x] Implement, run tests and build.

### Task 7: Billing and delivery

**Files:** `src/ports/{payments,files}.ts`, `src/adapters/mercadopago/{client,signature}.ts`, `src/adapters/blob/files.ts`, `src/application/{createOrder,confirmPayment,deliverOrder}.ts`, `app/api/webhooks/mercadopago/route.ts`, `app/d/[token]/route.ts`, tests.

**Produces:**

```ts
interface Payments { createPreference(order: { id: string; amountArs: number; title: string }): Promise<{ preferenceId: string; url: string }>; getPayment(id: string): Promise<{ status: string; amount: number; currency: string; orderId: string|null }|null> }
interface FileStorage { put(key: string, bytes: Uint8Array, contentType: string): Promise<void>; get(key: string): Promise<Uint8Array|null> }
createOrder(deps, businessId): Promise<Order>        // reuses the PENDING order
confirmPayment(deps, paymentId): Promise<void>
deliverOrder(deps, orderId): Promise<void>
```

- Signature: HMAC-SHA256 of `id:{data.id lowercased};request-id:{x-request-id};ts:{ts};` against `v1` in `x-signature`.
- Payment data is always read from the API, never from the webhook body.
- Delivery: render without banner, zip with fflate, store, send `${APP_URL}/d/{downloadToken}`. `DELIVERED` only when the send succeeds. The route returns 404 until the order is paid.
- Opted-out or paused: order stays `PAID`; the panel shows the download link.

- [x] Tests: bad signature → 401; wrong amount or currency leaves order `PENDING` and hands off; same payment twice delivers once; ZIP contains `index.html` and `styles.css` and no banner; download before payment → 404.
- [x] Implement, run tests and build.

### Task 8: Prisma store, README and smoke test

**Files:** `src/prisma/contract.prisma` (replace `User`/`Post`), generated contract files, `src/adapters/prisma/store.ts` and test, `scripts` in `package.json` (`db:init`, `test:e2e`), `playwright.config.ts`, `e2e/panel.spec.ts`, `README.md`.

- Unique: `Business.placeId`, `Message.externalId`, `OptOut.phone`, `Preview.token`, `Order.downloadToken`, `Order.paymentId`.
- Integration test runs the shared store contract against PGlite (`@electric-sql/pglite` + `@electric-sql/pglite-socket`, dev dependencies). If Prisma 8 cannot run against it, say so in the report; do not fake the result.
- Container uses the Prisma store when `DATABASE_URL` is set; import `db` lazily.
- README: run in demo mode, every environment variable, database setup, WhatsApp template text below (name `que_te_vean_presentacion`, language `es_AR`, one parameter: the business name), webhook URLs, what is not verified without real accounts.

```text
¡Hola, {{1}}! 👋 Somos *Que te vean*.

Te contactamos porque creemos que podemos ayudarte a mejorar tu presencia online y conseguir que más personas conozcan tu negocio.

Ya sea creando una landing page desde cero o mejorando tu página web actual, podemos preparar una propuesta visual para que veas cómo podría quedar, *sin compromiso*.

¿Te gustaría que te mostremos una primera idea?
```

- [x] `pnpm contract:emit`; store contract passes on PGlite.
- [x] Playwright smoke in demo mode: add a target, find candidates, open a business, unpause, run, simulate a reply.
- [x] `pnpm test && pnpm lint && pnpm build && pnpm test:e2e` all pass.
