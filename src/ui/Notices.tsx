export function Notices({
  notice,
  error,
}: {
  notice?: string | null;
  error?: string | null;
}) {
  return (
    <>
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-ink bg-white px-3 py-2 text-sm font-medium"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-lg border border-line bg-white px-3 py-2 text-sm"
        >
          {notice}
        </p>
      )}
    </>
  );
}
