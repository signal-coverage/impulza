"use client";

import { useQuery } from "@tanstack/react-query";
import { ListSkeleton } from "@/src/ui/loading/Skeletons";
import { Notices } from "@/src/ui/Notices";
import { ServiceList } from "@/src/ui/settings/ServiceList";
import { SettingsPage } from "@/src/ui/settings/SettingsPage";
import { useTRPC } from "@/src/ui/trpc";
import { useAfterHydration } from "@/src/ui/useAfterHydration";

export function ServicesView() {
  const trpc = useTRPC();
  const query = useQuery(trpc.settings.get.queryOptions());
  const data = useAfterHydration(query.data);

  return (
    <SettingsPage
      title="Services"
      description={
        data?.demo
          ? "Demo mode: sample data and fake services."
          : "Credentials are read from environment variables. Their values are never shown here."
      }
    >
      <Notices error={query.error?.message} />
      {data ? (
        <ServiceList services={data.services} />
      ) : (
        !query.error && <ListSkeleton label="Loading services" rows={6} />
      )}
    </SettingsPage>
  );
}
