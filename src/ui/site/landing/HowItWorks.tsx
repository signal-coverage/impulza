import Image, { type StaticImageData } from "next/image";
import { PREVIEW_DAYS } from "@/src/application/createPreview";
import { Display, order } from "@/src/ui/site/landing/Display";
import { LineIcon, type IconName } from "@/src/ui/site/landing/Icons";
import cafe from "@/src/ui/site/photos/cafe-phone-call.jpg";
import baker from "@/src/ui/site/photos/baker-at-counter.jpg";
import goodNews from "@/src/ui/site/photos/good-news-on-phone.jpg";
import laptop from "@/src/ui/site/photos/laptop-at-bar.jpg";
import paying from "@/src/ui/site/photos/paying-by-phone.jpg";
import { SECTION } from "@/src/ui/site/styles";

/* The small drawings beside each step's photo. */

const ChatMock = () => (
  <span className="grid w-full gap-2 p-3">
    <span className="h-7 w-4/5 rounded-xl rounded-tl-sm bg-white" />
    <span className="h-7 w-3/5 justify-self-end rounded-xl rounded-tr-sm bg-ink" />
    <span className="h-7 w-2/3 rounded-xl rounded-tl-sm bg-white" />
  </span>
);

const ListMock = () => (
  <span className="grid w-full gap-2 p-3">
    {[0, 1, 2, 3].map((row) => (
      <span
        key={row}
        className="flex h-6 items-center justify-end rounded bg-white px-2"
      >
        <span className="size-2.5 rounded-full bg-impulse" />
      </span>
    ))}
  </span>
);

const PageMock = () => (
  <span className="grid w-3/5 content-start gap-1.5 self-end rounded-t-2xl border-4 border-b-0 border-ink bg-white p-2 pb-5">
    <span className="h-10 rounded-lg bg-impulse" />
    <span className="h-2 w-3/4 rounded-full bg-ink" />
    <span className="h-5 rounded-full bg-ink" />
    <span className="h-7 rounded-md bg-mist" />
  </span>
);

const PayMock = () => (
  <span className="grid w-4/5 gap-2 rounded-xl bg-white p-3 text-center shadow-md">
    <span className="text-xs font-semibold">Un solo pago</span>
    <span className="h-2 rounded-full bg-ink/15" />
    <span className="rounded-lg bg-ink py-2 text-xs font-semibold text-white">
      Mercado Pago
    </span>
  </span>
);

const ZipMock = () => (
  <span className="grid size-20 place-items-center rounded-xl bg-white font-display text-2xl font-extrabold shadow-md">
    ZIP
  </span>
);

// The order in which things really happen, hence the numbers.
const STEPS: {
  title: string;
  text: string;
  icon: IconName;
  photo: StaticImageData;
  alt: string;
  Mock: () => React.ReactNode;
}[] = [
  {
    title: "Te escribimos por WhatsApp",
    text: "Encontramos tu negocio en la ficha pública de Google Maps y Zoe te pregunta si querés ver una primera idea.",
    icon: "chat",
    photo: cafe,
    alt: "A person on a phone call at a café table with a laptop",
    Mock: ChatMock,
  },
  {
    title: "Le contás de tu negocio",
    text: "El nombre, lo que hacés, los horarios, la dirección y, si querés, algunas fotos.",
    icon: "notes",
    photo: baker,
    alt: "A smiling person in an apron behind a bakery counter full of bread",
    Mock: ListMock,
  },
  {
    title: "Mirás la propuesta",
    text: `Te mandamos un enlace privado con la muestra de tu página y pedís los cambios que quieras. El enlace dura ${PREVIEW_DAYS} días.`,
    icon: "eye",
    photo: laptop,
    alt: "A person looking at a laptop on a curved wooden café bar",
    Mock: PageMock,
  },
  {
    title: "Si te gusta, pagás",
    text: "Un solo pago, por Mercado Pago. Ves el monto antes de pagar.",
    icon: "card",
    photo: paying,
    alt: "A smiling person in a striped sweater paying with a phone at a shop counter",
    Mock: PayMock,
  },
  {
    title: "Descargás tu sitio",
    text: "Cuando se acredita el pago, te mandamos un enlace privado para bajar los archivos de tu página en un ZIP.",
    icon: "download",
    photo: goodNews,
    alt: "A person in a red shirt looking delighted at a phone, one fist raised",
    Mock: ZipMock,
  },
];

/** The first step when the page has a button to write to Zoe. */
const EITHER_WAY = {
  title: "Empezamos por WhatsApp",
  text: "Escribile a Zoe desde esta página. O, si encontramos tu negocio en la ficha pública de Google Maps, te escribe ella y te pregunta si querés ver una primera idea.",
};

export function HowItWorks({ clientsWrite }: { clientsWrite: boolean }) {
  const steps = clientsWrite
    ? [{ ...STEPS[0], ...EITHER_WAY }, ...STEPS.slice(1)]
    : STEPS;
  return (
    <section id="how-it-works" className={`anchor ${SECTION} py-24 md:py-32`}>
      <div className="text-center">
        <Display lines={["Cómo funciona"]} />
        <p data-reveal="up" className="mx-auto mt-5 max-w-md text-soft">
          {clientsWrite
            ? "Del primer mensaje a tu sitio, en cinco pasos."
            : "Del primer mensaje de Zoe a tu sitio, en cinco pasos."}
        </p>
      </div>

      <ol aria-label="Pasos" data-progress className="steps mt-16">
        {steps.map(({ title, text, icon, photo, alt, Mock }, index) => (
          <li key={title} className="step">
            <span aria-hidden data-reveal="pop" className="step-number">
              {index + 1}
            </span>
            <LineIcon name={icon} className="step-icon size-16" />
            <div className="step-shots">
              <div data-reveal="curtain">
                <div className="zoom h-full overflow-clip rounded-lg">
                  <Image
                    src={photo}
                    alt={alt}
                    lang="en"
                    placeholder="blur"
                    sizes="(min-width: 48rem) 14rem, 45vw"
                    className="h-full w-full object-cover"
                  />
                </div>
              </div>
              <div aria-hidden data-reveal="curtain" style={order(2)}>
                <div className="grid h-full place-items-center overflow-clip rounded-lg bg-[#eadfce]">
                  <Mock />
                </div>
              </div>
            </div>
            <div data-reveal="right" style={order(2)} className="step-text">
              <h3 className="display text-3xl md:text-4xl">{title}</h3>
              <p className="mt-3 max-w-sm text-soft">{text}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
