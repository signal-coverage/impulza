/** The accent comes from the fixed list in styles.ts. */
export function editorialStyles(accent: string): string {
  return `:root {
  --accent: ${accent};
  --ink: #231f1b;
  --muted: #625b53;
  --line: #ddd3c4;
  --paper: #fbf7f0;
  --serif: "Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, "Noto Serif", serif;
}
* { box-sizing: border-box; margin: 0; padding: 0; }
body {
  font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  line-height: 1.65;
  color: var(--ink);
  background: var(--paper);
  overflow-wrap: anywhere;
}
h1, h2, h3 { font-family: var(--serif); font-weight: 400; }
.banner { background: var(--ink); color: #fff; text-align: center; font-size: 0.875rem; padding: 0.6rem 1rem; }
.wrap { width: min(62rem, 100% - 2.5rem); margin: 0 auto; }
.masthead { text-align: center; padding: 1rem 0 0; }
.masthead .wrap { border-top: 3px double var(--ink); border-bottom: 3px double var(--ink); padding: 4rem 0; }
.masthead h1 { font-size: clamp(2.6rem, 9vw, 5.5rem); line-height: 1.05; letter-spacing: -0.015em; text-wrap: balance; }
.tagline { font-family: var(--serif); font-style: italic; font-size: clamp(1.15rem, 3vw, 1.55rem); color: var(--accent); margin: 1.25rem auto 0; max-width: 34rem; }
.button {
  display: inline-block;
  margin-top: 2.25rem;
  padding: 0.95rem 2rem;
  border-radius: 2px;
  background: var(--accent);
  color: #fff;
  font-size: 0.95rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-decoration: none;
}
.button:hover, .button:focus-visible { text-decoration: underline; }
section { display: grid; grid-template-columns: 13rem minmax(0, 1fr); gap: 2rem; padding: 3.5rem 0; border-bottom: 1px solid var(--line); }
h2 { font-size: 1.05rem; font-style: italic; color: var(--accent); border-top: 1px solid var(--accent); padding-top: 0.6rem; align-self: start; }
.lead { font-family: var(--serif); font-size: clamp(1.25rem, 2.6vw, 1.6rem); line-height: 1.55; }
.lead::first-letter { float: left; font-size: 3.4em; line-height: 0.9; padding: 0.06em 0.12em 0 0; color: var(--accent); }
.menu { list-style: none; counter-reset: item; }
.menu li { counter-increment: item; display: flex; align-items: baseline; gap: 1.25rem; font-family: var(--serif); font-size: 1.3rem; padding: 1rem 0; border-bottom: 1px dotted var(--line); }
.menu li:first-child { padding-top: 0; }
.menu li:last-child { border-bottom: 0; padding-bottom: 0; }
.menu li::before { content: counter(item, decimal-leading-zero); font-size: 0.85rem; color: var(--accent); font-variant-numeric: tabular-nums; }
.gallery { display: grid; gap: 1rem; grid-template-columns: repeat(2, minmax(0, 1fr)); }
.gallery img { width: 100%; height: 100%; aspect-ratio: 1; object-fit: cover; border: 1px solid var(--line); background: #fff; padding: 0.5rem; }
.gallery img:first-child { grid-column: 1 / -1; aspect-ratio: 16 / 9; }
.details { display: grid; gap: 2rem; grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr)); }
h3 { font-size: 1.3rem; margin-bottom: 0.35rem; }
.details p { color: var(--muted); white-space: pre-line; }
footer { text-align: center; padding: 4rem 0; }
.signature { font-family: var(--serif); font-style: italic; font-size: 1.6rem; }
footer .button { margin-top: 1.5rem; }
@media (max-width: 40rem) {
  .masthead .wrap { padding: 2.75rem 0; }
  section { grid-template-columns: minmax(0, 1fr); gap: 1.25rem; padding: 2.5rem 0; }
  h2 { justify-self: start; }
  .button { display: block; text-align: center; }
}
`;
}
