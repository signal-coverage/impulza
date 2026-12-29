"use client";

import { useQuery } from "@tanstack/react-query";
import { ListSkeleton } from "@/src/ui/loading/Skeletons";
import { Notices } from "@/src/ui/Notices";
import { OutreachSection } from "@/src/ui/settings/OutreachSection";
import { SettingsPage } from "@/src/ui/settings/SettingsPage";
import { TargetsSection } from "@/src/ui/settings/TargetsSection";
import { useTRPC } from "@/src/ui/trpc";
import { useAfterHydration } from "@/src/ui/useAfterHydration";

/** What to search for, and how and at what price to sell it. */
export function SearchSettings() {
  const trpc = useTRPC();
  const query = useQuery(trpc.settings.get.queryOptions());
  const data = useAfterHydration(query.data);

  return (
    <SettingsPage title="Search & prices">
      <Notices error={query.error?.message} />
      {data ? (
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <TargetsSection />
          <OutreachSection settings={data.settings} />
        </div>
      ) : (
        !query.error && <ListSkeleton label="Loading settings" rows={4} />
      )}
    </SettingsPage>
  );
}
