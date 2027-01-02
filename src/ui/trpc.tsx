"use client";

import {
  MutationCache,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import {
  createTRPCClient,
  httpBatchLink,
  httpLink,
  splitLink,
} from "@trpc/client";
import { createTRPCContext } from "@trpc/tanstack-react-query";
import type { inferRouterOutputs } from "@trpc/server";
import { useState } from "react";
import type { AppRouter } from "@/src/server/trpc/router";

export const { TRPCProvider, useTRPC, useTRPCClient } =
  createTRPCContext<AppRouter>();
export type Outputs = inferRouterOutputs<AppRouter>;

export function createQueryClient() {
  const client: QueryClient = new QueryClient({
    defaultOptions: { queries: { retry: 1, staleTime: 15_000 } },
    // The panel is small: any change refreshes everything on screen.
    mutationCache: new MutationCache({
      // A first load still in flight predates the change, and invalidating
      // alone would wait for it instead of asking again.
      onSettled: async () => {
        await client.cancelQueries();
        await client.invalidateQueries();
      },
    }),
  });
  return client;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(createQueryClient);
  const [trpcClient] = useState(() =>
    createTRPCClient<AppRouter>({
      links: [
        splitLink({
          // These ask Meta, which may be slow: nothing else waits for them,
          // above all not the pause switch.
          // So do these two of Google.
          condition: (op) =>
            op.path.startsWith("templates.") ||
            op.path === "targets.zones" ||
            op.path === "targets.suggestZones",
          true: httpLink({ url: "/api/trpc" }),
          false: httpBatchLink({ url: "/api/trpc" }),
        }),
      ],
    }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <TRPCProvider trpcClient={trpcClient} queryClient={queryClient}>
        {children}
      </TRPCProvider>
    </QueryClientProvider>
  );
}
