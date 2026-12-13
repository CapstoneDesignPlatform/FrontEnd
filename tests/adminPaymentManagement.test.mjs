import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';
const cacheDir = await mkdtemp(join(tmpdir(), 'admin-payment-management-'));
const vite = await createServer({ configFile: false, envFile: false, cacheDir, optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false, watch: null, ws: false } });
after(async () => { await vite.close(); await rm(cacheDir, { recursive: true, force: true }); });
const { apiClient } = await vite.ssrLoadModule('/src/api/apiClient.ts');
const { getAdminPayments, getAdminPayment } = await vite.ssrLoadModule('/src/api/admin/paymentManagement.ts');
const payment = { payment_id: 7, amount: 120000, currency: 'KRW', payment_status: 'PAID', platform_fee_amount: 11000, expert_settlement_amount: 109000 };
test('관리자 결제 목록은 서버의 날짜·상태·페이지 필터와 실제 산정액을 사용한다', async () => {
  const original = apiClient.get;
  let request;
  apiClient.get = async (path, options) => { request = { path, options }; return { content: [payment], totalElements: 21, totalPages: 2 }; };
  try {
    const result = await getAdminPayments(1, '2026-12-01', '2026-12-13', 'PAID');
    assert.equal(request.path, '/admin/payments');
    assert.deepEqual(request.options.query, { page: 1, size: 20, paidFrom: '2026-12-01', paidTo: '2026-12-13', status: 'PAID' });
    assert.equal(result.total, 21);
    assert.equal(result.content[0].platform_fee_amount, 11000);
  } finally { apiClient.get = original; }
});
test('잘못된 기간·ID는 조회하지 않고 다른 결제 응답을 거절한다', async () => {
  const original = apiClient.get;
  let calls = 0;
  apiClient.get = async () => { calls++; return { payment }; };
  try {
    await assert.rejects(getAdminPayments(0, '2026-12-13', '2026-12-01', 'PAID'));
    await assert.rejects(getAdminPayment(NaN));
    await assert.rejects(getAdminPayment(0));
    assert.equal(calls, 0);
    await assert.rejects(getAdminPayment(8), /일치하지/);
    assert.equal((await getAdminPayment(7)).payment_id, 7);
  } finally { apiClient.get = original; }
});
