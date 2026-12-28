# Que te vean

A CRM that finds local businesses, contacts them on WhatsApp, sells them a website through an AI agent and delivers it as a ZIP. Demo mode needs no account except Clerk, which guards the panel. The same app serves the [public website](#public-website).

**Nothing has been verified against the real external APIs** (Google Places and PageSpeed, WhatsApp, Anthropic, Mercado Pago, Vercel Blob, Inngest, Clerk) or against a real PostgreSQL server. Read [Before using real services](#before-using-real-services) before you add credentials.

## Public website

| Path | What it is |
| --- | --- |
| `/` | Landing page |
| `/privacy` | Privacy policy |
| `/privacy#data-deletion` | Data deletion instructions. Use this URL in the Meta app settings |

Anyone can read them: they never go through Clerk, need no database and no Clerk keys, and set no cookies. The panel starts at `/dashboard`, linked discreetly from the footer.

Meta's business verification expects the site to show who is behind it. Set these before you submit it:

| Variable | Shown as |
| --- | --- |
| `PUBLIC_LEGAL_NAME` | The responsible party. Use the name Meta will check against your documents |
| `PUBLIC_CONTACT_EMAIL` | The contact address, also for privacy requests |
| `PUBLIC_ADDRESS` | The postal address |

All three are optional. Without them the pages still read completely, and the way to get in touch is to reply to one of our WhatsApp messages, so nobody we have not messaged can reach us. The pages are prerendered: **the values are read at build time**, so rebuild or redeploy after changing them.

The privacy policy (`src/ui/site/PrivacyPolicy.tsx`) describes what the code does. When you change what is collected, which provider receives it or how opting out works, update the policy and its date. It has not been reviewed by a lawyer.

### When someone asks to delete their data

The policy promises this is done by hand, within 5 business days (10 calendar days to answer a request for access). The panel cannot delete a business, so do it in the providers:

1. Make sure the number is in the `OptOut` table, so a later search cannot contact it again.
2. Delete the business's rows in `Message`, `Audit`, `Preview`, `Order` and `Business` (quote the names in SQL), keeping what accounting or tax rules require. Note the order ids first.
3. Delete `clients/<business id>/` and `deliveries/<order id>.zip` from the Blob store.

Nothing is sure to flag such a request. The chat waits for you only if the agent hands it off, which it may not do: it can answer by itself or read the message as an opt-out, and a number that had already opted out is not flagged either. Check new messages for it.

## Sign-in

The panel (`/dashboard`, `/businesses` and `/settings`) opens only with a Clerk session of one user, the owner, in every environment. Without the Clerk keys every panel page leads to a setup page and the API answers `UNAUTHORIZED`.

1. Create an application at <https://clerk.com>.
2. Put its keys in `.env.local`:

   ```bash
   NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
   CLERK_SECRET_KEY=sk_test_...
   ```

3. Run `pnpm install` and `pnpm dev`, open <http://localhost:3000/dashboard> and sign up.
4. The "Not authorized" page shows your user id. Add it to `.env.local` as `OWNER_CLERK_USER_ID` and restart the server.
5. Optional: in the Clerk Dashboard, under **Restrictions**, restrict sign-ups so nobody else can create an account. Others could not open the panel anyway.

The sign-in and sign-up pages are `/sign-in` and `/sign-up`. Their paths are set in the code, so no `NEXT_PUBLIC_CLERK_SIGN_IN_URL`-style variables are needed. Clerk's keyless mode is turned off.

## Run in demo mode

Needs Node 24, pnpm and the three Clerk variables above.

```bash
pnpm install
pnpm dev
```

Open <http://localhost:3000/dashboard> and sign in. Leave **every other** environment variable unset: demo mode is on when there is no `DATABASE_URL` and no `GOOGLE_PLACES_API_KEY` outside production, and any other credential you set would be used for real. Data lives in memory and resets on restart. Sending starts paused.

### Walkthrough

1. **Settings**: click "Paused" to enable sending. In demo mode nothing leaves the machine.
2. **Dashboard**: open a business in the "Contacted" column.
3. Press **Simulate client reply** (for example "Hola, me interesa"). The agent answers with a preview.
4. Press **Open preview** to see the site the client would get.
5. Simulate the reply **"Me gusta, quiero pagar"**. An order is created.
6. Press **Simulate payment**.
7. Press **Download ZIP**.

To see the start of the pipeline, add a target in Settings (for example `florería` in `Almagro`), press **Find businesses** on the dashboard (it never sends), then **Send today's messages** in Settings.

## Environment variables

Local values go in `.env.local`. Never commit them.

| Variable | Used for | Notes |
| --- | --- | --- |
| `DATABASE_URL` | PostgreSQL 17 or newer | Without it, development keeps data in memory |
| `APP_URL` | Links to previews and downloads. Its host is also used in the payer email sent to [Mercado Pago](#mercado-pago) | **Required in production.** Development default: `http://localhost:3000` |
| `GOOGLE_PLACES_API_KEY` | Finding businesses, names shown in the panel | Billed by Google |
| `GOOGLE_PAGESPEED_API_KEY` | Auditing existing sites | Optional, falls back to the Places key |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Sign-in | **Required.** Also read at build time |
| `CLERK_SECRET_KEY` | Sign-in | **Required** |
| `OWNER_CLERK_USER_ID` | The only user allowed into the panel | **Required**, see [Sign-in](#sign-in) |
| `ANTHROPIC_API_KEY` | Sales agent | Without it, development uses a scripted agent, except when WhatsApp is real |
| `WHATSAPP_TOKEN` | Sending messages | |
| `WHATSAPP_PHONE_NUMBER_ID` | Sending messages | |
| `WHATSAPP_VERIFY_TOKEN` | Webhook verification | Any string you choose |
| `WHATSAPP_APP_SECRET` | Webhook signatures | |
| `WHATSAPP_TEMPLATE_NAME` | First message | Optional, default `que_te_vean_presentacion` |
| `WHATSAPP_TEMPLATE_LANGUAGE` | First message | Optional, default `es_AR` |
| `MERCADOPAGO_ACCESS_TOKEN` | Payment links | Without it, development can simulate payments, except when WhatsApp is real |
| `MERCADOPAGO_WEBHOOK_SECRET` | Webhook signatures | |
| `MERCADOPAGO_PAYER_EMAIL` | Payer email of every payment link | Optional, **for tests only**, see [Mercado Pago](#mercado-pago) |
| `BLOB_READ_WRITE_TOKEN` | Client photos and ZIP files | The Blob store **must be private** |
| `INNGEST_EVENT_KEY` | Background jobs | Needs both keys |
| `INNGEST_SIGNING_KEY` | Background jobs | Needs both keys |
| `PUBLIC_LEGAL_NAME`, `PUBLIC_CONTACT_EMAIL`, `PUBLIC_ADDRESS` | Contact details on the public website | Optional, read at build time, see [Public website](#public-website) |

In production a missing service fails loudly; it is never replaced by a fake.

In development, a few combinations behave differently from demo mode:

| You set | What happens |
| --- | --- |
| `DATABASE_URL` without a Places key | Searching fails as "not configured", so invented businesses never reach the database |
| `DATABASE_URL` and a Places key, no WhatsApp | Sending fails instead of pretending to send |
| WhatsApp without a Places key | Messages are faked: without real places the phone numbers are invented |
| WhatsApp and a Places key, no `DATABASE_URL` | Sending fails: opt-outs and the send log would be lost on restart |
| WhatsApp and a Places key | Real people can be reached, so no fakes stand in: without `ANTHROPIC_API_KEY` chats are handed to you, and without Mercado Pago or Blob keys payments and files fail |

## Database setup

Use a separate database for development: simulated replies and payments write to it.

With Neon, link the project once and pull its variables into `.env.local`:

```bash
neon link
neon env pull
pnpm db:init
```

`pnpm db:init` reads `DATABASE_URL_UNPOOLED`, or else `DATABASE_URL`, from the environment, `.env.local` or `.env`. For any other database, pass it with `--db "postgresql://user:password@host/database"`.

After changing `src/prisma/contract.prisma`, run `pnpm contract:emit`, then update the database with `pnpm prisma db update`.

## WhatsApp template

Create it in WhatsApp Manager: name `que_te_vean_presentacion`, language `es_AR`, category **marketing**, with one body variable, `{{1}}`, the business name. The body, with its line breaks:

```text
¡Hola, {{1}}! 👋 Somos *Que te vean*.

Te contactamos porque creemos que podemos ayudarte a mejorar tu presencia online y conseguir que más personas conozcan tu negocio.

Ya sea creando una landing page desde cero o mejorando tu página web actual, podemos preparar una propuesta visual para que veas cómo podría quedar, *sin compromiso*.

¿Te gustaría que te mostremos una primera idea?
```

## Webhooks

All three are public and check their own signatures.

| Path | Configure in | Notes |
| --- | --- | --- |
| `/api/webhooks/whatsapp` | Meta app, subscribe to `messages` | Verified with `WHATSAPP_VERIFY_TOKEN`, signed with `WHATSAPP_APP_SECRET` |
| `/api/webhooks/mercadopago` | Mercado Pago, **Order (Mercado Pago)** event, see [Mercado Pago](#mercado-pago) | Signed with `MERCADOPAGO_WEBHOOK_SECRET` |
| `/api/inngest` | Inngest app sync | Needs both Inngest keys |

With Inngest, the daily run happens at 10:00 (America/Argentina/Buenos_Aires). Without it, development runs jobs inline and there is no daily run: use **Send today's messages**.

## Mercado Pago

Payments use **Checkout Pro with the Orders API**: create the application that way. Payment links carry no notification address, so without the panel setup below a payment is never noticed.

1. In [Your integrations](https://www.mercadopago.com.ar/developers/panel/app), open the application and choose **Webhooks configuration**.
2. At the top, pick **Test** or **Production**, and enter `https://<your domain>/api/webhooks/mercadopago`.
3. Select the **Order (Mercado Pago)** event and save.
4. Reveal the **Secret signature** and set it as `MERCADOPAGO_WEBHOOK_SECRET`.
5. Set `MERCADOPAGO_ACCESS_TOKEN` to the Access Token of the same environment, then redeploy.

Mercado Pago requires a payer email, and clients are not asked for one. Each link carries `pedido-<order id>@<APP_URL host>`, or `@example.com` when there is no public host, so whatever Mercado Pago writes to that address reaches no client.

To test, Mercado Pago may refuse any email that does not end in `@testuser.com` (`invalid_email_for_sandbox`): set `MERCADOPAGO_PAYER_EMAIL`, for example to `test_payer@testuser.com`. **Remove it before going live.**

## Behaviors to know

- **A payment link can stop working.** It lasts 7 days, and Mercado Pago may close it after a rejected payment. When the client says so, the agent asks for a link again and gets a new one for the same order.
- **Refunds and chargebacks change nothing here.** Handle them in Mercado Pago.

- **A test run still uses up real businesses.** With a test recipient set, messages go to your number, but the businesses are marked contacted and will **never** get a real first message later.
- **A message that is only "No" opts that number out permanently.** So do other exact phrases such as "baja", "stop" or "no gracias".
- **Panel names cost money.** Places is asked, and bills, only for businesses on screen: ten per dashboard column or list page, plus ten per **Show more**. Answers are kept in memory for ten minutes, then asked again. A name the client gave needs no lookup on the Businesses list. Name search and name order only see names already in memory or given by the client; the panel says how many are missing.
- **A send with an unknown outcome is never retried.** The message stays as sending, so the business cannot get the first message twice.
- **A test run needs a database too.** Real WhatsApp sends, also to your own number, require `DATABASE_URL`.

## Before using real services

Check each of these yourself; no test covers them.

- [ ] `pnpm db:init` against your PostgreSQL provider (the tests use PGlite, an embedded PostgreSQL)
- [ ] A Places search returns businesses with usable phone numbers
- [ ] The template is approved, and a send with a test recipient arrives
- [ ] An incoming WhatsApp message passes signature verification
- [ ] A payment link opens the Mercado Pago checkout with the price in ARS
- [ ] A Mercado Pago test payment reaches the webhook with a valid signature and marks the sale as paid
- [ ] A rejected test payment followed by a new request gives a link that works
- [ ] A ZIP can be written to and read from the private Blob store
- [ ] Inngest syncs `/api/inngest` and runs the daily function
- [ ] You can sign up, sign in and sign out, and a second account only sees "Not authorized"
- [ ] On the deployed site, `curl -I` of `/` and `/privacy` answers 200 with no redirect (check that your host adds no login wall of its own)

## Checks

```bash
pnpm test          # unit and store contract tests, including PostgreSQL via PGlite
pnpm lint
pnpm exec tsc --noEmit
pnpm build
pnpm test:e2e      # browser smoke test of the public pages and the demo walkthrough
```

The smoke test needs `pnpm exec playwright install chromium` once. It copies the app without any `.env` file to `.e2e-app/` and serves it on port 3210 (`E2E_PORT` changes it), so it does not touch a running dev server. It has no Clerk keys, so in that copy only it replaces `src/server/auth.ts` with `e2e/auth.fake.ts`; the app itself has no way to skip sign-in.
