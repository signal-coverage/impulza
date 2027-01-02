# Impulza

A CRM that finds local businesses, contacts them on WhatsApp, sells them a website through an AI agent (Zoe, Impulza's virtual assistant), takes the payment with Mercado Pago and delivers the site as a ZIP. Demo mode needs no account except Clerk, which guards the panel. The same app serves the [public website](#public-website).

**Nothing has been verified against the real external APIs** (Google Places and PageSpeed, WhatsApp, Anthropic, Mercado Pago, Vercel Blob, Inngest, Clerk, Resend) or against a real PostgreSQL server. Read [Before using real services](#before-using-real-services) before you add credentials.

## Public website

| Path | What it is |
| --- | --- |
| `/` | Landing page |
| `/privacy` | Privacy policy |
| `/privacy#data-deletion` | Data deletion instructions. Use this URL in the Meta app settings |

Anyone can read them: they never go through Clerk, need no database and no Clerk keys, and set no cookies. The panel starts at `/dashboard`; the public pages do not link to it.

The landing page's photos are compressed copies in `src/ui/site/photos`, from stock photos credited on the page to Freepik. The originals go in `src/images`, which Git ignores.

Meta's business verification expects the site to show who is behind it. Set these before you submit it:

| Variable | Shown as |
| --- | --- |
| `PUBLIC_LEGAL_NAME` | The responsible party. Use the name Meta will check against your documents |
| `PUBLIC_CONTACT_EMAIL` | The contact address, also for privacy requests |
| `PUBLIC_ADDRESS` | The postal address |
| `PUBLIC_WHATSAPP_NUMBER` | The "Escribile a Zoe" button. The number clients dial, with country code, such as `+54 9 381 000-0000`. It is the shared number, not its `WHATSAPP_PHONE_NUMBER_ID` |

All are optional. Without them the pages still read completely, and the way to get in touch is to reply to one of our WhatsApp messages. Without a valid `PUBLIC_WHATSAPP_NUMBER` there is no button. The pages are prerendered: **the values are read at build time**, so rebuild or redeploy after changing them.

The privacy policy (`src/ui/site/PrivacyPolicy.tsx`) describes what the code does. When you change what is collected, which provider receives it or how opting out works, update the policy and its date. It has not been reviewed by a lawyer.

### When someone asks to delete their data

The policy promises a person does this within 5 business days (10 calendar days to answer a request for access). Open the business in the panel, press **Delete business** and confirm. It cannot be undone.

| Deleted | Kept |
|---|---|
| Phone number, email, conversation, business data, chosen design, client photos, audit, previews, site ZIP, orders that never had a payment link | The number, on the opt-out list |
| Preview and download links, which stop working | An empty, hidden row with the Google Maps listing id, so the search does not add the business again |
| | Paid orders and orders whose payment link was sent: amount, status, payment numbers and any refund or chargeback, as accounting and tax rules require |

- **They paid and have no site yet?** Deliver it first, or refund them: deleting drops the site.
- **A payment link already sent stays payable** until it expires (7 days). A payment that arrives after deleting is recorded and logged as `Payment for a deleted business`, nothing is delivered and nobody is written to. Refund it in Mercado Pago.
- **If it fails halfway,** the business is still listed: press **Delete business** again.
- **If the number writes again,** it is not answered and not stored. A business you delete on the day it was first contacted also frees one place in that day's limit of new contacts.
- Meta, Mercado Pago and the AI provider keep their own copies under their own rules, and so does your database provider's backup history.

A message that asks for deletion in plain words ("Quiero que borren mis datos", "borrá mi número") gets no AI answer: the chat waits for you and, with [email alerts](#email-alerts) set up, you are emailed. Other phrasings are left to the classifier, which normally hands the chat off but is not certain to, so still read new chats.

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

1. **Settings > Outreach & prices**: click "Paused" to enable sending. In demo mode nothing leaves the machine.
2. **Dashboard > Board**: open a business in the "Contacted" column.
3. Press **Simulate client reply** (for example "Hola, me interesa"). The agent answers with a preview.
4. Press **Open preview** to see the site the client would get.
5. Simulate the reply **"Me gusta, quiero pagar"**. The agent asks for an email.
6. Reply with an address, or with **"sin mail"**. An order and its payment link are created.
7. Press **Simulate payment**.
8. Press **Download ZIP**.

Refunds and chargebacks cannot be simulated in the panel; the tests cover them.

**Settings > Templates** lists a made-up set of [templates](#whatsapp-templates), where creating and editing stays in memory, and a chat the client left over 24 hours ago offers **Resume chat**.

To see the start of the pipeline, open **Businesses**, add a search target with **New target** (for example `florería` in `Almagro`; picking a suggested place [limits the search to it](docs/target-location-design.md)), press **Find businesses** (it never sends), then **Send today's messages** in Settings.

## Environment variables

Local values go in `.env.local`. Never commit them.

The keys of Google, the AI provider, Mercado Pago and Resend can also be typed in **Settings > Services**, where they are stored encrypted and never shown again. A saved key wins over its variable. That needs a database and `SECRETS_MASTER_KEY`; [rolling out](docs/multi-user-design.md#52-rolling-out-phase-2) says how to set it up and move the keys. WhatsApp is one number for everyone: its variables, and everything else below, stay variables and are not shown in the app.

Where keys can be saved, the panel opens on a [setup page](docs/multi-user-design.md#210-ai-provider-missing-keys-and-the-setup) until the Places, AI, and Mercado Pago keys are saved there. What lacks its key is turned off until it is added.

| Variable | Used for | Notes |
| --- | --- | --- |
| `DATABASE_URL` | PostgreSQL 17 or newer | Without it, development keeps data in memory |
| `SECRETS_MASTER_KEY` | Encrypts the keys saved in Settings | 32 random bytes in base64. Keep a copy: without it the saved keys are lost. Not the production one in development |
| `APP_URL` | Links to previews and downloads. Its host is also used in the payer email sent to [Mercado Pago](#mercado-pago) | **Required in production.** Development default: `http://localhost:3000` |
| `GOOGLE_PLACES_API_KEY` | Finding businesses, names shown in the panel | Billed by Google |
| `GOOGLE_PAGESPEED_API_KEY` | Auditing existing sites | Optional, falls back to the Places key |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Sign-in | **Required.** Also read at build time |
| `CLERK_SECRET_KEY` | Sign-in | **Required** |
| `OWNER_CLERK_USER_ID` | The only user allowed into the panel | **Required**, see [Sign-in](#sign-in) |
| `ANTHROPIC_API_KEY` | Sales agent, with the default provider | Without it, development uses a scripted agent, except when WhatsApp is real |
| `OPENAI_API_KEY` | Sales agent, if OpenAI is chosen | Only the provider chosen in **Settings > Services** is used |
| `GOOGLE_GENERATIVE_AI_API_KEY` | Sales agent, if Google Gemini is chosen | A Gemini API key, not the Places one |
| `WHATSAPP_TOKEN` | Sending messages | |
| `WHATSAPP_PHONE_NUMBER_ID` | Sending messages | |
| `WHATSAPP_VERIFY_TOKEN` | Webhook verification | Any string you choose |
| `WHATSAPP_APP_SECRET` | Webhook signatures | |
| `WHATSAPP_BUSINESS_ACCOUNT_ID` | Listing, creating and editing your [templates](#whatsapp-templates) in Settings | Optional. The id of the WhatsApp Business Account, not of the phone number. The token also needs `whatsapp_business_management` |
| `WHATSAPP_TEMPLATE_NAME` | First message | Optional, default `impulza_presentacion_zoe`. A template chosen in Settings wins over it |
| `WHATSAPP_TEMPLATE_LANGUAGE` | First message | Optional, default `es_AR` |
| `MERCADOPAGO_ACCESS_TOKEN` | Payment links | Without it, development can simulate payments, except when WhatsApp is real |
| `MERCADOPAGO_WEBHOOK_SECRET` | Webhook signatures | |
| `MERCADOPAGO_PAYER_EMAIL` | Payer email of every payment link | Optional, **for tests only**: it wins over the client's email, see [Mercado Pago](#mercado-pago) |
| `BLOB_READ_WRITE_TOKEN` | Client photos and ZIP files | The Blob store **must be private** |
| `INNGEST_EVENT_KEY` | Background jobs | Needs both keys |
| `INNGEST_SIGNING_KEY` | Background jobs | Needs both keys |
| `RESEND_API_KEY` | [Email alerts](#email-alerts) | Optional. Needs both, or no email is sent |
| `OWNER_NOTIFICATION_EMAIL` | Where alerts go | Optional, see above |
| `NOTIFICATION_FROM_EMAIL` | Sender of the alerts | Optional, default `onboarding@resend.dev` |
| `PUBLIC_LEGAL_NAME`, `PUBLIC_CONTACT_EMAIL`, `PUBLIC_ADDRESS`, `PUBLIC_WHATSAPP_NUMBER` | Contact details on the public website | Optional, read at build time, see [Public website](#public-website) |

In production a missing service fails loudly; it is never replaced by a fake.

In development, a few combinations behave differently from demo mode:

| You set | What happens |
| --- | --- |
| `DATABASE_URL` without a Places key | Searching fails as "not configured", so invented businesses never reach the database |
| `DATABASE_URL` and a Places key, no WhatsApp | Sending fails instead of pretending to send |
| WhatsApp without a Places key | Messages are faked: without real places the phone numbers are invented |
| WhatsApp and a Places key, no `DATABASE_URL` | Sending fails: opt-outs and the send log would be lost on restart |
| WhatsApp and a Places key | Real people can be reached, so no fakes stand in: without the AI provider's key chats wait unanswered and you are [emailed](#email-alerts), and without Mercado Pago or Blob keys payments and files fail |

## Dashboard funnel

**Contacted → replied → preview sent → sold**, with the count of each step and the share that came from the step before. It is worked out from the businesses, messages and orders already stored.

- A business stays in every step it reached, also if it later opts out or is marked lost.
- **Sold** is a paid order whose money was not given back in full. Refunded and charged back sales are counted apart, and the money totals are net of what was returned.
- Test runs are left out: businesses whose first message only went to the test recipient, and messages written from it. Messages recorded before sends were marked as tests cannot be told apart and still count.
- A deleted business leaves the funnel. What it paid stays in the money total.

## Website designs

There are three: **Classic**, **Editorial** and **Bold** (`src/render`). Each shows only what is in the business data.

- **Automatic** picks by category: gyms, workshops, hardware stores, barbers, food counters and the like get Bold; florists, bakeries, cafés, beauty, décor and the like get Editorial; anything else gets Classic (`src/domain/design.ts`).
- **The business page** has a **Website design** choice that overrides it for the next preview.
- **A client's site does not change on its own.** Each preview keeps the design it was made with, later previews of the same business reuse it, and the ZIP is built from the latest one. Previews made before there were designs stay Classic.

## Email alerts

With [Resend](https://resend.com) set up, you get one email when:

- a chat is handed to you, whatever the reason (not again while it stays yours),
- a message to a client could not be written or sent (at most one a day per business and cause; the chat stays Zoe's),
- a client asks to delete their data (at most one a day per business, also from a number that opted out),
- a payment is completed,
- a payment is flagged: wrong amount or currency, paid twice, or from a business that opted out or was deleted,
- money is refunded or charged back, in part or in full,
- a paid site could not be sent after all the retries. The chat is also handed to you: send it yourself.

An email holds a link to the business in the panel (`APP_URL`), and for payments the amount or payment number. It never holds messages, names or phone numbers. A send that fails is logged as `Could not email the owner` and is **not retried**: the panel stays the source of truth.

To set it up:

1. Create a Resend account **with the address that should receive the alerts**.
2. In Resend, create an API key (sending access is enough).
3. In Vercel, add `RESEND_API_KEY` and `OWNER_NOTIFICATION_EMAIL` (that same address) to the production environment, and check that `APP_URL` is set.
4. Redeploy, then check that **Settings** lists *Email alerts (Resend)* as configured.

Without a domain of your own, the sender is `onboarding@resend.dev`, which Resend only delivers to the address of the account: any other recipient is refused. To send elsewhere, verify a domain in Resend and set `NOTIFICATION_FROM_EMAIL` to an address on it.

## Database setup

Use a separate database for development: simulated replies and payments write to it, and so would a migration you are trying out.

With Neon, use a branch of its own. **If `.env.local` points at production now**, follow these steps once, by hand:

1. Keep a copy of `.env.local` outside the repository.
2. Remove from `.env.local` every credential of a real service you do not need in development (WhatsApp, Mercado Pago, Blob, Inngest, Resend). A separate database does not stop a real message.
3. Create a branch with the tables and **no rows**, so no client's data is copied, and write its connection strings to `.env.local`:

   ```bash
   neon link                                       # once, if the folder is not linked yet
   neon branches create --name dev --schema-only   # from the production branch
   neon checkout dev --no-env-pull                 # later neon commands use dev
   neon env pull --branch dev --file .env.local
   pnpm db:init
   ```

4. Before running anything else, check in the Neon console that the host in `DATABASE_URL` and `DATABASE_URL_UNPOOLED` is the one of the `dev` branch.

`pnpm db:init` also records the schema version, which a branch without rows lacks. Do not create the branch with `neon checkout dev --create` unless you want it gone in 7 days: that is what `neon.ts` sets for branches made that way.

`pnpm db:init` reads `DATABASE_URL_UNPOOLED`, or else `DATABASE_URL`, from the environment, `.env.local` or `.env`. For any other database, pass it with `--db "postgresql://user:password@host/database"`.

### Migrations

A database that already exists is brought up to date **before** deploying the code that needs it:

```bash
pnpm prisma db migrate --dry-run   # shows what would run
pnpm prisma db migrate
```

It reads the same variables as `pnpm db:init`, or takes `--db`. Most migrations only add nullable columns, so the previous version keeps working against the migrated database.

The two `multi_user` ones, which separate the data by user, are the exception: **on a database with data, do not run the commands above as they are**. Follow [the rollout](docs/multi-user-design.md#51-rolling-out-phase-1): one migration runs before the deploy and the other after it. On a development database with data, run `UPDATE "User" SET "clerkUserId" = 'dev';` between the two, or the second one refuses to run.

After changing `src/prisma/contract.prisma`, run `pnpm contract:emit`, then `pnpm prisma migration plan --name <what_changed>`, review the generated SQL and commit it. `pnpm prisma migration check` checks the committed ones.

## Deploy order

1. **Migrate the production database**, with its connection string, dry run first. The new code reads the new columns, so it fails without them. A change that says otherwise, like [separating the data by user](docs/multi-user-design.md#51-rolling-out-phase-1), has its own order.
2. Add any new environment variable in the host.
3. Set up what changed outside the code: [templates](#whatsapp-templates), [webhook events](#mercado-pago).
4. Deploy.
5. Sync the app in Inngest if functions were added.

## WhatsApp templates

Create them in **Settings > Templates** or in WhatsApp Manager, each with language `es_AR`, category **marketing** and one body variable, `{{1}}`, the business name. A template can be sent only once Meta has **approved** it.

| Used for | Default template |
| --- | --- |
| First message | `impulza_presentacion_zoe` |
| Follow-up | `impulza_seguimiento` |
| Resume a chat | `impulza_retomar_charla` |

Approve the first one before you unpause sending, the other two before you use them.

**Settings > Templates** lists the account's templates with their status and body, creates new ones and edits existing ones, and lets you choose which approved one each message uses. Creating and editing is for the owner: the number and its templates are shared by every user. Only templates whose body has exactly one positional variable, and that need no other value (header media or variable, variable link), can be chosen. It needs `WHATSAPP_BUSINESS_ACCOUNT_ID` and a token with `whatsapp_business_management`. Without them the panel says so and sending keeps working.

For each message, the choice made in Settings wins. Without one, the first message uses `WHATSAPP_TEMPLATE_NAME` when set, and otherwise each message uses its default. The history stores the text Meta has when the list can be read (asked at most every ten minutes), and otherwise the text saved with the choice or the one below. A template set only through `WHATSAPP_TEMPLATE_NAME` whose list cannot be read is noted in the history as unreadable.

Meta's rules apply to what the panel offers: only approved, rejected and paused templates can be edited; the name and language never change; the category of an approved one is fixed; and an approved one takes at most 10 edits in 30 days, one per 24 hours. An edit replaces all of its components and sends it to review again. A template with buttons keeps them as they are; the panel does not edit buttons, media headers or the time to live. In demo mode the list is a fake one even when a token is set.

The bodies, with their line breaks. `impulza_presentacion_zoe`:

```text
¡Hola, {{1}}! 👋 Soy *Zoe*, la asistente virtual de *Impulza*.

Te contactamos porque creemos que podemos ayudarte a mejorar tu presencia online y conseguir que más personas conozcan tu negocio.

Ya sea creando una landing page desde cero o mejorando tu página web actual, podemos preparar una propuesta visual para que veas cómo podría quedar, *sin compromiso*.

¿Te gustaría que te mostremos una primera idea?
```

`impulza_seguimiento`:

```text
¡Hola, {{1}}! 👋 Soy *Zoe*, de *Impulza*.

Hace unos días te escribimos para contarte cómo podemos ayudarte a mejorar tu presencia online.

Si te interesa, podemos prepararte una primera idea de tu página, *sin compromiso*.

¿Querés que te la mostremos?
```

`impulza_retomar_charla`:

```text
¡Hola, {{1}}! 👋 Soy *Zoe*, de *Impulza*.

Quedamos a mitad de camino con la propuesta para tu página y quería saber si te sigue interesando.

¿Querés que sigamos desde donde quedamos?
```

## Writing again

Neither happens to a number that opted out or a deleted business, and nothing is sent while paused. With a test recipient set, both go to that number. Both count against the daily cap.

**Follow-up**, off until you turn on **Follow up with businesses that never replied** in Settings:

- At most **one** per business, ever, by the daily run or **Send today's messages**.
- Only to a business still in "Contacted", that never wrote, is not handed to you, and got the first message **4 to 14 days** ago.
- Follow-ups go before new contacts, longest waiting first, and take at most half the daily cap (at least one, so with a cap of 1 a due follow-up takes the day).

**Resume chat**, a button on the business page:

- Only for a client who had replied (or has a preview) and whose 24 hour window is closed.
- Once until the client writes again. Not offered to a client who asked for their data to be deleted.
- A resume that Meta later reports as undelivered emails you; the chat stays as it was.

Turning the follow-up on for the first time: businesses contacted in a test run **before this version** are not marked as such, so those contacted 4 to 14 days ago would be told "we wrote to you" although only your number got it. Delete them or move them out of "Contacted" first. A test follow-up also uses up the business's only one.

## Webhooks

All three are public and check their own signatures.

| Path | Configure in | Notes |
| --- | --- | --- |
| `/api/webhooks/whatsapp` | Meta app, subscribe to `messages` | Verified with `WHATSAPP_VERIFY_TOKEN`, signed with `WHATSAPP_APP_SECRET` |
| `/api/webhooks/mercadopago` | Mercado Pago, **Order (Mercado Pago)** and **Chargebacks** events, see [Mercado Pago](#mercado-pago) | Signed with `MERCADOPAGO_WEBHOOK_SECRET` |
| `/api/inngest` | Inngest app sync | Needs both Inngest keys |

With Inngest, the daily run happens at 10:00 (America/Argentina/Buenos_Aires). Without it, development runs jobs inline and there is no daily run: use **Send today's messages**. Sync the app again after a deploy that adds functions, such as `deliver-order-failure`, which runs when sending a paid site has failed for good.

## Mercado Pago

Payments use **Checkout Pro with the Orders API**: create the application that way. Payment links carry no notification address, so without the panel setup below a payment is never noticed.

1. In [Your integrations](https://www.mercadopago.com.ar/developers/panel/app), open the application and choose **Webhooks configuration**.
2. At the top, pick **Test** or **Production**, and enter `https://<your domain>/api/webhooks/mercadopago`.
3. Select the **Order (Mercado Pago)** and **Chargebacks** events and save.
4. Reveal the **Secret signature** and set it as `MERCADOPAGO_WEBHOOK_SECRET`.
5. Set `MERCADOPAGO_ACCESS_TOKEN` to the Access Token of the same environment, then redeploy.

### Payer email

Mercado Pago requires one. Before the first payment link of a business, the agent sends a fixed question asking for it. The address is read from what the client writes afterwards, checked, and used for the link. It never holds the sale back: without one, or if Mercado Pago refuses it, the link carries `pedido-<order id>@<APP_URL host>`, or `@example.com` when there is no public host, so whatever Mercado Pago writes to that address reaches no client.

A message that is only "no" or "no gracias" opts a number out, except as the first answer to this question.

To test, Mercado Pago may refuse any email that does not end in `@testuser.com` (`invalid_email_for_sandbox`): set `MERCADOPAGO_PAYER_EMAIL`, for example to `test_payer@testuser.com`. It wins over the client's. **Remove it before going live.**

### Refunds and chargebacks

Refunds are made in Mercado Pago. Each notification makes the app read the order again. A chargeback notification (`topic_chargebacks_wh`) is signed with the case number, so the order id is taken from its body, as Mercado Pago's Orders API documentation shows it. If it names no order, the webhook fails and Mercado Pago sends it again. Then:

| The order says | Recorded as | Site not sent yet |
| --- | --- | --- |
| `processed` / `partially_refunded` | Partly refunded | Sent as usual |
| `refunded` | Refunded | Not sent |
| `charged_back`, any detail | Charged back | Not sent |

The order and the business show it, the totals subtract it, the chat is handed to you and you are [emailed](#email-alerts). A later report never downgrades it, so a late "paid" changes nothing. A download link already sent keeps working. A chargeback won back is not detected: it stays as charged back.

Mercado Pago's documentation lists a notification for chargebacks (`order.charged_back`) but **none for refunds**. Until a test refund shows that one arrives, check after refunding that the panel shows it.

## Behaviors to know

- **The agent is Zoe**, Impulza's virtual assistant. She signs as "Zoe, de Impulza", never claims to be human and says she is a virtual assistant when asked.
- **The agent only works on this business's website.** Anything else gets one fixed line, twice a day at most; a third time the chat waits for you. It answers any number that writes: one we do not know becomes a lead of the owner, with no daily limit on new ones, so its AI cost has no ceiling. Each chat keeps its own limits. While a test recipient is set, replies go to that number and not to the client.
- **Zoe's tone and the message for additional services** are the owner's, in Settings > Zoe.
- **The agent has a ceiling per chat.** Over 80 messages in an hour or 200 in a day from the client, or 30 replies in an hour or 80 in a day, the chat waits for you. Opting out still works. Very long messages and histories are cut before the model reads them (`src/domain/aiLimits.ts`). There is no overall spending limit here: set one in the AI provider's console.
- **A payment link can stop working.** It lasts 7 days, and Mercado Pago may close it after a rejected payment. When the client says so, the agent asks for a link again and gets a new one for the same order.

- **A test run still uses up real businesses.** With a test recipient set, messages go to your number, but the businesses are marked contacted and will **never** get a real first message later.
- **A message that is only "No" opts that number out permanently.** So do other exact phrases such as "baja", "stop" or "no gracias". The one exception is the [email question](#payer-email).
- **An opt-out gets one fixed farewell**, with the website (`APP_URL`) when it is set. A number nobody had written to is then kept as a business. If that client writes again, Zoe answers; templates and the panel's replies stay blocked, and Zoe hands you the chat instead of making a payment link. A repeated "baja" gets silence.
- **A technical failure does not hand the chat to you.** A missing key, an AI error, an unusable reply or a failed send emails you, and the client's messages are answered with the next one. With Inngest, an AI provider that is busy, rate limiting, failing or unreachable is tried again after 1, 5, 15 and 30 minutes, and you are emailed only if every try fails. The daily run also retries those of the last 24 hours. A send nobody confirmed is not repeated.
- **Panel names cost money.** Places is asked, and bills, only for businesses on screen: ten per dashboard column or list page, plus ten per **Show more**. Answers are kept in memory for ten minutes, then asked again. A name the client gave needs no lookup on the Businesses list. Name search and name order only see names already in memory or given by the client; the panel says how many are missing.
- **A send with an unknown outcome is never retried.** The message stays as sending, so the business cannot get the first message twice.
- **A test run needs a database too.** Real WhatsApp sends, also to your own number, require `DATABASE_URL`.

## Before using real services

Check each of these yourself; no test covers them.

- [ ] `pnpm db:init` against your PostgreSQL provider (the tests use PGlite, an embedded PostgreSQL)
- [ ] A Places search returns businesses with usable phone numbers
- [ ] The templates are approved, and a send with a test recipient arrives
- [ ] **Settings > Templates** lists your account's templates
- [ ] The migrations ran against production in the order [Migrations](#migrations) says
- [ ] An incoming WhatsApp message passes signature verification
- [ ] A payment link opens the Mercado Pago checkout with the price in ARS
- [ ] A Mercado Pago test payment reaches the webhook with a valid signature and marks the sale as paid
- [ ] A rejected test payment followed by a new request gives a link that works
- [ ] A link made with a client's email opens and can be paid
- [ ] A test refund, total and partial, reaches the webhook and shows in the panel
- [ ] A chargeback notification reaches the webhook
- [ ] A ZIP can be written to and read from the private Blob store
- [ ] Inngest syncs `/api/inngest` and runs the daily function, and lists `deliver-order-failure`
- [ ] A key saved in **Settings > Services** works after its variable is removed
- [ ] A handed-off chat sends you an email, if you set up [email alerts](#email-alerts)
- [ ] You can sign up, sign in and sign out, and a second account only sees "Not authorized"
- [ ] On the deployed site, `curl -I` of `/` and `/privacy` answers 200 with no redirect (check that your host adds no login wall of its own)

## Checks

```bash
pnpm test          # unit and store contract tests, including PostgreSQL via PGlite
pnpm lint
pnpm exec tsc --noEmit
pnpm prisma migration check
pnpm build
pnpm test:e2e      # browser smoke test of the public pages and the demo walkthrough
```

GitHub Actions runs them on every pull request and push to `main` (`.github/workflows/ci.yml`), with no repository secrets. Node's version is in `.nvmrc` and pnpm's in `package.json`. On a fresh checkout, run `pnpm exec next typegen` before `tsc`.

The smoke test needs `pnpm exec playwright install chromium` once. It copies the app without any `.env` file to `.e2e-app/` and serves it on port 3210 (`E2E_PORT` changes it), so it does not touch a running dev server. It has no Clerk keys, so in that copy only it replaces `src/server/auth.ts` with `e2e/auth.fake.ts`; the app itself has no way to skip sign-in.
