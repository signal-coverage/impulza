# Impulza: multi-user design

Status: approved. Written on 2026-12-29 from the code on `main`. Phase 1 is in production. Phase 2 is built and not yet rolled out: section 5.2 says how.

**Recommendation:** one deployment and one database, with a user id on every row. There is one WhatsApp number, set in the deployment and shared by everyone. Each invited user enters the rest of their service keys in the app, stored encrypted, and never uses the owner's.

**Decided (2026-12-31):** everyone writes from the same WhatsApp number. Its variables stay in the deployment and the app does not show them, like sign-in. This replaces the decision of 2026-12-29, that a guest needed a number of their own. **Nobody can be invited until phase 3** routes each incoming message to the user who contacted that phone.

## 1. Data isolation

| Approach | For | Against |
| --- | --- | --- |
| **A. User id column, one database** (recommended) | One migration and one deploy. All database access already goes through one interface (`Store`), so the filtering lives in one adapter | A missed filter leaks data between users |
| B. Database or schema per user | Stronger isolation, simple to delete a user | Provisioning and migrations per user. A shared database is still needed for users and opt-outs |
| C. Deployment per user | Almost no code changes | The owner maintains variables, database, webhooks and upgrades per guest, which breaks "set up inside the app". No shared opt-out list |

A is enough for a handful of invited people. Its risk is covered by store tests that run two users against each other. PostgreSQL row-level security can be added later as a second barrier.

## 2. Design

### 2.1 Access

- Clerk in Invite-only mode, still on the development instance. The sign-up route stays, because invitation links land there.
- Any signed-in, not disabled Clerk user gets their own space, created on first visit. Today only `OWNER_CLERK_USER_ID` gets in; that variable now only marks the **admin** (the owner).
- **Before opening:** delete unknown accounts in Clerk. Today they see "Not authorized"; afterwards they would get in.
- Invitations are sent from the Clerk Dashboard. The admin can disable a user: sending stops, data and download links stay.

### 2.2 Data model

| Table | Change |
| --- | --- |
| `User` (new) | Internal id, Clerk id, role, assistant name and gender, webhook key, daily cap ceiling, disabled date. It also has a WhatsApp phone number id, unused now that the number is shared |
| `UserSecret` (new) | User id, key name, encrypted value, key version |
| `Business`, `Audit`, `Message`, `Preview`, `Order`, `SearchTarget` | Add `userId` |
| `Business` | `placeId` unique becomes unique per user |
| `Settings` | From a single row (`id = 1`) to one row per user, keyed by `userId` |
| `OptOut` | Unchanged: shared by all users (section 4) |
| `ContactedPhone` (new) | Phone and user, shared. One business never gets a first message from two users |

Data is keyed by the **internal** id, not the Clerk id: moving to a Clerk production instance issues new Clerk ids, and then only one column changes.

The store is built for one user: every read filters by it, every insert stamps it. The rest of the application does not change.

- **Unique across users on purpose:** the WhatsApp message id, the payment id, and the preview and download tokens. Each is unique in the world anyway.
- **`ContactedPhone`** is claimed by the store when a first message is recorded: if another user holds the number, the message is refused as already sent. Sends to the test recipient claim nothing. Deleting an opted-out business forgets the claim, so the number stays only on the opt-out list.

**Existing data:** the first migration creates the owner's `User` row, with the fixed internal id `owner`, gives every existing row to it and fills `ContactedPhone` from the businesses already contacted. The owner's Clerk id is recorded when they sign in to the **production** deployment, never from a preview or a developer's server.

The change goes in two migrations, because migrations run before the deploy and the running code still relies on the old unique `placeId` and single settings row:

1. Add the columns and new indexes, with `userId` **defaulting to `owner`**. The old code keeps working, and what it writes is the owner's from the start, so the new code sees it. (The first draft filled those rows in step 2 instead: until then the new code would not have seen them, and could have written to a business twice.)
2. After the new code is live: remove the default, require `userId`, drop the old constraints, and catch up `ContactedPhone`. It **refuses to run** until the owner has signed in to the new code, so running both at once changes nothing.

### 2.3 Secrets

