import { Suspense } from "react";
import { requireOwner } from "@/src/server/requireOwner";
import { WithSignIn } from "@/src/ui/auth/WithSignIn";
import { Busy } from "@/src/ui/loading/Skeletons";
import { Providers } from "@/src/ui/trpc";

async function Owner({ children }: { children: React.ReactNode }) {
  await requireOwner();

  return (
    <WithSignIn>
      <Providers>
        <main lang="en" className="min-h-dvh">
          {children}
        </main>
      </Providers>
    </WithSignIn>
  );
}

/**
 * Outside the panel, which is what sends users here: nothing in this group may
 * look at whether the setup is done, or it could loop.
 */
export default function SetupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<Busy label="Loading" className="min-h-dvh" />}>
      <Owner>{children}</Owner>
    </Suspense>
  );
}
