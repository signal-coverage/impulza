import { BrandMark } from "@/src/ui/BrandMark";
import { Marquee } from "@/src/ui/site/landing/Marquee";

const ITEMS = [
  "Tu nombre",
  "Tus servicios",
  "Tus horarios",
  "Tu dirección",
  "Tus fotos",
  "Botón de WhatsApp",
  "Se ve en el celular",
  "Archivos en ZIP",
];

export function Ticker() {
  return (
    <Marquee
      label="En tu página"
      seconds={28}
      pauses
      className="bg-impulse py-4"
    >
      {() =>
        ITEMS.map((item) => (
          <li key={item} className="display flex items-center gap-4 text-2xl">
            <BrandMark className="size-6 rounded-md outline-2 outline-ink" />
            {item}
          </li>
        ))
      }
    </Marquee>
  );
}
