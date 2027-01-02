import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
  getBusinessDetail,
  listPages,
  matchingBusinesses,
} from "@/src/application/businessViews";
import { storeClientPhotos } from "@/src/application/clientPhotos";
import { runDaily } from "@/src/application/dailyRun";
import { deleteBusiness } from "@/src/application/deleteBusiness";
import { findNow } from "@/src/application/findNow";
import { getStats } from "@/src/application/getStats";
import { resumeChat, type ResumeOutcome } from "@/src/application/resumeChat";
import {
  chooseTemplate,
  TemplateChoiceError,
  TemplateRuleError,
} from "@/src/application/templates";
import { sendToBusiness, type SendOutcome } from "@/src/application/outbox";
import { AI_PROVIDERS } from "@/src/domain/aiProvider";
import { missingMessage, type Capability } from "@/src/domain/capability";
import { DESIGN_IDS } from "@/src/domain/design";
import { normalizeArPhone } from "@/src/domain/phone";
import { NO_FILTERS, PAGE_SIZE, SHOWS, SORT_IDS } from "@/src/domain/pipeline";
import { assertTransition } from "@/src/domain/state";
import { RADIUS_OPTIONS, ZONE_QUERY_MIN } from "@/src/domain/targets";
import { REPLY_STYLES } from "@/src/domain/replyStyle";
import {
  MAX_QUOTE_MESSAGE,
  quoteReply,
  SERVICE_QUOTE_REPLY,
} from "@/src/domain/services";
import { TEMPLATE_CATEGORIES } from "@/src/domain/template";
import { OWNER_USER_ID } from "@/src/domain/user";
import { keyProblem, SERVICE_KEYS } from "@/src/domain/serviceKey";
import type { Store } from "@/src/ports/store";
import { TemplateListError, TemplateWriteError } from "@/src/ports/templates";
import type { Container } from "@/src/server/container";
import { configuredServices } from "@/src/server/env";
import { keysToSetUp } from "@/src/server/setup";
import { simulatePayment, simulateReply } from "@/src/server/simulation";
import { ownerProcedure, router } from "@/src/server/trpc/init";

const byId = z.object({ id: z.string().min(1) });
const text = z.string().trim().min(1, "Required").max(80);
const price = z.number().int().min(1, "A price must be at least 1").nullable();

const settingsPatch = z
  .object({
    paused: z.boolean(),
    dailyCap: z
      .number()
      .int()
      .min(1, "The daily cap must be at least 1")
      .max(50, "The daily cap cannot exceed 50"),
    testRecipient: z
      .string()
      .transform((value, ctx) => {
        const phone = normalizeArPhone(value);
        if (phone) return phone;
        ctx.addIssue({
          code: "custom",
          message: "Enter a valid Argentine mobile number",
        });
        return z.NEVER;
      })
      .nullable(),
    priceLandingArs: price,
    priceRedesignArs: price,
    followUpEnabled: z.boolean(),
    aiProvider: z.enum(AI_PROVIDERS),
  })
  .partial();

// Zod's own message would list every name.
const keyName = z.enum(SERVICE_KEYS, { error: "Unknown key" });

