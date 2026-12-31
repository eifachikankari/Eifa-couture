import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import crypto from 'node:crypto';
import { createHarness } from './helpers/harness.mjs';
import { orderTransitionMessage } from '../src/lib/admin/order-status-copy.ts';
import { isOperationalOrder, customerNetSpend } from '../src/lib/admin/order-reporting.ts';

test('unpaid online checkouts are excluded from operational orders and customer spend', () => {
  const order = { payment_provider: 'razorpay', total: 1000 };
  for (const payment_status of ['pending', 'failed']) {
    assert.equal(isOperationalOrder({ ...order, payment_status }), false);
    assert.equal(customerNetSpend({ ...order, payment_status }), 0);
  }
  for (const payment_status of ['paid', 'partially_refunded', 'refunded']) {
    assert.equal(isOperationalOrder({ ...order, payment_status }), true);
  }
  assert.equal(isOperationalOrder({ payment_provider: 'cod', payment_status: 'pending' }), true);
  assert.equal(customerNetSpend({ ...order, payment_status: 'partially_refunded', refunds: [
    { status: 'processed', amount: 300 }, { status: 'processing', amount: 100 },
  ] }), 700);
});

test('checkout script retries after a network failure, sharing in-flight loads', async () => {
  const oldWindow = globalThis.window;
  const oldDocument = globalThis.document;
  let tag = null;
  let loads = 0;
  class Script extends EventTarget {
    remove() { if (tag === this) tag = null; }
  }
  globalThis.window = {};
  globalThis.document = {
    querySelector: () => tag,
    createElement: () => new Script(),
    body: { appendChild: (script) => { tag = script; loads += 1; } },
  };
  try {
    const { loadRazorpayScript } = await import('../src/lib/payments.ts');
    const first = loadRazorpayScript();
    assert.equal(loadRazorpayScript(), first);
    tag.dispatchEvent(new Event('error'));
    assert.equal(await first, false);
    assert.equal(tag, null);
    const second = loadRazorpayScript();
    window.Razorpay = class {};
    tag.dispatchEvent(new Event('load'));
    assert.equal(await second, true);
    assert.equal(loads, 2);
  } finally {
    if (oldWindow === undefined) delete globalThis.window; else globalThis.window = oldWindow;
    if (oldDocument === undefined) delete globalThis.document; else globalThis.document = oldDocument;
  }
});

test('raw transition identifiers are replaced with clear operator messages', () => {
  assert.match(orderTransitionMessage('full_refund_required'), /Razorpay confirms/);
  assert.doesNotMatch(orderTransitionMessage('complete_refund_first'), /_/);
  assert.doesNotMatch(orderTransitionMessage('unknown_database_error'), /_/);
});

test('storefront job installs locked dependencies before running tests', () => {
  const ci = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8').split('storefront-regressions:')[1];
  assert.match(ci, /cache: npm/);
  assert.ok(ci.indexOf('npm ci') < ci.indexOf('npm test'));
  assert.ok(ci.includes('npm ci'));
});

