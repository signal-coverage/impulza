"use client";

import { useQuery } from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useTRPC } from "@/src/ui/trpc";

/** Where the keys are typed inside the panel. */
const KEYS_PAGE = "/settings/services";

/** Whether this page gives way to the setup: a required key is not saved. */
export const leadsToSetup = (pathname: string, toSetUp: string[] | undefined) =>
  Boolean(toSetUp?.length) && pathname !== KEYS_PAGE;

/**
 * The panel's layout sends a full load to the setup, but it does not run again
 * while moving between pages. This does: after removing a key, or choosing a
 * provider without one, the next page is the setup.
 */
export function SetupGate() {
  const trpc = useTRPC();
  const { data } = useQuery(trpc.settings.get.queryOptions());
  const pathname = usePathname();
  const router = useRouter();
  const leave = leadsToSetup(pathname, data?.toSetUp);

  useEffect(() => {
    if (leave) router.replace("/welcome");
  }, [leave, router]);

  return null;
}
