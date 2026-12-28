/**
 * The privacy policy. It describes what the code does: when you change what is
 * collected, where it goes or how opting out works, change it here too and
 * move LAST_UPDATED.
 */
import { MAX_PHOTOS } from "@/src/application/clientPhotos";
import { PREVIEW_DAYS } from "@/src/application/createPreview";
import type { PublicContact } from "@/src/server/publicContact";
import { MailLink } from "@/src/ui/site/SiteFrame";

const LAST_UPDATED = "28 de diciembre de 2026";

/** Whole messages that opt a number out: see src/domain/optOut.ts. */
export const OPT_OUT_EXAMPLES = ["BAJA", "STOP", "NO GRACIAS", "NO"];

const SECTIONS = [
  ["responsible", "Quién es responsable"],
  ["data", "Qué datos usamos y de dónde salen"],
  ["purposes", "Para qué los usamos"],
  ["ai", "Respuestas con inteligencia artificial"],
  ["providers", "Con quién se comparten"],
  ["transfers", "Datos fuera de Argentina"],
  ["retention", "Cuánto tiempo los guardamos"],
  ["opt-out", "Cómo dejar de recibir mensajes"],
  ["data-deletion", "Cómo borrar tus datos"],
  ["rights", "Tus derechos"],
] as const;

type SectionId = (typeof SECTIONS)[number][0];

const LINK = "underline underline-offset-4 hover:no-underline";

function Section({
  id,
  children,
}: {
  id: SectionId;
  children: React.ReactNode;
}) {
  const title = SECTIONS.find(([section]) => section === id)![1];
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="grid scroll-mt-6 gap-4 border-t border-line pt-8"
    >
      <h2 id={`${id}-title`} className="text-2xl font-semibold tracking-tight">
        {title}
      </h2>
      {children}
    </section>
  );
}

const Items = ({ children }: { children: React.ReactNode }) => (
  <ul className="grid list-disc gap-2 pl-5">{children}</ul>
);

/** A lead-in that names what the rest of the item is about. */
const Item = ({
  term,
  children,
}: {
  term: string;
  children: React.ReactNode;
}) => (
  <li>
    <strong className="font-semibold">{term}.</strong> {children}
  </li>
);

/** How to reach us, as the end of a sentence. */
function Channel({ email }: { email?: string }) {
  return email ? (
    <>
      escribinos a <MailLink email={email} /> o respondé cualquiera de nuestros
      mensajes de WhatsApp
    </>
  ) : (
    <>respondé cualquiera de nuestros mensajes de WhatsApp</>
  );
}