// The messages never repeat the value.
const keyValue = z
  .object({ name: keyName, value: z.string().trim() })
  .superRefine(({ name, value }, ctx) => {
    const problem = keyProblem(name, value);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

const zoePatch = z
  .object({
    /** Null goes back to our own text. */
    quoteMessage: z
      .string()
      .trim()
      .min(1, "Enter a message")
      .max(
        MAX_QUOTE_MESSAGE,
        `The message cannot exceed ${MAX_QUOTE_MESSAGE} characters`,
      )
      .nullable(),
    replyStyle: z.enum(REPLY_STYLES),
  })
  .partial();

const templateChoice = z.object({
  purpose: z.enum(["FIRST", "FOLLOW_UP", "RESUME"]),
  template: z
    .object({ name: z.string().min(1), language: z.string().min(1) })
    .nullable(),
});

// What each part may hold is checked by the domain, with readable messages.
const templateContent = z.object({
  category: z.enum(TEMPLATE_CATEGORIES),
  header: z.string().max(4096).default(""),
  body: z.string().max(4096),
  footer: z.string().max(4096).default(""),
  example: z.string().max(4096),
});
const newTemplate = templateContent.extend({
  name: z.string().max(4096),
  language: z.string().max(20),
});
const templateChanges = templateContent.extend({ id: z.string().min(1) });

/** A template failure the owner can act on, instead of a server error. */
async function saving<T>(action: () => Promise<T>): Promise<T> {
  try {
    return await action();
  } catch (error) {
    if (
      error instanceof TemplateChoiceError ||
      error instanceof TemplateRuleError ||
      error instanceof TemplateListError ||
      error instanceof TemplateWriteError
    ) {
      throw new TRPCError({ code: "BAD_REQUEST", message: error.message });
    }
    throw error;
  }
}

const newTarget = z
  .object({
    category: text,
    zone: text,
    zonePlaceId: z.string().min(1).max(300).optional(),
    radiusKm: z.literal(RADIUS_OPTIONS).optional(),
    /** Of the suggestions the location was picked from. */
    sessionToken: z.uuid().optional(),
  })
  .refine((target) => !target.radiusKm || target.zonePlaceId, {
    message: "A radius needs a location picked from the suggestions",
  });

const listFilters = z
  .object({
    query: z.string(),
    offer: z.enum(["", "LANDING", "REDESIGN"]),
    category: z.string(),
    zone: z.string(),
  })
  .default(NO_FILTERS);

const matchingRequest = z
  .object({ show: z.enum(SHOWS).default("all"), filters: listFilters })
  .prefault({});

const listRequest = z
  .object({
    filters: listFilters,
    sort: z.enum(SORT_IDS).default("newest"),
    withAddress: z.boolean().default(false),
    pages: z
      .array(
        z.object({
          show: z.enum(SHOWS),
          // Each business shown may cost a billed lookup.
          limit: z.number().int().min(0).max(10_000),
          reversed: z.boolean().optional(),
        }),
      )
      .max(SHOWS.length)
      .default([{ show: "all", limit: PAGE_SIZE }]),
  })
  .prefault({});

const SEND_ERRORS: Record<
  Extract<SendOutcome, { ok: false }>["reason"],
  string
> = {
  PAUSED: "Outreach is paused. Unpause it in Settings to send messages.",
  OPTED_OUT: "This number opted out and cannot be written to from here.",
  WINDOW_CLOSED:
    "WhatsApp only allows free text within 24 hours of the client's last message.",
  ALREADY_SENT: "The first message was already sent.",
  NOT_DUE: "This message is not due for this business.",
  CAP_REACHED:
    "The daily cap is reached. Raise it in Settings or try tomorrow.",
  NOT_ON_WHATSAPP: "This number is not on WhatsApp.",
  TRANSIENT: "WhatsApp did not confirm the message. Check before retrying.",
  REJECTED: "WhatsApp refused the message.",
};

const RESUME_ERRORS: Record<
  Extract<ResumeOutcome, { ok: false }>["reason"],
  string
> = {
  ...SEND_ERRORS,
  ALREADY_SENT:
    "This chat was already resumed. It can be resumed again only until the client writes.",
  NOT_DUE:
    "A chat can be resumed only when the client had replied and the 24 hour window is closed.",
  NO_NAME:
    "The business name is not available right now. Try again in a while.",
};

/** One number for everyone, so its templates are the owner's to change. */
function requireTemplateOwner({ userId }: Container) {
  if (userId !== OWNER_USER_ID) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message:
        "Only the owner can create or edit templates: every user writes from the same WhatsApp number.",
    });
  }
}

/** Refuses what a missing key turned off, before anything is half done. */
async function requireReady(container: Container, capability: Capability) {
  const settings = await container.store.getSettings();
  const missing = container.missing(settings)[capability];
  if (missing.length > 0) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: missingMessage(capability, missing),
    });
  }
}

async function requireBusiness(store: Store, id: string) {
  const business = await store.getBusiness(id);
  if (!business) throw new TRPCError({ code: "NOT_FOUND" });
  return business;
}

/** The owner answered: the agent must not answer these again. */
async function markAnswered(container: Container, businessId: string) {
  const { store } = container;
  const inbound = await store.listMessages({ businessId, direction: "IN" });
  const pending = inbound.filter((m) => m.status === "RECEIVED");
  try {
    // Their photos still belong in the site.
    await storeClientPhotos(container, businessId, pending);
  } catch (error) {
    console.warn("Could not store the client's photos", businessId, error);
  }
  for (const { id } of pending) {
    await store.updateMessage(id, { status: "HANDLED" });
  }
}

