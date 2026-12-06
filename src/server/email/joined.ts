import "server-only";
import { formatFCFA } from "@/lib/products";
import { C, FONT, button, esc, layout, siteUrl } from "./layout";
import type { Email } from "./send";

const REASON = "Tu reçois cet e-mail parce que tu viens de t'inscrire à la newsletter ArtSyde.";

/**
 * Sent once to a new newsletter subscriber: the welcome, with the welcome code chosen in the admin when one is
 * offered. `unsubscribe`: this subscriber's link.
 */
export function joinedEmail({ email, unsubscribe, offer }: { email: string; unsubscribe: string; offer: { code: string; label: string; minSubtotal: number } | null }): Email {
  const site = siteUrl();
  const subject = offer ? `Ton code ${offer.label} : ${offer.code}` : "Bienvenue chez ArtSyde";
  const preheader = offer ? `${offer.label} sur ta première commande, à entrer au moment de payer.` : "Les nouveaux t-shirts arrivent ici en premier.";

  const hero = `<p style="margin:0 0 14px;font-size:13px;font-weight:600;letter-spacing:1.2px;text-transform:uppercase;color:${C.orange};">Bienvenue</p>
<h1 class="h1" style="margin:0 0 18px;font-size:46px;line-height:48px;font-weight:700;letter-spacing:-1.6px;color:${C.onNight};">Tu es dans la boucle.</h1>
<p style="margin:0;font-size:17px;line-height:26px;color:${C.nightMuted};">Les nouveaux t-shirts, les éditions limitées et les codes réservés aux inscrits arrivent ici en premier.</p>`;

  const gift = offer
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr><td style="background:${C.night2};border-radius:22px;padding:28px 30px;font-family:${FONT};">
  <p style="margin:0 0 10px;"><span style="display:inline-block;padding:4px 10px;border-radius:980px;background:${C.orange};font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#ffffff;">Offert</span></p>
  <p style="margin:0 0 6px;font-size:18px;line-height:24px;font-weight:700;color:${C.onNight};">${esc(offer.label)} sur ta première commande</p>
  <p style="margin:0 0 18px;font-size:15px;line-height:22px;color:${C.nightMuted};">Entre ce code au moment de payer${offer.minSubtotal ? `, dès ${formatFCFA(offer.minSubtotal)} d'articles` : ""}.</p>
  <p style="margin:0;display:inline-block;padding:12px 20px;border:2px dashed ${C.orange};border-radius:14px;font-size:28px;line-height:32px;font-weight:700;letter-spacing:3px;color:${C.onNight};">${esc(offer.code)}</p>
</td></tr>
</table>
<div style="height:28px;line-height:28px;">&nbsp;</div>`
    : "";

  const body = `${gift}${button(`${site}/#boutique`, "Choisir mon t-shirt &nbsp;→")}
<p style="margin:16px 0 0;text-align:center;font-family:${FONT};font-size:15px;line-height:22px;"><a href="${site}/studio" style="color:${C.link};text-decoration:none;">Ou crée le tien dans le studio ›</a></p>`;

  const text = [
    "Bienvenue chez ArtSyde : tu es dans la boucle.",
    "Les nouveaux t-shirts, les éditions limitées et les codes réservés aux inscrits arrivent ici en premier.",
    ...(offer ? ["", `${offer.label} sur ta première commande avec le code ${offer.code}, à entrer au moment de payer${offer.minSubtotal ? ` (dès ${formatFCFA(offer.minSubtotal)} d'articles)` : ""}.`] : []),
    "",
    `La boutique : ${site}/#boutique`,
    "",
    `Se désabonner : ${unsubscribe}`,
  ].join("\n");

  return {
    to: { email },
    subject,
    html: layout({ title: subject, preheader, hero, body, reason: REASON, unsubscribe }),
    text,
    tags: ["newsletter-welcome"],
    headers: { "List-Unsubscribe": `<${unsubscribe.replace("/desabonnement?", "/api/newsletter/unsubscribe?")}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  };
}
