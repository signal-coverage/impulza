import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { clerkConfigured, readEnv } from "@/src/server/env";
import { AppClerkProvider } from "@/src/ui/auth/AppClerkProvider";
import { AuthScreen } from "@/src/ui/auth/AuthScreen";
import { Busy } from "@/src/ui/loading/Skeletons";

async function WithClerk({ children }: { children: React.ReactNode }) {
  await connection();
  if (!clerkConfigured(readEnv())) redirect("/setup");
  return <AppClerkProvider>{children}</AppClerkProvider>;
}

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthScreen>
      {/* Clerk's components also read the URL, which needs this boundary. */}
      <Suspense fallback={<Busy label="Loading" />}>
        <WithClerk>{children}</WithClerk>
      </Suspense>
    </AuthScreen>
  );
}