- AES-256-GCM, a random value per encryption, bound to user id and key name so a value cannot be moved to another user.
- Master key: `SECRETS_MASTER_KEY`, 32 random bytes written in base64, only in the deployment. A different one for development. **Keep a copy outside Vercel:** if it is lost, everyone types their keys again. There is no tool to re-encrypt: changing it means the same.
- Write-only: the browser learns whether a key is saved, never its value, not even the last characters. Values are never logged, and no error message repeats one.
- A saved key wins over the owner's variable. A saved key that the master key cannot read is **not** replaced by the variable, which may be the very key it replaced: it counts as missing, and the panel says so, until the right master key is back or the key is typed again or removed.
- With no `SECRETS_MASTER_KEY` at all, saved keys are ignored and the owner's variables apply, as before.
- The exception to write-only will be what the app generates for the user to paste elsewhere (their Mercado Pago webhook URL), from phase 3.
- Whoever holds both the database and the master key can read every guest's keys. That is the owner; guests should know it.

### 2.4 Per-user services

One container is built per user:

```text
platform variables (database, app URL, Blob, Inngest)
  + that user's decrypted keys
  -> container for that user, with their store and their jobs
```

- **Never fall back** from a missing guest key to a deployment variable. A test must prove it. WhatsApp is not one of their keys: every user gets it from the deployment.
- The database connection is shared; only the filtering differs.
- Each request reads the user's saved keys (one query) and builds their services again only when they changed, so a change made through one instance of the app applies to all of them without a redeploy. The store is kept across rebuilds, because the guard against two daily runs overlapping is tied to it; the Places and template caches start over.
- The owner's current variables for the keys typed in the app keep working **for the owner only** until they are typed there, then they are removed from Vercel. The WhatsApp ones stay.
- WhatsApp rows saved by a user before the number was shared are ignored.
- Webhooks, Inngest jobs and the `/p` and `/d` pages have no signed-in user: they act for the owner and read the owner's saved keys.
- Until its migration has run, the new code works from the variables and the panel says why nothing can be saved.
- Settings > Services shows only what each user sets. Sign-in, WhatsApp and the rest of the deployment are not listed.
- Without WhatsApp in the deployment, sending and templates are off for everyone, on the server too.

### 2.5 Webhooks

| Webhook | How the user is found |
| --- | --- |
| WhatsApp | One number and one URL, the current one, signed with the deployment's app secret. An incoming message belongs to the user who contacted that phone (`ContactedPhone`); a delivery report, to the user who sent that message |
| Mercado Pago | `/api/webhooks/mercadopago/<webhook key>`, checked with that user's secret. The order is then read with their token, inside their data |

- Each guest configures the Mercado Pago webhook in their own application: payment links carry no notification address.
- The current Mercado Pago URL keeps working for the owner.
- A message from a phone nobody contacted is not stored as a chat. A request to stop in it still goes on the shared opt-out list, as today.
- **To design in phase 3:** replies from a test recipient. Sends to it claim no phone, and two users may use the same one.

### 2.6 Scheduled jobs

One Inngest app, on the owner's account.

- The 10:00 cron only lists users who have saved their required keys and emits **one event per user**. Each user's run has its own retries and time limit; today's single step would not fit many users in 300 seconds.
- Message and payment events carry the user id. An event without one (queued before the deploy) belongs to the owner.

### 2.7 Public pages

| Page | Design |
| --- | --- |
| `/p/<token>` previews, `/d/<token>` downloads | Look up which user owns the token, then serve from that user's data. URLs do not change |
| `/`, `/privacy` | **Shared.** The `PUBLIC_*` values stay the owner's and are read at build time |
| Client files | Same Blob store. Paths use business and order ids, which do not collide |

The privacy page must stop saying the assistant is always Zoe, and must mention that invited sellers see the data of the businesses they contact.

### 2.8 Assistant name

"Zoe" is written in the prompt, the three default templates, the fixed messages (delivery, email question, off-topic reply), the landing page and the privacy page.

- The name becomes a per-user setting, default Zoe. "de Impulza" stays fixed.
- The prompt also says Zoe is a woman's name and speaks in the feminine: the setting needs a gender choice.
- A new name needs **new templates approved by Meta**: the only variable a template can take today is the business name.
- The email question and the off-topic reply are recognised by their text in the chat history. Recognition must survive a rename, or a "no" answering the email question would count as an opt-out.
- Public pages keep presenting Zoe as the default example.

### 2.9 Demo mode

