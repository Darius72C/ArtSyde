/*
 * The newsletter: what the site, the checkout and the admin share. Visitors leave their address in the card
 * shown on every page (EmailCapture), at the bottom of the home page, or at checkout; each sign-up records
 * where it came from, and gets the welcome code chosen in Admin > E-mails > Inscrits, if one is.
 */

/** The setting holding the welcome offer: the promo code given to each new subscriber. */
export const OFFER_KEY = "newsletter.offre";
export type NewsletterOffer = { code: string };
/** The welcome code until the admin chooses another (or none) in Admin > E-mails > Inscrits. */
export const DEFAULT_OFFER_CODE = "ARTSYDEW-10";

/** Where a sign-up comes from, as the admin's list shows it. */
export const SOURCES = {
  accueil: "Bas de l'accueil",
  fenetre: "Fenêtre d'inscription",
  commande: "Commande",
  admin: "Admin",
} as const;
export type Source = keyof typeof SOURCES;
export const sourceLabel = (s: string) => (s in SOURCES ? SOURCES[s as Source] : s);

/** The answer to a sign-up: with the welcome code and what it takes off, when one is offered. */
export type NewsletterResult = { ok: true; code?: string; label?: string; emailed?: boolean } | { ok: false; message: string };

/** The offer as the sign-up card announces it (without the code, given only once signed up). */
export type OfferTeaser = { label: string; minSubtotal: number } | null;
