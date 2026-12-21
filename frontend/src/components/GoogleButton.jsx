import { useEffect, useRef, useState } from 'react';
import { getAuthCapabilities } from '../services/api';

/**
 * "Continue with Google".
 *
 * Renders nothing at all until the server says Google sign-in is configured
 * and hands over the client id — so a half-set-up deployment never shows a
 * button that cannot work.
 *
 * The script is only fetched when the button is actually going to appear.
 */
export default function GoogleButton({ onCredential, label = 'Continue with Google' }) {
  const holder = useRef(null);
  const [clientId, setClientId] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    getAuthCapabilities()
      .then((res) => {
        const d = res?.data ?? res;
        if (alive && d?.google_login && d?.google_client_id) setClientId(d.google_client_id);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!clientId) return;

    function render() {
      const g = window.google?.accounts?.id;
      if (!g || !holder.current) return;
      g.initialize({
        client_id: clientId,
        callback: (response) => {
          if (response?.credential) onCredential(response.credential);
        },
      });
      holder.current.innerHTML = '';
      g.renderButton(holder.current, {
        theme: 'filled_black',
        size: 'large',
        shape: 'pill',
        text: 'continue_with',
        logo_alignment: 'left',
        width: 320,
      });
      setReady(true);
    }

    if (document.getElementById('gsi-client-script')) {
      render();
      return;
    }
    const script = document.createElement('script');
    script.id = 'gsi-client-script';
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = render;
    document.body.appendChild(script);
  }, [clientId, onCredential]);

  if (!clientId) return null;

  return (
    <div className="mt-6">
      <div className="mb-4 flex items-center gap-3">
        <span className="h-px flex-1 bg-[#1C2A22]" />
        <span className="text-[11px] uppercase tracking-[0.16em] text-[#5E6B62]">or</span>
        <span className="h-px flex-1 bg-[#1C2A22]" />
      </div>
      {/* Google draws its own button inside this div */}
      <div ref={holder} className="flex justify-center" aria-label={label} />
      {!ready && (
        <p className="mt-2 text-center text-[11px] text-[#5E6B62]">Loading Google sign-in…</p>
      )}
    </div>
  );
}
