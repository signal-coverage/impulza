import { PREVIEW_DAYS } from "@/src/application/createPreview";
import { HEADING, SECTION } from "@/src/ui/site/styles";

// The order in which things really happen, hence the numbers.
const STEPS = [
  [
    "Te escribimos por WhatsApp",
    "Encontramos tu negocio en la ficha pública de Google Maps y Zoe te pregunta si querés ver una primera idea.",
  ],
  [
    "Le contás de tu negocio",
    "El nombre, lo que hacés, los horarios, la dirección y, si querés, algunas fotos.",
  ],
  [
    "Mirás la propuesta",
    `Te mandamos un enlace privado con la muestra de tu página y pedís los cambios que quieras. El enlace dura ${PREVIEW_DAYS} días.`,
  ],
  [
    "Si te gusta, pagás",
    "Un solo pago, por Mercado Pago. Ves el monto antes de pagar.",
  ],
  [
    "Descargás tu sitio",
    "Cuando se acredita el pago, te mandamos un enlace privado para bajar los archivos de tu página en un ZIP.",
  ],
];

/** Each step a bar higher than the one before. */
function Rise() {
  return (
    <div aria-hidden className="flex h-40 items-end gap-2 md:h-64 md:gap-3">
      {STEPS.map(([title], index) => (
        <span
          key={title}
          className="rise-bar flex-1 rounded-t-full bg-impulse"
          style={{
            height: `${(index + 1) * (100 / STEPS.length)}%`,
            opacity: 0.35 + index * 0.1625,
          }}
        />
      ))}
    </div>
  );
}

/** An accordion made of native disclosures: it needs no script. */
export function HowItWorks() {
  return (
    <section id="how-it-works" className={`${SECTION} pt-24 md:pt-36`}>
      <div className="grid gap-8 rounded-[2rem] bg-ink p-3 pt-8 text-white md:rounded-[2.5rem] md:p-6 lg:grid-cols-[1fr_1.15fr] lg:gap-12">
        <div className="flex flex-col justify-between gap-10 px-3 md:p-6">
          <Rise />
          <h2 className={HEADING}>Cómo funciona</h2>
        </div>
        <div className="rounded-3xl bg-white px-4 py-2 text-ink md:px-8">
          {STEPS.map(([title, text], index) => (
            <details
              key={title}
              name="how"
              open={index === 0}
              className="group border-t border-line first:border-t-0"
            >
              <summary className="flex cursor-pointer list-none items-center gap-4 py-5 [&::-webkit-details-marker]:hidden">
                <span className="w-8 shrink-0 font-display text-lg text-ember tabular-nums">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <h3 className="flex-1 text-lg font-medium md:text-xl">
                  {title}
                </h3>
                <span aria-hidden className="relative size-4 shrink-0">
                  <span className="absolute inset-x-0 top-[7px] h-0.5 bg-ink" />
                  <span className="absolute inset-y-0 left-[7px] w-0.5 bg-ink transition-transform group-open:scale-y-0 motion-reduce:transition-none" />
                </span>
              </summary>
              <p className="pb-6 pl-12 text-soft">{text}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
