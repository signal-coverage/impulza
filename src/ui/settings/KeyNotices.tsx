import { keyLabel } from "@/src/domain/serviceKey";
import type { ServiceStatus } from "@/src/server/env";
import { Notices } from "@/src/ui/Notices";

/** What is wrong with saving keys, or with the ones saved. */
export function KeyNotices({
  services,
  blocked,
}: {
  services: ServiceStatus[];
  blocked: string | null;
}) {
  const unreadable = services
    .flatMap(({ variables, optional }) => [...variables, ...optional])
    .filter(({ app }) => app?.problem === "UNREADABLE")
    .map(({ name }) => keyLabel(name));

  return (
    <Notices
      notice={blocked}
      error={
        unreadable.length > 0
          ? `Cannot be read with this master key, so not used: ${unreadable.join(", ")}. Restore the master key they were saved with, or type them again.`
          : null
      }
    />
  );
}
