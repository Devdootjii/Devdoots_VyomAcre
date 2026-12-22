import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  getAgreement,
  updateLeaseRequest,
  getRentLedger,
  createRentSchedule,
  markRentEntry,
} from '../services/api';

/* ------------------------------------------------------------------ */
/* helpers                                                             */
/* ------------------------------------------------------------------ */

const money = (n) =>
  n === null || n === undefined ? '—' : '₹' + Number(n).toLocaleString('en-IN');

const day = (d) =>
  !d
    ? '—'
    : new Date(d).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });

const ROOF_TYPE_LABEL = {
  flat: 'RCC / flat',
  concrete: 'Concrete',
  sloped: 'Sloped',
  tin: 'Tin sheet',
};


/* Turns whatever came back into something a human can act on.
   The backend uses { message }, FastAPI's own 404 uses { detail }, and a
   blocked/CORS failure has no response at all — each is shown differently
   so the cause is obvious instead of a generic "could not load". */
function describeError(err) {
  const res = err?.response;
  if (!res) {
    return 'Could not reach the server. Check your connection and try again.';
  }
  const status = res.status;
  const backendMessage = res.data?.message || res.data?.detail;

  if (status === 404) {
    return backendMessage
      ? `${backendMessage} (HTTP 404)`
      : 'This agreement was not found. The backend may not have the agreement endpoint deployed yet (HTTP 404).';
  }
  if (status === 403) return backendMessage || 'You do not have access to this agreement.';
  if (status === 409) return backendMessage || 'An agreement is created only after the owner accepts.';
  if (status >= 500) {
    return backendMessage
      ? `${backendMessage} (HTTP ${status})`
      : `The server hit an error (HTTP ${status}). Please try again in a minute.`;
  }
  return backendMessage ? `${backendMessage} (HTTP ${status})` : `Could not load this agreement (HTTP ${status}).`;
}

/* ------------------------------------------------------------------ */
/* page                                                                */
/* ------------------------------------------------------------------ */

