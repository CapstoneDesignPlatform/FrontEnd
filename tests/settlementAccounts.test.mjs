import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';

const cacheDir = await mkdtemp(join(tmpdir(), 'settlement-accounts-test-'));
const vite = await createServer({ configFile: false, envFile: false, cacheDir, server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
after(async () => { await vite.close(); await rm(cacheDir, { recursive: true, force: true }); });
const api = await vite.ssrLoadModule('/src/api/settlementAccounts.ts');
const account = { id: 5, account_revision: 2, masked_number: '****9012', bank: 'KB', holder: 'Synthetic Holder',
  contact_name: 'Synthetic Contact', contact_email: 'account@example.test', contact_phone: '01000000000',
  state: 'UNVERIFIED', kyc_verified: false, created_at: '2026-12-08T12:00:00' };
const banks = [{ code: 'KB', name: 'KB국민은행' }];
const draft = { bank: 'KB', number: '123-456-789012', holder: ' Synthetic Holder ', contactName: 'Synthetic Contact', contactEmail: 'account@example.test', contactPhone: '01000000000' };

test('계좌 입력을 정리하고 최신 계좌 버전을 함께 전송한다', () => {
  const request = api.accountRequest(draft, 2, banks);
  assert.equal(request.number, '123456789012');
  assert.equal(request.holder, 'Synthetic Holder');
  assert.equal(request.expected_revision, 2);
  for (const value of [{ bank: 'UNKNOWN' }, { number: '12abc345678' }, { number: '123' }, { holder: ' ' }, { contactEmail: 'bad' }, { contactPhone: 'bad' }]) {
    assert.throws(() => api.accountRequest({ ...draft, ...value }, 2, banks));
  }
  assert.throws(() => api.accountRequest(draft, -1, banks));
});
test('계좌 응답은 마스킹된 계좌만 허용하고 등록을 인증 완료로 바꾸지 않는다', () => {
  assert.equal(api.mapSettlementAccount(account).state, 'UNVERIFIED');
  for (const value of [{ masked_number: '123456789012' }, { number: '123456789012' }, { encrypted_details: 'cipher' }, { account_revision: 0 }, { kyc_verified: 'true' }, { state: 'PAID' }]) {
    assert.throws(() => api.mapSettlementAccount({ ...account, ...value }));
  }
});
test('등록 준비 상태와 은행 옵션을 검증하며 같은 은행 코드를 중복 표시하지 않는다', () => {
  const settings = { registration_enabled: true, change_allowed: true, payout_provider_available: false, banks };
  assert.equal(api.mapAccountSettings(settings).payout_provider_available, false);
  for (const value of [{ registration_enabled: 'true' }, { banks: [] }, { banks: [...banks, ...banks] }, { banks: [{ code: '!', name: 'bad' }] }]) {
    assert.throws(() => api.mapAccountSettings({ ...settings, ...value }));
  }
});
test('HTTP 연결은 계좌 등록과 조회만 수행하고 계좌번호를 응답에서 재사용하지 않는다', async () => {
  const original = { window: globalThis.window, fetch: globalThis.fetch };
  const calls = [];
  globalThis.window = { location: { origin: 'https://test.local' }, localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} } };
  globalThis.fetch = async (url, options) => {
    calls.push({ path: new URL(String(url)).pathname, method: options.method, body: options.body ? JSON.parse(options.body) : null });
    assert.ok(options.signal instanceof AbortSignal);
    return new Response(JSON.stringify({ success: true, data: options.method === 'POST' ? account : [account] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  try {
    const saved = await api.saveSettlementAccount(api.accountRequest(draft, 1, banks));
    const list = await api.getSettlementAccounts();
    assert.equal(saved.masked_number, '****9012');
    assert.equal(list[0].account_revision, 2);
    assert.deepEqual(calls.map(c => [c.path, c.method]), [['/api/expert/me/settlement-accounts', 'POST'], ['/api/expert/me/settlement-accounts', 'GET']]);
    assert.equal(calls[0].body.expected_revision, 1);
    assert.equal('number' in saved, false);
    assert.equal(calls.some(c => /payout|executions|financial-operations/.test(c.path)), false);
  } finally { globalThis.window = original.window; globalThis.fetch = original.fetch; }
});
