import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Mail, ArrowLeft, MessageCircle } from 'lucide-react';
import { forgotPassword, getAuthCapabilities } from '../services/api';

const FIELD =
  'w-full rounded-xl border border-[#1C2A22] bg-[#0A1410] px-4 py-3 text-sm text-[#F4F8F5] outline-none transition-all duration-300 placeholder:text-[#5E6B62] focus:border-[#00E585]/50 focus:shadow-[0_0_0_3px_rgba(0,229,133,0.08)]';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [emailReset, setEmailReset] = useState(null);

  useEffect(() => {
    getAuthCapabilities()
      .then((res) => {
        const d = res?.data ?? res;
        setEmailReset(Boolean(d?.email_reset));
      })
      .catch(() => setEmailReset(null));
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (!email.trim()) {
      setError('Enter the email you signed up with.');
      return;
    }
    setLoading(true);
    try {
      await forgotPassword(email.trim());
      setSent(true);
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not start the reset. Please try again.');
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
        <Link
          to="/login"
          className="mb-6 inline-flex items-center gap-2 text-sm text-[#93A096] transition-colors hover:text-[#00E585]"
        >
          <ArrowLeft size={15} />
          Back to log in
        </Link>

        <h1
          className="text-3xl font-semibold tracking-[-0.02em]"
          style={{ fontFamily: "'Space Grotesk', Inter, system-ui, sans-serif" }}
        >
          Forgot your password?
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#93A096]">
          Enter your email and we will send a link to set a new password.
        </p>

        <div className="mt-6 rounded-2xl border border-[#1C2A22] bg-[#071009]/70 p-6 backdrop-blur sm:p-8">
          {sent ? (
            <div>
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-full border border-[#00E585]/40 bg-[#00E585]/10">
                <Mail size={18} className="text-[#00E585]" />
              </div>
              <h2 className="text-lg font-semibold text-[#F4F8F5]">Check your inbox</h2>
              <p className="mt-2 text-sm leading-relaxed text-[#93A096]">
                If an account uses <span className="text-[#E7EFE9]">{email}</span>, a reset link is
                on its way. It works once and expires in 30 minutes.
              </p>
              {emailReset === false && (
                <div className="mt-4 rounded-xl border border-[#E5C463]/30 bg-[#E5C463]/[0.07] px-4 py-3 text-[13px] leading-relaxed text-[#E5C463]">
                  Heads up: email sending is not switched on for this deployment yet, so no mail
                  will arrive. Message us on WhatsApp and we will reset it for you.
                </div>
              )}
              <Link
                to="/login"
                className="mt-6 inline-block rounded-xl bg-[#00E585] px-5 py-2.5 text-sm font-semibold text-[#04160C]"
              >
                Back to log in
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
                <label htmlFor="email" className="mb-2 block text-sm font-medium text-[#C9D6CC]">
                  Email address
                </label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className={FIELD}
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-[#00E585] py-3 text-sm font-semibold text-[#04160C] transition-all duration-300 hover:shadow-[0_0_28px_rgba(0,229,133,0.3)] disabled:opacity-60"
              >
                {loading ? 'Sending…' : 'Send reset link'}
              </button>
            </form>
          )}

          <div className="mt-6 border-t border-[#1C2A22] pt-5">
            <a
              href="https://wa.me/919335034238?text=Namaste%2C%20mujhe%20apna%20VyomAcre%20password%20reset%20karwana%20hai."
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 text-sm text-[#93A096] transition-colors hover:text-[#00E585]"
            >
              <MessageCircle size={15} />
              Or message us on WhatsApp
            </a>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