export const appRouter = router({
  pipeline: router({
    list: ownerProcedure
      .input(listRequest)
      .query(({ ctx, input }) => listPages(ctx.container, input)),
    /** All of one list, for selecting past the page on screen. */
    matching: ownerProcedure
      .input(matchingRequest)
      .query(({ ctx, input }) => matchingBusinesses(ctx.container, input)),
  }),

  business: router({
    get: ownerProcedure.input(byId).query(async ({ ctx, input }) => {
      const detail = await getBusinessDetail(ctx.container, input.id);
      if (!detail) throw new TRPCError({ code: "NOT_FOUND" });
      const { canSimulateReply, simulatedPayments } = ctx.container;
      return {
        ...detail,
        canSimulateReply,
        canSimulatePayment: simulatedPayments !== null,
      };
    }),
    setHandoff: ownerProcedure
      .input(byId.extend({ handoff: z.boolean() }))
      .mutation(async ({ ctx, input }) => {
        const { store } = ctx.container;
        await requireBusiness(store, input.id);
        await store.updateBusiness(input.id, { handoff: input.handoff });
      }),
    reply: ownerProcedure
      .input(byId.extend({ body: z.string().trim().min(1).max(4096) }))
      .mutation(async ({ ctx, input }) => {
        const { store } = ctx.container;
        const business = await requireBusiness(store, input.id);
        await requireReady(ctx.container, "send");
        // Taken over first, so the agent does not answer while this is sent.
        await store.updateBusiness(input.id, { handoff: true });
        const result = await sendToBusiness(
          ctx.container,
          business,
          { kind: "TEXT", body: input.body },
          "OWNER",
        );
        if (!result.ok) {
          // Nothing left, unless the outcome is unknown.
          if (result.reason !== "TRANSIENT") {
            await store.updateBusiness(input.id, { handoff: business.handoff });
          }
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: SEND_ERRORS[result.reason],
          });
        }
        await markAnswered(ctx.container, input.id);
      }),
    /** Sends the resume template to a chat whose window closed. */
    resume: ownerProcedure.input(byId).mutation(async ({ ctx, input }) => {
      await requireReady(ctx.container, "send");
      const result = await resumeChat(ctx.container, input.id);
      if (!result) throw new TRPCError({ code: "NOT_FOUND" });
      if (!result.ok) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: RESUME_ERRORS[result.reason],
        });
      }
    }),
    /** Null goes back to automatic. Previews already made keep their design. */
    setDesign: ownerProcedure
      .input(byId.extend({ design: z.enum(DESIGN_IDS).nullable() }))
      .mutation(async ({ ctx, input }) => {
        const { store } = ctx.container;
        await requireBusiness(store, input.id);
        await store.updateBusiness(input.id, { design: input.design });
      }),
    markLost: ownerProcedure.input(byId).mutation(async ({ ctx, input }) => {
      const { store } = ctx.container;
      const business = await requireBusiness(store, input.id);
      assertTransition(business.state, "LOST");
      await store.updateBusiness(input.id, { state: "LOST", handoff: false });
    }),
    /** Cannot be undone, so the caller has to say so. */
    remove: ownerProcedure
      .input(byId.extend({ confirm: z.literal(true) }))
      .mutation(async ({ ctx, input }) => {
        if (!(await deleteBusiness(ctx.container, input.id))) {
          throw new TRPCError({ code: "NOT_FOUND" });
        }
      }),
    simulateReply: ownerProcedure
      .input(byId.extend({ body: z.string().trim().min(1).max(4096) }))
      .mutation(async ({ ctx, input }) => {
        const { container } = ctx;
        const business = await requireBusiness(container.store, input.id);
        await simulateReply(container, business, input.body);
      }),
    simulatePayment: ownerProcedure
      .input(byId)
      .mutation(async ({ ctx, input }) => {
        await requireBusiness(ctx.container.store, input.id);
        await simulatePayment(ctx.container, input.id);
      }),
  }),

  settings: router({
    get: ownerProcedure.query(async ({ ctx }) => {
      const { store, env, keys, demo } = ctx.container;
      const settings = await store.getSettings();
      return {
        settings,
        missing: ctx.container.missing(settings),
        services: configuredServices(env, keys.saved, settings.aiProvider),
        keys: { blocked: keys.blocked },
        /** The required keys still to be saved: the panel leads to the setup. */
        toSetUp: keysToSetUp(ctx.container, settings),
        demo,
      };
    }),
    update: ownerProcedure
      .input(settingsPatch)
      .mutation(async ({ ctx, input }) => {
        // Only turning outreach on: pausing it needs nothing.
        if (input.paused === false || input.followUpEnabled === true) {
          await requireReady(ctx.container, "send");
        }
        return ctx.container.store.updateSettings(input);
      }),
  }),

  /** What Zoe writes, on the one number everyone shares. */
  zoe: router({
    get: ownerProcedure.query(async ({ ctx }) => {
      const { store, userId } = ctx.container;
      const { quoteMessage, replyStyle } = await store.getSettings();
      return {
        quoteMessage: quoteReply(quoteMessage),
        defaultMessage: SERVICE_QUOTE_REPLY,
        replyStyle,
        editable: userId === OWNER_USER_ID,
      };
    }),
    update: ownerProcedure.input(zoePatch).mutation(async ({ ctx, input }) => {
      if (ctx.container.userId !== OWNER_USER_ID) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message:
            "Only the owner can change how Zoe writes: every user writes from the same WhatsApp number.",
        });
      }
      const { quoteMessage } = input;
      await ctx.container.store.updateSettings({
        ...input,
        // Our own text is not stored, so a later change to it applies.
        ...(quoteMessage === SERVICE_QUOTE_REPLY ? { quoteMessage: null } : {}),
      });
    }),
  }),

  /** Write only: nothing here or elsewhere sends a value back. */
  keys: router({
    save: ownerProcedure
      .input(keyValue)
      .mutation(({ ctx, input }) =>
        ctx.container.keys.save(input.name, input.value),
      ),
    remove: ownerProcedure
      .input(z.object({ name: keyName }))
      .mutation(({ ctx, input }) => ctx.container.keys.remove(input.name)),
  }),

  templates: router({
    get: ownerProcedure.query(async ({ ctx }) => {
      const { store, templates, userId } = ctx.container;
      return {
        ...(await templates.overview(await store.getSettings())),
        /** Whether this user may create and edit them. */
        editable: userId === OWNER_USER_ID,
      };
    }),
    choose: ownerProcedure
      .input(templateChoice)
      .mutation(async ({ ctx, input }) => {
        // Going back to the default needs no account.
        if (input.template) await requireReady(ctx.container, "templates");
        return saving(() =>
          chooseTemplate(ctx.container, input.purpose, input.template),
        );
      }),
    create: ownerProcedure
      .input(newTemplate)
      .mutation(async ({ ctx, input }) => {
        requireTemplateOwner(ctx.container);
        await requireReady(ctx.container, "templates");
        return saving(() => ctx.container.templates.create(input));
      }),
    edit: ownerProcedure
      .input(templateChanges)
      .mutation(async ({ ctx, input: { id, ...changes } }) => {
        requireTemplateOwner(ctx.container);
        await requireReady(ctx.container, "templates");
        return saving(() => ctx.container.templates.edit(id, changes));
      }),
  }),

  targets: router({
    list: ownerProcedure.query(({ ctx }) => ctx.container.store.listTargets()),
    /** The names of the zones targets are limited to, by place id. */
    zones: ownerProcedure.query(async ({ ctx }) => {
      const { store, directory } = ctx.container;
      const ids = (await store.listTargets()).flatMap((target) =>
        target.zonePlaceId ? [target.zonePlaceId] : [],
      );
      const named = await Promise.all(
        [...new Set(ids)].map(
          async (id) => [id, await directory.zoneLabel(id)] as const,
        ),
      );
      return Object.fromEntries(
        named.flatMap(([id, label]) => (label ? [[id, label]] : [])),
      );
    }),
    suggestZones: ownerProcedure
      .input(
        z.object({
          // Billed: nothing is asked for one or two letters.
          input: z.string().trim().min(ZONE_QUERY_MIN).max(80),
          sessionToken: z.uuid(),
        }),
      )
      .query(({ ctx, input }) =>
        ctx.container.places.suggestZones(input.input, input.sessionToken),
      ),
    add: ownerProcedure
      .input(newTarget)
      .mutation(async ({ ctx, input: { sessionToken, ...target } }) => {
        const { places, store } = ctx.container;
        if (
          target.zonePlaceId &&
          !(await places.zone(target.zonePlaceId, sessionToken))
        ) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "That location is no longer available. Pick it again.",
          });
        }
        return store.insertTarget(target);
      }),
    toggle: ownerProcedure
      .input(byId.extend({ active: z.boolean() }))
      .mutation(async ({ ctx, input }) => {
        await ctx.container.store.updateTarget(input.id, {
          active: input.active,
        });
      }),
    remove: ownerProcedure.input(byId).mutation(async ({ ctx, input }) => {
      await ctx.container.store.removeTarget(input.id);
    }),
  }),

  run: router({
    dailyNow: ownerProcedure.mutation(async ({ ctx }) => {
      await requireReady(ctx.container, "send");
      return runDaily(ctx.container);
    }),
    findNow: ownerProcedure
      .input(z.object({ targetId: z.string().optional() }).optional())
      .mutation(async ({ ctx, input }) => {
        await requireReady(ctx.container, "search");
        const result = await findNow(ctx.container, input?.targetId);
        if (!result) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Add an active search target on the Businesses page first",
          });
        }
        return result;
      }),
  }),

  stats: router({
    get: ownerProcedure.query(({ ctx }) => getStats(ctx.container)),
  }),
});

export type AppRouter = typeof appRouter;
