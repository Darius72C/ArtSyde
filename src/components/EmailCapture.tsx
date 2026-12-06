"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { newsletterOffer, subscribeNewsletter } from "@/server/newsletter";
import type { OfferTeaser } from "@/lib/newsletter";
import { formatFCFA } from "@/lib/products";
import { track } from "@/lib/metrics";
import { DUR, EASE } from "@/lib/motion";
import { useT } from "./I18nProvider";

/*
 * The sign-up card, on every page of the shop: after 25 s on the site (6 s from the second page on), or when the
 * mouse leaves for the tabs on a computer. It offers the welcome code chosen in Admin > E-mails > Inscrits when
 * there is one. Never on the admin, checkout, account or studio pages; never again once signed up; not for a
 * week after "Plus tard".
 */

const KEY = "artsyde:newsletter";
const VISIT = "artsyde:visite";
const HIDDEN = /^(?:\/en)?\/(admin|commande|panier|connexion|compte|desabonnement|adresse-confirmee|suivi|hors-ligne|studio)(\/|$)/;
const WEEK = 7 * 24 * 3600_000;

const store = {
  get: (s: Storage, k: string) => {
    try {
      return s.getItem(k);
    } catch {
      return null;
    }
  },
  set: (s: Storage, k: string, v: string) => {
    try {
      s.setItem(k, v);
    } catch {
      // private window: the card may show again, nothing more
    }
  },
};

/** Whether this visitor already signed up, or said "Plus tard" less than a week ago. */
function settled() {
  const v = store.get(localStorage, KEY);
  return v === "inscrit" || (v !== null && Date.now() - Number(v) < WEEK);
}

/** Marks the visitor as signed up (also used by the home page's form and the checkout). */
export function markSubscribed() {
  store.set(localStorage, KEY, "inscrit");
}