test('refund route and provider classifications are exercised without live network', async () => {
  const originalFetch = globalThis.fetch;
  const oldEnv = { key: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID, secret: process.env.RAZORPAY_KEY_SECRET };
  const h = await createHarness();
  try {
    const api = await h.load('src/app/api/admin/orders/[id]/refund/route.ts');
    const razorpay = await h.load('src/lib/razorpay.ts');
    const [admin] = await h.rows("select id from profiles where role='admin' limit 1");
    h.state.userId = admin.id;
    const order = await h.addOrder({ status: 'confirmed', payment_status: 'paid', razorpay_payment_id: 'pay_mock' });
    const call = () => api.POST(new Request('http://test', { method: 'POST', body: JSON.stringify({
      amount: 100, requestId: crypto.randomUUID(),
    }) }), { params: Promise.resolve({ id: order.id }) });
    delete process.env.RAZORPAY_KEY_SECRET;
    const missing = await call();
    assert.equal(missing.status, 503);
    assert.equal((await missing.json()).error.code, 'refund_not_configured');
    assert.equal((await h.rows('select id from refunds where order_id=$1', [order.id])).length, 0);

    process.env.RAZORPAY_KEY_SECRET = 'mock_secret';
    const mockParams = { razorpayPaymentId: 'pay_mock', amountInPaise: 10000, idempotencyKey: crypto.randomUUID() };
    globalThis.fetch = async () => new Response(JSON.stringify({ error: { code: 'BAD_REQUEST_ERROR', description: 'private@example.invalid' } }), { status: 408 });
    await assert.rejects(razorpay.createRazorpayRefund(mockParams), (err) => err.kind === 'ambiguous' && !err.message.includes('@'));
    globalThis.fetch = async () => new Response(JSON.stringify({ error: { code: 'BAD_REQUEST_ERROR' } }), { status: 401 });
    await assert.rejects(razorpay.createRazorpayRefund(mockParams), (err) => err.kind === 'definite_failure');
    globalThis.fetch = async () => new Response(JSON.stringify({ error: { code: 'BAD_REQUEST_ERROR' } }), { status: 408 });
    const unknown = await call();
    assert.equal(unknown.status, 503);
    const rows = await h.rows('select status, reconciliation_status from refunds where order_id=$1', [order.id]);
    assert.deepEqual(rows, [{ status: 'processing', reconciliation_status: 'needs_reconciliation' }]);
    const duplicate = await call();
    assert.equal(duplicate.status, 409);

    // Admin cancellation must use the DB guard, never infer acknowledgement from
    // local processing state or change payment status early.
    await h.pg.query("select set_config('request.jwt.claim.sub',$1,false)", [admin.id]);
    const transition = async (o, next) => {
      await h.pg.exec('set role authenticated');
      try {
        await h.pg.query("select admin_transition_order($1,'confirmed'::order_status,$2::order_status,null)", [o.id,next]);
        return { error: null };
      } catch (error) {
        return { error };
      } finally {
        await h.pg.exec('reset role');
      }
    };
    const cancel = (o) => transition(o,'cancelled');
    assert.match((await cancel(order)).error.message, /full_refund_required/);
    const startFull = async (o, amount) => (await h.db.rpc('initiate_refund', {
      p_order_id: o.id, p_amount: amount, p_reason: null,
      p_idempotency_key: crypto.randomUUID(), p_initiated_by: admin.id,
    })).data.refund_id;
    const readOrder = async (o) => (await h.rows('select status,payment_status from orders where id=$1', [o.id]))[0];
    const partialOrder = await h.addOrder({ status: 'confirmed', payment_status: 'paid', razorpay_payment_id: 'pay_partial_cancel' });
    const partialId = await startFull(partialOrder, 100);
    await h.pg.query("update refunds set razorpay_refund_id='rfnd_partial',provider_status='pending' where id=$1", [partialId]);
    assert.match((await cancel(partialOrder)).error.message, /full_refund_required/);

    for (const terminal of ['processed', 'failed']) {
      const paid = await h.addOrder({ status: 'confirmed', payment_status: 'paid', razorpay_payment_id: 'pay_cancel_'+terminal });
      const id = await startFull(paid, 1000);
      assert.match((await cancel(paid)).error.message, /full_refund_required/);
      await h.pg.query("update refunds set razorpay_refund_id=$1,provider_status='pending' where id=$2", ['rfnd_'+terminal,id]);
      const ship = await transition(paid,'shipped');
      assert.match(ship.error.message, /full_refund_pending_do_not_fulfill/);
      assert.equal((await cancel(paid)).error, null);
      assert.deepEqual(await readOrder(paid), { status: 'cancelled', payment_status: 'paid' });
      assert.match((await cancel(paid)).error.message, /order_changed_refresh/);
      const finalized = await h.db.rpc('finalize_refund', {
        p_refund_id: id, p_status: terminal, p_razorpay_refund_id: 'rfnd_'+terminal, p_error_message: null,
      });
      assert.equal(finalized.error, null);
      assert.deepEqual(await readOrder(paid), { status: 'cancelled', payment_status: terminal === 'processed' ? 'refunded' : 'paid' });
      if (terminal === 'failed') {
        const [refund] = await h.rows('select reconciliation_status from refunds where id=$1', [id]);
        assert.equal(refund.reconciliation_status, 'needs_reconciliation');
      }
    }
  } finally {
    globalThis.fetch = originalFetch;
    if (oldEnv.key === undefined) delete process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID; else process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID = oldEnv.key;
    if (oldEnv.secret === undefined) delete process.env.RAZORPAY_KEY_SECRET; else process.env.RAZORPAY_KEY_SECRET = oldEnv.secret;
    await h.pg.close();
  }
});
