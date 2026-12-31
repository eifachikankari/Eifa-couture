// Friendly operator messages; database identifiers stay in logs/technical records.
const TRANSITION_MESSAGES: Record<string, string> = {
  full_refund_required: 'Request a full refund first. You can cancel once Razorpay confirms the refund is processing or completed.',
  complete_refund_first: 'The refund must be completed before the order can be marked as refunded.',
  full_refund_pending_do_not_fulfill: 'A full refund is processing. Cancel this order instead of fulfilling it.',
  payment_not_confirmed: 'Payment has not been confirmed. This checkout cannot be fulfilled.',
  stock_review_required: 'Resolve the stock review before marking this order as shipped.',
  order_already_shipped: 'This order has already shipped and cannot be cancelled here.',
  order_changed_refresh: 'This order has changed. Refresh the page and review its current status.',
  invalid_status_transition: 'This status change is not available for the current order.',
  order_not_found: 'This order could not be found. Return to the orders list.',
  forbidden: 'You do not have permission to change this order.',
};

export function orderTransitionMessage(error: string): string {
  for (const [code, message] of Object.entries(TRANSITION_MESSAGES)) {
    if (error.includes(code)) return message;
  }
  return 'The order status could not be updated. Refresh the page and try again.';
}
