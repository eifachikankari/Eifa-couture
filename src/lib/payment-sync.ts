import 'server-only';

/* Recovery for missed webhooks and unresolved refunds. Reads state from
   Razorpay and applies only what Razorpay confirms. */

import { logPaymentEvent, shortRef } from '@/lib/payment-log';
import { getRazorpayInstance, normalizeRazorpayMethod } from '@/lib/razorpay';
import { refundPaymentOnCancelledOrder } from '@/lib/refund-cancelled-payment';
import { recordRefundResult } from '@/lib/refund-result';
import { createServiceClient } from '@/lib/supabase/service';

const BATCH = 5; // small, because Workers limit subrequests per invocation
const MIN_AGE_MS = 5 * 60 * 1000;
const LOOKBACK_MS = 7 * 24 * 60 * 60 * 1000;

interface PendingOrder { id: string; total: number; payment_provider_ref: string }
interface RefundRow {
  id: string;
  amount: number;
  razorpay_payment_id: string;
  razorpay_refund_id: string | null;
  created_at: string;
}
interface ProviderRefund {
  id: string;
  status: string;
  amount?: number;
  payment_id?: string;
  currency?: string;
  notes?: Record<string, unknown> | unknown[];
}

const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

async function findProviderRefund(row: RefundRow): Promise<ProviderRefund | null> {
  // Search a bounded number of pages; absence is never proof of failure.
  for (let skip = 0; skip < 500; skip += 100) {
    const list = await getRazorpayInstance().payments.fetchMultipleRefund(row.razorpay_payment_id, { count: 100, skip });
    const items = list.items as unknown as ProviderRefund[];
    const matches = items.filter((r) => row.razorpay_refund_id
      ? r.id === row.razorpay_refund_id
      : !Array.isArray(r.notes) && r.notes?.refund_id === row.id);
    if (matches.length > 1) throw new Error('multiple_matching_refunds');
    const found = matches[0];
    if (found) {
      if ((found.payment_id && found.payment_id !== row.razorpay_payment_id) ||
          (found.currency && found.currency !== 'INR') ||
          Number(found.amount) !== Math.round(Number(row.amount) * 100)) {
        throw new Error('refund_mismatch');
      }
      return found;
    }
    if (items.length < 100) break;
  }
  return null;
}

async function importRefunds(paymentId: string) {
  const list = await getRazorpayInstance().payments.fetchMultipleRefund(paymentId, { count: 100 });
  for (const refund of list.items as unknown as ProviderRefund[]) {
    const { error } = await createServiceClient().rpc('record_external_refund', {
      p_razorpay_payment_id: paymentId,
      p_razorpay_refund_id: refund.id,
      p_amount_paise: Number(refund.amount),
      p_provider_status: refund.status,
      p_event_type: 'reconciliation',
    });
    if (error) throw new Error('refund_import_failed');
  }
}

/** Retries an automatic refund that was interrupted before any refund was recorded. */
async function syncCancelledPaidOrders(summary: SyncSummary) {
  const service = createServiceClient();
  const { data, error } = await service
    .from('orders')
    .select('id, order_number')
    .eq('payment_provider', 'razorpay')
    .eq('status', 'cancelled')
    .eq('payment_status', 'paid')
    .lte('updated_at', ago(MIN_AGE_MS))
    .order('payment_synced_at', { ascending: true, nullsFirst: true })
    .limit(BATCH);
  if (error) throw new Error('order_lookup_failed');

  for (const order of (data ?? []) as { id: string; order_number: string }[]) {
    const existing = await service.from('refunds').select('id').eq('order_id', order.id).limit(1);
    if (existing.error) summary.errors += 1;
    // Any refund row, even a declined one, is left for an admin.
    else if (!existing.data?.length) {
      await refundPaymentOnCancelledOrder({ orderId: order.id, orderNumber: order.order_number });
    }
    await service.from('orders').update({ payment_synced_at: new Date().toISOString() }).eq('id', order.id);
  }
}

