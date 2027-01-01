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
          If this panel is yours, set this id as the owner user id in .env.local
          (or your hosting provider&apos;s environment variables) and restart
          the server. The README gives the variable&apos;s name.
        </p>
        {children}
      </section>
    </AuthScreen>
  );
}
