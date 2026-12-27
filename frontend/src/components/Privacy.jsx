import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, Database, Eye, Clock, UserCheck, Mail } from 'lucide-react';

/* ============================================================
   VyomAcre — Privacy Policy
   Written for the consent checkbox on the sign-up form
   (DPDP Act, 2023). Short on purpose: what we take, why,
   who sees it, and how to get it removed.
   ============================================================ */

const SECTIONS = [
  {
    icon: Database,
    title: 'What we collect',
    body: [
      'When you create an account: your name, email address, phone number and a password. The password is stored only as a one-way hash — nobody at VyomAcre can read it.',
      'If you list a roof: the roof type, the map pin (latitude and longitude), the area in square feet, the photos and the video you upload, and the measured area our admin records.',
      'If you are a business: your name, email, phone number and the lease requests you send.',
      'If you add a UPI id in Settings: that id, so a company can pay you rent directly.',
    ],
  },
  {
    icon: Eye,
    title: 'Who can see it',
    body: [
      'Your phone number is never shown on a listing. It is shared with a business only after you accept its lease request.',
      'Your rooftop details, photos and video are shown on the public map once the listing is checked.',
      'Admins see every listing and account in order to check roofs, answer support requests and keep the platform clean.',
      'Photos and videos are stored on Cloudinary. We do not sell or rent your data to anyone.',
    ],
  },
  {
    icon: Clock,
    title: 'How long we keep it',
    body: [
      'Until you ask us to delete it. You can delete a listing from your dashboard, or ask us to delete your whole account.',
      'Lease records are kept after a lease is accepted, because both sides may need the agreement and the rent ledger later.',
    ],
  },
  {
    icon: UserCheck,
    title: 'Your rights',
    body: [
      'Under the Digital Personal Data Protection Act, 2023 you can ask what we hold about you, ask us to correct it, ask us to delete it, or withdraw your consent at any time.',
      'Withdrawing consent means we stop using your data and close your account.',
      'Write to us on WhatsApp at 93350 34238 or email kdivyansh453@gmail.com, and we will act on the request.',
    ],
  },
  {
    icon: ShieldCheck,
    title: 'How we keep it safe',
    body: [
      'Passwords are hashed with bcrypt. Sign-in uses short-lived signed tokens. Login and sign-up are rate-limited against guessing.',
      'We never store card or bank details — VyomAcre does not take payments and never holds your rent money.',
    ],
  },
];

export default function Privacy() {
  return (
    <div className="min-h-screen bg-[#050A08] text-[#E7EFE9]">
      <div className="mx-auto max-w-3xl px-6 py-16 sm:py-20">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#E8894E]">
          Legal
        </p>
        <h1 className="vy-head mt-3 text-4xl font-bold tracking-tight text-[#F4F8F5] sm:text-5xl">
          Privacy Policy
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-[#93A096]">
          Last updated 27 December 2026. This is the notice you agree to when you tick the consent
          box while creating a VyomAcre account.
        </p>

        <div className="mt-12 space-y-10">
          {SECTIONS.map(({ icon: Icon, title, body }) => (
            <section key={title}>
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#1C2A22] bg-[#0A1410]">
                  <Icon size={17} className="text-[#00E585]" />
                </span>
                <h2 className="vy-head text-xl font-semibold text-[#F4F8F5]">{title}</h2>
              </div>
              <div className="mt-4 space-y-3 pl-12">
                {body.map((line) => (
                  <p key={line} className="text-sm leading-relaxed text-[#A6B1A8]">
                    {line}
                  </p>
                ))}
              </div>
            </section>
          ))}

          <section>
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#1C2A22] bg-[#0A1410]">
                <Mail size={17} className="text-[#00E585]" />
              </span>
              <h2 className="vy-head text-xl font-semibold text-[#F4F8F5]">Contact</h2>
            </div>
            <div className="mt-4 space-y-3 pl-12">
              <p className="text-sm leading-relaxed text-[#A6B1A8]">
                Questions about your data, or a request to delete it: WhatsApp{' '}
                <span className="text-[#F4F8F5]">93350 34238</span> or email{' '}
                <span className="text-[#F4F8F5]">kdivyansh453@gmail.com</span>.
              </p>
              <p className="text-sm leading-relaxed text-[#A6B1A8]">
                We keep a sign-in token in your browser&rsquo;s local storage so you stay logged in.
                There are no advertising cookies.
              </p>
            </div>
          </section>
        </div>

        <div className="mt-14 border-t border-[#121D17] pt-8">
          <Link
            to="/signup"
            className="text-sm font-medium text-[#00E585] underline underline-offset-4"
          >
            Back to sign up
          </Link>
        </div>
      </div>
    </div>
  );
}
