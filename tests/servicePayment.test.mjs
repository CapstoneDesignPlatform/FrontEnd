import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';
import { mapPaymentContext, mapCheckout, selectedPaymentBid, canOpenPayment } from '../src/api/paymentModel.ts';

const cacheDir = await mkdtemp(join(tmpdir(), 'service-payment-test-'));
const vite = await createServer({ configFile: false, envFile: false, cacheDir, server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
after(async () => { await vite.close(); await rm(cacheDir, { recursive: true, force: true }); });
const { payForService, verifyServicePayment, paymentKeys, readServiceReturn, stripServiceReturn } = await vite.ssrLoadModule('/src/app/utils/serviceCheckout.ts');

const payment = { payment_id: 10, order_id: 'pay-10', announcement_code: 'CODE', bid_id: 20, selection_round: 1, amount: 100000, currency: 'KRW', status: 'PROCESSING' };
const attempt = { attempt_id: 30, payment_id: 10, status: 'PREPARED', payment_status: 'PROCESSING', method: 'CARD' };
const settlement = { state: 'AWAITING_RECEIPT', gross: 100000, platform_amount: null, expert_amount: null, paid: null, reserved: null, available: null, policy_version: 'BASE_ALLOCATION_10_90_V1' };
const context = { announcement_code: 'CODE', selection_round: 1, progress_step: 3, payment, attempt, pg_payment_id: 'capdi_pg', settlement };
const checkout = { store_id: 'store-test', channel_key: 'channel-general', payment_id: 'capdi_pg', order_name: 'service', total_amount: 100000, currency: 'KRW', pay_method: 'CARD', environment: 'SANDBOX' };
const keys = { order: 'order-key', attempt: 'attempt-key' };

function fixture(initial = context) {
  let state = structuredClone(initial);
  const calls = [];
  const ports = {
    assertSession() { calls.push('session'); },
    async context() { calls.push('read'); return structuredClone(state); },
    async create(code, bid, key) { calls.push(['create', code, bid, key]); state.payment = { ...payment, status: 'CREATED' }; return state.payment; },
    async prepare(id, key) { calls.push(['prepare', id, key]); state = structuredClone(context); return state.attempt; },
    async checkout(p, id, pg) { calls.push(['checkout', p.payment_id, id, pg]); return checkout; },
    async open(c) { calls.push(['open', c.channel_key]); return { paymentId: 'capdi_pg' }; },
    async confirm(id, a, reference) { calls.push(['confirm', id, a, reference]); state.payment.status = 'PAID'; state.attempt.payment_status = 'PAID'; state.attempt.status = 'SUCCEEDED'; state.progress_step = 4; return state.attempt; },
    async reconcile() { calls.push('reconcile'); return state.attempt; },
  };
  return { ports, calls, state: () => state };
}

test('결제 응답에서 공고·선정 회차·시도 ID가 다른 데이터와 섞이면 차단한다', () => {
  assert.equal(mapPaymentContext(context, 'CODE').payment.amount, 100000);
  for (const value of [
    { ...context, announcement_code: 'OTHER' },
    { ...context, selection_round: 2 },
    { ...context, attempt: { ...attempt, payment_id: 11 } },
    { ...context, attempt: { ...attempt, payment_status: 'PAID' } },
    { ...context, payment: { ...payment, amount: 0 } },
    { ...context, settlement: { ...settlement, expert_amount: -1 } },
  ]) assert.throws(() => mapPaymentContext(value, 'CODE'));
});
test('SDK에 전달하기 전 서버 주문과 금액·통화·PG ID·수단을 대조한다', () => {
  assert.equal(mapCheckout(checkout, payment, 'capdi_pg').channel_key, 'channel-general');
  for (const change of [{ total_amount: 1 }, { currency: 'USD' }, { payment_id: 'other' }, { pay_method: 'VIRTUAL_ACCOUNT' }, { environment: 'PRODUCTION' }]) {
    assert.throws(() => mapCheckout({ ...checkout, ...change }, payment, 'capdi_pg'));
  }
});
test('3단계의 단일 선정 입찰과 유효한 최종금액으로만 결제를 시작한다', () => {
  const p = { status: 'CLOSED', progress_step: 3, selection_round: 1, bids: [{ bid_id: 20, result: 'SELECTED', final_amount: 100000 }] };
  assert.equal(selectedPaymentBid(p).bid_id, 20);
  for (const change of [{ progress_step: 4 }, { status: 'ACTIVE' }, { selection_round: undefined }, { bids: [] }, { bids: [...p.bids, ...p.bids] }, { bids: [{ ...p.bids[0], final_amount: 0 }] }]) assert.equal(selectedPaymentBid({ ...p, ...change }), null);
});
test('새 주문은 별도 멱등키로 주문과 시도를 생성한 뒤 서버 확인으로 완료한다', async () => {
  const f = fixture({ ...context, payment: null, attempt: null, pg_payment_id: null });
  const result = await payForService('CODE', 20, 1, keys, f.ports);
  assert.equal(result.payment.status, 'PAID');
  assert.deepEqual(f.calls.filter(Array.isArray), [
    ['create', 'CODE', 20, 'order-key'], ['prepare', 10, 'attempt-key'], ['checkout', 10, 30, 'capdi_pg'], ['open', 'channel-general'], ['confirm', 10, 30, 'capdi_pg'],
  ]);
});
test('새로고침 후 이미 준비된 주문은 새 주문·시도를 만들지 않는다', async () => {
  const f = fixture();
  await payForService('CODE', 20, 1, keys, f.ports);
  assert.equal(f.calls.some(v => Array.isArray(v) && ['create', 'prepare'].includes(v[0])), false);
});
test('SDK 성공만으로 완료하지 않고 서버의 미확정 결과를 유지한다', async () => {
  const f = fixture();
  f.ports.confirm = async () => attempt;
  assert.equal((await payForService('CODE', 20, 1, keys, f.ports)).payment.status, 'PROCESSING');
});
test('결제창 취소·닫힘·잘못된 주문 응답은 성공 확인을 보내지 않는다', async () => {
  for (const result of [{ code: 'USER_CANCEL', message: '취소' }, { paymentId: 'other' }, undefined]) {
    const f = fixture();
    f.ports.open = async () => result;
    if (result) await assert.rejects(payForService('CODE', 20, 1, keys, f.ports));
    else assert.equal((await payForService('CODE', 20, 1, keys, f.ports)).payment.status, 'PROCESSING');
    assert.equal(f.calls.some(v => Array.isArray(v) && v[0] === 'confirm'), false);
  }
});
test('미확정·입금대기·종료된 주문은 새 SDK 결제를 시작하지 않는다', async () => {
  for (const status of ['UNKNOWN', 'WAITING_DEPOSIT', 'FAILED', 'CANCELED']) {
    const c = { ...context, payment: { ...payment, status }, attempt: { ...attempt, payment_status: status, status: status === 'UNKNOWN' ? 'UNKNOWN' : status } };
    assert.equal(canOpenPayment(c), false);
    const f = fixture(c);
    await assert.rejects(payForService('CODE', 20, 1, keys, f.ports));
    assert.equal(f.calls.some(v => Array.isArray(v) && v[0] === 'open'), false);
  }
});
test('모바일 복귀는 서버에 연결된 PG ID만 승인 확인에 사용한다', async () => {
  const f = fixture();
  await assert.rejects(verifyServicePayment('CODE', f.ports, 'other'));
  assert.equal(f.calls.some(Array.isArray), false);
  const result = await verifyServicePayment('CODE', f.ports, 'capdi_pg');
  assert.equal(result.payment.status, 'PAID');
});
test('수동 결과 확인은 준비 상태여도 PG를 재조회하고 기존 승인 확인을 반복하지 않는다', async () => {
  const f = fixture();
  f.ports.reconcile = async () => {
    f.calls.push('reconcile');
    const state = f.state();
    state.payment.status = 'PAID';
    state.attempt.status = 'SUCCEEDED';
    state.attempt.payment_status = 'PAID';
    state.progress_step = 4;
    return state.attempt;
  };
  const result = await verifyServicePayment('CODE', f.ports);
  assert.equal(result.payment.status, 'PAID');
  assert.equal(result.progress_step, 4);
  assert.equal(f.calls.filter(v => v === 'reconcile').length, 1);
  assert.equal(f.calls.some(v => Array.isArray(v) && ['confirm', 'create', 'prepare', 'open'].includes(v[0])), false);
});
test('로그인 계정이 결제창 처리 중 바뀌면 후속 승인 요청을 중단한다', async () => {
  const f = fixture();
  let changed = false;
  f.ports.open = async () => { changed = true; return { paymentId: 'capdi_pg' }; };
  f.ports.assertSession = () => { if (changed) throw new Error('session changed'); };
  await assert.rejects(payForService('CODE', 20, 1, keys, f.ports), /session changed/);
  assert.equal(f.calls.some(v => Array.isArray(v) && v[0] === 'confirm'), false);
});
test('주문 식별자는 계정 세션·공고·선정 회차별로 보관하고 재요청에 재사용한다', () => {
  const data = new Map();
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  const a = paymentKeys(storage, 'session-a', 'CODE', 1);
  assert.deepEqual(paymentKeys(storage, 'session-a', 'CODE', 1), a);
  assert.notDeepEqual(paymentKeys(storage, 'session-a', 'CODE', 2), a);
  assert.notDeepEqual(paymentKeys(storage, 'session-b', 'CODE', 1), a);
  assert.throws(() => paymentKeys({ ...storage, setItem() { throw new Error('storage full'); } }, 's', 'x', 1), /storage full/);
});
test('모바일 복귀 값을 읽고 일회성 PG 파라미터를 주소에서 제거한다', () => {
  assert.equal(readServiceReturn('?paymentId=capdi_pg').paymentId, 'capdi_pg');
  assert.equal(readServiceReturn('?paymentId=capdi_pg&code=FAIL').failed, true);
  assert.equal(readServiceReturn('?hello=world').present, false);
  assert.equal(stripServiceReturn('?paymentId=x&code=FAIL&message=m&keep=1'), '?keep=1');
});
