import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { PANEL_HOME } from "@/src/server/access";
import { clerkConfigured, readEnv } from "@/src/server/env";
import { SetupNotice } from "@/src/ui/auth/SetupNotice";
import { Busy } from "@/src/ui/loading/Skeletons";

async function Setup() {
  await connection();
  if (clerkConfigured(readEnv())) redirect(PANEL_HOME);
  return <SetupNotice />;
}

export default function SetupPage() {
  return (
    <Suspense fallback={<Busy label="Loading" className="min-h-dvh" />}>
      <Setup />
    </Suspense>
  );
}
