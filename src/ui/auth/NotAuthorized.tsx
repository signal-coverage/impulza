import { AuthScreen } from "@/src/ui/auth/AuthScreen";

/** For a signed-in user who is not the owner. `children` is the way out. */
export function NotAuthorized({
  userId,
  children,
}: {
  userId: string;
  children: React.ReactNode;
}) {
  return (
    <AuthScreen>
      <section className="grid w-full max-w-md gap-4 rounded-xl border border-line bg-white p-6">
        <h1 className="text-lg font-medium">Not authorized</h1>
        <p className="text-sm text-soft">
          Only the owner can open this panel. Your Clerk user id is{" "}
          <code className="break-all text-ink">{userId}</code>.
        </p>
        <p className="text-sm text-soft">
          If this panel is yours, add this line to .env.local (or your hosting
          provider&apos;s environment variables) and restart the server:
        </p>
        <code className="rounded-lg bg-paper px-3 py-2 text-xs break-all">
          {`OWNER_CLERK_USER_ID=${userId}`}
        </code>
        {children}
      </section>
    </AuthScreen>
  );
}
