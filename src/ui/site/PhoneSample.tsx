import { accentFor } from "@/src/render/styles";

// `category` picks the color the same way the delivered site does. The styles
// that show one screen at a time are in app/globals.css.
const TRADES = [
  {
    id: "panaderia",
    label: "Panadería",
    category: "panadería",
    services: ["Pan del día", "Facturas", "Tortas por encargo"],
  },
  {
    id: "peluqueria",
    label: "Peluquería",
    category: "peluquería",
    services: ["Corte", "Color", "Peinados"],
  },
  {
    id: "floreria",
    label: "Florería",
    category: "florería",
    services: ["Ramos", "Plantas de interior", "Arreglos para eventos"],
  },
  {
    id: "taller",
    label: "Taller mecánico",
    category: "taller mecánico",
    services: ["Service", "Frenos", "Tren delantero"],
  },
];

function Screen({ trade }: { trade: (typeof TRADES)[number] }) {
  const accent = accentFor(trade.category);
  return (
    <div data-trade={trade.id} className="text-left">
      <div
        className="px-5 pt-10 pb-6 text-white"
        style={{ background: accent }}
      >
        <p className="text-3xl leading-none font-semibold tracking-tight">
          Tu negocio
        </p>
        <p className="mt-2 text-sm text-white/90">
          Una frase que cuente lo que hacés
        </p>
        <span
          className="mt-5 inline-block rounded-full bg-white px-4 py-2 text-xs font-semibold"
          style={{ color: accent }}
        >
          Escribinos por WhatsApp
        </span>
      </div>
      <div className="grid gap-4 px-5 py-5 text-xs">
        <div>
          <p className="mb-2 text-sm font-semibold">Servicios</p>
          <ul className="grid gap-1.5">
            {trade.services.map((service) => (
              <li
                key={service}
                className="rounded-md border-l-4 bg-paper px-3 py-2"
                style={{ borderColor: accent }}
              >
                {service}
              </li>
            ))}
          </ul>
        </div>
        <div className="border-t border-line pt-3">
          <p className="text-sm font-semibold">Horarios y dirección</p>
          <p className="text-soft">Donde te encuentran y cuándo.</p>
        </div>
      </div>
    </div>
  );
}

/**
 * An example of the page a business gets, in its trade's color. Choosing a
 * trade changes it, with no script.
 */
export function PhoneSample() {
  return (
    <figure className="trade-sample grid justify-items-center gap-5">
      <div className="w-full max-w-[17.5rem] overflow-hidden rounded-[2.25rem] border-[10px] border-ink bg-white text-ink shadow-[0_30px_60px_-30px_rgb(0_0_0/0.45)]">
        {TRADES.map((trade) => (
          <Screen key={trade.id} trade={trade} />
        ))}
      </div>
      <fieldset className="flex flex-wrap justify-center gap-2">
        <legend className="sr-only">Ver el ejemplo con otro rubro</legend>
        {TRADES.map((trade, index) => (
          <label key={trade.id} className="cursor-pointer">
            <input
              type="radio"
              name="trade"
              value={trade.id}
              defaultChecked={index === 0}
              className="peer sr-only"
            />
            <span className="block rounded-full border border-line bg-white px-3 py-1.5 text-sm text-ink peer-checked:border-impulse peer-checked:bg-impulse peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-white">
              {trade.label}
            </span>
          </label>
        ))}
      </fieldset>
      <figcaption className="max-w-xs text-center text-xs text-white/85">
        Ejemplo ilustrativo. El color acompaña a tu rubro y los textos son los
        de tu negocio.
      </figcaption>
    </figure>
  );
}
