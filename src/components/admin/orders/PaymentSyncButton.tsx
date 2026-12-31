'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

/** Targeted provider checks for refunds or order attempts; otherwise existing general sync. */
export default function PaymentSyncButton({ refundId, orderId }: { refundId?: string; orderId?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch('/api/admin/reconciliation/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(refundId ? { checkRefundId: refundId } : orderId ? { orderId } : {}),
      });
      const json = await response.json().catch(() => null);
      if (!response.ok) setMessage(json?.error?.message ?? 'Check failed. Try again.');
      else if (json?.summary) {
        const s = json.summary;
        setMessage(
          `Checked ${s.ordersChecked} orders and ${s.refundsChecked} refunds. ` +
            `Recovered ${s.paymentsRecovered}, settled ${s.refundsSettled}, errors ${s.errors}.`
        );
      } else if (json?.orderReview) {
        const s = json.orderReview;
        setMessage(s.outcome === 'no_reference'
          ? 'No gateway order reference yet. No provider decline has been verified.'
          : `Checked ${s.checked} attempts: ${s.failed} failed, ${s.captured} captured, ${s.authorized} authorized, ${s.refunded} refunded, ${s.unverified} mismatched. See Payment Attempts for reasons. Order status was not changed. If a captured payment is missing locally, ask the store administrator to reconcile it.`);
      } else if (json?.outcome === 'processed') setMessage('Provider confirmed the refund was processed.');
      else if (json?.outcome === 'failed') setMessage('Refund is recorded as failed. Review the record.');
      else if (json?.outcome === 'processing') setMessage('Provider still reports processing.');
      else if (json?.outcome === 'not_found') setMessage('No matching refund found. Outcome is still uncertain; no refund was released.');
      else setMessage('Refund not available for review.');
      router.refresh();
    } catch {
      setMessage('Could not reach the server.');
    }
    setBusy(false);
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={run}
        disabled={busy}
        className="rounded-md border border-maroon px-3 py-1.5 text-xs font-medium text-maroon transition-colors hover:bg-maroon hover:text-ivory disabled:opacity-60"
      >
        {busy ? 'Checking…' : refundId ? 'Check refund status' : orderId ? 'Check payment attempts' : 'Check with Razorpay'}
      </button>
      {message && <p role="status" className="max-w-xs text-xs text-ink-muted">{message}</p>}
    </div>
  );
}
