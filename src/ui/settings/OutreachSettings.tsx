"use client";

import { useQuery } from "@tanstack/react-query";
import { ListSkeleton } from "@/src/ui/loading/Skeletons";
import { Notices } from "@/src/ui/Notices";
import { OutreachSection } from "@/src/ui/settings/OutreachSection";
import { SettingsPage } from "@/src/ui/settings/SettingsPage";
import { useTRPC } from "@/src/ui/trpc";
import { useAfterHydration } from "@/src/ui/useAfterHydration";

/** How, and at what price, to sell to what the search finds. */
export function OutreachSettings() {
  const trpc = useTRPC();
  const query = useQuery(trpc.settings.get.queryOptions());
  const data = useAfterHydration(query.data);

  return (
    <SettingsPage title="Outreach & prices">
      <Notices error={query.error?.message} />
      {data ? (
        <div className="max-w-xl">
          <OutreachSection settings={data.settings} />
        </div>
      ) : (
        !query.error && <ListSkeleton label="Loading settings" rows={4} />
      )}
    </SettingsPage>
  );
}
