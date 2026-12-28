"use client";

import { useQuery } from "@tanstack/react-query";
import { Notices } from "@/src/ui/Notices";
import { Panel } from "@/src/ui/Panel";
import { OutreachSection } from "@/src/ui/settings/OutreachSection";
import { TargetsSection } from "@/src/ui/settings/TargetsSection";
import { TemplatesSection } from "@/src/ui/settings/TemplatesSection";
import { useTRPC } from "@/src/ui/trpc";
import { useAfterHydration } from "@/src/ui/useAfterHydration";

export function SettingsView() {
  const trpc = useTRPC();
  const query = useQuery(trpc.settings.get.queryOptions());
  const data = useAfterHydration(query.data);

  return (
    <div className="grid gap-5 px-5 py-6 md:px-8">
      <h1 className="text-2xl font-medium tracking-tight">Settings</h1>
      <Notices error={query.error?.message} />
      {data ? (
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <TargetsSection />
          <OutreachSection settings={data.settings} />
          <TemplatesSection />
          <Panel
            title="Services"
            description={
              data.demo
                ? "Demo mode: sample data and fake services."
                : "Credentials are read from environment variables."
            }
          >
            <ul className="divide-y divide-line text-sm">
              {data.services.map((service) => (
                <li key={service.name} className="flex justify-between py-2">
                  {service.name}
                  <span
                    className={service.configured ? "font-medium" : "text-soft"}
                  >
                    {service.configured ? "Configured" : "Not configured"}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      ) : (
        !query.error && <p className="text-sm text-soft">Loading...</p>
      )}
    </div>
  );
}
