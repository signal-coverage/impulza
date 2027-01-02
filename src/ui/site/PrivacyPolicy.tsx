/**
 * The privacy policy. It describes what the code does: when you change what is
 * collected, where it goes or how opting out works, change it here too and
 * move LAST_UPDATED.
 */
import { MAX_PHOTOS } from "@/src/application/clientPhotos";
import { PREVIEW_DAYS } from "@/src/application/createPreview";
import type { PublicContact } from "@/src/server/publicContact";
import { MailLink } from "@/src/ui/site/SiteFrame";
import { TEXT_LINK } from "@/src/ui/site/styles";

const LAST_UPDATED = "2 de enero de 2027";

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
      className="grid scroll-mt-28 gap-4 border-t border-line pt-10"
    >
      <h2
        id={`${id}-title`}
        className="font-display text-3xl leading-tight font-semibold tracking-tight"
      >
        {title}
      </h2>
      {children}
    </section>
  );
}

const Items = ({ children }: { children: React.ReactNode }) => (
  <ul className="grid list-disc gap-2 pl-5 marker:text-impulse">{children}</ul>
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
    <article className="mx-auto grid max-w-[46rem] gap-12 px-5 pt-14 leading-relaxed md:pt-24">
      <header className="grid gap-4">
        <h1 className="font-display text-[clamp(2.75rem,9vw,5.5rem)] leading-[0.95] font-semibold tracking-[-0.04em] text-balance">
          Política de privacidad
        </h1>
        <p className="text-lg text-soft">
          Qué datos usa Impulza, de dónde salen, para qué los usamos y cómo
          pedir que los corrijamos o los borremos. Vale para los negocios que
          contactamos, para quienes nos escriben y para quienes visitan este
          sitio.
        </p>
        <p className="text-sm text-soft">
          Última actualización: {LAST_UPDATED}.
        </p>
        <nav aria-label="Contenido" className="rounded-3xl bg-mist p-6 text-sm">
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
              nombre Impulza.
            </>
          ) : (
            <>El responsable de tus datos es Impulza.</>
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
          <Item term="Si nos escribís vos primero">
            Guardamos tu número, los mensajes y lo que nos cuentes de tu
            negocio, como el rubro y la zona. En ese caso no buscamos tu ficha
            en Google Maps.
          </Item>
          <Item term="De tu sitio web actual, si tenés uno">
            Lo analizamos con una herramienta de Google (velocidad, cómo se ve
            en el celular, si la conexión es segura) y guardamos el puntaje y
            los problemas que encontró.
          </Item>
          <Item term="De la conversación por WhatsApp">
            Tu número, los mensajes que nos mandás y los que te mandamos, con su
            fecha y su estado de envío. De los audios, videos, documentos y
            otros envíos solo queda anotado que mandaste uno, no guardamos el
            archivo.
          </Item>
          <Item term="Lo que nos contás para armar tu página">
            Nombre, descripción, servicios, horarios, dirección, número de
            contacto y hasta {MAX_PHOTOS} fotos. Vos elegís qué contarnos, pero
            sin el nombre del negocio no podemos armar la muestra.
          </Item>
          <Item term="Del pago">
            El monto, el estado y los números de operación que nos informa
            Mercado Pago, también si después hay una devolución o un
            desconocimiento del pago. No vemos ni guardamos los datos de tu
            tarjeta.
          </Item>
          <Item term="Tu correo electrónico">
            Antes de pasarte el link de pago te lo pedimos una vez. Es opcional:
            si no nos lo das, la compra sigue igual.
          </Item>
          <Item term="De tu visita a este sitio">
            No usamos cookies de seguimiento ni herramientas de estadísticas. El
            servidor que aloja el sitio puede registrar datos técnicos, como la
            dirección IP, para funcionar y protegerse.
          </Item>
          <Item term="Registros técnicos del sistema">
            Para detectar fallas anotamos identificadores internos, errores y,
            cuando una conversación pasa a una persona, una nota breve del
            motivo.
          </Item>
        </Items>
      </Section>

      <Section id="purposes">
        <Items>
          <li>Ofrecerte una página web para tu negocio.</li>
          <li>Responder tus mensajes y armar la muestra de tu página.</li>
          <li>Cobrar y entregarte el sitio.</li>
          <li>Respetar tu pedido de no recibir más mensajes.</li>
          <li>Avisarnos cuando algo necesita a una persona.</li>
          <li>Cuidar el servicio de fallas y abusos.</li>
        </Items>
        <p>Cuándo te escribimos sin que nos hayas escrito recién:</p>
        <Items>
          <li>el primer mensaje, para presentarnos y ofrecerte la página;</li>
          <li>
            si no respondés, podemos mandarte un solo mensaje de seguimiento
            unos días después;
          </li>
          <li>
            si habías respondido y la conversación quedó a medias, podemos
            mandarte un mensaje para retomar la charla, una sola vez hasta que
            vuelvas a escribirnos.
          </li>
        </Items>
        <p>
          Para que no te lleguen más, alcanza con{" "}
          <a href="#opt-out" className={TEXT_LINK}>
            pedir la baja
          </a>
          .
        </p>
        <p>No vendemos tus datos.</p>
      </Section>

      <Section id="ai">
        <p>
          Zoe es la asistente virtual de Impulza. Funciona con inteligencia
          artificial (Claude, de Anthropic; GPT, de OpenAI; o Gemini, de Google,
          según cómo esté configurada) y no es una persona.
        </p>
        <p>
          Cuando te escribimos nosotros, el primer mensaje es un texto fijo que
          la presenta, igual que los de seguimiento y los que retoman la charla.
          Si nos escribís vos primero, te contesta ella desde el comienzo. Las
          respuestas en la conversación las puede escribir Zoe, que también
          interpreta si pedís la baja o querés hablar con una persona, arma la
          muestra de tu página y genera el enlace de pago. Algunos avisos, como
          el de la entrega, son textos fijos. A veces contesta una persona.
        </p>
        <p>
          Zoe deja de contestar y la conversación queda para una persona cuando:
        </p>
        <Items>
          <li>pedís hablar con una persona, o ella no puede resolver algo;</li>
          <li>pedís que borremos tus datos;</li>
          <li>llegan demasiados mensajes en poco tiempo;</li>
          <li>
            se insiste con temas que no tienen que ver con tu página, después de
            un aviso fijo.
          </li>
        </Items>
        <p>
          Si algo falla y no podemos responderte, avisamos a una persona y Zoe
          vuelve a intentarlo, por ejemplo cuando nos escribís de nuevo.
        </p>
        <p>
          Los mensajes y las conversaciones muy largas se recortan antes de que
          los lea.
        </p>
        <p>
          Zoe puede equivocarse. Si algo no te cierra, pedí hablar con una
          persona. El precio lo define Impulza, no la inteligencia artificial.
        </p>
      </Section>

      <Section id="providers">
        <p>
          Para dar el servicio trabajamos con estas empresas, que reciben solo
          lo que necesitan para su parte:
        </p>
        <Items>
          <Item term="Meta (WhatsApp Business Platform)">
            Envía y recibe los mensajes y las fotos. Recibe tu número, lo que se
            escribe en la conversación y, en los mensajes fijos, el nombre de tu
            negocio.
          </Item>
          <Item term="Anthropic, OpenAI o Google">
            El que esté configurado para escribir las respuestas. Procesa el
            texto de la conversación, el rubro, la zona, los problemas
            detectados en tu sitio y los datos que nos diste, para interpretar y
            redactar mensajes. No le enviamos tus fotos.
          </Item>
          <Item term="Google">
            Google Maps es la fuente de la ficha de tu negocio, y PageSpeed
            Insights recibe la dirección de tu sitio web para analizarlo.
          </Item>
          <Item term="Mercado Pago">
            Procesa el pago. De nuestra parte recibe el monto, un concepto
            genérico, un número de pedido y tu correo electrónico, si nos lo
            diste; si no, una dirección armada con el número de pedido, que no
            es tuya. Lo que cargás al pagar lo recibe directamente Mercado Pago.
          </Item>
          <Item term="Vercel">
            Aloja este sitio y el sistema, así que por sus servidores pasan los
            mensajes y quedan los registros técnicos. También guarda, en un
            espacio privado, las fotos que mandás y el archivo ZIP de tu sitio.
          </Item>
          <Item term="Neon">
            Aloja nuestra base de datos, con la conversación y los datos de tu
            negocio.
          </Item>
          <Item term="Inngest">
            Ordena tareas automáticas. Recibe identificadores internos, no tus
            mensajes.
          </Item>
          <Item term="Resend">
            Nos avisa por correo cuando algo necesita a una persona: una
            conversación, una respuesta que no se pudo enviar, un pedido de
            borrado o un pago. Recibe un enlace al panel con un identificador
            interno y, si es un pago, el monto y los números de operación; no
            tus mensajes, tu número ni tu nombre.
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
          pero eso no borra los datos. El enlace de descarga no vence: funciona
          hasta que borremos tus datos.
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
          Hay una sola excepción: si te preguntamos por tu mail antes del pago y
          respondés solamente «no» o «no gracias», entendemos que preferís no
          darlo, y no es una baja. Para darte de baja en ese momento, mandá{" "}
          {OPT_OUT_EXAMPLES[0]}.
        </p>
        <p>
          La baja queda registrada en el momento. Te mandamos un único mensaje
          de despedida y no te volvemos a escribir por nuestra cuenta. Para
          poder respetarlo, conservamos tu número en una lista de bajas.
        </p>
        <p>
          Si más adelante nos escribís, Zoe te contesta esa conversación. La
          baja sigue vigente: no vas a recibir de nuevo la presentación,
          seguimientos ni mensajes para retomar la charla.
        </p>
        <p>
          Si lo decís con otras palabras, Zoe intenta entenderlo, pero para que
          no falle conviene mandar solo {OPT_OUT_EXAMPLES[0]}.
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
            Ese mensaje no recibe respuesta de Zoe: una persona de Impulza
            revisa el pedido y hace el borrado a mano. Si además pedís la baja
            en el mismo mensaje, te llega solo la despedida.
          </li>
        </ol>
        <p>
          Borramos tu teléfono, tu correo electrónico, la conversación, los
          datos y las fotos de tu negocio, el análisis de tu sitio, las muestras
          y el archivo de tu página. Los enlaces dejan de funcionar, así que
          descargá antes lo que quieras conservar.
        </p>
        <p>Esto es lo que conservamos:</p>
        <Items>
          <li>tu número en la lista de bajas, para no volver a escribirte;</li>
          <li>
            el identificador de la ficha de Google Maps de tu negocio, sin tu
            nombre, tu teléfono ni tus mensajes, para que la búsqueda no lo
            vuelva a sumar;
          </li>
          <li>
            el monto, el estado y los números de operación de los pedidos de
            pago que ya te habíamos enviado, hayas pagado o no, porque pueden
            hacer falta por las normas contables o impositivas.
          </li>
        </Items>
        <p>
          Tampoco podemos borrar lo que quede en tu propio WhatsApp, en los
          registros técnicos y las copias de respaldo de nuestros proveedores,
          que duran lo que cada uno fije, ni lo que Meta, Mercado Pago u otras
          empresas conserven según sus propias reglas.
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
          <a href="https://www.argentina.gob.ar/aaip" className={TEXT_LINK}>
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
