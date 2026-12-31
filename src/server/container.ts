import { createAnthropicSalesAi } from "@/src/adapters/anthropic/salesAi";
import { createBlobFiles } from "@/src/adapters/blob/files";
import { createPageSpeedAuditor } from "@/src/adapters/google/pagespeed";
import { createGooglePlaces } from "@/src/adapters/google/places";
import {
  createInngestClient,
  createInngestJobs,
} from "@/src/adapters/inngest/client";
import { createDemo, demoSearch } from "@/src/adapters/memory/demo";
import {
  createFakeAuditor,
  createFakeMessenger,
  createFakePlaces,
  createFakeTemplates,
} from "@/src/adapters/memory/fakes";
import { createMemoryFiles } from "@/src/adapters/memory/files";
import { createInlineJobs } from "@/src/adapters/memory/jobs";
import {
  createFakePayments,
  type FakePayments,
} from "@/src/adapters/memory/payments";
import { createFakeSalesAi } from "@/src/adapters/memory/salesAi";
import { createMemoryStore } from "@/src/adapters/memory/store";
import { createMercadoPagoClient } from "@/src/adapters/mercadopago/client";
import { linkOwner } from "@/src/adapters/prisma/owner";
import { createPrismaStore } from "@/src/adapters/prisma/store";
import { createResendMailer } from "@/src/adapters/resend/client";
import { createWhatsAppClient } from "@/src/adapters/whatsapp/client";
import { createWhatsAppTemplates } from "@/src/adapters/whatsapp/templates";
import { deliverOrder } from "@/src/application/deliverOrder";
import { handleReply } from "@/src/application/handleReply";
import {
  createOwnerAlerts,
  type OwnerAlerts,
} from "@/src/application/ownerAlerts";
import {
  createPlaceDirectory,
  type PlaceDirectory,
} from "@/src/application/placeDirectory";
import { createTemplates, type Templates } from "@/src/application/templates";
import type { SiteAuditor } from "@/src/ports/auditor";
import { systemClock, type Clock } from "@/src/ports/clock";
import type { FileStorage } from "@/src/ports/files";
import type { Jobs } from "@/src/ports/jobs";
import type { Messenger } from "@/src/ports/messenger";
import type { Payments } from "@/src/ports/payments";
import type { PlacesClient } from "@/src/ports/places";
import type { SalesAi } from "@/src/ports/salesAi";
import type { Store } from "@/src/ports/store";
import type { TemplateCatalog } from "@/src/ports/templates";
import { OWNER_USER_ID } from "@/src/domain/user";
import { createDb, type Db } from "@/src/prisma/db";
import { inngestConfigured, readEnv, type Env } from "@/src/server/env";
import { unconfigured } from "@/src/server/unconfigured";

export interface Container {
  env: Env;
  /** True when the panel shows sample data and nothing leaves the machine. */
  demo: boolean;
  clock: Clock;
  store: Store;
  places: PlacesClient;
  auditor: SiteAuditor;
  directory: PlaceDirectory;
  messenger: Messenger;
  /** Which template each message goes with, and the account's list. */
  templates: Templates;
  ai: SalesAi;
  files: FileStorage;
  payments: Payments;
  jobs: Jobs;
  /** Absent until email is set up: nothing is sent, and nothing pretends to. */
  alerts?: OwnerAlerts;
  /** Development only: the panel may write as a client when nothing is sent. */
  canSimulateReply: boolean;
  /** Development only, without Mercado Pago: the panel may fake a payment. */
  simulatedPayments: FakePayments | null;
  /** To call when the owner is signed in. It never fails. */
  recordOwnerSignIn(): Promise<void>;
}

type Overrides = Partial<
  Pick<
    Container,
    | "clock"
    | "store"
    | "places"
    | "auditor"
    | "messenger"
    | "ai"
    | "files"
    | "payments"
    | "jobs"
  >
>;

/**
 * A fake never stands in where its output could reach a real person: in
 * production, or with WhatsApp set up for real places. There a missing service
 * fails loudly.
 */
