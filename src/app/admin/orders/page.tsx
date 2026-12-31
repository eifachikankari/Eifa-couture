import { requireAdmin } from '@/lib/admin/auth';
import { listOrders } from '@/lib/admin/orders';
import OrderTable from '@/components/admin/orders/OrderTable';
import type { OrderStatus, PaymentStatus } from '@/types/database';

export const metadata = { title: 'Orders' };

interface OrdersPageProps {
  searchParams: Promise<{
    q?: string;
    scope?: 'confirmed' | 'attempts' | 'all';
    status?: OrderStatus;
    payment?: PaymentStatus;
    sort?: 'newest' | 'oldest' | 'total_desc' | 'total_asc';
    from?: string;
    to?: string;
    page?: string;
  }>;
}

export default async function AdminOrdersPage({ searchParams }: OrdersPageProps) {
  await requireAdmin();
  const params = await searchParams;
  const page = Number(params.page ?? '1') || 1;
  const scope = params.scope === 'all' || params.scope === 'attempts' || params.scope === 'confirmed'
    ? params.scope
    : params.payment === 'failed' || params.payment === 'pending' ? 'attempts' : 'confirmed';

  const { data: result, error } = await listOrders({
    search: params.q,
    scope,
    status: params.status,
    paymentStatus: params.payment,
    dateFrom: params.from,
    dateTo: params.to,
    sort: params.sort ?? 'newest',
    page,
    pageSize: 20,
  });

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-heading text-3xl text-maroon">{scope === 'attempts' ? 'Unpaid Checkouts' : 'Orders'}</h1>
        <p className="text-ink-muted mt-1">
          {result ? `${result.totalCount.toLocaleString('en-IN')} order${result.totalCount === 1 ? '' : 's'}` : ''}
        </p>
      </div>

      <p className="text-sm text-ink-muted">Online checkouts are reserved before payment; they become confirmed orders only after payment succeeds. Unpaid attempts are kept separately for retry and audit.</p>
      <OrderTable
        rows={result?.rows ?? []}
        totalCount={result?.totalCount ?? 0}
        page={result?.page ?? page}
        pageSize={result?.pageSize ?? 20}
        currentParams={{ ...params, scope }}
        error={error}
      />
    </div>
  );
}
