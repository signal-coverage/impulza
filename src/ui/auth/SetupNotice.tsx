import { AuthScreen } from "@/src/ui/auth/AuthScreen";

const VARIABLES = [
  ["NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "from your Clerk application"],
  ["CLERK_SECRET_KEY", "from your Clerk application"],
  ["OWNER_CLERK_USER_ID", "your user id, shown after you sign up"],
];

export function SetupNotice() {
  return (
    <AuthScreen>
      <section className="grid w-full max-w-md gap-4 rounded-xl border border-line bg-white p-6">
        <h1 className="text-lg font-medium">Sign-in is not set up</h1>
        <p className="text-sm text-soft">
          The panel opens only with a Clerk session. Create an application at
          clerk.com, set these variables in .env.local and restart the server.
        </p>
        <ul className="grid gap-3">
          {VARIABLES.map(([name, from]) => (
            <li key={name} className="grid gap-0.5">
              <code className="text-xs break-all">{name}</code>
              <span className="text-xs text-soft">{from}</span>
            </li>
          ))}
        </ul>
      </section>
    </AuthScreen>
  );
}
