"use client";

import { Spinner } from "@heroui/react";
import { useQuery } from "@tanstack/react-query";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { PANEL_HOME } from "@/src/server/access";
import { BrandMark } from "@/src/ui/BrandMark";
import { SECTIONS } from "@/src/ui/navigation";
import { useTRPC } from "@/src/ui/trpc";
import { useAfterHydration } from "@/src/ui/useAfterHydration";

/** Shows on the link that was pressed while its page is on the way. */
function LinkPending() {
  const { pending } = useLinkStatus();
  // Always the same size, so nothing moves when it appears.
  return (
    <span className="grid size-4 shrink-0 place-items-center">
      {pending && <Spinner size="sm" color="current" className="size-3.5" />}
    </span>
  );
}

const link =
  "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm whitespace-nowrap transition-colors hover:bg-paper aria-[current=page]:bg-[#f1f1ef] aria-[current=page]:font-medium";

function Section({
  section,
  path,
  waiting,
}: {
  section: (typeof SECTIONS)[number];
  path?: string;
  waiting: number;
}) {
  const { href, label, Icon, pages } = section;
  const active = Boolean(
    path && (path === href || path.startsWith(`${href}/`)),
  );

  return (
    // On a phone the pages of the current section get a row of their own.
    <div className="contents md:grid md:gap-0.5">
      <Link
        href={href}
        data-active={active}
        aria-current={active && !pages ? "page" : undefined}
        className={`${link} data-[active=true]:font-medium`}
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
        {!pages && <LinkPending />}
      </Link>
      {pages && (
        <div
          className={`${active ? "order-last flex w-full gap-1 overflow-x-auto border-t border-line pt-2" : "hidden"} md:order-none md:ml-5 md:grid md:w-auto md:gap-0.5 md:overflow-visible md:border-t-0 md:border-l md:pt-0 md:pl-2`}
        >
          {pages.map((page) => (
            <Link
              key={page.href}
              href={page.href}
              aria-current={path === page.href ? "page" : undefined}
              className={`${link} justify-between py-1.5 text-soft aria-[current=page]:text-ink`}
            >
              {page.label}
              <LinkPending />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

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
    <aside className="flex shrink-0 flex-col gap-4 border-b border-line bg-white p-4 md:sticky md:top-0 md:h-dvh md:w-56 md:overflow-y-auto md:border-r md:border-b-0 md:px-4 md:py-8">
      <Link
        href={PANEL_HOME}
        className="flex items-center gap-2 px-3 text-lg font-semibold tracking-tight"
      >
        <BrandMark className="size-6" />
        Impulza
      </Link>
      <nav
        aria-label="Panel"
        className="flex flex-wrap gap-1 md:mt-8 md:flex-col md:flex-nowrap md:gap-2"
      >
        {SECTIONS.map((section) => (
          <Section
            key={section.href}
            section={section}
            path={path}
            waiting={waiting}
          />
        ))}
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
