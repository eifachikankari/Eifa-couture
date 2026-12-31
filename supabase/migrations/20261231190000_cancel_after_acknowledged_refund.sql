-- Cancellation after a confirmed full pending refund. No underlying payment status
-- is changed until authoritative refund completion. Keep the existing grants,
-- row locks, stock restoration, status validation and notification behavior.
begin;
create or replace function admin_transition_order(
  p_order_id uuid, p_expected_status order_status, p_new_status order_status, p_notes text default null
) returns void language plpgsql security definer set search_path = public as $$
declare
  o orders%rowtype;
  item record;
  allowed boolean;
  acknowledged_full_refund boolean := false;
begin
  if not coalesce(is_admin(), false) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into o from orders where id = p_order_id for update;
  if not found then raise exception 'order_not_found' using errcode = 'P0002'; end if;
  if o.status is distinct from p_expected_status then
    raise exception 'order_changed_refresh' using errcode = '22023';
  end if;
  allowed := case o.status
    when 'pending' then p_new_status in ('confirmed','cancelled')
    when 'confirmed' then p_new_status in ('processing','shipped','cancelled')
    when 'processing' then p_new_status in ('shipped','cancelled')
    when 'shipped' then p_new_status in ('out_for_delivery','delivered')
    when 'out_for_delivery' then p_new_status = 'delivered'
    when 'delivered' then p_new_status in ('returned','refunded')
    when 'cancelled' then p_new_status = 'refunded'
    when 'returned' then p_new_status = 'refunded'
    else false end;
  if not coalesce(allowed,false) then raise exception 'invalid_status_transition' using errcode = '22023'; end if;
  if p_new_status = 'refunded' and o.payment_status <> 'refunded' then
    raise exception 'complete_refund_first' using errcode = '22023';
  end if;
  if p_new_status in ('confirmed','processing','shipped','out_for_delivery','delivered')
     and o.payment_status not in ('paid','partially_refunded') then
    raise exception 'payment_not_confirmed' using errcode = '22023';
  end if;
  if p_new_status = 'shipped' and o.needs_stock_review then
    raise exception 'stock_review_required' using errcode = '22023';
  end if;
  -- A pending refund counts only when Razorpay supplied a matching refund ID and
  -- confirmed the pending status. A local reservation/unknown result is not enough.
  if o.payment_provider = 'razorpay' and o.payment_status in ('paid','partially_refunded') then
    select coalesce(sum(r.amount), 0) = o.total
      and coalesce(bool_or(r.status = 'processing'), false)
    into acknowledged_full_refund
    from refunds r
    where r.order_id = o.id and r.razorpay_payment_id = o.razorpay_payment_id
      and r.razorpay_refund_id is not null and length(trim(r.razorpay_refund_id)) > 0
      and r.reconciliation_status in ('none','resolved')
      and (r.status = 'processed' or (r.status = 'processing' and r.provider_status = 'pending' and r.source = 'app'));
  end if;
  if acknowledged_full_refund and p_new_status in ('confirmed','processing','shipped','out_for_delivery','delivered') then
    raise exception 'full_refund_pending_do_not_fulfill' using errcode = '22023';
  end if;
  if p_new_status = 'cancelled' then
    if o.shipped_at is not null then raise exception 'order_already_shipped' using errcode = '22023'; end if;
    if o.payment_status in ('paid','partially_refunded','refunded') then
      -- Cancellation stops fulfillment; payment_status stays paid/partially_refunded
      -- until the provider confirms the refund. Never allow unacknowledged/partial refunds.
      if o.payment_status <> 'refunded' and not acknowledged_full_refund then
        raise exception 'full_refund_required' using errcode = '22023';
      end if;
      if o.stock_settled_at is not null and not o.needs_stock_review then
        for item in select variant_id, sum(quantity)::int as quantity from order_items
             where order_id = o.id and variant_id is not null group by variant_id order by variant_id loop
          update inventory set quantity = quantity + item.quantity where variant_id = item.variant_id;
        end loop;
      end if;
    elsif o.stock_settled_at is null then
      for item in select variant_id, sum(quantity)::int as quantity from order_items
           where order_id = o.id and variant_id is not null group by variant_id order by variant_id loop
        update inventory set reserved = greatest(reserved - item.quantity, 0) where variant_id = item.variant_id;
      end loop;
    end if;
  end if;
  update orders set status = p_new_status,
    payment_status = case when p_new_status = 'cancelled' and payment_status = 'pending' then 'failed'::payment_status else payment_status end,
    stock_settled_at = case when p_new_status = 'cancelled' then coalesce(stock_settled_at, now()) else stock_settled_at end,
    cancelled_by = case when p_new_status = 'cancelled' then 'admin' else cancelled_by end
  where id = o.id;
  insert into order_status_history(order_id,event_type,previous_status,new_status,actor_type,actor_id,notes)
  values (o.id,'status_change',o.status,p_new_status,'admin',auth.uid(),case when p_new_status = 'cancelled' and acknowledged_full_refund
    then left(concat_ws(' — ', 'Cancelled after provider acknowledged full refund; refund still processing.', nullif(trim(p_notes),'')),500)
    else nullif(left(trim(p_notes),500),'') end);
