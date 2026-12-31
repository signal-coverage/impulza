import { useUser } from "@clerk/nextjs";

const useClerkEmail = () => useUser().user?.primaryEmailAddress?.emailAddress;

const useNoEmail = (): string | undefined => undefined;

/** The signed-in user's email, where there is sign-in. */
export const useSignedInEmail = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
  ? // Inlined at build time; useUser only works under ClerkProvider.
    useClerkEmail
  : useNoEmail;
