import { AppClerkProvider } from "@/src/ui/auth/AppClerkProvider";

/** What is behind the owner check, under Clerk when it has its keys. */
export function WithSignIn({ children }: { children: React.ReactNode }) {
  // The check passes without keys only under the smoke test's stand-in.
  return process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ? (
    <AppClerkProvider>{children}</AppClerkProvider>
  ) : (
    children
  );
}
