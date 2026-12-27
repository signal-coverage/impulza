/** A white box with a title, used by the detail and settings pages. */
export function Panel({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="grid content-start gap-4 rounded-xl border border-line p-5">
      <header>
        <h2 className="text-base font-medium">{title}</h2>
        {description && <p className="text-xs text-soft">{description}</p>}
      </header>
      {children}
    </section>
  );
}