export default function Agreement() {
  const { id } = useParams();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [rent, setRent] = useState('');
  const [months, setMonths] = useState('');
  const [startDate, setStartDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  const [ledger, setLedger] = useState(null);
  const [rentError, setRentError] = useState('');
  const [rentBusy, setRentBusy] = useState('');

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await getAgreement(id);
        if (!alive) return;
        const payload = res?.data ?? res;
        setData(payload);
        setRent(payload?.terms?.monthly_rent ?? '');
        setMonths(payload?.terms?.lease_months ?? '');
        setStartDate(payload?.terms?.start_date ?? '');
      } catch (err) {
        if (!alive) return;
        setError(describeError(err));
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [id]);

  const loadLedger = useCallback(async () => {
    try {
      const res = await getRentLedger(id);
      setLedger(res?.data ?? res);
      setRentError('');
    } catch (err) {
      setRentError(err?.response?.data?.message || 'Could not load the rent ledger.');
    }
  }, [id]);

  useEffect(() => {
    if (data) loadLedger();
  }, [data, loadLedger]);

  const termsMissing = useMemo(() => {
    if (!data) return false;
    const t = data.terms || {};
    return !t.monthly_rent || !t.lease_months || !t.start_date;
  }, [data]);

  async function saveTerms() {
    setSaveError('');
    const payload = {};
    if (rent !== '') payload.monthly_rent = Number(rent);
    if (months !== '') payload.lease_months = Number(months);
    if (startDate !== '') payload.start_date = startDate;

    if (!Object.keys(payload).length) {
      setSaveError('Fill at least one field.');
      return;
    }

    setSaving(true);
    try {
      await updateLeaseRequest(id, 'accepted', payload);
      const res = await getAgreement(id);
      setData(res?.data ?? res);
    } catch (err) {
      setSaveError(err?.response?.data?.message || 'Could not save the terms. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  /* ---------------- states ---------------- */

  if (loading) {
    return (
      <div className="mx-auto flex min-h-[70vh] max-w-3xl items-center justify-center px-6">
        <p className="text-sm text-[#93A096]">Loading agreement…</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="mx-auto flex min-h-[70vh] max-w-3xl items-center justify-center px-6">
        <div className="w-full rounded-2xl border border-[#1C2A22] bg-[#0A1410] p-8 text-center">
          <h1 className="font-['Space_Grotesk'] text-xl font-semibold text-[#F4F8F5]">
            Agreement not available
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#93A096]">{error}</p>
          <Link
            to="/owner-inbox"
            className="mt-6 inline-block rounded-xl border border-[#1C2A22] px-5 py-2.5 text-sm text-[#F4F8F5] transition-colors hover:border-[#00E585]/50 hover:text-[#00E585]"
          >
            Back to inbox
          </Link>
        </div>
      </div>
    );
  }

  const roof = data.roof || {};
  const owner = data.owner || {};
  const seeker = data.seeker || {};
  const terms = data.terms || {};

  /* ---------------- document ---------------- */

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <style>{`
        @media print {
          /* Navbar, footer and the chat button carry .no-print, so they are
             simply removed and the document flows from the top of the page.
             An absolutely-positioned paper was overflowing the page width,
             so nothing here is taken out of flow. */
          /* index.css sets color-scheme: dark, which makes the browser paint
             the page canvas dark even when body is white. Flip it for print. */
          :root { color-scheme: light !important; }
          html, body { background: #fff !important; }
          body * { background: transparent !important; box-shadow: none !important; }

          .no-print { display: none !important; }

          .paper {
            background: #fff !important;
            margin: 0 !important;
            padding: 0 !important;
            max-width: none !important;
            border: none !important;
            border-radius: 0 !important;
          }

          /* keep table rows and clauses from splitting across pages */
          .paper tr, .paper li { break-inside: avoid; }
          .paper h2 { break-after: avoid; }

          @page { size: A4; margin: 16mm; }
        }
      `}</style>

      {/* actions */}
      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link to="/owner-inbox" className="text-sm text-[#93A096] hover:text-[#00E585]">
          ← Back
        </Link>
        <button
          onClick={() => window.print()}
          className="rounded-xl bg-[#00E585] px-5 py-2.5 text-sm font-semibold text-[#04160C] transition-transform hover:-translate-y-0.5"
        >
          Print / Save as PDF
        </button>
      </div>

      {/* editable terms */}
      {data.can_edit && termsMissing && (
        <div className="no-print mb-6 rounded-2xl border border-[#00E585]/30 bg-[#00E585]/5 p-5">
          <p className="text-sm font-semibold text-[#F4F8F5]">
            Agreement terms are not set yet
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[#93A096]">
            Fill these in once — they appear on the printed agreement. You can change them later.
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <label className="block">
              <span className="mb-1.5 block text-xs text-[#93A096]">Monthly rent (₹)</span>
              <input
                type="number"
                min="0"
                value={rent}
                onChange={(e) => setRent(e.target.value)}
                placeholder="15000"
                className="w-full rounded-xl border border-[#1C2A22] bg-[#071009] px-3 py-2.5 text-sm text-[#F4F8F5] outline-none focus:border-[#00E585]/50"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs text-[#93A096]">Duration (months)</span>
              <input
                type="number"
                min="1"
                value={months}
                onChange={(e) => setMonths(e.target.value)}
                placeholder="36"
                className="w-full rounded-xl border border-[#1C2A22] bg-[#071009] px-3 py-2.5 text-sm text-[#F4F8F5] outline-none focus:border-[#00E585]/50"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs text-[#93A096]">Start date</span>
              <input
                type="date"
                value={startDate || ''}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-xl border border-[#1C2A22] bg-[#071009] px-3 py-2.5 text-sm text-[#F4F8F5] outline-none focus:border-[#00E585]/50"
              />
            </label>
          </div>
          {saveError && <p className="mt-3 text-xs text-[#FF7A6B]">{saveError}</p>}
          <button
            onClick={saveTerms}
            disabled={saving}
            className="mt-4 rounded-xl border border-[#00E585]/50 px-4 py-2 text-sm font-medium text-[#00E585] transition-colors hover:bg-[#00E585]/10 disabled:opacity-50"
          >
            {saving ? 'Saving…' : 'Save terms'}
          </button>
        </div>
      )}

      {/* the document */}
      <article
        className="paper rounded-2xl border border-[#1C2A22] bg-white px-8 py-10 text-[#111] shadow-[0_24px_80px_rgba(0,0,0,0.45)] sm:px-12 sm:py-12"
        style={{
          // Georgia draws old-style figures (3, 4, 5, 7, 9 descend), which
          // makes rent and area look wrong in a legal document. Cambria and
          // Times use lining figures; Georgia stays as the last fallback.
          fontFamily: 'Cambria, "Times New Roman", Georgia, serif',
          fontVariantNumeric: 'lining-nums tabular-nums',
        }}
      >
        <header className="border-b border-[#ddd] pb-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p
                className="text-lg font-bold tracking-tight"
                style={{ fontFamily: "'Space Grotesk', system-ui, sans-serif" }}
              >
                VyomAcre
              </p>
              <p className="mt-0.5 text-[11px] uppercase tracking-[0.18em] text-[#777]">
                Rooftop leasing marketplace
              </p>
            </div>
            <div className="text-right text-[12px] leading-relaxed text-[#444]">
              <p>
                <span className="text-[#777]">Agreement no. </span>
                <strong>{data.agreement_no}</strong>
              </p>
              <p>
                <span className="text-[#777]">Date </span>
                {day(data.accepted_on || data.created_at)}
              </p>
            </div>
          </div>
          <h1 className="mt-6 text-center text-[19px] font-bold uppercase tracking-[0.12em]">
            Rooftop Lease Agreement
          </h1>
        </header>

        <section className="mt-6 text-[13.5px] leading-[1.75]">
          <p>
            This agreement is made between the <strong>Owner</strong> and the{' '}
            <strong>Company</strong> named below, for the use of the rooftop described
            in Schedule A.
          </p>
        </section>

        {/* parties */}
        <section className="mt-6 grid gap-6 sm:grid-cols-2">
          <div>
            <h2 className="mb-2 text-[11px] font-bold uppercase tracking-[0.16em] text-[#777]">
              The Owner
            </h2>
            <p className="text-[13.5px] leading-relaxed">
              <strong>{owner.name || '—'}</strong>
              <br />
              {owner.phone ? `Phone: ${owner.phone}` : ''}
            </p>
          </div>
          <div>
            <h2 className="mb-2 text-[11px] font-bold uppercase tracking-[0.16em] text-[#777]">
              The Company
            </h2>
            <p className="text-[13.5px] leading-relaxed">
              <strong>{seeker.name || '—'}</strong>
              {seeker.phone ? (
                <>
                  <br />
                  Phone: {seeker.phone}
                </>
              ) : null}
              {seeker.email ? (
                <>
                  <br />
                  Email: {seeker.email}
                </>
              ) : null}
            </p>
          </div>
        </section>

        {/* schedule A */}
        <section className="mt-7">
          <h2 className="mb-3 text-[11px] font-bold uppercase tracking-[0.16em] text-[#777]">
            Schedule A — the property
          </h2>
          <table className="w-full border-collapse text-[13px]">
            <tbody>
              <tr className="border-t border-[#e5e5e5]">
                <td className="w-1/2 py-2 pr-4 text-[#555]">Roof type</td>
                <td className="py-2">{ROOF_TYPE_LABEL[roof.roof_type] || roof.roof_type || '—'}</td>
              </tr>
              <tr className="border-t border-[#e5e5e5]">
                <td className="py-2 pr-4 text-[#555]">Area declared by owner</td>
                <td className="py-2">
                  {roof.area_sqft ? `${Number(roof.area_sqft).toLocaleString('en-IN')} sq ft` : '—'}
                </td>
              </tr>
              {roof.gee_estimated_area_sqft ? (
                <tr className="border-t border-[#e5e5e5]">
                  <td className="py-2 pr-4 text-[#555]">Satellite estimate</td>
                  <td className="py-2">
                    {Number(roof.gee_estimated_area_sqft).toLocaleString('en-IN')} sq ft
                    <span className="ml-1 text-[11px] text-[#888]">
                      (pre-screen, not a measurement)
                    </span>
                  </td>
                </tr>
              ) : null}
              <tr className="border-t border-[#e5e5e5]">
                <td className="py-2 pr-4 text-[#555]">Location</td>
                <td className="py-2">
                  {Number(roof.latitude).toFixed(6)}, {Number(roof.longitude).toFixed(6)}
                </td>
              </tr>
              <tr className="border-t border-[#e5e5e5]">
                <td className="py-2 pr-4 text-[#555]">Verification</td>
                <td className="py-2">{String(roof.verification_status || '').replace(/_/g, ' ')}</td>
              </tr>
            </tbody>
          </table>
        </section>

        {/* schedule B */}
        <section className="mt-7">
          <h2 className="mb-3 text-[11px] font-bold uppercase tracking-[0.16em] text-[#777]">
            Schedule B — commercial terms
          </h2>
          <table className="w-full border-collapse text-[13px]">
            <tbody>
              <tr className="border-t border-[#e5e5e5]">
                <td className="w-1/2 py-2 pr-4 text-[#555]">Monthly rent</td>
                <td className="py-2 font-semibold">{money(terms.monthly_rent)}</td>
              </tr>
              <tr className="border-t border-[#e5e5e5]">
                <td className="py-2 pr-4 text-[#555]">Lease period</td>
                <td className="py-2">{terms.lease_months ? `${terms.lease_months} months` : '—'}</td>
              </tr>
              <tr className="border-t border-[#e5e5e5]">
                <td className="py-2 pr-4 text-[#555]">Commencement date</td>
                <td className="py-2">{day(terms.start_date)}</td>
              </tr>
              <tr className="border-t border-b border-[#e5e5e5]">
                <td className="py-2 pr-4 text-[#555]">Total payable over the term</td>
                <td className="py-2 font-semibold">{money(terms.total_payable)}</td>
              </tr>
            </tbody>
          </table>
        </section>

        {/* clauses */}
        <section className="mt-7">
          <h2 className="mb-3 text-[11px] font-bold uppercase tracking-[0.16em] text-[#777]">
            Terms
          </h2>
          <ol className="list-decimal space-y-2 pl-5 text-[13px] leading-[1.7]">
            <li>
              The Owner permits the Company to use the rooftop described in Schedule A for the
              purpose agreed between them, for the period stated in Schedule B.
            </li>
            <li>
              The Company shall pay the monthly rent on or before the seventh day of each month.
            </li>
            <li>
              The Company shall not make any structural change to the rooftop or the building
              without the Owner's written consent.
            </li>
            <li>
              Electricity charges, statutory approvals, and any equipment the Company installs
              are the Company's responsibility. The Company shall restore the rooftop to its
              original condition when the agreement ends.
            </li>
            <li>
              Either party may end this agreement by giving three months' written notice to the
              other.
            </li>
            <li>
              VyomAcre introduced the two parties and provides the listing and verification
              information. VyomAcre is not a party to this agreement and is not responsible for
              the performance of either party. No fee, advance, or commission is payable to
              VyomAcre by the Owner.
            </li>
          </ol>
        </section>

        {/* signatures */}
        <section className="mt-10 grid gap-10 sm:grid-cols-2">
          <div>
            <div className="h-14 border-b border-[#999]" />
            <p className="mt-2 text-[13px] font-semibold">{owner.name || 'Owner'}</p>
            <p className="text-[11px] text-[#777]">Owner — signature and date</p>
          </div>
          <div>
            <div className="h-14 border-b border-[#999]" />
            <p className="mt-2 text-[13px] font-semibold">{seeker.name || 'Company'}</p>
            <p className="text-[11px] text-[#777]">Company — signature and date</p>
          </div>
        </section>

        <footer className="mt-10 border-t border-[#e5e5e5] pt-4 text-[10.5px] leading-relaxed text-[#888]">
          Agreement {data.agreement_no} · generated by VyomAcre on {day(new Date())}. This is a
          plain-language template for the parties to sign; it is not legal advice. Have it checked
          by a lawyer before signing if the lease is large.
        </footer>
      </article>

      {/* rent ledger — VyomAcre records, the two parties pay each other */}
      {data?.terms?.monthly_rent && (
        <section className="no-print mt-8 rounded-2xl border border-[#1C2A22] bg-[#071009] p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-[#F4F8F5]">Rent</h2>
              <p className="mt-1 text-xs text-[#93A096]">
                {ledger?.upi_id
                  ? `Paid directly to ${ledger.upi_id} from the company's UPI app.`
                  : 'The owner has not added a UPI id yet.'}
              </p>
            </div>

            {ledger && ledger.summary.months > 0 && (
              <div className="flex gap-5 text-right text-xs">
                <div>
                  <p className="text-[#5E6B62]">Paid</p>
                  <p className="text-sm font-semibold text-[#00E585]">
                    ₹{ledger.summary.paid.toLocaleString('en-IN')}
                  </p>
                </div>
                <div>
                  <p className="text-[#5E6B62]">Due</p>
                  <p className="text-sm font-semibold text-[#E8894E]">
                    ₹{ledger.summary.due.toLocaleString('en-IN')}
                  </p>
                </div>
              </div>
            )}
          </div>

          {rentError && <p className="mt-3 text-xs text-red-300">{rentError}</p>}

          {ledger && ledger.summary.months === 0 ? (
            <div className="mt-4">
              <p className="text-sm text-[#93A096]">
                No months created yet — they come from the rent and duration above.
              </p>
              {ledger.can_edit && (
                <button
                  onClick={async () => {
                    setRentBusy('schedule');
                    try {
                      await createRentSchedule(id);
                      await loadLedger();
                    } catch (err) {
                      setRentError(err?.response?.data?.message || 'Could not create the schedule.');
                    } finally {
                      setRentBusy('');
                    }
                  }}
                  disabled={rentBusy === 'schedule'}
                  className="mt-3 rounded-xl bg-[#00E585] px-5 py-2.5 text-sm font-semibold text-[#04160C] disabled:opacity-60"
                >
                  {rentBusy === 'schedule' ? 'Creating…' : 'Create rent schedule'}
                </button>
              )}
            </div>
          ) : (
            <div className="mt-4 divide-y divide-[#121D17]">
              {ledger?.entries?.map((e) => {
                const paid = e.status === 'paid';
                const upi = ledger.upi_id;
                const payLink = upi
                  ? `upi://pay?pa=${encodeURIComponent(upi)}&pn=${encodeURIComponent(
                      owner.name || 'Owner'
                    )}&am=${e.amount}&cu=INR&tn=${encodeURIComponent(`Rent ${e.period}`)}`
                  : null;

                return (
                  <div key={e.id} className="flex flex-wrap items-center gap-3 py-2.5 text-sm">
                    <span className="font-mono text-xs text-[#93A096]">{e.period}</span>
                    <span className="text-[#F4F8F5]">₹{e.amount.toLocaleString('en-IN')}</span>
                    <span
                      className={
                        'rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ' +
                        (paid
                          ? 'border-[#00E585]/40 bg-[#00E585]/10 text-[#00E585]'
                          : 'border-[#E8894E]/40 bg-[#E8894E]/10 text-[#E8894E]')
                      }
                    >
                      {paid ? `paid ${day(e.paid_on)}` : 'due'}
                    </span>

                    <div className="ml-auto flex items-center gap-2">
                      {!paid && payLink && (
                        <a
                          href={payLink}
                          className="rounded-lg border border-[#00E585]/40 px-3 py-1.5 text-xs font-semibold text-[#00E585] hover:bg-[#00E585]/10"
                        >
                          Pay via UPI
                        </a>
                      )}
                      {ledger.can_edit && (
                        <button
                          onClick={async () => {
                            setRentBusy(e.id);
                            try {
                              await markRentEntry(id, e.id, paid ? 'due' : 'paid');
                              await loadLedger();
                            } catch (err) {
                              setRentError(err?.response?.data?.message || 'Could not update that month.');
                            } finally {
                              setRentBusy('');
                            }
                          }}
                          disabled={rentBusy === e.id}
                          className="rounded-lg border border-[#24352B] px-3 py-1.5 text-xs text-[#D7E2DA] hover:border-[#00E585]/50 disabled:opacity-50"
                        >
                          {rentBusy === e.id ? '…' : paid ? 'Mark due' : 'Mark paid'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
