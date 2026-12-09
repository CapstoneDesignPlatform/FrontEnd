import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import { createServer } from 'vite';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const cacheDir = await mkdtemp(join(tmpdir(), 'admin-settlement-'));
const vite = await createServer({ configFile: false, envFile: false, cacheDir, server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
after(async () => { await vite.close(); await rm(cacheDir, { recursive: true, force: true }); });
const api = await vite.ssrLoadModule('/src/api/admin/settlementQueue.ts');
const row = { payment_id: 42, announcement_code: 'CODE', title: '건설업 진단', company_name: '회사', client_name: '의뢰인', expert_name: '전문가', gross: 100000, platform_amount: 10000, expert_amount: 90000, paid: 0, reserved: 0, remaining: 90000, state: 'PENDING' };
const detail = { request: row, balance_version: 1, available: 90000, account: { id: 8, account_revision: 2, bank: 'KB', holder: '전문가', masked_number: '****1234', state: 'VERIFIED', kyc_verified: true }, provider_available: true, blockers: [], approvals: [], operations: [] };
function response(data) { return new Response(JSON.stringify({ success: true, data }), { status: 200, headers: { 'Content-Type': 'application/json' } }); }
async function mockFetch(handler, run) {
  const original = { window: globalThis.window, fetch: globalThis.fetch };
  globalThis.window = { location: { origin: 'https://test.local' }, localStorage: { getItem() { return null; } } };
  globalThis.fetch = async (url, opts) => handler(new URL(String(url)), opts);
  try { await run(); } finally { globalThis.window = original.window; globalThis.fetch = original.fetch; }
}
test('정산 대기와 종료 필터를 서버에 전달한다', async () => {
  await mockFetch(url => {
    assert.equal(url.pathname, '/api/admin/settlement-queue');
    assert.equal(url.searchParams.get('status'), 'COMPLETED');
    assert.equal(url.searchParams.get('page'), '2');
    return response({ items: [{ ...row, state: 'COMPLETED' }], total: 41, page: 2, size: 20 });
  }, async () => assert.equal((await api.getSettlementQueue('COMPLETED', 2)).items[0].state, 'COMPLETED'));
});
test('지급 서비스·계좌 검증·보류·완료·소수 금액을 검증한다', () => {
  assert.equal(api.canPay(detail), true);
  for (const value of [{ ...detail, provider_available: false }, { ...detail, account: null }, { ...detail, account: { ...detail.account, kyc_verified: false } }, { ...detail, blockers: ['보류'] }, { ...detail, request: { ...row, state: 'COMPLETED' } }, { ...detail, available: 0.5 }]) assert.ok(!api.canPay(value));
  assert.throws(() => api.mapQueueDetail({ ...detail, account: { ...detail.account, number: '12345678' } }));
  assert.throws(() => api.mapQueueRow({ ...row, remaining: -1 }));
});
test('최신 계좌·잔액 확인 후 승인→멱등 지급 요청→실행 순서로 호출한다', async () => {
  const calls = [];
  await mockFetch((url, opts) => {
    const body = opts.body ? JSON.parse(opts.body) : null;
    calls.push([url.pathname, opts.method]);
    if (opts.method === 'GET') return response(detail);
    if (url.pathname.endsWith('/payout-approvals')) {
      assert.deepEqual(body, { decision: 'APPROVED', expected_balance_version: 1, account_id: 8, expected_account_revision: 2, amount: 90000, reason_code: 'ADMIN_SETTLEMENT_PAYMENT' });
      return response({ id: 11, type: 'PAYOUT_APPROVAL', state: 'APPROVED' });
    }
    if (url.pathname.endsWith('/payouts')) {
      assert.equal(new Headers(opts.headers).get('Idempotency-Key'), 'admin-payout-42-11');
      assert.deepEqual(body, { approval_id: 11 });
      return response({ id: 12, type: 'PAYOUT', state: 'READY', submit_claimed: false });
    }
    assert.equal(url.pathname, '/api/admin/financial-operations/12/execute');
    return response({ id: 12, type: 'PAYOUT', state: 'PENDING', submit_claimed: true });
  }, async () => assert.equal((await api.requestPayout(detail, () => {})).state, 'PENDING'));
  assert.equal(calls.length, 4);
});
test('최종 확인 후 계좌·잔액·로그인 변경 시 지급 요청을 차단한다', async () => {
  for (const changed of [{ ...detail, balance_version: 2 }, { ...detail, account: { ...detail.account, id: 9 } }, { ...detail, available: 80000 }]) {
    await mockFetch((url, opts) => { assert.equal(opts.method, 'GET'); return response(changed); }, async () => await assert.rejects(api.requestPayout(detail, () => {}), /변경/));
  }
  await assert.rejects(api.requestPayout(detail, () => { throw new Error('session changed'); }), /session changed/);
});
test('송금 서비스 미연결 응답을 지급 성공으로 취급하거나 실행하지 않는다', async () => {
  let writes = 0;
  await mockFetch((url, opts) => {
    if (opts.method === 'GET') return response(detail);
    writes++;
    return response({ id: 11, type: 'PAYOUT_APPROVAL', state: 'APPROVED', execution_state: 'PENDING_EXTERNAL_PROVIDER' });
  }, async () => {
    const result = await api.requestPayout(detail, () => {});
    assert.equal(result.execution_state, 'PENDING_EXTERNAL_PROVIDER');
    assert.equal(writes, 2);
  });
});
test('응답을 잃은 뒤 기존 승인과 처리 중 지급 작업을 재사용하고 재실행하지 않는다', async () => {
  let writes = 0;
  const prior = { id: 11, type: 'PAYOUT_APPROVAL', state: 'APPROVED', balance_version: 1, account_revision: 2, amount: 90000 };
  await mockFetch((url, opts) => {
    if (opts.method === 'GET') return response({ ...detail, approvals: [prior] });
    writes++;
    assert.ok(url.pathname.endsWith('/payouts'));
    return response({ id: 12, type: 'PAYOUT', state: 'PENDING', submit_claimed: true });
  }, async () => assert.equal((await api.requestPayout(detail, () => {})).state, 'PENDING'));
  assert.equal(writes, 1);
});
test('테스트 정산은 미인증 등록 계좌로 별도 모의 API만 호출한다', async () => {
  const simulation = { ...detail, provider_available: false, blockers: ['지급 서비스 미연결', '예금주 확인 전'], simulation_available: true, simulation_blockers: [], account: { ...detail.account, state: 'UNVERIFIED', kyc_verified: false } };
  assert.equal(api.canPay(simulation), false);
  assert.equal(api.canSimulate(simulation), true);
  let writes = 0;
  await mockFetch((url, opts) => {
    if (opts.method === 'GET') return response(simulation);
    writes++;
    assert.equal(url.pathname, '/api/admin/settlement-queue/42/simulations');
    assert.deepEqual(JSON.parse(opts.body), { expected_balance_version: 1, account_id: 8, expected_account_revision: 2, amount: 90000 });
    return response({ id: 20, type: 'SIMULATED_PAYOUT', state: 'SUCCEEDED', simulated: true, provider_environment: 'SIMULATION' });
  }, async () => assert.equal((await api.simulatePayout(simulation, () => {})).simulated, true));
  assert.equal(writes, 1);
});
test('실결제·계좌 없음·잔액 변경 시 모의 정산을 요청하지 않는다', async () => {
  const simulation = { ...detail, simulation_available: true };
  for (const changed of [{ ...simulation, simulation_available: false }, { ...simulation, account: null }, { ...simulation, available: 80000 }, { ...simulation, balance_version: 2 }]) {
    await mockFetch((url, opts) => { assert.equal(opts.method, 'GET'); return response(changed); }, async () => await assert.rejects(api.simulatePayout(simulation, () => {}), /변경/));
  }
  assert.equal(api.canSimulate({ ...simulation, request: { ...row, state: 'COMPLETED' } }), false);
});
test('151515원 결제의 소수점 보류에서도 원 단위 모의 정산 금액을 전송한다', async () => {
  const simulation = { ...detail, request: { ...row, state: 'ON_HOLD', gross: 151515, platform_amount: 15151.5, expert_amount: 136363.5 }, available: 136363.5,
    provider_available: false, blockers: ['지급 서비스 미연결', '예금주 미확인', '원 미만 금액 보류'],
    simulation_supported: true, simulation_available: true, simulation_blockers: [], simulation_amount: 136364, simulation_platform_amount: 15151 };
  assert.equal(api.canSimulate(simulation), true);
  await mockFetch((url, opts) => {
    if (opts.method === 'GET') return response(simulation);
    assert.equal(url.pathname, '/api/admin/settlement-queue/42/simulations');
    assert.equal(JSON.parse(opts.body).amount, 136364);
    return response({ id: 21, type: 'SIMULATED_PAYOUT', state: 'SUCCEEDED', simulated: true });
  }, async () => assert.equal((await api.simulatePayout(simulation, () => {})).simulated, true));
});
