/** The accent comes from the fixed list in styles.ts, dark enough for white. */
export function boldStyles(accent: string): string {
  return `:root {
  --accent: ${accent};
  --glow: #fff;
  --ink: #f5f4f0;
  --muted: #bdbbb5;
  --night: #121212;
  --panel: #1f1f1e;
  --tall: "Arial Narrow", "Roboto Condensed", "Liberation Sans Narrow", sans-serif-condensed, "Helvetica Neue", sans-serif;
}
@supports (color: color-mix(in srgb, red, blue)) {
  :root { --glow: color-mix(in srgb, var(--accent) 40%, white); }
}
* { box-sizing: border-box; margin: 0; padding: 0; }
body {
  font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  line-height: 1.55;
  color: var(--ink);
  background: var(--night);
  overflow-wrap: anywhere;
}
h1, h2 { font-family: var(--tall); font-stretch: condensed; font-weight: 800; text-transform: uppercase; }
.banner { background: #fff; color: #121212; text-align: center; font-size: 0.875rem; padding: 0.6rem 1rem; }
.wrap { width: min(70rem, 100% - 2.5rem); margin: 0 auto; }
.poster { background: var(--accent); color: #fff; padding: 6rem 0 4rem; border-bottom: 0.75rem solid #fff; }
.poster h1 { font-size: clamp(3rem, 13vw, 8.5rem); line-height: 0.92; letter-spacing: -0.01em; text-wrap: balance; }
.poster p { font-size: clamp(1.15rem, 3vw, 1.6rem); font-weight: 600; margin-top: 1.5rem; max-width: 36rem; }
.button {
  display: inline-block;
  margin-top: 2.25rem;
  padding: 1.05rem 1.8rem;
  border-radius: 0.25rem;
  background: #fff;
  color: #121212;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.02em;
  text-decoration: none;
  box-shadow: 0.35rem 0.35rem 0 #121212;
}
.button:hover, .button:focus-visible { text-decoration: underline; }
section { padding-top: 4rem; padding-bottom: 4rem; }
h2 { font-size: clamp(2rem, 6vw, 3.25rem); line-height: 1; margin-bottom: 1.75rem; }
h2::after { content: ""; display: block; width: 3.5rem; height: 0.4rem; margin-top: 0.75rem; background: var(--glow); }
.tiles { list-style: none; counter-reset: tile; display: grid; gap: 0.75rem; grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr)); }
.tiles li { counter-increment: tile; background: var(--panel); padding: 1.5rem; min-height: 9rem; display: flex; flex-direction: column; justify-content: space-between; gap: 1.5rem; font-size: 1.25rem; font-weight: 700; line-height: 1.3; }
.tiles li::before { content: counter(tile); font-family: var(--tall); font-size: 2.5rem; line-height: 1; color: var(--glow); }
.statement { background: var(--ink); color: #121212; }
.statement h2::after { background: var(--accent); }
.statement p { font-size: clamp(1.35rem, 3.5vw, 2.1rem); font-weight: 600; line-height: 1.35; max-width: 48rem; }
.mosaic { display: grid; gap: 0.5rem; grid-template-columns: repeat(auto-fit, minmax(17rem, 1fr)); }
.mosaic img { width: 100%; height: 100%; aspect-ratio: 4 / 5; object-fit: cover; }
.facts { display: grid; gap: 2.5rem; grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr)); }
.facts h2 { font-size: 1.75rem; }
.facts p { font-size: 1.2rem; color: var(--muted); white-space: pre-line; }
footer { background: var(--accent); color: #fff; padding: 4rem 0; }
footer p { font-family: var(--tall); font-stretch: condensed; font-weight: 800; text-transform: uppercase; font-size: clamp(2rem, 7vw, 4rem); line-height: 1; }
@media (max-width: 30rem) {
  .poster { padding: 3.5rem 0 2.5rem; }
  section { padding-top: 2.75rem; padding-bottom: 2.75rem; }
  .tiles li { min-height: 0; }
  .mosaic img { aspect-ratio: 4 / 3; }
  .button { display: block; text-align: center; }
}
`;
}
