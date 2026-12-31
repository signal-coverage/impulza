import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { readAccess } from "@/src/server/auth";
import { getContainer } from "@/src/server/container";
import { appRouter } from "@/src/server/trpc/router";

// Finding and auditing candidates takes a while.
export const maxDuration = 300;

function handler(request: Request) {
  return fetchRequestHandler({
    endpoint: "/api/trpc",
    req: request,
    router: appRouter,
    createContext: async () => {
      const container = await getContainer();
      const { state } = await readAccess(container.env);
      return { container, isOwner: state === "owner" };
    },
  });
}

export { handler as GET, handler as POST };
