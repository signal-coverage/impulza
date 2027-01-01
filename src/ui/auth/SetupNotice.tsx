import { AuthScreen } from "@/src/ui/auth/AuthScreen";

const VARIABLES = [
  ["Clerk publishable key", "from your Clerk application"],
  ["Clerk secret key", "from your Clerk application"],
  ["Owner user id", "your user id, shown after you sign up"],
];

export function SetupNotice() {
  return (
    <AuthScreen>
      <section className="grid w-full max-w-md gap-4 rounded-xl border border-line bg-white p-6">
        <h1 className="text-lg font-medium">Sign-in is not set up</h1>
        <p className="text-sm text-soft">
          The panel opens only with a Clerk session. Create an application at
          clerk.com, set these values in .env.local and restart the server. The
          README gives the variable for each.
        </p>
        <ul className="grid gap-3">
          {VARIABLES.map(([name, from]) => (
            <li key={name} className="grid gap-0.5">
              <span className="text-xs font-medium">{name}</span>
              <span className="text-xs text-soft">{from}</span>
            </li>
          ))}
        </ul>
      </section>
    </AuthScreen>
  );
}
