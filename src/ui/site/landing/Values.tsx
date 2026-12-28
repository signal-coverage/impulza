import { HEADING, SECTION } from "@/src/ui/site/styles";

// Each one is something the product really does: change them together.
const VALUES = [
  [
    "Primero mirás, después decidís",
    "Ves cómo queda tu página antes de pagar un peso. Si no te convence, no pasa nada.",
  ],
  [
    "Las cosas claras",
    "Te decimos qué incluye y qué no. Es un solo pago y ves el monto antes de hacerlo.",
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
    "Respondé BAJA y no te volvemos a escribir. Sin insistir y sin vueltas.",
  ],
  [
    "Tus datos no se venden",
    "Los usamos para armar y entregarte tu página. Podés pedir que los borremos cuando quieras.",
  ],
];

export function Values() {
  return (
    <section id="values" className={`${SECTION} pt-24 md:pt-36`}>
      <div className="rounded-[2rem] bg-mist p-3 md:rounded-[2.5rem] md:p-6">
        <div className="rounded-3xl bg-white p-6 md:p-12">
          <h2 className={`${HEADING} max-w-2xl`}>En qué creemos</h2>
          <ul className="mt-10 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {VALUES.map(([title, text]) => (
              <li key={title} className="border-t-2 border-impulse pt-5">
                <h3 className="font-display text-2xl leading-tight font-semibold tracking-tight text-balance">
                  {title}
                </h3>
                <p className="mt-3 text-soft">{text}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
