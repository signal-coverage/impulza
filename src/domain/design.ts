/** The looks a generated client website can take, and who gets which. */
export const DESIGN_IDS = ["CLASSIC", "EDITORIAL", "BOLD"] as const;

export type DesignId = (typeof DESIGN_IDS)[number];

export const DESIGN_LABELS: Record<DesignId, string> = {
  CLASSIC: "Classic",
  EDITORIAL: "Editorial",
  BOLD: "Bold",
};

const BY_CATEGORY: Array<[RegExp, DesignId]> = [
  [
    /gimnasio|gym|mecanic|taller|ferreter|cerrajer|corralon|gomeria|lavadero|barber|pizz|parrilla|rotiser|hamburg|moto|bicicl|tatu/,
    "BOLD",
  ],
  [
    /flor|vivero|jardin|panader|confiter|cafe|bakery|coffee|peluquer|estetic|belleza|\bspa\b|yoga|optica|deco|libreria|muebl|boutique|indumentaria/,
    "EDITORIAL",
  ],
];

export function designFor(category: string): DesignId {
  const key = category
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
  return BY_CATEGORY.find(([pattern]) => pattern.test(key))?.[1] ?? "CLASSIC";
}

/**
 * The owner's choice, or else what the client was already shown, so it does not
 * change on its own, or else the pick by category. `previous` is the data of
 * the last preview, which has no design when it was made before there was one.
 */
export function designForPreview(
  business: { category: string; design?: DesignId },
  previous?: { design?: DesignId },
): DesignId {
  if (business.design) return business.design;
  if (previous) return previous.design ?? "CLASSIC";
  return designFor(business.category);
}
