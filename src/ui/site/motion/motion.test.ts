import { describe, expect, it } from "vitest";
import {
  currentSection,
  heroShift,
  loadAhead,
  parallaxShift,
  progressThrough,
  startReveals,
} from "@/src/ui/site/motion/motion";

const VIEWPORT = 800;

const element = (top: number) => ({
  dataset: {} as Record<string, string | undefined>,
  getBoundingClientRect: () => ({ top }),
});
type Element = ReturnType<typeof element>;

/** Stands in for IntersectionObserver: the test says what came into view. */
function watcher() {
  const watched = new Set<Element>();
  let enter: (element: Element) => void = () => {};
  return {
    watched,
    arrive: (target: Element) => enter(target),
    watch: (onEnter: (element: Element) => void) => {
      enter = onEnter;
      return {
        observe: (target: Element) => void watched.add(target),
        unobserve: (target: Element) => void watched.delete(target),
        disconnect: () => watched.clear(),
      };
    },
  };
}

describe("reveals on scroll", () => {
  it("only holds back what is still below the screen", () => {
    const seen = [element(-400), element(120)];
    const below = element(1200);
    const fake = watcher();
    startReveals([...seen, below], VIEWPORT, fake.watch);
    expect(below.dataset.revealState).toBe("waiting");
    expect([...fake.watched]).toEqual([below]);
    for (const target of seen) {
      expect(target.dataset.revealState).toBeUndefined();
    }
  });

  it("shows each one once, when it arrives", () => {
    const below = element(1200);
    const fake = watcher();
    startReveals([below], VIEWPORT, fake.watch);
    fake.arrive(below);
    expect(below.dataset.revealState).toBe("shown");
    expect(fake.watched.size).toBe(0);
  });

  it("leaves nothing hidden when it stops", () => {
    const below = [element(900), element(1500)];
    const fake = watcher();
    const stop = startReveals(below, VIEWPORT, fake.watch);
    stop();
    expect(fake.watched.size).toBe(0);
    for (const target of below) {
      expect(target.dataset.revealState).toBeUndefined();
    }
  });
});

describe("parallax", () => {
  const at = (top: number) => ({ top, height: 400 });

  it("rests when the photo is in the middle of the screen", () => {
    expect(parallaxShift(at(200), VIEWPORT, 60)).toBe(0);
  });

  it("lags behind the page, from one edge to the other", () => {
    expect(parallaxShift(at(VIEWPORT), VIEWPORT, 60)).toBe(-60);
    expect(parallaxShift(at(-400), VIEWPORT, 60)).toBe(60);
  });

  it("never travels further than asked", () => {
    expect(parallaxShift(at(5000), VIEWPORT, 60)).toBe(-60);
    expect(parallaxShift(at(-5000), VIEWPORT, 60)).toBe(60);
  });

  it("starts the opening photo at rest and slows it as the page leaves", () => {
    expect(heroShift({ top: 0, height: 800 }, 0.3)).toBe(0);
    expect(heroShift({ top: -200, height: 800 }, 0.3)).toBe(60);
    expect(heroShift({ top: -5000, height: 800 }, 0.3)).toBe(240);
    expect(heroShift({ top: 100, height: 800 }, 0.3)).toBe(0);
  });
});

describe("the line through the steps", () => {
  it("fills as the list goes up the screen, and stays within it", () => {
    const at = (top: number) => ({ top, height: 1000 });
    expect(progressThrough(at(700), VIEWPORT)).toBe(0);
    expect(progressThrough(at(20), VIEWPORT)).toBe(0.5);
    expect(progressThrough(at(-2000), VIEWPORT)).toBe(1);
  });
});

describe("the section being read", () => {
  const sections = [
    { id: "included", top: -900, bottom: -100 },
    { id: "how-it-works", top: -100, bottom: 900 },
    { id: "values", top: 1400, bottom: 2000 },
  ];

  it("is the one that holds the reading line", () => {
    expect(currentSection(sections, 120)).toBe("how-it-works");
  });

  it("is none between sections that the menu does not list", () => {
    expect(currentSection(sections, 1000)).toBeNull();
  });
});

describe("photos loaded ahead", () => {
  it("asks for a group's photos once it gets near, and only then", () => {
    const photos = [{ loading: "lazy" }, { loading: "lazy" }];
    const group = { querySelectorAll: () => photos };
    const watched = new Set<typeof group>();
    let enter: (target: typeof group) => void = () => {};
    const stop = loadAhead([group], (onEnter) => {
      enter = onEnter;
      return {
        observe: (target) => void watched.add(target),
        unobserve: (target) => void watched.delete(target),
        disconnect: () => watched.clear(),
      };
    });
    expect(photos.map((photo) => photo.loading)).toEqual(["lazy", "lazy"]);
    enter(group);
    expect(photos.map((photo) => photo.loading)).toEqual(["eager", "eager"]);
    expect(watched.size).toBe(0);
    stop();
  });
});
