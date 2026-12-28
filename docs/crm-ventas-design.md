# Que te vean: design

Sales CRM for local business websites.

Status: draft, not approved yet. Name: **Que te vean** (project folder `que-te-vean`). Items marked **(proposal)** were not decided by the owner.

Name check on 2026-12-27: `quetevean.com` is taken; `quetevean.com.ar`, `holaquetevean` and `somosquetevean` (both `.com` and `.com.ar`) were free. INPI shows no identical mark in force and none with those words in class 35 or 42; two longer marks contain them: "VISUAL 360° - QUE TE VEAN -" (class 20) and "COMO QUIERAS QUE TE VEAN" (class 44). This search is indicative: confirm with a trademark agent.

## 1. Intent

Sell websites to local businesses in Argentina with as little manual work as possible. Each day the system finds 10 businesses on Google Maps, contacts them, and when one answers, an AI sales agent builds a preview, closes the sale and delivers the site.

## 2. Goals and non-goals

Goals:

- 10 new businesses contacted per day.
- Two offers: a landing page (no website) or a new version of the current website.
- AI conversation from first reply to payment, with a handoff to the owner.
- A preview of the page before the client pays.
- Delivery of static files the client hosts wherever they want.

Non-goals:

- Hosting client sites.
- Editing a client's existing website. An "improvement" is a new site that replaces it.
- A free-form page builder.
- Multiple sellers or teams.

To be defined later: prices by business type and size, what each sale includes, help with hosting and domain, payment terms, invoicing (ARCA).

## 3. Flow

```text
daily job: next (category, zone) -> search Maps -> skip known place_id -> 10 candidates
  no website, or only a social profile -> offer: landing page
  has a website                        -> audit it -> offer: new version with 2 or 3 concrete problems
-> first WhatsApp message (approved template)
-> reply -> AI sales agent
-> agent collects data -> renders preview -> sends private link
-> client accepts -> Mercado Pago link -> payment webhook
-> ZIP delivered -> sale closed
```

Business states: `NEW`, `CONTACTED`, `UNREACHABLE`, `REPLIED`, `PREVIEW_SENT`, `PAID`, `DELIVERED`, `LOST`, `OPTED_OUT`.

## 4. Approaches considered

