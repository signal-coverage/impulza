import {
  CardContent,
  CardDescription,
  CardRoot,
  CardTitle,
} from "@heroui/react";
import {
  ADDITIONAL_SERVICES,
  type AdditionalService,
} from "@/src/domain/services";
import { Display, order } from "@/src/ui/site/landing/Display";
import { LineIcon, type IconName } from "@/src/ui/site/landing/Icons";
import { SECTION } from "@/src/ui/site/styles";

// What is not part of the page: each is quoted apart, and none has a price here.
const CARDS: Record<AdditionalService, { icon: IconName; text: string }> = {
  "Tienda online": {
    icon: "bag",
    text: "Para vender por internet, además de mostrar lo que hacés.",
  },
  Alojamiento: {
    icon: "server",
    text: "Publicamos tu página en internet y la dejamos en línea.",
  },
  "Dominio propio": {
    icon: "globe",
    text: "Una dirección con tu nombre, como tunegocio.com.ar.",
  },
  "Menú digital": {
    icon: "menu",
    text: "Tu carta o tu lista de productos, para mostrar desde el celular.",
  },
  "Código QR": {
    icon: "qr",
    text: "Para tu mostrador o tus mesas: se escanea y abre tu página o tu menú.",
  },
  "Cambios en tu página": {
    icon: "pencil",
    text: "Horarios nuevos, fotos nuevas o servicios que sumes más adelante.",
  },
};

export function Services() {
  return (
    <section className={`${SECTION} py-24 md:py-32`}>
      <div className="text-center">
        <Display lines={["Servicios", "adicionales"]} />
        <p data-reveal="up" className="mx-auto mt-5 max-w-md text-soft">
          Si tu negocio necesita algo más que la página, lo vemos. Se cotizan
          aparte, a pedido.
        </p>
      </div>
      <ul className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {ADDITIONAL_SERVICES.map((title, index) => {
          const { icon, text } = CARDS[title];
          return (
            <li key={title} data-reveal="up" style={order(index % 3)}>
              <CardRoot className="lift h-full gap-0 rounded-lg border border-ink/20 bg-white/60 p-0 shadow-none">
                <div className="grid h-36 place-items-center bg-[#eadfce]">
                  <LineIcon name={icon} className="art-object size-20" />
                </div>
                <CardContent className="gap-2 p-5">
                  <CardTitle className="display text-3xl">{title}</CardTitle>
                  <CardDescription className="text-sm text-soft">
                    {text}
                  </CardDescription>
                </CardContent>
              </CardRoot>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
