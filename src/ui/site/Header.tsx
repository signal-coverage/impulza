"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Brand } from "@/src/ui/site/Brand";
import { currentSection } from "@/src/ui/site/motion/motion";
import { SECTIONS } from "@/src/ui/site/sections";

/**
 * The menu reads like the page: sections in scroll order, and the one being
 * read is marked. At the top of the landing page the bar lets the opening
 * color through.
 */
export function Header() {
  const [atTop, setAtTop] = useState(true);
  const [current, setCurrent] = useState<string | null>(null);

  useEffect(() => {
    function read() {
      setAtTop(window.scrollY < 8);
      const boxes = SECTIONS.flatMap(([id]) => {
        const section = document.getElementById(id);
        if (!section) return [];
        const { top, bottom } = section.getBoundingClientRect();
        return [{ id, top, bottom }];
      });
      setCurrent(currentSection(boxes, window.innerHeight * 0.4));
    }
    read();
    window.addEventListener("scroll", read, { passive: true });
    window.addEventListener("resize", read);
    return () => {
      window.removeEventListener("scroll", read);
      window.removeEventListener("resize", read);
    };
  }, []);

  return (
    <header
      data-top={atTop || undefined}
      className="site-header sticky top-0 z-20"
    >
      {/* Without scripts the bar cannot tell that it left the top. */}
      <noscript>
        <style>{`.site-header{background:var(--color-paper)!important}.js-only{display:none!important}`}</style>
      </noscript>
      <div className="mx-auto grid h-16 max-w-[90rem] grid-cols-[1fr_auto] items-center gap-3 px-4 md:grid-cols-[1fr_auto_1fr] md:px-8">
        <div className="md:order-2">
          <Brand />
        </div>
        <nav
          aria-label="Principal"
          className="flex items-center justify-end gap-1 text-sm font-medium md:contents"
        >
          <div className="hidden items-center gap-4 md:order-1 md:flex lg:gap-6">
            {SECTIONS.map(([id, label]) => (
              <Link
                key={id}
                href={`/#${id}`}
                aria-current={current === id ? "location" : undefined}
                className="nav-link py-2"
              >
                {label}
              </Link>
            ))}
          </div>
          <Link
            href="/privacy"
            className="press justify-self-end rounded-lg bg-ink px-4 py-2 text-white md:order-3"
          >
            Privacidad
          </Link>
        </nav>
      </div>
    </header>
  );
}
