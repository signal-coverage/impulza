/** Line drawings that draw themselves as they arrive: see `.draw`. */
const PATHS = {
  chat: "M8 9h32v24H22l-9 8v-8H8zM16 18h16M16 25h10",
  phone:
    "M15 5h18a3 3 0 0 1 3 3v32a3 3 0 0 1-3 3H15a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3zM20 10h8M18 20h12M18 26h12M18 32h7",
  pin: "M24 43S11 30 11 19a13 13 0 0 1 26 0c0 11-13 24-13 24zM24 14a5 5 0 1 0 0 10 5 5 0 0 0 0-10z",
  notes: "M11 6h26v36H11zM18 16h12M18 24h12M18 32h7",
  eye: "M4 24s7-13 20-13 20 13 20 13-7 13-20 13S4 24 4 24zM24 18a6 6 0 1 0 0 12 6 6 0 0 0 0-12z",
  card: "M5 11h38v26H5zM5 19h38M11 30h10",
  download: "M24 6v24M14 21l10 10 10-10M8 34v8h32v-8",
  server: "M8 9h32v12H8zM8 27h32v12H8zM14 15h2M14 33h2",
  globe:
    "M24 5a19 19 0 1 0 0 38 19 19 0 0 0 0-38zM5 24h38M24 5c-13 12-13 26 0 38M24 5c13 12 13 26 0 38",
  bag: "M11 16h26l3 26H8zM17 20v-8a7 7 0 0 1 14 0v8",
  menu: "M12 6h24v36H12zM18 15h12M18 23h12M18 31h12",
  qr: "M7 7h13v13H7zM28 7h13v13H28zM7 28h13v13H7zM28 28h5v5h-5zM36 36h5v5h-5zM36 28h5M28 41v-3",
  pencil: "M8 40l2-10 22-22 8 8-22 22zM28 12l8 8",
};

export type IconName = keyof typeof PATHS;

export function LineIcon({
  name,
  className = "size-12",
}: {
  name: IconName;
  className?: string;
}) {
  return (
    <svg
      aria-hidden
      data-reveal="draw"
      viewBox="0 0 48 48"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`draw shrink-0 ${className}`}
    >
      <path d={PATHS[name]} pathLength={1} />
    </svg>
  );
}
