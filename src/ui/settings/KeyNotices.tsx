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
    .map(({ name }) => name);

  return (
    <Notices
      notice={blocked}
      error={
        unreadable.length > 0
          ? `Cannot be read with this SECRETS_MASTER_KEY, so not used: ${unreadable.join(", ")}. Restore the key it was saved with, or type these again.`
          : null
      }
    />
  );
}
