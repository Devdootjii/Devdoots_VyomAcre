import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Eye, EyeOff, KeyRound, User, Mail, Phone, ShieldCheck, Check, Wallet } from 'lucide-react';
import { getCurrentUser, changePassword, setUpiId } from '../services/api';

const FIELD =
  'w-full rounded-xl border border-[#1C2A22] bg-[#0A1410] px-4 py-3 pr-12 text-sm text-[#F4F8F5] outline-none transition-all duration-300 placeholder:text-[#5E6B62] focus:border-[#00E585]/50 focus:shadow-[0_0_0_3px_rgba(0,229,133,0.08)]';

export default function Settings() {
  const [me, setMe] = useState(null);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [upi, setUpi] = useState('');
  const [upiSaving, setUpiSaving] = useState(false);
  const [upiMsg, setUpiMsg] = useState('');
  const [upiErr, setUpiErr] = useState('');

  useEffect(() => {
    getCurrentUser()
      .then((res) => {
        const u = res?.data?.user ?? res?.data ?? res;
        setMe(u);
        if (u?.upi_id) setUpi(u.upi_id);
      })
      .catch(() => {
        // fall back to what the browser stored at login
        try {
          setMe(JSON.parse(localStorage.getItem('vyomacre_user') || 'null'));
        } catch {
          setMe(null);
        }
      });
  }, []);

  async function submit(e) {
    e.preventDefault();
    setError('');
    setDone(false);

    if (!current) {
      setError('Enter your current password.');
      return;
    }
    if (next.length < 6) {
      setError('The new password needs at least 6 characters.');
      return;
    }
    if (next !== confirm) {
      setError('The two new passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      await changePassword(current, next);
      setDone(true);
      setCurrent('');
      setNext('');
      setConfirm('');
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not change the password.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="min-h-screen w-full max-w-full overflow-x-hidden bg-[#050A08] px-5 py-16 text-[#E7EFE9] sm:px-8"
      style={{ fontFamily: 'Inter, system-ui, sans-serif' }}
    >
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        className="mx-auto w-full max-w-lg"
      >
        <h1
          className="text-3xl font-semibold tracking-[-0.02em]"
          style={{ fontFamily: "'Space Grotesk', Inter, system-ui, sans-serif" }}
        >
          Account settings
        </h1>
        <p className="mt-2 text-sm text-[#93A096]">Your details, and the password you use to sign in.</p>

        {/* who you are */}
        <div className="mt-8 rounded-2xl border border-[#1C2A22] bg-[#071009]/70 p-6">
          <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#E8894E]">
            <User size={12} />
            Signed in as
          </div>

          <div className="mt-4 space-y-2.5">
            <p className="flex items-center gap-2.5 text-sm text-[#F4F8F5]">
              <User size={14} className="text-[#5E6B62]" />
              {me?.name || '—'}
            </p>
            <p className="flex items-center gap-2.5 text-sm text-[#C9D6CC]">
              <Mail size={14} className="text-[#5E6B62]" />
              {me?.email || '—'}
            </p>
            <p className="flex items-center gap-2.5 text-sm text-[#C9D6CC]">
              <Phone size={14} className="text-[#5E6B62]" />
              {me?.phone || '—'}
            </p>
            <p className="flex items-center gap-2.5 text-sm text-[#C9D6CC]">
              <ShieldCheck size={14} className="text-[#5E6B62]" />
              <span className="capitalize">{me?.role || '—'}</span>
            </p>
          </div>
        </div>

        {/* where the rent should land — owners only */}
        {me?.role === 'owner' && (
          <div className="mt-6 rounded-2xl border border-[#1C2A22] bg-[#071009]/70 p-6">
            <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#E8894E]">
              <Wallet size={12} />
              Where the rent should come
            </div>
            <p className="mt-3 text-xs leading-relaxed text-[#93A096]">
              Your UPI id. The company pays you directly from their own UPI app — VyomAcre never
              holds or moves the money.
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <input
                value={upi}
                onChange={(e) => {
                  setUpi(e.target.value);
                  setUpiErr('');
                  setUpiMsg('');
                }}
                placeholder="name@okhdfcbank"
                autoComplete="off"
                className={FIELD + ' flex-1 pr-4'}
              />
              <button
                type="button"
                disabled={upiSaving || !upi.trim()}
                onClick={async () => {
                  setUpiErr('');
                  setUpiMsg('');
                  setUpiSaving(true);
                  try {
                    await setUpiId(upi.trim());
                    setUpiMsg('Saved.');
                  } catch (err) {
                    setUpiErr(err?.response?.data?.message || 'That does not look like a UPI id.');
                  } finally {
                    setUpiSaving(false);
                  }
                }}
                className="rounded-xl border border-[#00E585]/40 px-5 py-3 text-sm font-semibold text-[#00E585] transition-colors hover:bg-[#00E585]/10 disabled:opacity-50"
              >
                {upiSaving ? 'Saving…' : 'Save'}
              </button>
            </div>
            {upiMsg && <p className="mt-2 text-xs text-[#4FFFAB]">{upiMsg}</p>}
            {upiErr && <p className="mt-2 text-xs text-red-300">{upiErr}</p>}
          </div>
        )}

        {/* change password */}
        <form onSubmit={submit} className="mt-6 rounded-2xl border border-[#1C2A22] bg-[#071009]/70 p-6">
          <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#00E585]">
            <KeyRound size={12} />
            Change password
          </div>

          {done && (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#00E585]/25 bg-[#00E585]/[0.07] px-4 py-3 text-sm text-[#4FFFAB]">
              <Check size={15} />
              Password changed. Use the new one next time you log in.
            </div>
          )}

          {error && (
            <div className="mt-4 rounded-xl border border-red-500/25 bg-red-500/[0.07] px-4 py-3 text-sm text-red-300">
              {error}
            </div>
          )}

          <div className="mt-5 space-y-4">
            <div>
              <label htmlFor="current" className="mb-2 block text-sm font-medium text-[#C9D6CC]">
                Current password
              </label>
              <div className="relative">
                <input
                  id="current"
                  type={show ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={current}
                  onChange={(e) => setCurrent(e.target.value)}
                  placeholder="The one you log in with"
                  className={FIELD}
                />
                <button
                  type="button"
                  onClick={() => setShow((s) => !s)}
                  aria-label={show ? 'Hide passwords' : 'Show passwords'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#93A096] transition-colors hover:bg-[#0F1A14] hover:text-[#00E585]"
                >
                  {show ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="next" className="mb-2 block text-sm font-medium text-[#C9D6CC]">
                New password
              </label>
              <input
                id="next"
                type={show ? 'text' : 'password'}
                autoComplete="new-password"
                value={next}
                onChange={(e) => setNext(e.target.value)}
                placeholder="At least 6 characters"
                className={FIELD + ' pr-4'}
              />
            </div>

            <div>
              <label htmlFor="confirm" className="mb-2 block text-sm font-medium text-[#C9D6CC]">
                Confirm new password
              </label>
              <input
                id="confirm"
                type={show ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="Type it again"
                className={FIELD + ' pr-4'}
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="mt-6 w-full rounded-xl bg-[#00E585] py-3 text-sm font-semibold text-[#04160C] transition-all duration-300 hover:shadow-[0_0_28px_rgba(0,229,133,0.3)] disabled:opacity-60"
          >
            {loading ? 'Saving…' : 'Change password'}
          </button>

          <p className="mt-4 text-center text-xs text-[#5E6B62]">
            Forgot it instead?{' '}
            <Link to="/forgot-password" className="text-[#00E585] hover:underline">
              Reset by email
            </Link>
          </p>
        </form>
      </motion.div>
    </div>
  );
}
