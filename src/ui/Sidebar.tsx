"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { PANEL_HOME } from "@/src/server/access";
import { BrandMark } from "@/src/ui/BrandMark";
import { HomeIcon, SettingsIcon, StoreIcon } from "@/src/ui/icons";
import { useTRPC } from "@/src/ui/trpc";
import { useAfterHydration } from "@/src/ui/useAfterHydration";

const LINKS = [
  { href: PANEL_HOME, label: "Dashboard", Icon: HomeIcon },
  { href: "/businesses", label: "Businesses", Icon: StoreIcon },
  { href: "/settings", label: "Settings", Icon: SettingsIcon },
] as const;

/** Static version, shown before the client knows the route and counts. */
export function SidebarShell({
  path,
  waiting = 0,
  demo = false,
}: {
  path?: string;
  waiting?: number;
  demo?: boolean;
}) {
  return (
    <aside className="flex shrink-0 flex-col gap-4 border-b border-line bg-white p-4 md:sticky md:top-0 md:h-dvh md:w-56 md:border-b-0 md:px-4 md:py-8">
      <Link
        href={PANEL_HOME}
        className="flex items-center gap-2 px-3 text-lg font-semibold tracking-tight"
      >
        <BrandMark className="size-6" />
        Impulza
      </Link>
      <nav className="flex gap-1 overflow-x-auto md:mt-8 md:flex-col">
        {LINKS.map(({ href, label, Icon }) => {
          const active = Boolean(path?.startsWith(href));
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm hover:bg-paper aria-[current=page]:bg-[#f1f1ef] aria-[current=page]:font-medium"
            >
              <Icon className="hidden size-4 sm:block" />
              {label}
              {href === "/businesses" && waiting > 0 && (
                <span
                  className="ml-auto rounded-md border border-line bg-white px-1.5 text-xs"
                  title="Waiting for you"
                >
                  {waiting}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
      {demo && (
        <p className="mt-auto hidden rounded-lg border border-line px-3 py-2 text-xs text-soft md:block">
          Demo mode: sample data, nothing is sent.
        </p>
      )}
    </aside>
  );
}

export function Sidebar() {
  const trpc = useTRPC();
  const path = usePathname();
  const stats = useQuery(trpc.stats.get.queryOptions());
  const settings = useQuery(trpc.settings.get.queryOptions());
  const counts = useAfterHydration(stats.data);
  const mode = useAfterHydration(settings.data);
  return (
    <SidebarShell path={path} waiting={counts?.waiting} demo={mode?.demo} />
  );
}
