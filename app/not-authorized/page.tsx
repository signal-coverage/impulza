import { SignOutButton } from "@clerk/nextjs";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { gate, PANEL_HOME } from "@/src/server/access";
import { readAccess } from "@/src/server/auth";
import { readEnv } from "@/src/server/env";
import { AppClerkProvider } from "@/src/ui/auth/AppClerkProvider";
import { NotAuthorized } from "@/src/ui/auth/NotAuthorized";

async function Forbidden() {
  await connection();
  const access = await readAccess(readEnv());
  if (access.state !== "forbidden") redirect(gate(access) ?? PANEL_HOME);

  return (
    <AppClerkProvider>
      <NotAuthorized userId={access.userId}>
        <SignOutButton redirectUrl="/sign-in">
          <button
            type="button"
            className="rounded-lg bg-ink px-4 py-2 text-sm font-medium text-white"
          >
            Sign out
          </button>
        </SignOutButton>
      </NotAuthorized>
    </AppClerkProvider>
  );
}

export default function NotAuthorizedPage() {
  return (
    <Suspense>
      <Forbidden />
    </Suspense>
  );
}
