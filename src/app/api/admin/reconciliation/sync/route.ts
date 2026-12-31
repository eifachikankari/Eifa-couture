import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';

import { checkExistingRefund, reviewOrderAttempts, runPaymentSync } from '@/lib/payment-sync';
import { rateLimit, rateLimitResponseHeaders, RATE_LIMITS } from '@/lib/rate-limit';
import { readBoundedJson } from '@/lib/request-body';
import { createClient } from '@/lib/supabase/server';
import type { UserRole } from '@/types/database';

const bodySchema = z.object({
  releaseRefundId: z.string().uuid().optional(), // legacy clients: check only
  checkRefundId: z.string().uuid().optional(),
  orderId: z.string().uuid().optional(),
}).refine((v) => [v.releaseRefundId, v.checkRefundId, v.orderId].filter(Boolean).length <= 1);
const fail = (status: number, message: string) => NextResponse.json({ error: { message } }, { status });

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return fail(401, 'Not authenticated.');

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .eq('is_active', true)
    .is('deleted_at', null)
    .single();
  const role = (profile as { role: UserRole } | null)?.role;
  if (role !== 'admin' && role !== 'superadmin') return fail(403, 'Admin access required.');

  const limit = await rateLimit(`admin-refund:${user.id}`, RATE_LIMITS.adminRefund);
  if (!limit.success) {
    return NextResponse.json(
      { error: { message: 'Too many requests. Please slow down.' } },
      { status: 429, headers: rateLimitResponseHeaders(limit.retryAfterSeconds!) }
    );
  }

  const parsed = bodySchema.safeParse(await readBoundedJson(request));
  if (!parsed.success) return fail(400, 'Invalid request body.');

  try {
    const { releaseRefundId, checkRefundId, orderId } = parsed.data;
    if (orderId) return NextResponse.json({ orderReview: await reviewOrderAttempts(orderId) });
    const refundId = checkRefundId ?? releaseRefundId;
    if (refundId) return NextResponse.json(await checkExistingRefund(refundId));
    return NextResponse.json({ summary: await runPaymentSync() });
  } catch {
    return fail(503, 'Provider check did not complete. Review the existing records and reload before retrying.');
  }
}