Unchanged: a development mode (no database, no Places key, outside production) with one built-in user. It is not offered per guest; a guest without keys sees an empty panel with "not configured" messages.

### 2.10 AI provider, missing keys and the setup

Each user is as autonomous as possible: apart from the shared WhatsApp number, the keys are theirs and only they set them.

**AI provider.** Zoe's replies come from Anthropic (the default), OpenAI or Google Gemini, chosen from a dropdown in Settings > Services next to that provider's key. The choice is stored per user (`Settings.aiProvider`) and only the chosen provider's key is ever used. The models are in `src/adapters/ai/salesAi.ts`. No other service has an equivalent worth offering today.

**Missing keys.** What cannot work is disabled, says which keys to add and links to Settings > Services. Where the deployment lacks something, such as WhatsApp, it says so without a link. The server refuses the same actions, and what runs unattended skips without an error. Demo mode and the development fakes are not affected.

| Without | Turned off | Unattended |
| --- | --- | --- |
| Google Places key | Find businesses | The daily run does not search |
| WhatsApp token or phone number id, in the deployment | Replying, resuming, turning outreach or follow-ups on, Send today's messages | The daily run does nothing; a client's message waits and the user is emailed, a paid order's link is left to the user. An opt-out is still heard |
| The chosen AI provider's key | Zoe's replies | A client's message is left to the user |
| Mercado Pago token | Payment links | The chat is handed over instead of promising a link; the notification is answered 503, so it comes again |
| WhatsApp token or business account id, in the deployment | Listing, choosing, creating and editing templates | Sending keeps using the template in place |
| Resend key or address | Email alerts | Nothing is sent |

The PageSpeed field is gone: the Places key covers it. A PageSpeed key already saved or deployed is still used.

**Templates** belong to the shared WhatsApp account: only the owner creates and edits them, and the server refuses anyone else. Every user sees them and chooses which ones their messages use. The panel has no way to delete one.

**Setup.** Until a user has saved every required key, the panel leads to `/welcome`: their keys and the provider, grouped by what each enables, each marked required or optional, with what it is for and what is still missing. It cannot be skipped. Sign-out is there.

| Required | Optional |
| --- | --- |
| Google Places key, the chosen AI provider's key, Mercado Pago access token and webhook secret | Resend key, notification email, sender email, Mercado Pago payer email |

- Required means saved by the user. The owner's deployment variables still run webhooks and jobs, but do not count here.
- It is worked out from the saved keys, so nothing records that the setup was seen.
- A full page load is checked on the server. Moving inside the panel is checked in the browser, except in Settings > Services, where keys are replaced.
- Nobody is sent to a setup they cannot complete: not in demo mode, nor without a valid `SECRETS_MASTER_KEY` or the `UserSecret` table. `/welcome` sends nobody anywhere, so it cannot loop.

## 3. Environment variables

"App" means typed by each user in Settings. "Deployment" means it stays in Vercel or the local environment.

| Variable | Where | Reason |
| --- | --- | --- |
| `DATABASE_URL` | Deployment | Needed before any user setting can be read |
| `DATABASE_URL_UNPOOLED` | Deployment | Used by migrations only |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Deployment | Needed before sign-in; read at build time |
| `CLERK_SECRET_KEY` | Deployment | Verifies every session |
| `OWNER_CLERK_USER_ID` | Deployment | Says who the admin is |
| `APP_URL` | Deployment | One app, one address for every link |
| `BLOB_READ_WRITE_TOKEN` | Deployment | A per-user store would send guests to Vercel |
| `INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY` | Deployment | One Inngest app serves all users |
| `PUBLIC_LEGAL_NAME`, `PUBLIC_CONTACT_EMAIL`, `PUBLIC_ADDRESS` | Deployment | Shared public pages, built ahead of time |
| `SECRETS_MASTER_KEY` (new) | Deployment | Cannot live next to what it encrypts |
| `GOOGLE_PLACES_API_KEY`, `GOOGLE_PAGESPEED_API_KEY` | App | Each user pays their own searches |
| `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY` | App | Each user pays their own AI use, with the provider they chose |
| `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_BUSINESS_ACCOUNT_ID` | Deployment | One number for everyone |
| `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN` | Deployment | Belong to the one Meta app that delivers the webhook |
| `WHATSAPP_TEMPLATE_NAME`, `WHATSAPP_TEMPLATE_LANGUAGE` | Deployment | Templates of the shared account. A choice made in Settings > Templates wins |
| `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_WEBHOOK_SECRET` | App | The money goes to the user's own account |
| `MERCADOPAGO_PAYER_EMAIL` | App, optional | Tests only; it overrides the client's email |
| `RESEND_API_KEY`, `OWNER_NOTIFICATION_EMAIL`, `NOTIFICATION_FROM_EMAIL` | App | Alerts go to whoever owns the chat |