export function PrivacyPolicy({ contact }: { contact: PublicContact }) {
  const { legalName, email, address } = contact;
  return (
    <article className="mx-auto grid max-w-[44rem] gap-10 px-5 py-12 leading-relaxed md:py-16">
      <header className="grid gap-4">
        <h1 className="text-4xl font-semibold tracking-tight text-balance md:text-5xl">
          Política de privacidad
        </h1>
        <p className="text-lg text-soft">
          Qué datos usa Que te vean, de dónde salen, para qué los usamos y cómo
          pedir que los corrijamos o los borremos. Vale para los negocios que
          contactamos, para quienes nos escriben y para quienes visitan este
          sitio.
        </p>
        <p className="text-sm text-soft">Última actualización: {LAST_UPDATED}.</p>
        <nav aria-label="Contenido" className="rounded-xl bg-paper p-5 text-sm">
          <ul className="grid gap-2 sm:grid-cols-2">
            {SECTIONS.map(([id, title]) => (
              <li key={id}>
                <a href={`#${id}`} className="hover:underline">
                  {title}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <Section id="responsible">
        <p>
          {legalName ? (
            <>
              El responsable de tus datos es {legalName}, que trabaja con el
              nombre Que te vean.
            </>
          ) : (
            <>El responsable de tus datos es Que te vean.</>
          )}
          {address && <> Su domicilio es {address}.</>}
        </p>
        <p>
          Para cualquier consulta sobre tus datos, <Channel email={email} />.
        </p>
      </Section>

      <Section id="data">
        <Items>
          <Item term="De la ficha pública de tu negocio en Google Maps">
            El teléfono, el nombre, la dirección y el sitio web, si tiene.
            Guardamos el teléfono, el identificador de la ficha, el rubro y la
            zona en que lo buscamos, y si conviene ofrecerte una página nueva o
            mejorar la actual. El nombre, la dirección y el enlace del sitio no
            se guardan en nuestra base: se los volvemos a consultar a Google
            cuando hacen falta.
          </Item>
          <Item term="De tu sitio web actual, si tenés uno">
            Lo analizamos con una herramienta de Google (velocidad, cómo se ve
            en el celular, si la conexión es segura) y guardamos el puntaje y
            los problemas que encontró.
          </Item>
          <Item term="De la conversación por WhatsApp">
            Tu número, los mensajes que nos mandás y los que te mandamos, con su
            fecha y su estado de envío. De los audios, videos y documentos solo
            queda anotado que mandaste uno, no guardamos el archivo.
          </Item>
          <Item term="Lo que nos contás para armar tu página">
            Nombre, descripción, servicios, horarios, dirección, número de
            contacto y hasta {MAX_PHOTOS} fotos.
          </Item>
          <Item term="Del pago">
            El monto, el estado y los números de operación que nos informa
            Mercado Pago. No vemos ni guardamos los datos de tu tarjeta.
          </Item>
          <Item term="De tu visita a este sitio">
            No usamos cookies de seguimiento ni herramientas de estadísticas. El
            servidor que aloja el sitio puede registrar datos técnicos, como la
            dirección IP, para funcionar y protegerse.
          </Item>
        </Items>
      </Section>

      <Section id="purposes">
        <Items>
          <li>Ofrecerte una página web para tu negocio.</li>
          <li>Responder tus mensajes y armar la muestra de tu página.</li>
          <li>Cobrar y entregarte el sitio.</li>
          <li>Respetar tu pedido de no recibir más mensajes.</li>
        </Items>
        <p>No vendemos tus datos.</p>
      </Section>

      <Section id="ai">
        <p>
          El primer mensaje es un texto fijo. Las respuestas que siguen las
          puede escribir un asistente de inteligencia artificial (Claude, de
          Anthropic), que también interpreta si pedís la baja o querés hablar
          con una persona, arma la muestra de tu página y genera el enlace de
          pago. A veces contesta una persona.
        </p>
        <p>
          El asistente puede equivocarse. Si algo no te cierra, pedí hablar con
          una persona. El precio lo define Que te vean, no la inteligencia
          artificial.
        </p>
      </Section>

      <Section id="providers">
        <p>
          Para dar el servicio trabajamos con estas empresas, que reciben solo
          lo que necesitan para su parte:
        </p>
        <Items>
          <Item term="Meta (WhatsApp Business Platform)">
            Envía y recibe los mensajes y las fotos. Recibe tu número y, en el
            primer mensaje, el nombre de tu negocio.
          </Item>
          <Item term="Anthropic">
            Procesa el texto de la conversación, el rubro, la zona, los
            problemas detectados en tu sitio y los datos que nos diste, para
            interpretar y redactar mensajes. No le enviamos tus fotos.
          </Item>
          <Item term="Google">
            Google Maps es la fuente de la ficha de tu negocio, y PageSpeed
            Insights recibe la dirección de tu sitio web para analizarlo.
          </Item>
          <Item term="Mercado Pago">
            Procesa el pago. De nuestra parte recibe el monto, un concepto
            genérico y un número de pedido.
          </Item>
          <Item term="Vercel">
            Guarda en un espacio privado las fotos que mandás y el archivo ZIP
            de tu sitio.
          </Item>
          <Item term="Neon">Aloja nuestra base de datos.</Item>
          <Item term="Inngest">
            Ordena tareas automáticas. Recibe identificadores internos, no tus
            mensajes.
          </Item>
          <Item term="Resend">
            Nos avisa por correo cuando algo necesita a una persona: una
            conversación, un pedido de borrado o un pago. Recibe un
            identificador interno y, si es un pago, el monto y los números de
            operación; no tus mensajes, tu número ni tu nombre.
          </Item>
        </Items>
        <p>
          También podemos entregar datos cuando una ley o una autoridad judicial
          nos obliga.
        </p>
        <p>
          La muestra y la descarga de tu página se abren con un enlace privado,
          sin contraseña: cualquiera que tenga el enlace puede verlas.
          Compartilo solo con quien quieras que las vea.
        </p>
      </Section>

      <Section id="transfers">
        <p>
          Estas empresas son internacionales y pueden procesar o guardar tus
          datos en servidores fuera de Argentina, por ejemplo en Estados Unidos.
          Las reglas de protección de datos de esos países pueden ser distintas
          de las argentinas.
        </p>
      </Section>

      <Section id="retention">
        <p>
          Guardamos los datos mientras los necesitemos para hablar con vos,
          entregarte tu sitio y cumplir obligaciones legales. Hoy no hay un
          borrado automático: si querés que los borremos, pedilo como se explica
          más abajo.
        </p>
        <p>
          El enlace de la muestra deja de funcionar a los {PREVIEW_DAYS} días,
          pero eso no borra los datos.
        </p>
      </Section>

      <Section id="opt-out">
        <p>
          Respondé con un mensaje que diga solamente{" "}
          <strong className="font-semibold">{OPT_OUT_EXAMPLES[0]}</strong>.
          También valen {OPT_OUT_EXAMPLES[1]}, {OPT_OUT_EXAMPLES[2]} o un simple{" "}
          {OPT_OUT_EXAMPLES[3]} como mensaje completo.
        </p>
        <p>
          La baja queda registrada en el momento y no te volvemos a enviar
          mensajes desde nuestro sistema, ni siquiera uno de confirmación. Para
          poder respetarlo, conservamos tu número en una lista de bajas.
        </p>
        <p>
          Si lo decís con otras palabras, el asistente intenta entenderlo, pero
          para que no falle conviene mandar solo {OPT_OUT_EXAMPLES[0]}.
        </p>
      </Section>

      <Section id="data-deletion">
        <p>
          Podés pedir que borremos tus datos cuando quieras, sin costo. Darte de
          baja solo frena los mensajes: para borrar, pedilo así:
        </p>
        <ol className="grid list-decimal gap-2 pl-5">
          <li>
            Desde el WhatsApp de tu negocio, <Channel email={email} />.
            {email && " Si usás el correo, indicá ese número de WhatsApp."}
          </li>
          <li>Escribí: “Quiero que borren mis datos”.</li>
          <li>
            Una persona de Que te vean revisa el pedido y hace el borrado a
            mano; no es automático.
          </li>
        </ol>
        <p>
          Borramos tu teléfono, la conversación, los datos y las fotos de tu
          negocio, las muestras y el archivo de tu sitio. Los enlaces dejan de
          funcionar, así que descargá antes lo que quieras conservar.
        </p>
        <p>
          Podemos conservar tu número en la lista de bajas, para no volver a
          escribirte; el identificador de la ficha de Google Maps de tu negocio,
          sin ningún otro dato tuyo, para que la búsqueda no lo vuelva a sumar;
          y los datos de un pago que las normas contables o impositivas obliguen
          a guardar. Tampoco podemos borrar lo que quede en tu propio WhatsApp
          ni lo que Meta, Mercado Pago u otras empresas conserven según sus
          propias reglas.
        </p>
      </Section>

      <Section id="rights">
        <p>
          La Ley 25.326 de Protección de los Datos Personales te da derecho a
          saber qué datos tuyos tenemos, a corregirlos, actualizarlos y a pedir
          que los suprimamos. Para ejercerlo, <Channel email={email} />. La ley
          fija 10 días corridos para responder un pedido de acceso y 5 días
          hábiles para corregir o suprimir.
        </p>
        <p>
          El titular de los datos personales tiene la facultad de ejercer el
          derecho de acceso a los mismos en forma gratuita a intervalos no
          inferiores a seis meses, salvo que se acredite un interés legítimo al
          efecto, conforme lo establecido en el artículo 14, inciso 3, de la Ley
          25.326.
        </p>
        <p>
          La Agencia de Acceso a la Información Pública, en su carácter de
          órgano de control de la Ley 25.326, tiene la atribución de atender las
          denuncias y reclamos de quienes resulten afectados en sus derechos por
          incumplimiento de las normas sobre protección de datos personales.
          Podés conocerla en{" "}
          <a href="https://www.argentina.gob.ar/aaip" className={LINK}>
            argentina.gob.ar/aaip
          </a>
          .
        </p>
        <p>
          Si cambiamos esta política, publicamos la versión nueva en esta misma
          página.
        </p>
      </Section>
    </article>
  );
}
