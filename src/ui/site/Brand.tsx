import Link from "next/link";
import { BrandMark } from "@/src/ui/BrandMark";

export function Brand() {
  return (
    <Link
      href="/"
      className="brand flex items-center gap-2 rounded-full font-display text-2xl font-extrabold tracking-tight uppercase [font-stretch:75%]"
    >
      <BrandMark className="size-8" />
      Impulza
    </Link>
  );
}