Not settings: `NODE_ENV`, `DOTENV_CONFIG_PATH`, `E2E_PORT` and `NEXT_TELEMETRY_DISABLED` (tooling and tests), `NEXT_PUBLIC_CLERK_KEYLESS_DISABLED` (fixed in `next.config.ts`), and `VERCEL_ENV` (set by Vercel, to tell the production deployment from a preview).

## 4. Risks to decide on

| Risk | Recommendation |
| --- | --- |
| **Opt-out scope.** Everyone speaks as Impulza: if BAJA applied to one user only, another could write again to a business that asked to stop | Keep it shared, as the table is today. A guest only learns that the number cannot be contacted |
| **Legal responsibility** for a guest's messages and data (Ley 25.326). The shared privacy page names the owner, while the guest writes and collects the money | Invite only trusted people, with a written agreement on who answers for what. Ask a lawyer first; the current policy has not been reviewed by one |
| **Shared number.** One guest's blocks or complaints lower the limit, or block the number, for everyone, and Meta requires opt-in that this flow does not have | A low daily cap ceiling per guest, set by the admin (the panel allows up to 50 today), a ceiling for the number as a whole, and the ability to disable a user |
| **Shared templates.** They belong to the one WhatsApp Business Account | Only the owner creates and edits them (built) |
| **A message routed to the wrong user** would show one user's client to another | Route only by the phone the user claimed, and by message id. Covered by two-user tests in phase 3 |
| **Costs that stay on the owner:** hosting, database, Inngest runs, Blob (up to 8 photos of 5 MB per business, plus ZIPs) | Accept for a few guests, set usage alerts, check the plan limits and terms (not checked here) |
| **Guest setup effort.** Google Cloud with billing, an AI provider and Mercado Pago, all required before the panel opens; Resend without a domain only delivers to the account's own address | Write a short setup guide; email alerts stay optional |

## 5. Delivery

Guests are invited only in phase 5, after data, keys, webhooks and access are separated. With one shared number, phase 3 must be done before anyone is invited.

| Phase | Delivers, and how to test it | Needs from the owner | Production migration |
| --- | --- | --- | --- |
| 1. Data by user | Both migrations above, the new tables except `UserSecret`, and the per-user store. Only the owner gets in and sees the same data as before; two-user tests pass | Try the migration on a Neon branch first, then section 5.1 | **Yes**, two |
| 2. Keys in the app | `UserSecret`, forms, per-user container. The owner types their keys and removes them from Vercel; everything still works | Add `SECRETS_MASTER_KEY`; have the keys at hand | **Yes** |
| 3. Webhooks and jobs by user | Each incoming message goes to the user who contacted that phone, payments to their own URL, one daily run per user. Test a real message, a test payment and a manual Inngest run | Add the new Mercado Pago URL; sync Inngest | No |
| 4. Access and roles | Open access to any invited account, admin and guest roles, daily cap ceilings, assistant name, privacy text. A second test account is sent to the setup, and sees none of the owner's data | Legal decision; Clerk Invite-only; clean the user list; a test account | No |
| 5. The first guest | Invite them; they save their keys and configure their Mercado Pago webhook. A test recipient gets a message from the shared number and the reply lands with the guest | The invitation | No |

Phase 1 leaves these for later phases:

- Webhooks, Inngest jobs and the `/p` and `/d` pages use the owner's data. They must find the user of each record before anyone else has data (phase 3).
- A search does not skip numbers another user holds: the business is stored, its first message is refused every day, and its name is looked up (and billed) each time. Skip them in the search before phase 5.
- A claimed number stays claimed even if the send then fails.

### 5.1 Rolling out phase 1

