import "server-only";
import { localizeHref, pick, type Locale } from "@/lib/i18n";
import { formatFCFA } from "@/lib/products";
import { C, FONT, button, esc, layout, siteUrl } from "./layout";
import type { Email } from "./send";

/**
 * Sent once to a new newsletter subscriber, in their language: the welcome, with the welcome code chosen in the
 * admin when one is offered. `unsubscribe`: this subscriber's link.
 */
export function joinedEmail({ email, unsubscribe, offer, locale = "fr" }: { email: string; unsubscribe: string; offer: { code: string; label: string; minSubtotal: number } | null; locale?: Locale }): Email {
  const page = (path: string) => `${siteUrl()}${localizeHref(locale, path)}`;
  const L = <V,>(fr: V, en: V) => pick(locale, fr, en);
  const min = offer?.minSubtotal ? formatFCFA(offer.minSubtotal) : "";
  const subject = offer ? L(`Ton code ${offer.label} : ${offer.code}`, `Your ${offer.label} code: ${offer.code}`) : L("Bienvenue chez ArtSyde", "Welcome to ArtSyde");
  const preheader = offer ? L(`${offer.label} sur ta première commande, à entrer au moment de payer.`, `${offer.label} off your first order, to enter at checkout.`) : L("Les nouveaux t-shirts arrivent ici en premier.", "New t-shirts land here first.");
  const reason = L("Tu reçois cet e-mail parce que tu viens de t'inscrire à la newsletter ArtSyde.", "You're receiving this e-mail because you just signed up for the ArtSyde newsletter.");
  const title = L("Tu es dans la boucle.", "You're in the loop.");
  const intro = L("Les nouveaux t-shirts, les éditions limitées et les codes réservés aux inscrits arrivent ici en premier.", "New t-shirts, limited editions and subscriber-only codes land here first.");
  const giftTitle = offer ? L(`${offer.label} sur ta première commande`, `${offer.label} off your first order`) : "";
  const giftText = L(`Entre ce code au moment de payer${min ? `, dès ${min} d'articles` : ""}.`, `Enter this code at checkout${min ? `, from ${min} of items` : ""}.`);

  const hero = `<p style="margin:0 0 14px;font-size:13px;font-weight:600;letter-spacing:1.2px;text-transform:uppercase;color:${C.orange};">${L("Bienvenue", "Welcome")}</p>
<h1 class="h1" style="margin:0 0 18px;font-size:46px;line-height:48px;font-weight:700;letter-spacing:-1.6px;color:${C.onNight};">${esc(title)}</h1>
<p style="margin:0;font-size:17px;line-height:26px;color:${C.nightMuted};">${esc(intro)}</p>`;

  const gift = offer
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr><td style="background:${C.night2};border-radius:22px;padding:28px 30px;font-family:${FONT};">
  <p style="margin:0 0 10px;"><span style="display:inline-block;padding:4px 10px;border-radius:980px;background:${C.orange};font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#ffffff;">${L("Offert", "Gift")}</span></p>
  <p style="margin:0 0 6px;font-size:18px;line-height:24px;font-weight:700;color:${C.onNight};">${esc(giftTitle)}</p>
  <p style="margin:0 0 18px;font-size:15px;line-height:22px;color:${C.nightMuted};">${esc(giftText)}</p>
  <p style="margin:0;display:inline-block;padding:12px 20px;border:2px dashed ${C.orange};border-radius:14px;font-size:28px;line-height:32px;font-weight:700;letter-spacing:3px;color:${C.onNight};">${esc(offer.code)}</p>
</td></tr>
</table>
<div style="height:28px;line-height:28px;">&nbsp;</div>`
    : "";

  const body = `${gift}${button(page("/#boutique"), `${L("Choisir mon t-shirt", "Pick my t-shirt")} &nbsp;→`)}
<p style="margin:16px 0 0;text-align:center;font-family:${FONT};font-size:15px;line-height:22px;"><a href="${page("/studio")}" style="color:${C.link};text-decoration:none;">${L("Ou crée le tien dans le studio", "Or design your own in the studio")} ›</a></p>`;

  const text = [
    `${title} ${intro}`,
    ...(offer ? ["", `${giftTitle} : ${offer.code}. ${giftText}`] : []),
    "",
    `${L("La boutique", "The shop")} : ${page("/#boutique")}`,
    "",
    `${L("Se désabonner", "Unsubscribe")} : ${unsubscribe}`,
  ].join("\n");

  return {
    to: { email },
    subject,
    html: layout({ title: subject, preheader, hero, body, reason, unsubscribe, locale }),
    text,
    tags: ["newsletter-welcome"],
    headers: { "List-Unsubscribe": `<${unsubscribe.replace(/\/(en\/)?desabonnement\?/, "/api/newsletter/unsubscribe?")}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  };
}
