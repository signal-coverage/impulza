import { Suspense } from "react";
import { BusinessDetail } from "@/src/ui/business/BusinessDetail";
import { Busy } from "@/src/ui/loading/Skeletons";

export default function BusinessPage({
  params,
}: PageProps<"/businesses/[id]">) {
  return (
    <Suspense fallback={<Busy label="Loading the business" />}>
      {params.then(({ id }) => (
        <BusinessDetail id={id} />
      ))}
    </Suspense>
  );
}