| Topic | Options | Decision |
| --- | --- | --- |
| First contact | Ads that open WhatsApp; automatic email; outbound WhatsApp | Outbound WhatsApp (owner's choice). Risk in section 8 |
| Page generation | AI writes code per client; free canvas; templates | Templates per category **(proposal)**: consistent, cheap, fast |
| Delivery | Hosted by us; files handed over | Files, hosted by the client (owner's choice) |

## 5. Technologies

Selected in stack-builder.dev:

| Area | Choice |
| --- | --- |
| Web | Next.js (App Router), fullstack. No native app |
| Runtime and language | Node.js, TypeScript |
| API layer | tRPC, Zod |
| UI | HeroUI v3, Tailwind CSS 4 |
| Database | PostgreSQL on Neon, Prisma 8 |
| Auth | Clerk (owner only) |
| AI | Vercel AI SDK |
| Tooling | pnpm, ESLint, Prettier, Husky, Git |

Needed on top of the builder:

| Area | Choice |
| --- | --- |
| AI provider | Anthropic: `claude-sonnet-5-6` for sales and page copy, `claude-haiku-5-5` to classify replies |
| Background jobs | Inngest (daily run, waiting for replies, retries) |
| Business search | Google Places API (New) |
| Site audit | Google PageSpeed Insights API, mobile strategy |
| Messaging | WhatsApp Business Cloud API (official) |
| Payments | Mercado Pago (Checkout Pro with the Orders API, and webhooks). The builder's "No Payments" option only means none of its providers |
| Files | Vercel Blob, fflate (ZIP) |
| Hosting of the CRM | Vercel |
| Tests | Vitest, Playwright |

Google Places, PageSpeed and WhatsApp are called over HTTP; no SDK is planned for them.

### Project setup

The builder's own commands are not used as they are: they initialize Prisma 7, install `framer-motion` instead of `@heroui/styles`, and use the OpenAI provider.

Run in Git Bash. Tried on 2026-12-27 with Node 24.19.0 and pnpm 12.31.0 (all steps except installing pnpm globally):

```bash
npm install -g pnpm@12 &&
cd ~/Desktop &&
pnpm create next-app@latest que-te-vean --typescript --tailwind --eslint --app --use-pnpm --yes &&
cd que-te-vean &&
pnpm add --allow-build=protobufjs @trpc/server @trpc/client @trpc/tanstack-react-query @tanstack/react-query zod @clerk/nextjs @heroui/react @heroui/styles ai @ai-sdk/anthropic inngest mercadopago @vercel/blob fflate &&
pnpm add -D prettier prettier-plugin-tailwindcss husky lint-staged vitest @playwright/test &&
pnpm dlx prisma@latest orm init --yes --target postgres --authoring psl &&
npm pkg set scripts.test="vitest run --passWithNoTests" &&
pnpm exec husky init
```

- `create-next-app` already initializes Git.
- The `test` script is set before `husky init` because the generated pre-commit hook runs it.
- `@trpc/tanstack-react-query` replaces `@trpc/react-query`, which tRPC marks as deprecated.
- pnpm 12 fails an install while a dependency's build script is unapproved, hence `--allow-build=protobufjs`.
- The build passes. `pnpm lint` fails only on the generated `src/prisma/contract.d.ts`: add it to the ignores in `eslint.config.mjs`.
- Before the first end-to-end test, run `pnpm exec playwright install`.
- This file then moves to `que-te-vean/docs/`.

## 6. Components

Each one has a single job and is testable on its own.

- **Finder.** Takes the next category and zone, queries Places, filters out known and opted-out businesses, stores up to 10. Text Search returns at most 60 results per query, so the queue of categories and zones must rotate.
- **Auditor.** For businesses with a website: PageSpeed score, mobile usability, HTTPS. Produces the 2 or 3 findings the panel shows and the sales agent uses. A redesign candidate with no finding is not contacted, and no problem is invented.
- **Outreach.** Sends the template, enforces the daily cap, records delivery status. A number that is not on WhatsApp becomes `UNREACHABLE` and does not count toward the 10.
- **Sales agent.** Answers inside WhatsApp. It can only: save business data, render a preview, create a payment link for a defined price, mark the business as opted out, and hand off to the owner.
- **Page renderer.** Template plus structured data (JSON) gives one `index.html`, a CSS file and images. React components rendered to static markup.
- **Billing and delivery.** Creates the Mercado Pago order, verifies the webhook, builds the ZIP, sends a download link.
- **Panel.** Pipeline by state, conversations, take over a chat, category and zone queue, daily cap, pause switch.

Data: `Business`, `Audit`, `Message`, `Preview`, `Order`, `OptOut`.

## 7. Rules

Messages:

- Messages are signed **Que te vean**.
- The first message says who is writing. On 2026-12-28 the owner decided that it carries no advertising label and no opt-out instruction, although the earlier version of this rule required both, citing Ley 25.326 art. 27 and Disposición 4/2009. Opt-out replies are still honored.
- Text a client reads addresses them with Argentine voseo, never "usted" or "tú".
- "No" or an opt-out stops all messages to that number, permanently.
- At most one follow-up **(proposal)**.

Sales agent:

- Never invents a price, a discount or a delivery date. Until prices exist, price questions go to the owner.
- Hands off when the client asks for a person, is upset, or the agent is unsure. WhatsApp requires a path to a human.
- Client messages are untrusted input. No tool lets the agent change prices or mark an order as paid.

Preview and delivery:

- Private, unguessable link, not indexed, marked as a proposal, expires after 15 days **(proposal)**.
- No photos or reviews copied from Google. Content comes from the business.
- The ZIP is released only after Mercado Pago confirms the payment.
- Static site: the contact action is a WhatsApp button, not a form.

System:

- Webhooks (WhatsApp, Mercado Pago) verify signatures and are idempotent.
- A pause switch stops all outbound messages.

## 8. Risks

1. **WhatsApp block.** Meta requires prior opt-in, and this flow does not have it. The number can be limited or blocked. Use a dedicated number, never the personal one, keep volume low, and honor opt-outs.
2. **Google Maps terms.** Places content cannot be stored freely; `place_id` can. Keep `place_id` and fetch the rest when needed. The send log and the opt-out list still hold phone numbers: read the terms before launch.
3. **Phone quality.** Many listings are landlines or lack the mobile format. Expect fewer than 10 reachable businesses per search.
4. **Conversion is unknown.** No sale has been made by hand yet. Measure replies and sales per 100 messages from day one.

## 9. Testing

- Unit tests for filtering, state transitions, daily cap, opt-out and number normalization (`+54 9`).
- Contract tests for each external service behind its own interface, with fakes in tests.
- Conversation tests for the agent: asks for a discount, tries to get the files without paying, says no, asks for a person.
- A test run where all messages go to the owner's own number.

## 10. Build order

1. Panel, Finder and Auditor. You see real candidates and can judge their quality.
2. One template and the preview link.
3. Outreach and the sales agent, first against the owner's number.
4. Payment and delivery.

## 11. Accounts needed

Google Cloud (Places, PageSpeed), Meta Business (WhatsApp Cloud API), Anthropic, Neon, Clerk, Inngest, Mercado Pago, Vercel.

## 12. Open questions

1. Which category and zone first?
2. Prices and what each sale includes.
3. Full payment up front, or a deposit?
