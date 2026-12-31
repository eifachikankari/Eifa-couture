// Pure classification for reporting: unpaid online checkouts are not completed orders.
export const CONFIRMED_ORDER_FILTER = 'payment_provider.neq.razorpay,payment_status.in.(paid,partially_refunded,refunded)';

type ReportOrder = { payment_provider: string; payment_status: string };
export function isOperationalOrder(order: ReportOrder): boolean {
  return order.payment_provider !== 'razorpay' ||
    ['paid', 'partially_refunded', 'refunded'].includes(order.payment_status);
}

export function customerNetSpend(order: ReportOrder & { total: number; refunds?: { amount: number; status: string }[] }): number {
  if (!['paid', 'partially_refunded'].includes(order.payment_status)) return 0;
  return Math.max(0, Number(order.total) - (order.refunds ?? [])
    .filter((r) => r.status === 'processed').reduce((sum, r) => sum + Number(r.amount), 0));
}
