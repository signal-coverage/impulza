import { initTRPC, TRPCError } from "@trpc/server";
import { ZodError } from "zod";
import { InvalidTransitionError } from "@/src/domain/state";
import { NotConfiguredError } from "@/src/ports/errors";
import type { Container } from "@/src/server/container";
import { KeyStorageError } from "@/src/server/userKeys";

export interface Context {
  container: Container;
  isOwner: boolean;
}

const t = initTRPC.context<Context>().create({
  errorFormatter({ shape, error }) {
    // A readable sentence for the panel instead of the raw issue list.
    return error.cause instanceof ZodError
      ? { ...shape, message: error.cause.issues.map((i) => i.message).join(". ") }
      : shape;
  },
});

export const router = t.router;

export const ownerProcedure = t.procedure.use(async ({ ctx, next }) => {
  if (!ctx.isOwner) throw new TRPCError({ code: "UNAUTHORIZED" });
  await ctx.container.recordOwnerSignIn();

  const result = await next();
  if (!result.ok) {
    const { cause, message } = result.error;
    if (
      cause instanceof NotConfiguredError ||
      cause instanceof KeyStorageError
    ) {
      throw new TRPCError({ code: "PRECONDITION_FAILED", message, cause });
    }
    if (cause instanceof InvalidTransitionError) {
      throw new TRPCError({ code: "BAD_REQUEST", message, cause });
    }
  }
  return result;
});
