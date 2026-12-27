import { Suspense } from "react";
import { BusinessDetail } from "@/src/ui/business/BusinessDetail";

export default function BusinessPage({
  params,
}: PageProps<"/businesses/[id]">) {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-soft">Loading...</p>}>
      {params.then(({ id }) => (
        <BusinessDetail id={id} />
      ))}
    </Suspense>
  );
}
