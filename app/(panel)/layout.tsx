import { Suspense } from "react";
import { requireOwner } from "@/src/server/requireOwner";
import { AppClerkProvider } from "@/src/ui/auth/AppClerkProvider";
import { Busy } from "@/src/ui/loading/Skeletons";
import { Sidebar, SidebarShell } from "@/src/ui/Sidebar";
import { Providers } from "@/src/ui/trpc";

async function OwnerPanel({ children }: { children: React.ReactNode }) {
  await requireOwner();

  const panel = (
    <Providers>
      <div lang="en" className="flex min-h-dvh flex-col md:flex-row">
        <Suspense fallback={<SidebarShell />}>
          <Sidebar />
        </Suspense>
        <main className="min-w-0 flex-1">
          <Suspense fallback={<Busy label="Loading" />}>{children}</Suspense>
        </main>
      </div>
    </Providers>
  );

  // The owner check passes without keys only under the smoke test's stand-in.
  return process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ? (
    <AppClerkProvider>{panel}</AppClerkProvider>
  ) : (
    panel
  );
}

export default function PanelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<Busy label="Loading" className="min-h-dvh" />}>
      <OwnerPanel>{children}</OwnerPanel>
    </Suspense>
  );
}
