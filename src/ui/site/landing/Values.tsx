import { Display, order } from "@/src/ui/site/landing/Display";
import { SECTION } from "@/src/ui/site/styles";

// Each one is something the product really does: change them together.
const VALUES = [
  [
    "Primero mirás, después decidís",
    "Ves cómo queda tu página antes de pagar un peso. Si no te convence, no pasa nada.",
  ],
  [
    "Las cosas claras",
    "Te decimos qué incluye la página y qué se cotiza aparte. Por la página es un solo pago y ves el monto antes de hacerlo.",
  ],
  [
    "En tu página no hay inventos",
    "Va lo que vos nos contás: ni reseñas, ni premios, ni servicios que no tenés.",
  ],
  [
    "Sabés con quién hablás",
    "Zoe es una asistente virtual y no se hace pasar por una persona. Si querés hablar con una, pedilo.",
  ],
  [
    "Un no es un no",
    "Respondé BAJA: te saludamos y no te volvemos a escribir. Sin insistir y sin vueltas.",
  ],
  [
    "Tus datos no se venden",
    "Los usamos para armar y entregarte tu página. Podés pedir que los borremos cuando quieras.",
  ],
];

export function Values() {
  return (
    <section id="values" className={`anchor ${SECTION} py-24 md:py-32`}>
      <Display lines={["En qué creemos"]} className="text-center" />
      <ul className="mt-14 grid gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
        {VALUES.map(([title, text], index) => (
          <li key={title} data-reveal="up" style={order(index % 3)}>
            <div className="value h-full px-6">
              <h3 className="display text-4xl">{title}</h3>
              <p className="mt-4 text-soft">{text}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
