import { Suspense } from "react";
import { ListSkeleton } from "@/src/ui/loading/Skeletons";
import { BusinessList } from "@/src/ui/pipeline/BusinessList";

export default function BusinessesPage({
  searchParams,
}: PageProps<"/businesses">) {
  return (
    <Suspense
      fallback={
        <div className="px-5 py-5 md:px-8">
          <ListSkeleton label="Loading businesses" />
        </div>
      }
    >
      {searchParams.then(({ show }) => (
        <BusinessList show={typeof show === "string" ? show : undefined} />
      ))}
    </Suspense>
  );
}
