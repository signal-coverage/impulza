import { redirect } from "next/navigation";
import { Suspense } from "react";
import { requireOwner } from "@/src/server/requireOwner";
import { setupDue } from "@/src/server/setup";
import { WithSignIn } from "@/src/ui/auth/WithSignIn";
import { Busy } from "@/src/ui/loading/Skeletons";
import { SetupGate } from "@/src/ui/SetupGate";
import { Sidebar, SidebarShell } from "@/src/ui/Sidebar";
import { Providers } from "@/src/ui/trpc";

async function OwnerPanel({ children }: { children: React.ReactNode }) {
  await requireOwner();
  // Until the user has saved every required key.
  if (await setupDue()) redirect("/welcome");

  const panel = (
    <Providers>
      <Suspense fallback={null}>
        <SetupGate />
      </Suspense>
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

  return <WithSignIn>{panel}</WithSignIn>;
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
