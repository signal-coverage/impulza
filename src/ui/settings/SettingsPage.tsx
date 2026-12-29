/** The heading and spacing every page of Settings shares. */
export function SettingsPage({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="grid content-start gap-5 px-5 py-6 md:px-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="text-2xl font-medium tracking-tight">{title}</h1>
          {description && (
            <p className="max-w-xl text-sm text-soft">{description}</p>
          )}
        </div>
        {action}
      </header>
      {children}
    </div>
  );
}
