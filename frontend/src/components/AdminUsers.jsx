import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search, RefreshCw, ShieldCheck, KeyRound, Copy, Check, Users, Building2, Send, Trash2,
} from 'lucide-react';
import { getAdminUsers, adminResetUserPassword, adminDeleteUser } from '../services/api';

const ROLE_STYLE = {
  admin: 'border-[#E8894E]/40 bg-[#E8894E]/10 text-[#E8894E]',
  owner: 'border-[#00E585]/30 bg-[#00E585]/10 text-[#00E585]',
  seeker: 'border-[#24352B] bg-[#0F1A14] text-[#C9D6CC]',
};

const fmtDate = (d) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

export default function AdminUsers() {
  const [users, setUsers] = useState([]);
  const [total, setTotal] = useState(0);
  const [query, setQuery] = useState('');
  const [role, setRole] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [issued, setIssued] = useState(null); // { email, temporary_password }
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (query.trim()) params.q = query.trim();
      if (role) params.role = role;
      const res = await getAdminUsers(params);
      const d = res?.data ?? res;
      setUsers(d?.users || []);
      setTotal(d?.total || 0);
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not load accounts.');
    } finally {
      setLoading(false);
    }
  }, [query, role]);

  // search runs on Enter or the button; the role filter reloads on change
  useEffect(() => {
    load();
  }, [role]);

  async function deleteAccount(user) {
    const hasRoofs = user.roofs > 0;
    const ok = window.confirm(
      hasRoofs
        ? `Delete ${user.email} AND their ${user.roofs} listing(s)?\n\nThis cannot be undone.`
        : `Delete ${user.email} permanently?\n\nThis cannot be undone.`
    );
    if (!ok) return;

    setBusyId(user.id + '-del');
    setError('');
    try {
      await adminDeleteUser(user.id, hasRoofs);
      setUsers((prev) => prev.filter((u) => u.id !== user.id));
      setTotal((t) => Math.max(0, t - 1));
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not delete that account.');
    } finally {
      setBusyId(null);
    }
  }

  async function resetPassword(user) {
    if (!window.confirm(`Set a temporary password for ${user.email}?`)) return;
    setBusyId(user.id);
    setError('');
    try {
      const res = await adminResetUserPassword(user.id);
      setIssued(res?.data ?? res);
      setCopied(false);
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not reset that password.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="min-h-screen bg-[#050A08] text-[#E7EFE9]" style={{ fontFamily: 'Inter, system-ui, sans-serif' }}>
      <div className="mx-auto max-w-6xl px-6 pb-16 pt-28 sm:px-10 lg:px-16">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2.5 rounded-full border border-[#1C2A22] bg-[#0A1410]/80 px-4 py-1.5">
              <ShieldCheck size={13} className="text-[#E8894E]" />
              <span className="text-xs font-medium text-[#93A096]">Admin · Accounts</span>
            </div>
            <h1
              className="mt-6 text-4xl font-bold tracking-tight text-[#F4F8F5] sm:text-5xl"
              style={{ fontFamily: "'Space Grotesk', Inter, sans-serif" }}
            >
              Who is on <span className="text-[#00E585]">VyomAcre</span>
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-[#93A096]">
              {total} account{total === 1 ? '' : 's'} — owners, seekers and admins, with how many
              roofs and requests each one has.
            </p>
          </div>

          <div className="flex gap-2">
            <Link
              to="/admin"
              className="inline-flex items-center gap-2 rounded-xl border border-[#24352B] bg-[#0A1410] px-4 py-3 text-sm font-medium text-[#D7E2DA] transition-colors hover:border-[#00E585]/50"
            >
              <Building2 size={14} />
              Rooftops
            </Link>
            <Link
              to="/admin/leases"
              className="inline-flex items-center gap-2 rounded-xl border border-[#24352B] bg-[#0A1410] px-4 py-3 text-sm font-medium text-[#D7E2DA] transition-colors hover:border-[#00E585]/50"
            >
              <Send size={14} />
              Leases
            </Link>
          </div>
        </div>

        {/* filters */}
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <div className="relative min-w-[240px] flex-1">
            <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5E6B62]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && load()}
              placeholder="Search name, email or phone…"
              className="w-full rounded-xl border border-[#1C2A22] bg-[#0A1410] py-2.5 pl-10 pr-4 text-sm text-[#F4F8F5] outline-none placeholder:text-[#5E6B62] focus:border-[#00E585]/50"
            />
          </div>

          <div className="flex gap-1.5">
            {[
              { key: '', label: 'All' },
              { key: 'owner', label: 'Owners' },
              { key: 'seeker', label: 'Seekers' },
              { key: 'admin', label: 'Admins' },
            ].map((f) => (
              <button
                key={f.key}
                onClick={() => setRole(f.key)}
                className={
                  'rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ' +
                  (role === f.key
                    ? 'bg-[#00E585]/10 text-[#00E585]'
                    : 'text-[#93A096] hover:text-[#F4F8F5]')
                }
              >
                {f.label}
              </button>
            ))}
          </div>

          <button
            onClick={load}
            className="inline-flex items-center gap-2 rounded-xl border border-[#24352B] px-4 py-2.5 text-sm text-[#D7E2DA] transition-colors hover:border-[#00E585]/50 hover:text-[#00E585]"
          >
            <RefreshCw size={14} />
            Refresh
          </button>
        </div>

        {error && (
          <div className="mt-6 rounded-xl border border-red-500/25 bg-red-500/[0.07] px-4 py-3 text-sm text-red-300">
            {error}
          </div>
        )}

        {/* issued password */}
        {issued && (
          <div className="mt-6 rounded-xl border border-[#E8894E]/35 bg-[#E8894E]/[0.07] px-4 py-4">
            <p className="text-sm font-semibold text-[#F4F8F5]">Temporary password for {issued.email}</p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <code className="rounded-lg border border-[#1C2A22] bg-[#071009] px-3 py-2 font-mono text-sm text-[#00E585]">
                {issued.temporary_password}
              </code>
              <button
                onClick={() => {
                  navigator.clipboard?.writeText(issued.temporary_password);
                  setCopied(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#24352B] px-3 py-1.5 text-xs text-[#D7E2DA] hover:border-[#00E585]/50"
              >
                {copied ? <Check size={12} /> : <Copy size={12} />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                onClick={() => setIssued(null)}
                className="ml-auto text-xs text-[#5E6B62] hover:text-[#93A096]"
              >
                Dismiss
              </button>
            </div>
            <p className="mt-2 text-[11px] text-[#93A096]">
              Shown once. It is not stored anywhere in readable form.
            </p>
          </div>
        )}

        {/* list */}
        <div className="mt-8">
          {loading ? (
            <p className="text-sm text-[#93A096]">Loading accounts…</p>
          ) : users.length === 0 ? (
            <div className="rounded-2xl border border-[#1C2A22] bg-[#0A1410] px-6 py-14 text-center">
              <Users size={26} className="mx-auto text-[#24352B]" />
              <p className="mt-3 text-sm text-[#93A096]">No accounts match that search.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {users.map((u) => (
                <div
                  key={u.id}
                  className="flex flex-wrap items-center gap-4 rounded-2xl border border-[#1C2A22] bg-[#0A1410] px-5 py-4 transition-colors hover:border-[#00E585]/25"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="text-base font-semibold text-[#F4F8F5]">{u.name}</span>
                      <span
                        className={
                          'rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ' +
                          (ROLE_STYLE[u.role] || ROLE_STYLE.seeker)
                        }
                      >
                        {u.role}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-xs text-[#93A096]">
                      {u.email} · {u.phone} · joined {fmtDate(u.created_at)}
                    </p>
                  </div>

                  <div className="flex items-center gap-4 text-xs text-[#93A096]">
                    <span className="inline-flex items-center gap-1.5">
                      <Building2 size={12} />
                      {u.roofs} roof{u.roofs === 1 ? '' : 's'}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Send size={12} />
                      {u.requests} request{u.requests === 1 ? '' : 's'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => resetPassword(u)}
                      disabled={busyId === u.id}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#24352B] px-3.5 py-2 text-xs font-medium text-[#D7E2DA] transition-colors hover:border-[#E8894E]/50 hover:text-[#E8894E] disabled:opacity-50"
                    >
                      <KeyRound size={12} />
                      {busyId === u.id ? 'Resetting…' : 'Reset password'}
                    </button>

                    <button
                      onClick={() => deleteAccount(u)}
                      disabled={busyId === u.id + '-del'}
                      title="Delete permanently"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#24352B] px-3 py-2 text-xs font-medium text-[#93A096] transition-colors hover:border-red-500/50 hover:text-red-400 disabled:opacity-50"
                    >
                      <Trash2 size={12} />
                      {busyId === u.id + '-del' ? 'Deleting…' : 'Delete'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
