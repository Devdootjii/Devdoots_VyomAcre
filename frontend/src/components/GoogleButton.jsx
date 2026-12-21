import { useCallback, useEffect, useRef, useState } from 'react';
import { getAuthCapabilities } from '../services/api';

// Vite replaces `import.meta.env` with the real env object at build time.
const BUILD_ENV = import.meta.env || {};

/**
 * "Continue with Google".
 *
 * The client id can come from two places, in this order:
 *   1. VITE_GOOGLE_CLIENT_ID — baked in at build time by Vercel
 *   2. GET /api/auth/capabilities — read from the backend at runtime
 *
 * Both exist on purpose: if the backend is an older deploy (or the env var
 * was only added on Render and not yet redeployed), the build-time value
 * still makes the button work.
 *
 * Nothing renders when neither is present — a button that cannot work is
 * worse than no button.
 */
export default function GoogleButton({ onCredential, label = 'Continue with Google' }) {
  const holder = useRef(null);
  const callback = useRef(onCredential);
  const [clientId, setClientId] = useState(
    () => BUILD_ENV.VITE_GOOGLE_CLIENT_ID || null
  );
  const [ready, setReady] = useState(false);

  // keep the newest callback without re-running the render effect
  useEffect(() => {
    callback.current = onCredential;
  }, [onCredential]);

  useEffect(() => {
    if (clientId) return; // build-time value already there
    let alive = true;
    getAuthCapabilities()
      .then((res) => {
        const d = res?.data ?? res;
        if (!alive) return;
        if (d?.google_login && d?.google_client_id) {
          setClientId(d.google_client_id);
        } else {
          console.info(
            '[VyomAcre] Google sign-in is off. Set VITE_GOOGLE_CLIENT_ID on Vercel ' +
              '(build-time) and/or GOOGLE_CLIENT_ID on Render, then redeploy.'
          );
        }
      })
      .catch((err) => {
        console.warn('[VyomAcre] Could not read auth capabilities:', err?.message || err);
      });
    return () => {
      alive = false;
    };
  }, [clientId]);

  const renderGoogle = useCallback(() => {
    const g = window.google?.accounts?.id;
    if (!g || !holder.current || !clientId) return;

    g.initialize({
      client_id: clientId,
      callback: (response) => {
        if (response?.credential) callback.current?.(response.credential);
      },
    });

    // Google's button takes a fixed pixel width and will happily overflow a
    // narrow card, which pushes the whole page wider than the phone screen.
    // Measure the slot and never ask for more than it can hold.
    const available = holder.current.clientWidth || 300;
    const width = Math.max(200, Math.min(320, Math.floor(available)));

    holder.current.innerHTML = '';
    g.renderButton(holder.current, {
      theme: 'filled_black',
      size: 'large',
      shape: 'pill',
      text: 'continue_with',
      logo_alignment: 'left',
      width,
    });
    setReady(true);
  }, [clientId]);

  useEffect(() => {
    if (!clientId) return;

    if (document.getElementById('gsi-client-script')) {
      renderGoogle();
      return;
    }
    const script = document.createElement('script');
    script.id = 'gsi-client-script';
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = renderGoogle;
    script.onerror = () =>
      console.warn('[VyomAcre] Google sign-in script could not load (blocked or offline).');
    document.body.appendChild(script);
  }, [clientId, renderGoogle]);

  if (!clientId) return null;

  return (
    <div className="mt-6">
      <div className="mb-4 flex items-center gap-3">
        <span className="h-px flex-1 bg-[#1C2A22]" />
        <span className="text-[11px] uppercase tracking-[0.16em] text-[#5E6B62]">or</span>
        <span className="h-px flex-1 bg-[#1C2A22]" />
      </div>
      {/* Google draws its own button inside this div */}
      <div ref={holder} className="flex w-full max-w-full justify-center overflow-hidden" aria-label={label} />
      {!ready && (
        <p className="mt-2 text-center text-[11px] text-[#5E6B62]">Loading Google sign-in…</p>
      )}
    </div>
  );
}
