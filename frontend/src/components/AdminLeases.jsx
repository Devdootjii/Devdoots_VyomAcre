import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw, ShieldCheck, Building2, Users, Send, IndianRupee } from 'lucide-react';
import { getAdminLeases } from '../services/api';

const STATUS_STYLE = {
  pending: 'border-[#E8894E]/40 bg-[#E8894E]/10 text-[#E8894E]',
  accepted: 'border-[#00E585]/40 bg-[#00E585]/10 text-[#00E585]',
  rejected: 'border-red-500/40 bg-red-500/10 text-red-300',
};

const fmtDate = (d) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

const money = (n) => (n == null ? '—' : '₹' + Number(n).toLocaleString('en-IN'));

export default function AdminLeases() {
  const [leases, setLeases] = useState([]);
  const [total, setTotal] = useState(0);
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (status) params.status = status;
      const res = await getAdminLeases(params);
      const d = res?.data ?? res;
      setLeases(d?.leases || []);
      setTotal(d?.total || 0);
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not load lease requests.');
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="min-h-screen bg-[#050A08] text-[#E7EFE9]" style={{ fontFamily: 'Inter, system-ui, sans-serif' }}>
      <div className="mx-auto max-w-6xl px-6 pb-16 pt-28 sm:px-10 lg:px-16">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2.5 rounded-full border border-[#1C2A22] bg-[#0A1410]/80 px-4 py-1.5">
              <ShieldCheck size={13} className="text-[#E8894E]" />
              <span className="text-xs font-medium text-[#93A096]">Admin · Deals</span>
            </div>
            <h1
              className="mt-6 text-4xl font-bold tracking-tight text-[#F4F8F5] sm:text-5xl"
              style={{ fontFamily: "'Space Grotesk', Inter, sans-serif" }}
            >
              Every lease <span className="text-[#00E585]">request</span>
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-[#93A096]">
              {total} request{total === 1 ? '' : 's'} — who asked for which roof, and where it stands.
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
              to="/admin/users"
              className="inline-flex items-center gap-2 rounded-xl border border-[#24352B] bg-[#0A1410] px-4 py-3 text-sm font-medium text-[#D7E2DA] transition-colors hover:border-[#00E585]/50"
            >
              <Users size={14} />
              Accounts
            </Link>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <div className="flex gap-1.5">
            {[
              { key: '', label: 'All' },
              { key: 'pending', label: 'Pending' },
              { key: 'accepted', label: 'Accepted' },
              { key: 'rejected', label: 'Rejected' },
            ].map((f) => (
              <button
                key={f.key}
                onClick={() => setStatus(f.key)}
                className={
                  'rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ' +
                  (status === f.key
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
            className="ml-auto inline-flex items-center gap-2 rounded-xl border border-[#24352B] px-4 py-2.5 text-sm text-[#D7E2DA] transition-colors hover:border-[#00E585]/50 hover:text-[#00E585]"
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

        <div className="mt-8">
          {loading ? (
            <p className="text-sm text-[#93A096]">Loading requests…</p>
          ) : leases.length === 0 ? (
            <div className="rounded-2xl border border-[#1C2A22] bg-[#0A1410] px-6 py-14 text-center">
              <Send size={26} className="mx-auto text-[#24352B]" />
              <p className="mt-3 text-sm text-[#93A096]">No lease requests here yet.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {leases.map((l) => (
                <div
                  key={l.id}
                  className="rounded-2xl border border-[#1C2A22] bg-[#0A1410] px-5 py-4 transition-colors hover:border-[#00E585]/25"
                >
                  <div className="flex flex-wrap items-center gap-3">
                    <span
                      className={
                        'rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ' +
                        (STATUS_STYLE[l.status] || STATUS_STYLE.pending)
                      }
                    >
                      {l.status}
                    </span>
                    <span className="text-base font-semibold text-[#F4F8F5]">
                      {l.company_name || l.seeker?.name || 'Company'}
                    </span>
                    <span className="ml-auto font-mono text-[10px] tracking-wider text-[#3A4A40]">
                      #{String(l.id).substring(0, 8)}
                    </span>
                  </div>

                  <div className="mt-3 grid gap-2 text-xs text-[#93A096] sm:grid-cols-2">
                    <p>
                      <span className="text-[#5E6B62]">Seeker: </span>
                      {l.seeker ? `${l.seeker.name} · ${l.seeker.email} · ${l.seeker.phone}` : 'account removed'}
                    </p>
                    <p>
                      <span className="text-[#5E6B62]">Roof: </span>
                      {l.roof
                        ? `${l.roof.owner_name} · ${l.roof.phone_number} · ${Number(l.roof.area_sqft).toLocaleString('en-IN')} sq ft · ${l.roof.roof_type}`
                        : 'listing removed'}
                    </p>
                    <p className="inline-flex items-center gap-1.5">
                      <IndianRupee size={11} />
                      {money(l.monthly_rent)}
                      {l.lease_months ? ` × ${l.lease_months} months` : ''}
                    </p>
                    <p>Requested {fmtDate(l.created_at)}</p>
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
