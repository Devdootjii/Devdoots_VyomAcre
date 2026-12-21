import React, { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Eye, EyeOff, KeyRound } from 'lucide-react';
import { resetPassword } from '../services/api';

const FIELD =
  'w-full rounded-xl border border-[#1C2A22] bg-[#0A1410] px-4 py-3 pr-12 text-sm text-[#F4F8F5] outline-none transition-all duration-300 placeholder:text-[#5E6B62] focus:border-[#00E585]/50 focus:shadow-[0_0_0_3px_rgba(0,229,133,0.08)]';

export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  const tooShort = useMemo(() => password.length > 0 && password.length < 6, [password]);
  const mismatch = useMemo(() => confirm.length > 0 && confirm !== password, [confirm, password]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (password.length < 6) {
      setError('Use at least 6 characters.');
      return;
    }
    if (password !== confirm) {
      setError('The two passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      await resetPassword(token, password);
      setDone(true);
    } catch (err) {
      setError(
        err?.response?.data?.message || 'This reset link is not valid any more. Please request a new one.'
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="flex min-h-screen w-full max-w-full items-center justify-center overflow-x-hidden bg-[#050A08] px-5 py-12 text-[#E7EFE9]"
      style={{ fontFamily: 'Inter, system-ui, sans-serif' }}
    >
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-md"
      >
        <h1
          className="text-3xl font-semibold tracking-[-0.02em]"
          style={{ fontFamily: "'Space Grotesk', Inter, system-ui, sans-serif" }}
        >
          Set a new password
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#93A096]">
          Choose something you have not used before.
        </p>

        <div className="mt-6 rounded-2xl border border-[#1C2A22] bg-[#071009]/70 p-6 backdrop-blur sm:p-8">
          {!token ? (
            <div>
              <h2 className="text-lg font-semibold text-[#F4F8F5]">This link is incomplete</h2>
              <p className="mt-2 text-sm leading-relaxed text-[#93A096]">
                The reset token is missing from the address. Open the link from the email again,
                or request a fresh one.
              </p>
              <Link
                to="/forgot-password"
                className="mt-6 inline-block rounded-xl bg-[#00E585] px-5 py-2.5 text-sm font-semibold text-[#04160C]"
              >
                Request a new link
              </Link>
            </div>
          ) : done ? (
            <div>
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-full border border-[#00E585]/40 bg-[#00E585]/10">
                <KeyRound size={18} className="text-[#00E585]" />
              </div>
              <h2 className="text-lg font-semibold text-[#F4F8F5]">Password updated</h2>
              <p className="mt-2 text-sm leading-relaxed text-[#93A096]">
                You can log in with the new password now. This link will not work again.
              </p>
              <Link
                to="/login"
                className="mt-6 inline-block rounded-xl bg-[#00E585] px-5 py-2.5 text-sm font-semibold text-[#04160C]"
              >
                Go to log in
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              {error && (
                <div className="rounded-xl border border-red-500/25 bg-red-500/[0.07] px-4 py-3 text-sm text-red-300">
                  {error}
                </div>
              )}

              <div>
                <label htmlFor="password" className="mb-2 block text-sm font-medium text-[#C9D6CC]">
                  New password
                </label>
                <div className="relative">
                  <input
                    id="password"
                    name="password"
                    type={show ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className={FIELD}
                  />
                  <button
                    type="button"
                    onClick={() => setShow((s) => !s)}
                    aria-label={show ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#93A096] transition-colors hover:bg-[#0F1A14] hover:text-[#00E585]"
                  >
                    {show ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {tooShort && <p className="mt-1.5 text-xs text-[#E5C463]">At least 6 characters.</p>}
              </div>

              <div>
                <label htmlFor="confirm" className="mb-2 block text-sm font-medium text-[#C9D6CC]">
                  Confirm new password
                </label>
                <input
                  id="confirm"
                  name="confirm"
                  type={show ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="Type it again"
                  className={FIELD}
                />
                {mismatch && <p className="mt-1.5 text-xs text-red-300">Passwords do not match.</p>}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-[#00E585] py-3 text-sm font-semibold text-[#04160C] transition-all duration-300 hover:shadow-[0_0_28px_rgba(0,229,133,0.3)] disabled:opacity-60"
              >
                {loading ? 'Saving…' : 'Save new password'}
              </button>
            </form>
          )}
        </div>
      </motion.div>
    </div>
  );
}
