import { ClerkProvider } from "@clerk/nextjs";
import { PANEL_HOME } from "@/src/server/access";

// The panel's theme (app/globals.css): off-white, near-black, Geist.
const appearance = {
  variables: {
    colorPrimary: "#1b1b1b",
    colorPrimaryForeground: "#ffffff",
    colorForeground: "#1b1b1b",
    colorMutedForeground: "#6b6b68",
    colorBackground: "#ffffff",
    colorNeutral: "#1b1b1b",
    colorRing: "#1b1b1b",
    fontFamily: "var(--font-geist-sans)",
    borderRadius: "0.5rem",
  },
};

/** Only render this with both Clerk keys set. */
export function AppClerkProvider({ children }: { children: React.ReactNode }) {
  return (
    <ClerkProvider
      appearance={appearance}
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      signInFallbackRedirectUrl={PANEL_HOME}
      signUpFallbackRedirectUrl={PANEL_HOME}
      afterSignOutUrl="/sign-in"
    >
      {children}
    </ClerkProvider>
  );
}
