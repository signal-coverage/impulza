import { Suspense } from "react";
import { BusinessList } from "@/src/ui/pipeline/BusinessList";

export default function BusinessesPage({
  searchParams,
}: PageProps<"/businesses">) {
  return (
    <Suspense>
      {searchParams.then(({ show }) => (
        <BusinessList show={typeof show === "string" ? show : undefined} />
      ))}
    </Suspense>
  );
}
