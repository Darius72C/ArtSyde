"use client";

import { createAuthClient } from "better-auth/react";
import { oneTapClient } from "better-auth/client/plugins";

/*
 * The browser side of the customer accounts (src/server/auth.ts): sign in, sign up, Google, session, sign out.
 * Google One Tap too, when NEXT_PUBLIC_GOOGLE_CLIENT_ID is set (the same client ID as GOOGLE_CLIENT_ID —
 * an identifier, not a secret): Google's own prompt, one tap, no typing (src/components/GoogleOneTap.tsx).
 */
const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

export const authClient = createAuthClient({
  plugins: googleClientId ? [oneTapClient({ clientId: googleClientId })] : [],
});

/** Whether Google One Tap can be offered in the browser. */
export const googleOneTapReady = Boolean(googleClientId);