Run everything from a checkout of this branch. **Commands without `--db` use `.env.local`**: check which database it points at before each one. Never run `db update` or `db:init` against production, which would skip the migrations and their guard. Run the SQL below in the Neon SQL editor.

Nothing in the repository applies migrations on deploy: `pnpm build` is `next build`, and there is no `postinstall`, `vercel.json` or CI workflow that migrates. Check in Vercel that the project's build and install commands are not overridden, that System Environment Variables are exposed (`VERCEL_ENV` is how a preview is told from production), and whether previews use the production database.

#### Before

```bash
pnpm prisma migration status     # @db must be at 4fa1ebf, with 2 pending: otherwise stop. Do not run what it suggests
neon branches create --name before-multi-user   # restore point; it holds client data, delete it later
```

#### 0. Rehearse on a copy

```bash
neon branches create --name rehearsal
neon connection-string rehearsal   # <url> below
pnpm prisma db migrate --to 20261229T0600_multi_user_expand --no-advance-ref --db "<url>"
# In the rehearsal branch only: UPDATE "User" SET "clerkUserId" = 'rehearsal';
pnpm prisma db migrate --no-advance-ref --db "<url>"
pnpm prisma db verify --db "<url>"
neon branches delete rehearsal
```

#### 1. First migration, with the old code still live

```bash
pnpm prisma db migrate --to 20261229T0600_multi_user_expand --no-advance-ref --dry-run   # this one only
pnpm prisma db migrate --to 20261229T0600_multi_user_expand --no-advance-ref
```

Check, and that the live panel still shows your data:

```sql
SELECT "id", "role", "clerkUserId" FROM "User";          -- owner, ADMIN, empty
SELECT "userId", "paused", "dailyCap" FROM "Settings";   -- one row, owner
SELECT count(*) FROM "Business" WHERE "userId" IS DISTINCT FROM 'owner';   -- 0
SELECT count(*) FROM "ContactedPhone";                   -- about the businesses already messaged
```

Go back: nothing to do. The old code ignores what was added.

#### 2. Deploy the new code

Merge and let Vercel deploy, then open the panel in production and sign in.

```sql
SELECT "clerkUserId" FROM "User" WHERE "id" = 'owner';   -- your OWNER_CLERK_USER_ID
```

The panel shows the same businesses, chats and settings. Until step 3 the logs warn `CONTRACT.SIGNATURE_MISMATCH`: expected.

Go back: redeploy the previous version (Vercel Instant Rollback), then run `UPDATE "User" SET "clerkUserId" = NULL;` so that step 3 cannot run.

#### 3. Second migration, once you are satisfied

```bash
pnpm prisma db migrate --no-advance-ref --dry-run   # multi_user_contract only
pnpm prisma db migrate --no-advance-ref
pnpm prisma db verify
```

The CLI warns that it is destructive: it drops `Settings.id`. If it fails with `PRECHECK_FAILED` on `guard.new-code-is-live`, nothing changed: step 2 is not done (ignore its advice about drift).

Check that the panel works, save a setting and confirm the warning is gone.

Go back: run all of [`multi-user-rollback.sql`](multi-user-rollback.sql) (the new code keeps working on the result), redeploy the previous version, then run `UPDATE "User" SET "clerkUserId" = NULL;` once more. It refuses once a second user has data. As a last resort, restore from `before-multi-user`, losing what was written since.

### 5.2 Rolling out phase 2

One migration, `user_secrets`, which only creates the `UserSecret` table. Run it from a checkout of this branch. As in 5.1, commands without `--db` use `.env.local`: check which database it points at first.

#### 1. Migrate, with the old code still live

```bash
pnpm prisma migration status                        # 1 pending: otherwise stop
neon branches create --name before-user-secrets     # restore point; delete it later
pnpm prisma db migrate --no-advance-ref --dry-run   # CREATE TABLE "UserSecret" only
pnpm prisma db migrate --no-advance-ref
pnpm prisma db verify
```

The old code ignores the table. It may log `CONTRACT.SIGNATURE_MISMATCH` until step 2: expected.

#### 2. Deploy, without the master key

Merge and let Vercel deploy. Nothing changes: every key is still read from the variables. Settings > Services shows them as "Set in deployment", with a note that `SECRETS_MASTER_KEY` is not set.

#### 3. Create the master key

