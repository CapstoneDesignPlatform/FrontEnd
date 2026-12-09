import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import { createServer } from 'vite';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const cacheDir = await mkdtemp(join(tmpdir(), 'settlement-test-'));
const vite = await createServer({ configFile: false, envFile: false, cacheDir, server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
after(async () => { await vite.close(); await rm(cacheDir, { recursive: true, force: true }); });
const { mapSettlementBalances, settlementBalanceLabel, getExpertSettlement } = await vite.ssrLoadModule('/src/api/settlements.ts');
const row = { payment_id: 1, gross: 100000, refunded: 0, platform_amount: 10000, expert_amount: 90000, reserved: 0, paid: 0, recoverable: 0, estimated_available: 90000, version: 0, calculation_state: 'ESTIMATED', payout_executable: false };
test('서버의 10/90 정산 금액을 사용하며 미지급을 완료로 표시하지 않는다', () => {
  assert.deepEqual(mapSettlementBalances([row]), [row]);
  assert.equal(settlementBalanceLabel(row), '지급 보류');
  assert.equal(settlementBalanceLabel({ ...row, paid: 90000, estimated_available: 0 }), '지급 완료');
  assert.equal(settlementBalanceLabel({ ...row, paid: 40000, estimated_available: 50000 }), '일부 지급');
  assert.equal(settlementBalanceLabel({ ...row, reserved: 90000, estimated_available: 0 }), '지급 처리 중');
  assert.equal(settlementBalanceLabel({ ...row, calculation_state: 'POLICY_HOLD' }), '정산 보류');
});
test('누락·음수·잘못된 정산 상태를 거절한다', () => {
  for (const v of [null, {}, [{ ...row, expert_amount: -1 }], [{ ...row, gross: '100000' }], [{ ...row, payment_id: 0 }], [{ ...row, calculation_state: 'PAID' }]]) assert.throws(() => mapSettlementBalances(v));
});
test('의뢰별 상세 금액은 본인 정산 API로 조회하고 다른 결제 응답을 거절한다', async () => {
  const original = { window: globalThis.window, fetch: globalThis.fetch };
  globalThis.window = { location: { origin: 'https://test.local' }, localStorage: { getItem() { return null; } } };
  let wrong = false;
  globalThis.fetch = async url => {
    assert.equal(new URL(String(url)).pathname, '/api/expert/me/settlements/1');
    return new Response(JSON.stringify({ success: true, data: { ...row, payment_id: wrong ? 2 : 1, announcement_code: 'CODE' } }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  try {
    assert.equal((await getExpertSettlement(1)).expert_amount, 90000);
    wrong = true;
    await assert.rejects(getExpertSettlement(1), /일치하지 않습니다/);
  } finally { globalThis.window = original.window; globalThis.fetch = original.fetch; }
});
