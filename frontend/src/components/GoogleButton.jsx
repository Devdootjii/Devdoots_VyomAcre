import { useCallback, useEffect, useRef, useState } from 'react';
import { getAuthCapabilities } from '../services/api';

// Vite replaces `import.meta.env` with the real env object at build time.
const BUILD_ENV = import.meta.env || {};

const GSI_SRC = 'https://accounts.google.com/gsi/client';
const SCRIPT_ID = 'gsi-client-script';

/** The Google mark, drawn inline so it matches the button instead of an iframe. */
function GoogleMark({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path
        fill="#4285F4"
        d="M45.12 24.5c0-1.56-.14-3.06-.4-4.5H24v8.51h11.84c-.51 2.75-2.06 5.08-4.39 6.64v5.52h7.11c4.16-3.83 6.56-9.47 6.56-16.17z"
      />
      <path
        fill="#34A853"
        d="M24 46c5.94 0 10.92-1.97 14.56-5.33l-7.11-5.52c-1.97 1.32-4.49 2.1-7.45 2.1-5.73 0-10.58-3.87-12.31-9.07H4.34v5.7C7.96 41.07 15.4 46 24 46z"
      />
      <path
        fill="#FBBC05"
        d="M11.69 28.18c-.44-1.32-.69-2.73-.69-4.18s.25-2.86.69-4.18v-5.7H4.34A21.99 21.99 0 0 0 2 24c0 3.55.85 6.91 2.34 9.88l7.35-5.7z"
      />
      <path
        fill="#EA4335"
        d="M24 10.75c3.23 0 6.13 1.11 8.41 3.29l6.31-6.31C34.91 4.18 29.93 2 24 2 15.4 2 7.96 6.93 4.34 14.12l7.35 5.7c1.73-5.2 6.58-9.07 12.31-9.07z"
      />
    </svg>
  );
}

/**
 * "Continue with Google" — our own button, not Google's iframe.
 *
 * Google's rendered button is a fixed-width iframe that cannot be styled and
 * overflows narrow cards. Instead we use the OAuth token client, which lets us
 * draw a button that matches the rest of the site while Google still handles
 * the account picker and consent.
 *
 * The client id comes from VITE_GOOGLE_CLIENT_ID (build time) or
 * GET /api/auth/capabilities (runtime). Nothing renders when neither exists.
 */
export default function GoogleButton({ onCredential, disabled = false }) {
  const callback = useRef(onCredential);
  const tokenClient = useRef(null);
  const [clientId, setClientId] = useState(() => BUILD_ENV.VITE_GOOGLE_CLIENT_ID || null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    callback.current = onCredential;
  }, [onCredential]);

  // resolve the client id
  useEffect(() => {
    if (clientId) return;
    let alive = true;
    getAuthCapabilities()
      .then((res) => {
        const d = res?.data ?? res;
        if (!alive) return;
        if (d?.google_login && d?.google_client_id) setClientId(d.google_client_id);
        else
          console.info(
            '[VyomAcre] Google sign-in is off. Set VITE_GOOGLE_CLIENT_ID on Vercel ' +
              'and/or GOOGLE_CLIENT_ID on Render, then redeploy.'
          );
      })
      .catch((err) => {
        console.warn('[VyomAcre] Could not read auth capabilities:', err?.message || err);
      });
    return () => {
      alive = false;
    };
  }, [clientId]);

  // load Google's script once
  useEffect(() => {
    if (!clientId) return;

    const setup = () => {
      const oauth2 = window.google?.accounts?.oauth2;
      if (!oauth2) {
        console.warn('[VyomAcre] Google oauth2 client unavailable.');
        return;
      }
      tokenClient.current = oauth2.initTokenClient({
        client_id: clientId,
        scope: 'openid email profile',
        callback: (response) => {
          setBusy(false);
          if (response?.access_token) {
            callback.current?.({ access_token: response.access_token });
          } else {
            setError('Google did not return an account. Please try again.');
          }
        },
        error_callback: (err) => {
          setBusy(false);
          if (err?.type !== 'popup_closed') setError('Google sign-in was cancelled.');
        },
      });
      setReady(true);
    };

    if (document.getElementById(SCRIPT_ID)) {
      setup();
      return;
    }
    const script = document.createElement('script');
    script.id = SCRIPT_ID;
    script.src = GSI_SRC;
    script.async = true;
    script.defer = true;
    script.onload = setup;
    script.onerror = () => setError('Google sign-in could not load. Check your connection.');
    document.body.appendChild(script);
  }, [clientId]);

  const handleClick = useCallback(() => {
    setError('');
    if (!tokenClient.current) {
      setError('Google sign-in is still loading. Try again in a second.');
      return;
    }
    setBusy(true);
    tokenClient.current.requestAccessToken();
  }, []);

  if (!clientId) return null;

  return (
    <div className="mt-6">
      <div className="mb-4 flex items-center gap-3">
        <span className="h-px flex-1 bg-gradient-to-r from-transparent to-[#1C2A22]" />
        <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#5E6B62]">
          or
        </span>
        <span className="h-px flex-1 bg-gradient-to-l from-transparent to-[#1C2A22]" />
      </div>

      <button
        type="button"
        onClick={handleClick}
        disabled={disabled || busy || !ready}
        className="group relative flex w-full items-center justify-center gap-3 overflow-hidden rounded-xl border border-[#1C2A22] bg-[#0A1410] px-4 py-3 text-sm font-semibold text-[#F4F8F5] transition-all duration-300 hover:border-[#00E585]/40 hover:bg-[#0F1A14] hover:shadow-[0_0_24px_rgba(0,229,133,0.10)] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {/* sheen */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/[0.06] to-transparent transition-transform duration-700 group-hover:translate-x-full"
        />
        <span className="flex h-5 w-5 flex-none items-center justify-center rounded-full bg-white">
          <GoogleMark size={14} />
        </span>
        <span>{busy ? 'Opening Google…' : 'Continue with Google'}</span>
      </button>

      {error && <p className="mt-2 text-center text-xs text-red-300">{error}</p>}
      {!ready && !error && (
        <p className="mt-2 text-center text-[11px] text-[#5E6B62]">Loading Google sign-in…</p>
      )}
    </div>
  );
}
