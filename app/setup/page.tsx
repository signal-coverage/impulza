import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { clerkConfigured, readEnv } from "@/src/server/env";
import { SetupNotice } from "@/src/ui/auth/SetupNotice";

async function Setup() {
  await connection();
  if (clerkConfigured(readEnv())) redirect("/");
  return <SetupNotice />;
}

export default function SetupPage() {
  return (
    <Suspense>
      <Setup />
    </Suspense>
  );
}
