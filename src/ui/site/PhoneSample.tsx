import {
  AvatarFallback,
  AvatarRoot,
  Radio,
  RadioContent,
  RadioGroup,
} from "@heroui/react";
import { accentFor } from "@/src/render/styles";
import { order } from "@/src/ui/site/landing/Display";

// Invented businesses. `category` picks the color the same way the delivered
// site does. The styles that show one chat at a time are in public.css.
const TRADES = [
  {
    id: "panaderia",
    label: "Panadería",
    category: "panadería",
    business: "Miga de Barrio",
    chat: [
      ["client", "¡Hola! Vi la página. ¿Hacen tortas por encargo?"],
      ["business", "¡Hola! Sí, claro 🎂 ¿Para cuándo la necesitás?"],
      ["client", "Para el sábado. De chocolate, si puede ser."],
      [
        "business",
        "Anotado. Pasá mañana, elegís el relleno y te convido unas facturas.",
      ],
    ],
  },
  {
    id: "peluqueria",
    label: "Peluquería",
    category: "peluquería",
    business: "Estudio Mechón",
    chat: [
      ["client", "Hola, ¿tienen lugar hoy para un corte?"],
      ["business", "¡Hola! A la tarde me queda un hueco. ¿Te sirve?"],
      ["client", "Sí. ¿Y hacen color también?"],
      ["business", "También ✂️ Vení un ratito antes y lo charlamos."],
    ],
  },
  {
    id: "floreria",
    label: "Florería",
    category: "florería",
    business: "Pétalo Sur",
    chat: [
      ["client", "Hola, busco algo lindo para un cumpleaños 🌷"],
      [
        "business",
        "¡Qué lindo! Armamos ramos de estación. ¿Qué colores le gustan?",
      ],
      ["client", "Amarillo y blanco."],
      ["business", "Perfecto. Te mando una foto cuando esté listo."],
    ],
  },
  {
    id: "taller",
    label: "Taller mecánico",
    category: "taller mecánico",
    business: "Taller El Bulón",
    chat: [
      [
        "client",
        "Buenas, los frenos me hacen un ruido raro. ¿Lo pueden mirar?",
      ],
      ["business", "Buenas. Traelo mañana temprano y lo revisamos 🔧"],
      ["client", "¿Por dónde entro?"],
      ["business", "Por el portón azul. Preguntá por mí."],
    ],
  },
] as const;

/** One conversation, as the customer's phone shows it. */
function Screen({ trade }: { trade: (typeof TRADES)[number] }) {
  const accent = accentFor(trade.category);
  return (
    <div data-trade={trade.id} className="text-left">
      <div
        className="flex items-center gap-3 px-4 py-3 text-white"
        style={{ background: accent }}
      >
        <AvatarRoot size="sm" aria-hidden>
          <AvatarFallback
            className="bg-white font-semibold"
            style={{ color: accent }}
          >
            {trade.business.replace("Taller ", "").charAt(0)}
          </AvatarFallback>
        </AvatarRoot>
        <p className="leading-tight">
          <span className="block text-sm font-semibold">{trade.business}</span>
          <span className="text-xs text-white/85">{trade.label}</span>
        </p>
      </div>
      <div className="chat-paper px-3 pt-3 pb-4">
        <p className="mx-auto mb-3 w-fit rounded-full bg-white/90 px-3 py-0.5 text-[0.6875rem] text-soft">
          Desde el botón de la página
        </p>
        <ul
          aria-label={`Conversación con ${trade.business}`}
          className="grid min-h-[17rem] content-start gap-2 text-[0.8125rem] leading-snug"
        >
          {trade.chat.map(([from, text], index) => (
            <li
              key={text}
              className={`bubble max-w-[86%] rounded-2xl px-3 py-2 shadow-sm ${
                from === "client"
                  ? "justify-self-end rounded-tr-sm"
                  : "justify-self-start rounded-tl-sm bg-white"
              }`}
              style={{
                ...order(index),
                ...(from === "client" && {
                  background: `color-mix(in srgb, ${accent} 20%, white)`,
                }),
              }}
            >
              <span className="sr-only">
                {from === "client" ? "Cliente: " : "Negocio: "}
              </span>
              {text}
            </li>
          ))}
        </ul>
        <p
          aria-hidden
          className="mt-3 flex items-center justify-between rounded-full bg-white py-1.5 pr-1.5 pl-4 text-xs text-soft"
        >
          Escribí un mensaje
          <span
            className="grid size-7 place-items-center rounded-full text-white"
            style={{ background: accent }}
          >
            ➤
          </span>
        </p>
      </div>
    </div>
  );
}

/**
 * An example of what the button on a business's page leads to: a customer
 * writing to it. Choosing a trade changes the chat, with no script.
 */
export function PhoneSample() {
  return (
    <figure className="trade-sample grid justify-items-center gap-5">
      <div className="w-full max-w-[18.5rem] overflow-hidden rounded-[2.25rem] border-[10px] border-ink bg-white text-ink shadow-[0_30px_60px_-30px_rgb(0_0_0/0.45)]">
        {TRADES.map((trade) => (
          <Screen key={trade.id} trade={trade} />
        ))}
      </div>
      <RadioGroup
        aria-label="Ver el ejemplo con otro rubro"
        name="trade"
        defaultValue={TRADES[0].id}
        orientation="horizontal"
        className="flex flex-row flex-wrap justify-center gap-2"
      >
        {TRADES.map((trade) => (
          <Radio key={trade.id} value={trade.id} className="m-0">
            <RadioContent className="block cursor-pointer rounded-full border border-line bg-white px-3 py-1.5 text-sm text-ink has-checked:border-impulse has-checked:bg-impulse has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-white">
              {trade.label}
            </RadioContent>
          </Radio>
        ))}
      </RadioGroup>
      <figcaption className="max-w-xs text-center text-xs text-white/85">
        Conversación de ejemplo: el negocio es inventado. El botón de tu página
        abre un WhatsApp con vos.
      </figcaption>
    </figure>
  );
}
