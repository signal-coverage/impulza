"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { requiredKeys } from "@/src/domain/setup";
import { PANEL_HOME } from "@/src/server/access";
import { SignOutNow } from "@/src/ui/auth/SignOutNow";
import { BrandMark } from "@/src/ui/BrandMark";
import { PendingButton } from "@/src/ui/loading/PendingButton";
import { ListSkeleton } from "@/src/ui/loading/Skeletons";
import { Notices } from "@/src/ui/Notices";
import { KeyNotices } from "@/src/ui/settings/KeyNotices";
import { ServiceList } from "@/src/ui/settings/ServiceList";
import { useTRPC } from "@/src/ui/trpc";
import { useAfterHydration } from "@/src/ui/useAfterHydration";
import { useSignedInEmail } from "@/src/ui/useSignedInEmail";

/**
 * Where the panel sends a user who has yet to save the required keys. It can
 * only be finished, except where no key can be saved at all.
 */
export function SetupView() {
  const trpc = useTRPC();
  const query = useQuery(trpc.settings.get.queryOptions());
  const data = useAfterHydration(query.data);
  const email = useSignedInEmail();
  const [leaving, setLeaving] = useState(false);
  const toSetUp = data?.toSetUp ?? [];
  const blocked = Boolean(data?.keys.blocked);
  // By service, once each, whichever of its keys is missing.
  const missing = (data?.services ?? [])
    .filter(({ variables }) =>
      variables.some(({ name }) => toSetUp.some((key) => key === name)),
    )
    .map(({ name }) => name);

  return (
    <div className="mx-auto grid max-w-4xl content-start gap-5 px-5 py-8 md:px-8">
      <header className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="flex items-center gap-2 text-sm font-medium">
            <BrandMark />
            Impulza
          </span>
          {process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && (
            <SignOutNow variant="tertiary" />
          )}
        </div>
        <h1 className="text-2xl font-medium tracking-tight">Set up Impulza</h1>
        <p className="max-w-xl text-sm text-soft">
          Save your own key for everything marked Required to open the panel.
          Optional ones can wait: what needs them stays off until you add them
          in Settings &gt; Services. Each key is saved with its Set button,
          encrypted, and never shown again.
        </p>
      </header>

      <Notices error={query.error?.message} />
      {data ? (
        <>
          <KeyNotices services={data.services} blocked={data.keys.blocked} />
          <ServiceList
            services={data.services}
            blocked={data.keys.blocked}
            email={email}
            setup={requiredKeys(data.settings.aiProvider)}
          />
        </>
      ) : (
        !query.error && <ListSkeleton label="Loading services" rows={6} />
      )}

      <div className="grid justify-items-end gap-2">
        {toSetUp.length > 0 && (
          <p role="status" className="text-right text-xs wrap-anywhere">
            Still missing: {missing.join(", ")}
          </p>
        )}
        <PendingButton
          variant="primary"
          className="rounded-lg"
          pending={leaving}
          isDisabled={!data || toSetUp.length > 0}
          onPress={() => {
            setLeaving(true);
            // A full load: the panel decides again on the server.
            window.location.assign(PANEL_HOME);
          }}
        >
          {blocked ? "Go to the panel" : "Finish setup"}
        </PendingButton>
      </div>
    </div>
  );
}
