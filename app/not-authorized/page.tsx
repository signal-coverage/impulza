import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { gate, PANEL_HOME } from "@/src/server/access";
import { readAccess } from "@/src/server/auth";
import { readEnv } from "@/src/server/env";
import { AppClerkProvider } from "@/src/ui/auth/AppClerkProvider";
import { NotAuthorized } from "@/src/ui/auth/NotAuthorized";
import { SignOutNow } from "@/src/ui/auth/SignOutNow";
import { Busy } from "@/src/ui/loading/Skeletons";

async function Forbidden() {
  await connection();
  const access = await readAccess(readEnv());
  if (access.state !== "forbidden") redirect(gate(access) ?? PANEL_HOME);

  return (
    <AppClerkProvider>
      <NotAuthorized userId={access.userId}>
        <SignOutNow />
      </NotAuthorized>
    </AppClerkProvider>
  );
}

export default function NotAuthorizedPage() {
  return (
    <Suspense fallback={<Busy label="Loading" className="min-h-dvh" />}>
      <Forbidden />
    </Suspense>
  );
}