On your own machine:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
```

1. **First** save it in your password manager. That is the copy you keep.
2. In Vercel add it as `SECRETS_MASTER_KEY`, **Production** only, marked Sensitive.
3. Redeploy (a new variable needs it). Close the terminal that printed it.

Never put it in `.env.local` while that file points at the production database: a key saved from your computer with another master key could not be read in production.

Check: the note is gone, *Key storage* is "Configured" and the **Add** buttons work.

#### 4. Type the keys

In Settings > Services, add each key that has a variable today, and keep each value in your password manager too: the app never shows it again. WhatsApp is not there: its variables stay (section 2.10).

While the variables are still there, the saved keys are already the ones in use, so this is the moment to test them: Settings > Templates lists your templates, a message to the test recipient arrives and your reply shows in the panel, and a test payment marks the sale as paid.

```sql
SELECT "name", left("value", 3) FROM "UserSecret" ORDER BY "name";   -- one row per key, each starting v1.
```

#### 5. Remove the variables

In Vercel, delete these and redeploy: `GOOGLE_PLACES_API_KEY`, `GOOGLE_PAGESPEED_API_KEY`, `ANTHROPIC_API_KEY`, `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_WEBHOOK_SECRET`, `MERCADOPAGO_PAYER_EMAIL`, `RESEND_API_KEY`, `OWNER_NOTIFICATION_EMAIL`, `NOTIFICATION_FROM_EMAIL`. Keep every other variable, the `WHATSAPP_*` ones included.

Check: each still says "Saved", then repeat the message and reply, and watch that the next Mercado Pago and Inngest deliveries succeed.

#### Going back

- **Before step 5:** redeploy the previous version (Vercel Instant Rollback). It reads the variables and ignores the table.
- **After step 5:** put the variables back in Vercel first, from your password manager, then redeploy the previous version and check that it has them.
- **To stop using a saved key** without rolling back: **Remove** it in Settings; its variable, if there, is used again. Without `SECRETS_MASTER_KEY` every saved key is ignored.
- **The master key was lost or changed:** the panel says which keys cannot be read. They are not used, and webhooks that need them answer 503, which Meta and Mercado Pago retry for a while. Restore the key from your copy, or create a new one and type the keys again.
- The migration needs no undoing. [`multi-user-rollback.sql`](multi-user-rollback.sql) still works after it.

### 5.3 Rolling out the AI provider, the setup and the shared number

**First check the WhatsApp variables in Vercel.** The app now reads WhatsApp only from them, and ignores what was typed in Settings. If `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_BUSINESS_ACCOUNT_ID`, `WHATSAPP_VERIFY_TOKEN` or `WHATSAPP_APP_SECRET` were removed, put them back before deploying, or nothing is sent or received.

One migration, `ai_provider`, which adds one nullable column to `Settings`. As above, commands without `--db` use `.env.local`: check which database it points at first.

#### 1. Migrate, with the old code still live

```bash
pnpm prisma migration status                        # 1 pending: otherwise stop
neon branches create --name before-ai-provider      # restore point; delete it later
pnpm prisma db migrate --no-advance-ref --dry-run   # one ADD COLUMN on "Settings" only
pnpm prisma db migrate --no-advance-ref
pnpm prisma db verify
```

The old code ignores the column.

#### 2. Deploy

Merge and let Vercel deploy. **The panel opens only on the setup until you have saved the required keys yourself** (section 2.10): have their values at hand. Variables in Vercel do not count there, though webhooks and jobs keep using them meanwhile.

If the deploy gets ahead of the migration nothing breaks: Anthropic answers, and choosing another provider fails until the column exists.

#### Going back

Redeploy the previous version. It ignores the column and any OpenAI or Gemini key saved, and answers with Anthropic: with another provider chosen, put a working `ANTHROPIC_API_KEY` in place first. It reads saved WhatsApp keys again, if any are left. The migration needs no undoing.

## 6. Open questions

1. **Decided (2026-12-29): guests are a few trusted people selling under the owner's responsibility.** The owner is the visible responsible party and the privacy page stays shared.
2. **Decided (2026-12-31):** one WhatsApp number for everyone, so no guest is ever without one. There is no manual mode.
3. **May two users message the same business?** *Recommended: no; the first one keeps it.* Phase 1 builds it this way (`ContactedPhone`).
4. **Closed (2026-12-31):** guests have no number of their own.