async function syncPayments(summary: SyncSummary) {
  const service = createServiceClient();
  const { data, error } = await service
    .from('orders')
    .select('id, total, payment_provider_ref')
    .eq('payment_provider', 'razorpay')
    .in('payment_status', ['pending', 'failed'])
    .not('payment_provider_ref', 'is', null)
    .gte('placed_at', ago(LOOKBACK_MS))
    .lte('placed_at', ago(MIN_AGE_MS))
    .order('payment_synced_at', { ascending: true, nullsFirst: true })
    .limit(BATCH);
  if (error) throw new Error('order_lookup_failed');

  for (const order of (data ?? []) as PendingOrder[]) {
    summary.ordersChecked += 1;
    try {
      const list = await getRazorpayInstance().orders.fetchPayments(order.payment_provider_ref);
      const expected = Math.round(Number(order.total) * 100);
      for (const attempt of list.items) {
        if (attempt.order_id !== order.payment_provider_ref || attempt.currency !== 'INR' ||
            Number(attempt.amount) !== expected || !['failed', 'created', 'authorized'].includes(attempt.status)) continue;
        const { error: attemptError } = await service.rpc('record_payment_attempt', {
          p_order_id: order.id, p_razorpay_order_id: order.payment_provider_ref,
          p_razorpay_payment_id: attempt.id, p_amount_paise: expected, p_currency: 'INR',
          p_status: attempt.status, p_payment_method: normalizeRazorpayMethod(attempt),
          p_error_code: attempt.status === 'failed' ? attempt.error_code ?? null : null,
          p_error_reason: attempt.status === 'failed' ? attempt.error_reason ?? null : null,
          p_source: 'system',
        });
        if (attemptError) throw new Error('attempt_record_failed');
      }
      const captured = list.items.filter(
        (p) =>
          p.status === 'captured' &&
          p.order_id === order.payment_provider_ref &&
          p.currency === 'INR' &&
          Number(p.amount) === expected
      );
      for (const payment of captured) {
        const method = normalizeRazorpayMethod(payment as { method?: string });
        const { error: captureAttemptError } = await service.rpc('record_payment_attempt', {
          p_order_id: order.id,
          p_razorpay_order_id: order.payment_provider_ref,
          p_razorpay_payment_id: payment.id,
          p_status: 'captured',
          p_amount_paise: expected,
          p_currency: 'INR',
          p_payment_method: method,
          p_source: 'system',
        });
        if (captureAttemptError) throw new Error('capture_attempt_record_failed');
        const { data: settled, error: settleError } = await service.rpc('mark_order_paid', {
          p_order_id: order.id,
          p_razorpay_payment_id: payment.id,
          p_razorpay_signature: 'reconciliation',
          p_payment_method: method,
          p_actor_type: 'system',
        });
        if (settleError) {
          if (!settleError.message?.includes('payment_id_conflict')) throw new Error('settle_failed');
          await service.rpc('record_duplicate_capture', {
            p_order_id: order.id,
            p_razorpay_payment_id: payment.id,
          });
          continue;
        }
        summary.paymentsRecovered += 1;
        // A partial refund made while the webhooks were missed must be recorded too.
        if (Number((payment as { amount_refunded?: number }).amount_refunded ?? 0) > 0) {
          await importRefunds(payment.id);
        }
        if (settled?.cancelled_order_paid) {
          await refundPaymentOnCancelledOrder({ orderId: order.id, orderNumber: settled.order_number });
        }
      }
    } catch {
      summary.errors += 1;
      logPaymentEvent('warn', 'sync_order_failed', { orderId: order.id });
    }
    await service.from('orders').update({ payment_synced_at: new Date().toISOString() }).eq('id', order.id);
  }
}

async function syncRefunds(summary: SyncSummary) {
  const service = createServiceClient();
  const { data, error } = await service
    .from('refunds')
    .select('id, amount, razorpay_payment_id, razorpay_refund_id, created_at')
    .eq('status', 'processing')
    .lte('created_at', ago(MIN_AGE_MS))
    .order('updated_at', { ascending: true })
    .limit(BATCH);
  if (error) throw new Error('refund_lookup_failed');

  for (const row of (data ?? []) as RefundRow[]) {
    summary.refundsChecked += 1;
    try {
      const found = await findProviderRefund(row);
      if (!found) {
        summary.refundsNotFound += 1;
        await service.from('refunds').update({ updated_at: new Date().toISOString() }).eq('id', row.id);
        continue;
      }
      const result = await recordRefundResult(service, row.id, Math.round(Number(row.amount) * 100), {
        razorpayRefundId: found.id,
        status: found.status,
        amount: Number(found.amount),
      });
      if (result.status !== 'processing') summary.refundsSettled += 1;
      else await service.from('refunds').update({ updated_at: new Date().toISOString() }).eq('id', row.id);
    } catch {
      summary.errors += 1;
      // Move to the back of the queue so one bad row cannot starve the rest.
      await service.from('refunds').update({ updated_at: new Date().toISOString() }).eq('id', row.id);
      logPaymentEvent('warn', 'sync_refund_failed', { refundId: shortRef(row.id) });
    }
  }
}

export interface SyncSummary {
  ordersChecked: number;
  paymentsRecovered: number;
  refundsChecked: number;
  refundsSettled: number;
  refundsNotFound: number;
  errors: number;
}

