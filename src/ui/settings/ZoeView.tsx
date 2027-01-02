"use client";

import { useQuery } from "@tanstack/react-query";
import { ListSkeleton } from "@/src/ui/loading/Skeletons";
import { Notices } from "@/src/ui/Notices";
import { SettingsPage } from "@/src/ui/settings/SettingsPage";
import { ZoeForm } from "@/src/ui/settings/ZoeForm";
import { useTRPC } from "@/src/ui/trpc";
import { useAfterHydration } from "@/src/ui/useAfterHydration";

export function ZoeView() {
  const trpc = useTRPC();
  const query = useQuery(trpc.zoe.get.queryOptions());
  const data = useAfterHydration(query.data);

  return (
    <SettingsPage title="Zoe" description="How your WhatsApp assistant writes.">
      <Notices error={query.error?.message} />
      {data ? (
        <div className="max-w-xl">
          <ZoeForm values={data} />
        </div>
      ) : (
        !query.error && <ListSkeleton label="Loading settings" rows={4} />
      )}
    </SettingsPage>
  );
}
