import { BrandMark } from "@/src/ui/BrandMark";

// How a chat with Zoe starts. An example: no real business or person in it.
const MESSAGES = [
  [
    "zoe",
    "¡Hola! 👋 Soy Zoe, la asistente virtual de Impulza. ¿Te gustaría que te mostremos una primera idea para tu negocio?",
  ],
  ["client", "Dale, quiero ver cómo queda."],
  [
    "zoe",
    "¡Buenísimo! Contame cómo se llama, qué hacés y en qué horarios atendés.",
  ],
  ["client", "Te paso todo y un par de fotos."],
  ["zoe", "Listo. Con eso armo tu muestra y te mando el enlace 👇"],
] as const;

export function ChatSample() {
  return (
    <div className="mx-auto w-full max-w-md">
      <div className="flex items-center gap-3 pb-4">
        <BrandMark className="size-10" />
        <p className="leading-tight">
          <span className="block font-semibold">Zoe</span>
          <span className="text-sm text-soft">
            Asistente virtual de Impulza
          </span>
        </p>
      </div>
      <ul className="grid gap-2 text-[0.9375rem] leading-snug">
        {MESSAGES.map(([from, text], index) => (
          <li
            key={text}
            className={`chat-bubble max-w-[85%] rounded-2xl px-4 py-2.5 shadow-[0_8px_20px_-14px_rgb(0_0_0/0.3)] ${
              from === "zoe"
                ? "justify-self-start rounded-tl-md bg-white"
                : "justify-self-end rounded-tr-md bg-ink text-white"
            }`}
            style={{ animationDelay: `${index * 450}ms` }}
          >
            <span className="sr-only">
              {from === "zoe" ? "Zoe: " : "Cliente: "}
            </span>
            {text}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-soft">Ejemplo de conversación.</p>
    </div>
  );
}