end;
$$;
revoke all on function admin_transition_order(uuid, order_status, order_status, text) from public, anon;
grant execute on function admin_transition_order(uuid, order_status, order_status, text) to authenticated;


create or replace function finalize_refund(
  p_refund_id uuid,
  p_status text,
  p_razorpay_refund_id text default null,
  p_error_message text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_refund record;
  v_order record;
  v_processed_total numeric(10,2);
  v_new_payment_status payment_status;
  v_reversed boolean;
begin
  if p_status not in ('processed', 'failed') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;

  perform 1 from orders where id = (select order_id from refunds where id = p_refund_id) for update;
  select id, order_id, status, amount into v_refund from refunds where id = p_refund_id for update;
  if v_refund.id is null then
    raise exception 'refund_not_found' using errcode = 'P0002';
  end if;

  v_reversed := v_refund.status = 'failed' and p_status = 'processed';
  if v_refund.status <> 'processing' and not v_reversed then
    return jsonb_build_object('refund_id', v_refund.id, 'status', v_refund.status, 'already_processed', true);
  end if;

  select id, order_number, total, payment_status, status into v_order from orders where id = v_refund.order_id;

  if p_status = 'failed' then
    update refunds
      set status = 'failed',
          razorpay_refund_id = coalesce(p_razorpay_refund_id, razorpay_refund_id),
          error_message = case when v_order.status = 'cancelled' then 'Refund failed after cancellation. Review in Razorpay; the order remains cancelled.' else p_error_message end,
          provider_status = 'failed',
          reconciliation_status = case when v_order.status = 'cancelled' then 'needs_reconciliation' else reconciliation_status end,
          processed_at = now()
      where id = p_refund_id;
    if v_order.status = 'cancelled' then
      perform notify_admins('Cancelled order refund failed',
        format('Order %s remains cancelled, but the refund failed. Check the payment provider.', v_order.order_number),
        '/admin/orders/' || v_order.id::text, v_order.id, 'cancelled-refund-failed:' || v_refund.id::text);
    end if;
    return jsonb_build_object('refund_id', v_refund.id, 'status', 'failed', 'already_processed', false,
      'cancelled_refund_failed', v_order.status = 'cancelled');
  end if;

  if p_razorpay_refund_id is null or length(trim(p_razorpay_refund_id)) = 0 then
    raise exception 'missing_razorpay_refund_id' using errcode = '22023';
  end if;

  update refunds
    set status = 'processed', razorpay_refund_id = p_razorpay_refund_id, processed_at = now()
    where id = p_refund_id;

  select coalesce(sum(amount), 0) into v_processed_total
  from refunds where order_id = v_refund.order_id and status = 'processed';

  v_new_payment_status := case
    when v_processed_total >= v_order.total then 'refunded' else 'partially_refunded' end;
  update orders set payment_status = v_new_payment_status where id = v_refund.order_id;

  if v_reversed then
    update refunds
      set reconciliation_status = 'needs_reconciliation',
          error_message = case when v_processed_total > v_order.total
            then 'Over-refund: a refund marked failed was later processed. Check Razorpay now.'
            else 'A refund marked failed was later processed. Verify in Razorpay.' end,
          updated_at = now()
      where id = p_refund_id;
    perform notify_admins('Refund processed after being marked failed',
      format('Order %s: verify this refund in Razorpay.', v_order.order_number),
      '/admin/orders/' || v_order.id::text, v_order.id, 'refund-reversed:' || p_refund_id::text);
  end if;

  return jsonb_build_object(
    'refund_id', v_refund.id, 'status', 'processed', 'already_processed', false,
    'reversed', v_reversed, 'order_id', v_order.id, 'order_number', v_order.order_number,
    'payment_status', v_new_payment_status, 'total_refunded', v_processed_total
  );
end;
$$;
revoke all on function finalize_refund(uuid,text,text,text) from public, anon, authenticated;
grant execute on function finalize_refund(uuid,text,text,text) to service_role;


commit;
