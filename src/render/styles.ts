import type { DesignId } from "@/src/domain/design";
import { boldStyles } from "@/src/render/boldStyles";
import { editorialStyles } from "@/src/render/editorialStyles";

// Dark enough for white text on top.
const PALETTE = {
  amber: "#9a4a0b",
  red: "#a3271f",
  rose: "#a0245c",
  violet: "#5b3aa8",
  blue: "#1d4f91",
  teal: "#0f6b66",
  green: "#2f6b2a",
  slate: "#34454f",
};

const BY_KEYWORD: Array<[RegExp, string]> = [
  [/panader|confiter|cafe|bakery|coffee/, PALETTE.amber],
  [/restaur|rotiser|pizz|parrilla|comida/, PALETTE.red],
  [/peluquer|barber|estetic|belleza|spa/, PALETTE.rose],
  [/gimnasio|gym|yoga|danza/, PALETTE.violet],
  [/contad|estudio|abogad|optica|inmobil/, PALETTE.blue],
  [/veterinar|odontolog|medic|salud|farmacia|lavadero/, PALETTE.teal],
  [/florer|vivero|jardin|verduler/, PALETTE.green],
  [/ferreter|taller|mecanic|cerrajer|corralon/, PALETTE.slate],
];

/** The color comes from a fixed list: the category never reaches the CSS. */
export function accentFor(category: string): string {
  const key = category
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
  const match = BY_KEYWORD.find(([pattern]) => pattern.test(key));
  if (match) return match[1];
  const colors = Object.values(PALETTE);
  const sum = [...key].reduce((total, char) => total + char.codePointAt(0)!, 0);
  return colors[sum % colors.length];
}

export function stylesFor(
  category: string,
  design: DesignId = "CLASSIC",
): string {
  const accent = accentFor(category);
  if (design === "EDITORIAL") return editorialStyles(accent);
  if (design === "BOLD") return boldStyles(accent);
  return `:root {
  --accent: ${accent};
  --ink: #1c1b1a;
  --muted: #5d5a57;
  --line: #e7e3df;
  --paper: #ffffff;
  --tint: #f7f5f2;
}
* { box-sizing: border-box; margin: 0; padding: 0; }
body {
  font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  line-height: 1.6;
  color: var(--ink);
  background: var(--paper);
  overflow-wrap: anywhere;
}
.banner {
  background: var(--ink);
  color: #fff;
  text-align: center;
  font-size: 0.875rem;
  padding: 0.6rem 1rem;
}
.wrap { width: min(64rem, 100% - 2.5rem); margin: 0 auto; }
.hero { background: var(--accent); color: #fff; padding: 4.5rem 0; }
.hero h1 { font-size: clamp(2.2rem, 7vw, 4rem); line-height: 1.1; letter-spacing: -0.02em; }
.hero p { font-size: clamp(1.05rem, 2.5vw, 1.35rem); margin-top: 0.75rem; opacity: 0.92; }
.button {
  display: inline-block;
  margin-top: 2rem;
  padding: 0.9rem 1.6rem;
  border-radius: 999px;
  background: #fff;
  color: var(--accent);
  font-weight: 600;
  text-decoration: none;
}
.button:hover, .button:focus-visible { text-decoration: underline; }
section { padding: 3rem 0; border-bottom: 1px solid var(--line); }
h2 { font-size: 1.5rem; margin-bottom: 1rem; letter-spacing: -0.01em; }
.lead { max-width: 42rem; font-size: 1.1rem; color: var(--muted); }
.services { list-style: none; display: grid; gap: 0.75rem; grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr)); }
.services li { background: var(--tint); border-left: 4px solid var(--accent); border-radius: 8px; padding: 1rem 1.25rem; }
.photos { display: grid; gap: 0.75rem; grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr)); }
.photos img { width: 100%; height: 100%; aspect-ratio: 4 / 3; object-fit: cover; border-radius: 12px; }
.info { display: grid; gap: 2rem; grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr)); }
.info p { color: var(--muted); white-space: pre-line; }
footer { padding: 3rem 0; text-align: center; color: var(--muted); }
footer .button { margin: 0 0 1.5rem; background: var(--accent); color: #fff; }
@media (max-width: 30rem) {
  .hero { padding: 3rem 0; }
  .button { display: block; text-align: center; }
}
`;
}
