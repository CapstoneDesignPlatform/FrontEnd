import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const cacheDir = await mkdtemp(join(tmpdir(), 'service-payment-http-'));
const vite = await createServer({ configFile: false, envFile: false, cacheDir, server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
after(async () => { await vite.close(); await rm(cacheDir, { recursive: true, force: true }); });
const { servicePayments } = await vite.ssrLoadModule('/src/api/servicePayments.ts');
const { payForService } = await vite.ssrLoadModule('/src/app/utils/serviceCheckout.ts');

test('실제 HTTP 어댑터는 서버 checkout 값으로 결제하고 PG 문자열 ID로 승인 확인한다', async () => {
  const original = { window: globalThis.window, fetch: globalThis.fetch };
  const storage = { getItem() { return null; }, setItem() {}, removeItem() {} };
  globalThis.window = { location: { origin: 'https://test.local' }, localStorage: storage, setTimeout, clearTimeout };
  const payment = { payment_id: 42, order_id: 'pay-order', announcement_code: 'CODE', bid_id: 12, selection_round: 1, amount: 10000, currency: 'KRW', status: 'CREATED' };
  let current = null;
  let attempt = null;
  const requests = [];
  globalThis.fetch = async (url, options) => {
    const path = new URL(String(url)).pathname;
    const body = options.body ? JSON.parse(options.body) : null;
    requests.push({ path, method: options.method, body, key: new Headers(options.headers).get('Idempotency-Key') });
    let data;
    if (path.endsWith('/payment-context')) data = {
      announcement_code: 'CODE', selection_round: 1, progress_step: current?.status === 'PAID' ? 4 : 3,
      payment: current, attempt, pg_payment_id: attempt ? 'capdi-pg-42' : null,
      settlement: { state: current?.status === 'PAID' ? 'AWAITING_RECEIPT' : 'PAYMENT_REQUIRED', gross: current?.amount ?? null, platform_amount: null, expert_amount: null, paid: null, reserved: null, available: null, policy_version: null },
    };
    else if (path === '/api/announcements/CODE/payments') data = current = { ...payment };
    else if (path === '/api/payments/42/attempts') {
      current.status = 'PROCESSING';
      data = attempt = { attempt_id: 77, payment_id: 42, method: 'CARD', status: 'PREPARED', payment_status: 'PROCESSING' };
    } else if (path.endsWith('/checkout')) data = { store_id: 'server-store', channel_key: 'server-general-channel', payment_id: 'capdi-pg-42', order_name: 'Diagnosis', total_amount: 10000, currency: 'KRW', pay_method: 'CARD', environment: 'SANDBOX' };
    else if (path.endsWith('/confirmations')) {
      assert.deepEqual(body, { confirmation_reference: 'capdi-pg-42' });
      current.status = 'PAID';
      data = attempt = { ...attempt, status: 'SUCCEEDED', payment_status: 'PAID' };
    } else throw new Error('Unexpected route: ' + path);
    return new Response(JSON.stringify({ success: true, data }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  try {
    const result = await payForService('CODE', 12, 1, { order: 'order-key', attempt: 'attempt-key' }, {
      ...servicePayments, assertSession() {}, async open(checkout) {
        assert.equal(checkout.channel_key, 'server-general-channel');
        assert.equal(checkout.total_amount, 10000);
        return { paymentId: checkout.payment_id };
      },
    });
    assert.equal(result.payment.status, 'PAID');
    assert.equal(result.progress_step, 4);
    const writes = requests.filter(r => r.method === 'POST');
    assert.deepEqual(writes.map(r => [r.path, r.key]), [
      ['/api/announcements/CODE/payments', 'order-key'], ['/api/payments/42/attempts', 'attempt-key'], ['/api/payments/42/attempts/77/confirmations', null],
    ]);
    assert.deepEqual(writes[0].body, { bid_id: 12, method: 'CARD' });
    assert.equal(requests.some(r => r.path.includes('/test/')), false);
  } finally { globalThis.window = original.window; globalThis.fetch = original.fetch; }
});
