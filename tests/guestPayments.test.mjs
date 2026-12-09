import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import { createServer } from 'vite';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const cacheDir = await mkdtemp(join(tmpdir(), 'guest-payment-http-'));
const vite = await createServer({ configFile: false, envFile: false, cacheDir, server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
after(async () => { await vite.close(); await rm(cacheDir, { recursive: true, force: true }); });
const { guestServicePayments } = await vite.ssrLoadModule('/src/api/servicePayments.ts');
const { payForService, verifyServicePayment } = await vite.ssrLoadModule('/src/app/utils/serviceCheckout.ts');
async function withMock(handler, run) {
  const original = { window: globalThis.window, fetch: globalThis.fetch };
  globalThis.window = { location: { origin: 'https://test.local' }, localStorage: { getItem() { return 'logged-in-member-token'; } }, setTimeout, clearTimeout };
  globalThis.fetch = async (url, options) => handler(new URL(String(url)), options);
  try { await run(); } finally { globalThis.window = original.window; globalThis.fetch = original.fetch; }
}
const reply = data => new Response(JSON.stringify({ success: true, data }), { headers: { 'Content-Type': 'application/json' } });
const payment = { payment_id: 42, order_id: 'pay-guest', announcement_code: 'GUEST', bid_id: 12, selection_round: 1, amount: 1000, currency: 'KRW', status: 'CREATED' };
const settlement = { state: 'PAYMENT_REQUIRED', gross: null, platform_amount: null, expert_amount: null, paid: null, reserved: null, available: null, policy_version: null };
test('비회원 결제는 전체 흐름에 휴대폰 토큰만 쓰고 기존 회원 로그인 토큰을 보내지 않는다', async () => {
  let current = null, attempt = null, writes = 0;
  await withMock((url, opts) => {
    assert.ok(url.pathname.startsWith('/api/guest/'));
    assert.equal(new Headers(opts.headers).get('X-Phone-Token'), 'phone-token');
    assert.equal(new Headers(opts.headers).get('Authorization'), null);
    const path = url.pathname;
    if (opts.method === 'POST') writes++;
    if (path.endsWith('/payment-context')) return reply({ announcement_code: 'GUEST', selection_round: 1, progress_step: current?.status === 'PAID' ? 4 : 3, payment: current, attempt, pg_payment_id: attempt ? 'capdi-guest' : null, settlement });
    if (path.endsWith('/announcements/GUEST/payments')) return reply(current = { ...payment });
    if (path.endsWith('/payments/42/attempts')) { current.status = 'PROCESSING'; return reply(attempt = { attempt_id: 7, payment_id: 42, status: 'PREPARED', payment_status: 'PROCESSING', method: 'CARD' }); }
    if (path.endsWith('/checkout')) return reply({ store_id: 'server-store', channel_key: 'server-channel', payment_id: 'capdi-guest', order_name: '진단 서비스', total_amount: 1000, currency: 'KRW', pay_method: 'CARD', environment: 'SANDBOX' });
    if (path.endsWith('/confirmations')) {
      assert.deepEqual(JSON.parse(opts.body), { confirmation_reference: 'capdi-guest' });
      current.status = 'PAID';attempt = { ...attempt, status: 'SUCCEEDED', payment_status: 'PAID' };return reply(attempt);
    }
    throw new Error('Unexpected URL ' + path);
  }, async () => {
    const ports = { ...guestServicePayments('phone-token'), assertSession() {}, async open(checkout) { assert.equal(checkout.total_amount, 1000); return { paymentId: 'capdi-guest' }; } };
    assert.equal((await payForService('GUEST', 12, 1, { order: 'o', attempt: 'a' }, ports)).payment.status, 'PAID');
    assert.equal((await payForService('GUEST', 12, 1, { order: 'o', attempt: 'a' }, ports)).payment.status, 'PAID');
    assert.equal(writes, 3);
  });
});
test('비회원 인증 만료에 회원 토큰 갱신이나 회원 API 재시도를 하지 않는다', async () => {
  let requests = 0;
  await withMock((url, opts) => {
    requests++;assert.equal(url.pathname, '/api/guest/announcements/GUEST/payment-context');
    assert.equal(new Headers(opts.headers).get('Authorization'), null);
    return new Response(JSON.stringify({ success: false, message: '인증 만료' }), { status: 401, headers: { 'Content-Type': 'application/json' } });
  }, async () => await assert.rejects(guestServicePayments('expired-phone-token').context('GUEST'), error => error.status === 401));
  assert.equal(requests, 1);
});
test('휴대폰 인증 세션이 변경되면 결제 승인 요청을 보내지 않는다', async () => {
  let calls = 0;
  await withMock(() => { calls++;throw new Error('must not fetch'); }, async () => {
    await assert.rejects(verifyServicePayment('GUEST', { ...guestServicePayments('old-token'), assertSession() { throw new Error('인증 세션 변경'); } }), /인증 세션 변경/);
  });
  assert.equal(calls, 0);
});
