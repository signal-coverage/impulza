import { Display, order } from "@/src/ui/site/landing/Display";
import { LineIcon, type IconName } from "@/src/ui/site/landing/Icons";
import { SECTION } from "@/src/ui/site/styles";

const ITEMS: { icon: IconName; title: string; text: string }[] = [
  {
    icon: "server",
    title: "El alojamiento",
    text: "Publicar los archivos en internet no está incluido.",
  },
  {
    icon: "globe",
    title: "El dominio",
    text: "O sea la dirección propia (tunegocio.com.ar).",
  },
  {
    icon: "bag",
    title: "Una tienda online",
    text: "Es una página para mostrar lo que hacés y que te contacten.",
  },
];

export function NotIncluded() {
  return (
    <section
      className={`${SECTION} grid gap-10 py-24 md:py-32 lg:grid-cols-[1fr_2.2fr] lg:items-center`}
    >
      <div>
        <Display lines={["Qué no", "incluye"]} />
        <p data-reveal="up" className="mt-5 max-w-xs text-soft">
          Para que lo sepas antes de pagar.
        </p>
      </div>
      <ul className="grid gap-4 md:grid-cols-3">
        {ITEMS.map(({ icon, title, text }, index) => (
          <li key={title} data-reveal="right" style={order(index)}>
            <div className="lift flex h-full flex-col overflow-clip rounded-lg border border-ink/20 bg-white/60">
              <div className="grid aspect-[2/1] place-items-center md:aspect-[5/4] bg-[#eadfce]">
                <LineIcon
                  name={icon}
                  className="art-object size-20 md:size-28"
                />
              </div>
              <div className="p-5">
                <h3 className="display text-3xl">{title}</h3>
                <p className="mt-2 text-sm text-soft">{text}</p>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
