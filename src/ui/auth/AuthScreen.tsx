/** The off-white screen shared by everything outside the panel. */
export function AuthScreen({ children }: { children?: React.ReactNode }) {
  return (
    <main
      lang="en"
      className="flex min-h-dvh flex-col items-center justify-center gap-8 bg-paper px-4 py-10 text-ink"
    >
      <p className="text-2xl font-semibold tracking-tight">Que te vean</p>
      {children}
    </main>
  );
}