export function createContainer(
  env: Env,
  overrides: Overrides = {},
): Container {
  const clock = overrides.clock ?? systemClock;
  const demo =
    !env.production && !env.databaseUrl && !env.googlePlacesApiKey;
  const sample = demo ? createDemo(clock.now()) : null;

  // The client is only created when there is a database to talk to.
  const db = env.databaseUrl ? createDb(env.databaseUrl) : null;
  // The owner's data, also for what runs without a signed-in user: webhooks,
  // jobs and public pages.
  const store =
    overrides.store ??
    (db
      ? createPrismaStore(db, OWNER_USER_ID)
      : env.production
        ? unconfigured<Store>("Database (DATABASE_URL)")
        : createMemoryStore(sample?.data));

  // Invented businesses belong in memory, never in a database.
  const disposable = !env.production && !env.databaseUrl;

  const places =
    overrides.places ??
    (env.googlePlacesApiKey
      ? createGooglePlaces(env.googlePlacesApiKey)
      : disposable
        ? createFakePlaces(demoSearch, sample?.places)
        : unconfigured<PlacesClient>("Google Places"));

  const pageSpeedKey = env.googlePagespeedApiKey ?? env.googlePlacesApiKey;
  const auditor =
    overrides.auditor ??
    (pageSpeedKey
      ? createPageSpeedAuditor(pageSpeedKey)
      : env.production
        ? unconfigured<SiteAuditor>("Google PageSpeed")
        : createFakeAuditor());

  // Without real places the phone numbers are invented: never message them.
  const realPlaces = env.production || Boolean(env.googlePlacesApiKey);
  const whatsappSetUp = Boolean(
    env.whatsappToken && env.whatsappPhoneNumberId && realPlaces,
  );
  const live = env.production || whatsappSetUp;
  // Opt-outs and the send log must survive a restart, so memory is not enough.
  const whatsapp =
    whatsappSetUp && env.databaseUrl
      ? {
          token: env.whatsappToken!,
          phoneNumberId: env.whatsappPhoneNumberId!,
        }
      : null;
  // A fake "sent" on a stored real business would block its real first message.
  const fakeMessenger =
    !live && !(env.databaseUrl && env.googlePlacesApiKey);
  const messenger =
    overrides.messenger ??
    (whatsapp
      ? createWhatsAppClient(whatsapp)
      : fakeMessenger
        ? createFakeMessenger()
        : unconfigured<Messenger>(
            whatsappSetUp
              ? "Database (DATABASE_URL), needed before real WhatsApp sends,"
              : "WhatsApp Cloud API",
          ));

  const directory = createPlaceDirectory(places, clock);

  // The account's templates reach no client, so they need no database. In demo
  // mode they are invented, so nothing there can write to a real account.
  const account =
    !demo && env.whatsappToken && env.whatsappBusinessAccountId
      ? createWhatsAppTemplates({
          token: env.whatsappToken,
          businessAccountId: env.whatsappBusinessAccountId,
        })
      : null;
  const catalog =
    account ??
    (fakeMessenger
      ? createFakeTemplates()
      : unconfigured<TemplateCatalog>(
          "Template list (WHATSAPP_BUSINESS_ACCOUNT_ID)",
        ));
  const templates = createTemplates({ catalog, clock, env });

  const ai =
    overrides.ai ??
    (env.anthropicApiKey
      ? createAnthropicSalesAi(env.anthropicApiKey)
      : live
        ? unconfigured<SalesAi>("Anthropic (ANTHROPIC_API_KEY)")
        : createFakeSalesAi(
            realPlaces
              ? undefined
              : async ({ placeId }) => (await directory.get(placeId))?.name,
          ));

  const files =
    overrides.files ??
    (env.blobReadWriteToken
      ? createBlobFiles(env.blobReadWriteToken)
      : live
        ? unconfigured<FileStorage>("Vercel Blob (BLOB_READ_WRITE_TOKEN)")
        : createMemoryFiles());

  const simulatedPayments =
    !live && !env.mercadoPagoAccessToken ? createFakePayments() : null;
  const payments =
    overrides.payments ??
    (env.mercadoPagoAccessToken
      ? createMercadoPagoClient({
          accessToken: env.mercadoPagoAccessToken,
          appUrl: env.appUrl,
          payerEmail: env.mercadoPagoPayerEmail,
        })
      : (simulatedPayments ?? unconfigured<Payments>("Mercado Pago")));

  // The inline handlers run on the finished container.
  const jobs =
    overrides.jobs ??
    (inngestConfigured(env)
      ? createInngestJobs(createInngestClient(inngestKeys(env)))
      : env.production
        ? unconfigured<Jobs>("Inngest")
        : createInlineJobs({
            inboundMessage: (businessId, messageId) =>
              handleReply(container, businessId, messageId),
            deliverOrder: (orderId) => deliverOrder(container, orderId),
          }));

  const alerts =
    env.resendApiKey && env.ownerNotificationEmail
      ? createOwnerAlerts(
          createResendMailer({
            apiKey: env.resendApiKey,
            to: env.ownerNotificationEmail,
            // Without a domain of its own, Resend only delivers from this.
            from: env.notificationFromEmail ?? "onboarding@resend.dev",
          }),
          env,
        )
      : undefined;

  const container: Container = {
    env,
    demo,
    alerts,
    clock,
    store,
    places,
    auditor,
    directory,
    messenger,
    templates,
    ai,
    files,
    payments,
    jobs,
    canSimulateReply: fakeMessenger,
    simulatedPayments,
    recordOwnerSignIn: ownerSignIn(env, db),
  };
  return container;
}

export const inngestKeys = (env: Env) => ({
  eventKey: env.inngestEventKey,
  signingKey: env.inngestSigningKey,
});

const nothing = async () => {};

/**
 * Records the owner's Clerk id, once, from the live app only: the second
 * multi-user migration takes that record as proof the new code is deployed, so
 * a preview or a developer's server must not leave it.
 */
function ownerSignIn(env: Env, db: Db | null): () => Promise<void> {
  const clerkUserId = env.ownerClerkUserId;
  const live =
    env.production && (env.vercelEnv ?? "production") === "production";
  if (!db || !clerkUserId || !live) return nothing;
  let recorded: Promise<void> | null = null;
  return () =>
    (recorded ??= linkOwner(db, clerkUserId).catch((error) => {
      recorded = null;
      console.warn("Could not record the owner's sign-in", error);
    }));
}

const cache = globalThis as typeof globalThis & { impulza?: Container };

export function getContainer(): Container {
  cache.impulza ??= createContainer(readEnv());
  return cache.impulza;
}
