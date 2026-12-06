"use server";

import { randomBytes } from "node:crypto";
import { after } from "next/server";
import { db } from "@/server/db";
import { logActivity, logError } from "@/server/log";
import { getSetting } from "@/server/settings";
import { allow, clientIp } from "@/server/rate-limit";
import { emailConfigured, sendEmail } from "@/server/email/send";
import { joinedEmail } from "@/server/email/joined";
import { siteUrl } from "@/server/email/layout";
import { getRequestLocale } from "@/lib/i18n/request";
import { localizeHref, makeT } from "@/lib/i18n";
import { promoLabel } from "@/lib/promos";
import { DEFAULT_OFFER_CODE, OFFER_KEY, SOURCES, type NewsletterOffer, type NewsletterResult, type OfferTeaser, type Source } from "@/lib/newsletter";

/* The newsletter: signing up (sign-up card, home page, checkout), and leaving from the link in each e-mail. */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const newToken = () => randomBytes(24).toString("base64url");

/** The welcome code chosen in the admin, while it still works (active, within its dates). */
async function activeOffer() {
  const s = await getSetting<NewsletterOffer>(OFFER_KEY);
  // Not set yet: the default code; set to "" in the admin: no offer.
  const code = s ? s.code : DEFAULT_OFFER_CODE;
  if (!code) return null;
  const p = await db.promoCode.findUnique({ where: { code } }).catch(() => null);
  const now = new Date();
  if (!p || !p.active || (p.startsAt && p.startsAt > now) || (p.endsAt && p.endsAt < now)) return null;
  return { code: p.code, label: promoLabel(p), minSubtotal: p.minSubtotalXof };
}

/** What the sign-up card promises: the welcome code's discount, or nothing when none is offered. */
export async function newsletterOffer(): Promise<OfferTeaser> {
  try {
    const o = await activeOffer();
    return o ? { label: o.label, minSubtotal: o.minSubtotal } : null;
  } catch {
    return null;
  }
}

/**
 * Signs an address up (or back up, after leaving) and sends the welcome e-mail in the visitor's language, with
 * the welcome code when one is offered; the code is also given back, to show at once. Says nothing about whether
 * the address was already there.
 */
export async function subscribeNewsletter(input: string, from: Source = "accueil"): Promise<NewsletterResult> {
  const locale = await getRequestLocale();
  const t = makeT(locale);
  const email = String(input ?? "").trim().toLowerCase().slice(0, 200);
  if (!EMAIL.test(email)) return { ok: false, message: t("Adresse e-mail invalide.") };
  const source = from in SOURCES && from !== "admin" ? from : "accueil";
  try {
    if (!(await allow(`newsletter:ip:${await clientIp()}`, 10, 60 * 60_000))) return { ok: false, message: t("Trop d'essais. Réessaie dans un moment.") };
    const offer = await activeOffer();
    const before = await db.subscriber.findUnique({ where: { email }, select: { unsubscribedAt: true } });
    if (!before || before.unsubscribedAt) {
      const sub = await db.subscriber.upsert({ where: { email }, create: { email, token: newToken(), source }, update: { unsubscribedAt: null } });
      await logActivity("newsletter.subscribed", `Nouvel inscrit à la newsletter (${SOURCES[source]}) : ${email}`, { email, source });
      const unsubscribe = `${siteUrl()}${localizeHref(locale, "/desabonnement")}?t=${encodeURIComponent(sub.token)}`;
      after(() => sendEmail(joinedEmail({ email, unsubscribe, offer, locale })).catch(() => {}));
    }
    return offer ? { ok: true, code: offer.code, label: offer.label, emailed: emailConfigured() } : { ok: true };
  } catch (e) {
    await logError("newsletter.subscribe", e);
    return { ok: false, message: t("Inscription impossible pour l'instant. Réessaie dans un instant.") };
  }
}

/** Leaves the newsletter with the secret token of the e-mail's link. */
export async function unsubscribeNewsletter(token: string): Promise<NewsletterResult> {
  const tr = makeT(await getRequestLocale());
  const t = String(token ?? "").slice(0, 100);
  if (!t) return { ok: false, message: tr("Lien incomplet.") };
  const sub = await db.subscriber.findUnique({ where: { token: t } }).catch(() => null);
  if (!sub) return { ok: false, message: tr("Ce lien n'est plus valable.") };
  if (!sub.unsubscribedAt) {
    await db.subscriber.update({ where: { id: sub.id }, data: { unsubscribedAt: new Date() } });
    await logActivity("newsletter.unsubscribed", `Désabonnement de la newsletter : ${sub.email}`, { email: sub.email });
  }
  return { ok: true };
}
