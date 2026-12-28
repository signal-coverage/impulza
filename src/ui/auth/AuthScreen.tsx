import { BrandMark } from "@/src/ui/BrandMark";

/** The off-white screen shared by everything outside the panel. */
export function AuthScreen({ children }: { children?: React.ReactNode }) {
  return (
    <main
      lang="en"
      className="flex min-h-dvh flex-col items-center justify-center gap-8 bg-paper px-4 py-10 text-ink"
    >
      <p className="flex items-center gap-2.5 text-2xl font-semibold tracking-tight">
        <BrandMark className="size-8" />
        Impulza
      </p>
      {children}
    </main>
  );
}