export async function runPaymentSync(): Promise<SyncSummary> {
  const summary: SyncSummary = {
    ordersChecked: 0, paymentsRecovered: 0, refundsChecked: 0,
    refundsSettled: 0, refundsNotFound: 0, errors: 0,
  };
  const startedAt = new Date().toISOString();
  await syncPayments(summary);
  // Expire reservations only when every due payment was checked successfully.
  const due = await createServiceClient()
    .from('orders')
    .select('id, payment_synced_at')
    .eq('payment_provider', 'razorpay')
    .eq('payment_status', 'pending')
    .not('payment_provider_ref', 'is', null)
    .lte('placed_at', ago(30 * 60 * 1000));
  const allChecked =
    summary.errors === 0 &&
    !due.error &&
    (due.data ?? []).every(
      (o: { payment_synced_at: string | null }) =>
        o.payment_synced_at !== null && new Date(o.payment_synced_at) >= new Date(startedAt)
    );
  await syncCancelledPaidOrders(summary);
  await syncRefunds(summary);
  if (allChecked) {
    const { error } = await createServiceClient().rpc('release_stale_reservations', {});
    if (error) summary.errors += 1;
  }
  return summary;
}

export type RefundCheckResult = {
  outcome: 'processed' | 'failed' | 'processing' | 'not_found' | 'not_eligible';
};

/** Admin-only reconciliation. Never sends or releases money, even if no provider record is found. */
export async function checkExistingRefund(refundId: string): Promise<RefundCheckResult> {
  const service = createServiceClient();
  const { data, error } = await service
    .from('refunds')
    .select('id, amount, razorpay_payment_id, razorpay_refund_id, created_at, status, order_id, reconciliation_status, error_message')
    .eq('id', refundId)
    .maybeSingle();
  const row = data as (RefundRow & { status: string; order_id: string; reconciliation_status: string; error_message: string | null }) | null;
  if (error) throw new Error('refund_lookup_failed');
  if (!row) return { outcome: 'not_eligible' };
  if (row.status === 'processed' || row.status === 'failed') return { outcome: row.status };
  if (row.status !== 'processing') return { outcome: 'not_eligible' };
  const found = await findProviderRefund(row);
  if (!found) return { outcome: 'not_found' };
  const result = await recordRefundResult(service, row.id, Math.round(Number(row.amount) * 100), {
    razorpayRefundId: found.id,
    status: found.status,
    amount: Number(found.amount),
  });
  // A validated provider acknowledgement resolves a prior transport ambiguity,
  // not an external mismatch, reversal, or other accounting warning.
  if (result.status === 'processing' && found.status === 'pending' &&
      row.reconciliation_status === 'needs_reconciliation' && row.error_message &&
      /^(Refund outcome is unknown|Outcome uncertain during automatic refund|Concurrent refund conflict reported)/i.test(row.error_message)) {
    const { error: resolveError } = await service.from('refunds')
      .update({ reconciliation_status: 'resolved', last_reconciled_at: new Date().toISOString() })
      .eq('id', row.id).eq('status', 'processing').eq('razorpay_refund_id', found.id)
      .eq('reconciliation_status', 'needs_reconciliation').eq('error_message', row.error_message);
    if (resolveError) throw new Error('refund_flag_update_failed');
  }
  return { outcome: result.status };
}


/** Reads actual provider attempts even for an old or cancelled checkout. Does not settle orders. */
export async function reviewOrderAttempts(orderId: string) {
  const service = createServiceClient();
  const { data: order, error } = await service.from('orders')
    .select('id, payment_provider, payment_provider_ref, payment_status, status, total')
    .eq('id', orderId).maybeSingle();
  if (error || !order) throw new Error('order_lookup_failed');
  if (order.payment_provider !== 'razorpay' || !order.payment_provider_ref) {
    return { outcome: 'no_reference', checked: 0, failed: 0, captured: 0, authorized: 0, refunded: 0, unverified: 0 };
  }
  const list = await getRazorpayInstance().orders.fetchPayments(order.payment_provider_ref);
  const result = { outcome: 'checked', checked: 0, failed: 0, captured: 0, authorized: 0, refunded: 0, unverified: 0 };
  for (const item of list.items) {
    const p = item as typeof item & { error_code?: string; error_reason?: string };
    if (p.order_id !== order.payment_provider_ref || p.currency !== 'INR' ||
        Number(p.amount) !== Math.round(Number(order.total) * 100) ||
        !['created', 'authorized', 'captured', 'failed', 'refunded'].includes(p.status)) {
      result.unverified += 1;
      continue;
    }
    const { error: attemptError } = await service.rpc('record_payment_attempt', {
      p_order_id: order.id, p_razorpay_order_id: order.payment_provider_ref,
      p_razorpay_payment_id: p.id, p_amount_paise: Number(p.amount), p_currency: p.currency,
      p_status: p.status, p_payment_method: normalizeRazorpayMethod(p),
      p_error_code: p.status === 'failed' ? p.error_code ?? null : null,
      p_error_reason: p.status === 'failed' ? p.error_reason ?? null : null,
      p_source: 'system',
    });
    if (attemptError) throw new Error('attempt_record_failed');
    result.checked += 1;
    if (p.status === 'failed') result.failed += 1;
    if (p.status === 'captured') result.captured += 1;
    if (p.status === 'authorized') result.authorized += 1;
    if (p.status === 'refunded') result.refunded += 1;
  }
  return result;
}
