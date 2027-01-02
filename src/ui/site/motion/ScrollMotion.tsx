"use client";

import { useEffect } from "react";
import {
  heroShift,
  loadAhead,
  parallaxShift,
  progressThrough,
  startReveals,
} from "@/src/ui/site/motion/motion";

const all = (selector: string) => [
  ...document.querySelectorAll<HTMLElement>(selector),
];

/** IntersectionObserver, in the shape motion.ts asks for. */
const watching =
  (rootMargin: string) => (onEnter: (target: HTMLElement) => void) => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) onEnter(entry.target as HTMLElement);
        }
      },
      { rootMargin },
    );
    return {
      observe: (target: HTMLElement) => observer.observe(target),
      unobserve: (target: HTMLElement) => observer.unobserve(target),
      disconnect: () => observer.disconnect(),
    };
  };

/** Shows each `data-reveal` element as it scrolls into view. */
function reveals() {
  if (!("IntersectionObserver" in window)) return () => {};
  return startReveals(
    all("[data-reveal]"),
    window.innerHeight,
    watching("0px 0px -5% 0px"),
  );
}

/**
 * Moves what follows the scroll position: photos inside their frames, tiles
 * that drift, and the line through the steps.
 */
function scrolling() {
  const moving = all("[data-parallax]");
  const lines = all("[data-progress]");
  let frame = 0;

  function paint() {
    frame = 0;
    const height = window.innerHeight;
    for (const element of moving) {
      const kind = element.dataset.parallax;
      // A frame holds what moves inside it. The others move themselves, so
      // their still parent is measured: else each shift would feed the next.
      const measured = kind === "frame" ? element : element.parentElement!;
      const box = measured.getBoundingClientRect();
      const travel = Number(element.dataset.travel);
      const shift =
        kind === "hero"
          ? heroShift(box, 0.35)
          : parallaxShift(box, height, travel);
      element.style.setProperty("--shift", `${shift}px`);
    }
    for (const element of lines) {
      const progress = progressThrough(element.getBoundingClientRect(), height);
      element.style.setProperty("--progress", progress.toFixed(3));
    }
  }
  const schedule = () => {
    frame ||= requestAnimationFrame(paint);
  };

  paint();
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule);
  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener("scroll", schedule);
    window.removeEventListener("resize", schedule);
    for (const element of moving) element.style.removeProperty("--shift");
    for (const element of lines) element.style.removeProperty("--progress");
  };
}

/**
 * The scroll motion of the landing page. The server sends everything visible
 * and in place; this only adds movement, and nothing for a visitor who asked
 * for less of it.
 */
export function ScrollMotion() {
  // Not motion: wanted also by a visitor who asked for less of it.
  useEffect(() => {
    if (!("IntersectionObserver" in window)) return;
    return loadAhead(all("[data-load-ahead]"), watching("150% 0px"));
  }, []);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    let stop = () => {};
    function start() {
      stop();
      stop = () => {};
      if (query.matches) return;
      const stops = [reveals(), scrolling()];
      stop = () => stops.forEach((each) => each());
    }
    start();
    query.addEventListener("change", start);
    return () => {
      query.removeEventListener("change", start);
      stop();
    };
  }, []);
  return null;
}
