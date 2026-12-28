/**
 * A scripted stand-in for the sales agent in demo mode: a sample preview for
 * the first message, a payment link when the client accepts.
 */
import { awaitingEmail } from "@/src/domain/payerEmail";
import type { Business } from "@/src/domain/types";
import type { SalesAi } from "@/src/ports/salesAi";

const OPT_OUT = /no me interesa|no quiero|no me escriban|baja/i;
const HUMAN = /persona|humano|alguien/i;
const ACCEPTS = /me gusta|quiero|acepto|dale|pagar|de acuerdo/i;

const capitalize = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

/**
 * `nameOf` names the sample after its listing. Pass it only for invented
 * listings: real Places content is never stored.
 */
export function createFakeSalesAi(
  nameOf?: (business: Business) => Promise<string | undefined>,
): SalesAi {
  return {
    async classify(text) {
      if (OPT_OUT.test(text)) return "OPT_OUT";
      return HUMAN.test(text) ? "HUMAN" : "OTHER";
    },
    async reply({ business, history, tools }) {
      const said = history.at(-1)?.body ?? "";
      if (business.state === "PREVIEW_SENT") {
        // Whatever they answered about the email, the sale goes on.
        if (!ACCEPTS.test(said) && !awaitingEmail(history)) {
          return "¿Qué te gustaría cambiar de la muestra? Zoe, de Impulza";
        }
        await tools.createPaymentLink();
        return "¡Excelente! Te paso el enlace de pago. Zoe, de Impulza";
      }
      await tools.saveBusinessData({
        name:
          business.siteData?.name ??
          (await nameOf?.(business)) ??
          `${capitalize(business.category)} de muestra`,
        tagline: `Tu ${business.category} en ${business.zone}`,
        services: ["Atención personalizada", "Consultas por WhatsApp"],
      });
      await tools.renderPreview();
      return "¡Gracias por responder! Te preparé una muestra de tu página. Zoe, de Impulza";
    },
  };
}
