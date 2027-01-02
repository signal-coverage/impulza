/**
 * The arithmetic of the landing page's motion, kept apart from the DOM so it
 * can be tested. `ScrollMotion.tsx` wires it to the page.
 */

type Box = { top: number; height: number };

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

type Revealable = {
  dataset: Record<string, string | undefined>;
  getBoundingClientRect: () => { top: number };
};

type Watch<T> = (onEnter: (target: T) => void) => {
  observe: (target: T) => void;
  unobserve: (target: T) => void;
  disconnect: () => void;
};

/**
 * Hides what is still below the screen and shows it as it arrives. What is on
 * screen already is left alone, so nothing blinks. Returns how to undo it.
 */
export function startReveals<T extends Revealable>(
  targets: T[],
  viewportHeight: number,
  watch: Watch<T>,
): () => void {
  const watcher = watch((target) => {
    target.dataset.revealState = "shown";
    watcher.unobserve(target);
  });
  for (const target of targets) {
    if (target.getBoundingClientRect().top < viewportHeight * 0.92) continue;
    target.dataset.revealState = "waiting";
    watcher.observe(target);
  }
  return () => {
    watcher.disconnect();
    for (const target of targets) delete target.dataset.revealState;
  };
}

type Group = {
  querySelectorAll: (selector: "img") => Iterable<{ loading: string }>;
};

/**
 * Asks for each group's photos when the group gets near. The browser would not
 * do it by itself for those off to the side of a moving strip.
 */
export function loadAhead<T extends Group>(
  groups: T[],
  watch: Watch<T>,
): () => void {
  const watcher = watch((group) => {
    for (const photo of group.querySelectorAll("img")) photo.loading = "eager";
    watcher.unobserve(group);
  });
  for (const group of groups) watcher.observe(group);
  return () => watcher.disconnect();
}

/**
 * How far to move a photo inside its frame: 0 with the frame in the middle of
 * the screen, `travel` pixels either way at the edges.
 */
export function parallaxShift(
  box: Box,
  viewportHeight: number,
  travel: number,
): number {
  const fromMiddle = box.top + box.height / 2 - viewportHeight / 2;
  const reach = (viewportHeight + box.height) / 2;
  // `+ 0` turns -0 into 0.
  return Math.round(-clamp(fromMiddle / reach, -1, 1) * travel) + 0;
}

/** How far the opening photo stays behind the page as it scrolls away. */
export function heroShift(box: Box, lag: number): number {
  return Math.round(clamp(-box.top, 0, box.height) * lag) + 0;
}

/** From 0 to 1, how much of the list has passed the line it is read at. */
export function progressThrough(box: Box, viewportHeight: number): number {
  return clamp((viewportHeight * 0.65 - box.top) / box.height, 0, 1);
}

/** The listed section that holds the reading line, if one does. */
export function currentSection(
  sections: { id: string; top: number; bottom: number }[],
  line: number,
): string | null {
  return (
    sections.find(({ top, bottom }) => top <= line && line < bottom)?.id ?? null
  );
}
