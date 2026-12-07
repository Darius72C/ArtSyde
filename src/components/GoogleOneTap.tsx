"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { createAuthClient } from "better-auth/react";
import { oneTapClient } from "better-auth/client/plugins";
import { authClient } from "@/lib/auth-client";
import { useHref, useT } from "./I18nProvider";
import { DUR, EASE } from "@/lib/motion";

/*
 * Capturing a visitor's e-mail without asking them to type it: Google One Tap. On entry, Google's own
 * prompt offers the account the visitor is already signed in with; one tap and they have an ArtSyde
 * account — name and e-mail come from Google (src/server/auth.ts, welcome() links their customer file),
 * no form, no password invented. When the prompt cannot show (not signed in to Google, browser without
 * FedCM, prompt declined by Google), a small card offers the same thing as a button, with the welcome
 * credits as the reason to bother. Nothing is read silently: Google only shares the address when the
 * visitor taps. Dismissing the card silences it for 30 days; checkout, sign-in and account pages never
 * show either prompt.
 */

const LATER_KEY = "artsyde:google-capture-later";
const LATER_DAYS = 30;
const QUIET = ["/commande", "/connexion", "/compte", "/panier", "/suivi", "/desabonnement", "/adresse-confirmee", "/hors-ligne"];

type OneTapNotification = { isNotDisplayed?: () => boolean; isSkippedMoment?: () => boolean };
type OneTapAction = (opts: { callbackURL: string; onPromptNotification?: (n?: OneTapNotification) => void }) => Promise<void>;

function dismissedRecently() {
  try {
    const at = Number(localStorage.getItem(LATER_KEY));
    return Boolean(at) && Date.now() - at < LATER_DAYS * 864e5;
  } catch {
    return false;
  }
}

/** The Google "G", in its colours. */
function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" className="h-5 w-5 shrink-0" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

/**
 * usePathname is request data on dynamic routes → it streams in; the caller wraps this in <Suspense>.
 * `clientId` comes from the server (GOOGLE_CLIENT_ID, a public identifier): no NEXT_PUBLIC_ copy to keep in sync.
 */
export function GoogleOneTap({ clientId }: { clientId?: string }) {
  return <Capture path={usePathname() ?? "/"} clientId={clientId} />;
}

function Capture({ path, clientId }: { path: string; clientId?: string }) {
  // A dedicated client carrying the One Tap plugin, built with this visit's client ID.
  const oneTapAuth = useMemo(() => (clientId ? createAuthClient({ plugins: [oneTapClient({ clientId })] }) : null), [clientId]);
  const t = useT();
  const href = useHref();
  const session = authClient.useSession();
  const [fallback, setFallback] = useState(false);
  const [busy, setBusy] = useState(false);
  const started = useRef(false);

  const page = path.replace(/^\/(fr|en)(?=\/|$)/, "") || "/";
  const quiet = QUIET.some((p) => page === p || page.startsWith(`${p}/`));

  useEffect(() => {
    if (!oneTapAuth || quiet || session.isPending || session.data?.user || started.current || dismissedRecently()) return;
    started.current = true;
    const oneTap = (oneTapAuth as unknown as { oneTap?: OneTapAction }).oneTap;
    if (!oneTap) {
      queueMicrotask(() => setFallback(true));
      return;
    }
    oneTap({
      // Back to this very page, signed in.
      callbackURL: path,
      onPromptNotification: (n) => {
        // The prompt was shown and closed by the visitor: leave them alone. It never appeared
        // (or was skipped by Google): offer the button instead.
        if (!n || n.isNotDisplayed?.() || n.isSkippedMoment?.()) setFallback(true);
      },
    }).catch(() => setFallback(true));
    // Under FedCM, Google no longer always says the prompt never showed: if nothing has happened
    // after a few seconds, offer the button anyway (it hides itself if a sign-in lands).
    const timer = window.setTimeout(() => setFallback(true), 8000);
    return () => window.clearTimeout(timer);
  }, [quiet, session.isPending, session.data, path, oneTapAuth]);

  if (quiet || !oneTapAuth) return null;

  const later = () => {
    setFallback(false);
    try {
      localStorage.setItem(LATER_KEY, String(Date.now()));
    } catch {}
  };

  const withGoogle = async () => {
    setBusy(true);
    const r = await authClient.signIn.social({ provider: "google", callbackURL: path, errorCallbackURL: href("/connexion?erreur=google") });
    if (r?.error) {
      setBusy(false);
      later();
    }
  };

  return (
    <AnimatePresence>
      {fallback && !session.data?.user && (
        <motion.div
          role="dialog"
          aria-label={t("Bienvenue chez ArtSyde.")}
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 24 }}
          transition={{ duration: DUR.base, ease: EASE.out }}
          className="fixed inset-x-3 bottom-3 z-[75] mx-auto flex max-w-md items-start gap-4 rounded-[22px] border border-line bg-surface/95 p-4 shadow-[0_18px_50px_-20px_rgba(0,0,0,0.5)] backdrop-blur-xl sm:bottom-5"
        >
          <GoogleMark />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{t("Bienvenue chez ArtSyde.")}</p>
            <p className="mt-1 text-sm text-muted">{t("Continue avec Google : aucun mot de passe à créer, et 5 crédits studio offerts.")}</p>
            <div className="mt-3 flex items-center gap-5 text-sm">
              <button type="button" onClick={withGoogle} disabled={busy} className="btn !px-5 !py-2 disabled:opacity-50">
                {busy ? <span className="h-4 w-4 animate-spin rounded-full border border-white border-t-transparent" aria-label={t("Redirection vers Google")} /> : t("Continuer avec Google")}
              </button>
              <button type="button" onClick={later} className="text-muted hover:text-ink">
                {t("Plus tard")}
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
