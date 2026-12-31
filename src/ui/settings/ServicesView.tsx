"use client";

import { useQuery } from "@tanstack/react-query";
import { ListSkeleton } from "@/src/ui/loading/Skeletons";
import { Notices } from "@/src/ui/Notices";
import { KeyNotices } from "@/src/ui/settings/KeyNotices";
import { ServiceList } from "@/src/ui/settings/ServiceList";
import { SettingsPage } from "@/src/ui/settings/SettingsPage";
import { useTRPC } from "@/src/ui/trpc";
import { useAfterHydration } from "@/src/ui/useAfterHydration";
import { useSignedInEmail } from "@/src/ui/useSignedInEmail";

export function ServicesView() {
  const trpc = useTRPC();
  const query = useQuery(trpc.settings.get.queryOptions());
  const data = useAfterHydration(query.data);
  const email = useSignedInEmail();

  return (
    <SettingsPage
      title="Services"
      description="The keys of the services Impulza uses. A saved key is encrypted and never shown again."
    >
      <Notices error={query.error?.message} />
      {data ? (
        <>
          <KeyNotices services={data.services} blocked={data.keys.blocked} />
          <ServiceList
            services={data.services}
            blocked={data.keys.blocked}
            email={email}
          />
        </>
      ) : (
        !query.error && <ListSkeleton label="Loading services" rows={6} />
      )}
    </SettingsPage>
  );
}