export function EmailCapture() {
  const t = useT();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [offer, setOffer] = useState<OfferTeaser>(null);
  const [state, setState] = useState<{ pending?: boolean; error?: string; code?: string; label?: string; emailed?: boolean; done?: boolean }>({});
  const [copied, setCopied] = useState(false);
  const shown = useRef(false);

  useEffect(() => {
    if (shown.current || HIDDEN.test(path) || settled()) return;
    // Time on the site counts across pages; the second page brings the card sooner.
    const start = Number(store.get(sessionStorage, `${VISIT}:debut`)) || Date.now();
    const pages = Number(store.get(sessionStorage, `${VISIT}:pages`) ?? 0) + 1;
    store.set(sessionStorage, `${VISIT}:debut`, String(start));
    store.set(sessionStorage, `${VISIT}:pages`, String(pages));
    const show = () => {
      if (shown.current || settled()) return;
      shown.current = true;
      newsletterOffer()
        .catch(() => null)
        .then((o) => {
          setOffer(o);
          setOpen(true);
          track("newsletter.view");
        });
    };
    const wait = Math.max(0, Math.min(25_000 - (Date.now() - start), pages > 1 ? 6_000 : Infinity));
    const timer = window.setTimeout(show, wait);
    // On a computer, the mouse heading for the tabs or the address bar: about to leave.
    const leaving = (e: MouseEvent) => {
      if (!e.relatedTarget && e.clientY <= 0 && Date.now() - start > 5_000) show();
    };
    document.addEventListener("mouseout", leaving);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("mouseout", leaving);
    };
  }, [path]);

  // Leaving for the checkout or the admin closes it.
  const visible = open && !HIDDEN.test(path);

  const later = () => {
    if (!state.done) store.set(localStorage, KEY, String(Date.now()));
    setOpen(false);
  };

  useEffect(() => {
    if (!visible) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && later();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  });

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get("email") ?? "");
    setState({ pending: true });
    const r = await subscribeNewsletter(email, "fenetre").catch(() => ({ ok: false as const, message: t("Connexion perdue. Réessaie.") }));
    if (!r.ok) return setState({ error: r.message });
    markSubscribed();
    track("newsletter.signup");
    setState({ done: true, code: r.code, label: r.label, emailed: r.emailed });
  }

  const copy = async () => {
    if (!state.code) return;
    try {
      await navigator.clipboard.writeText(state.code);
      setCopied(true);
    } catch {
      // the code stays on screen to copy by hand
    }
  };

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          role="dialog"
          aria-modal="false"
          aria-labelledby="capture-title"
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 40 }}
          transition={{ duration: DUR.base, ease: EASE.out }}
          className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-50 rounded-3xl bg-[#111113] p-5 text-white shadow-[0_20px_60px_-12px_rgba(0,0,0,0.5)] sm:inset-x-auto sm:left-5 sm:w-[380px] sm:p-6"
        >
          <button type="button" onClick={later} aria-label={t("Fermer")} className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full text-white/70 hover:bg-white/10 hover:text-white">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
          {state.done ? (
            <div aria-live="polite">
              <p id="capture-title" className="pr-8 text-[20px] font-semibold tracking-[-0.02em]">{state.code ? t("Voilà ton code.") : t("C'est noté, à très vite.")}</p>
              {state.code ? (
                <>
                  <button type="button" onClick={copy} className="mt-4 flex w-full items-center justify-between rounded-2xl border-2 border-dashed border-[#ff791b] px-4 py-3 text-left">
                    <span className="text-[24px] font-bold tracking-[0.12em]">{state.code}</span>
                    <span className="text-sm text-white/70">{copied ? t("Copié") : t("Copier")}</span>
                  </button>
                  <p className="mt-3 text-sm text-white/70">
                    {t("{label} sur ta première commande, à entrer au moment de payer.", { label: state.label ?? "" })} {state.emailed ? t("On te l'a aussi envoyé par e-mail.") : t("Garde-le bien.")}
                  </p>
                </>
              ) : (
                <p className="mt-2 text-sm text-white/70">{t("Les nouveaux t-shirts et les éditions limitées arriveront dans ta boîte mail en premier.")}</p>
              )}
              <button type="button" onClick={() => setOpen(false)} className="mt-4 text-sm font-semibold text-white underline-offset-4 hover:underline">
                {t("Continuer mes achats")}
              </button>
            </div>
          ) : (
            <form onSubmit={submit} noValidate>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#ff791b]">{offer ? t("Offert aux inscrits") : t("Ne rate aucun drop")}</p>
              <p id="capture-title" className="mt-2 pr-8 text-[22px] font-semibold leading-tight tracking-[-0.02em]">
                {offer ? t("{label} sur ta première commande.", { label: offer.label }) : t("Les nouveaux t-shirts, avant tout le monde.")}
              </p>
              <p className="mt-2 text-sm text-white/70">
                {offer
                  ? `${offer.minSubtotal ? t("Laisse ton e-mail, on t'envoie ton code (dès {min} d'articles).", { min: formatFCFA(offer.minSubtotal) }) : t("Laisse ton e-mail, on t'envoie ton code.")} ${t("Puis les nouveautés et les éditions limitées en avant-première.")}`
                  : t("Laisse ton e-mail : nouveautés, éditions limitées et codes réservés aux inscrits.")}
              </p>
              <label className="mt-4 block">
                <span className="sr-only">{t("Ton e-mail")}</span>
                <input
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  inputMode="email"
                  placeholder={t("Ton adresse e-mail")}
                  aria-invalid={state.error ? true : undefined}
                  aria-describedby={state.error ? "capture-error" : undefined}
                  className="h-12 w-full rounded-full border border-white/20 bg-white/10 px-5 text-[16px] text-white placeholder:text-white/50 focus:border-white/60 focus:outline-none"
                />
              </label>
              {state.error && (
                <p id="capture-error" role="alert" className="mt-2 text-sm text-[#ff8a80]">
                  {state.error}
                </p>
              )}
              <button disabled={state.pending} className="mt-3 flex h-12 w-full items-center justify-center rounded-full bg-white text-[16px] font-semibold text-[#1d1d1f] transition-opacity disabled:opacity-60">
                {state.pending ? t("Inscription…") : offer ? t("Recevoir mon code") : t("M'inscrire")}
              </button>
              <p className="mt-3 text-center text-xs text-white/60">
                {t("Pas de spam. Désabonnement en un clic.")}{" "}
                <button type="button" onClick={later} className="underline underline-offset-2 hover:text-white">
                  {t("Plus tard")}
                </button>
              </p>
            </form>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
