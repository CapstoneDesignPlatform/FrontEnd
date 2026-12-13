import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const cacheDir = await mkdtemp(join(tmpdir(), 'client-company-read-'));
const vite = await createServer({ configFile: false, envFile: false, cacheDir, optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false, watch: null, ws: false } });
after(async () => { await vite.close(); await rm(cacheDir, { recursive: true, force: true }); });
const { apiClient, ApiError } = await vite.ssrLoadModule('/src/api/apiClient.ts');
const { getMyCompanyInfo } = await vite.ssrLoadModule('/src/api/clientCompany.ts');
test('기업명 미입력도 정상 등록 정보로 읽고 쿠키 없이 서버 ID를 복원할 수 있다', async () => {
  const original = apiClient.get;
  apiClient.get = async path => { assert.equal(path, '/client-info'); return { id: 72, companyName: null, contact: '01012345678' }; };
  try { assert.equal((await getMyCompanyInfo()).id, 72); } finally { apiClient.get = original; }
});
test('실제 미등록 응답만 null이며 인증·서버·형식 오류는 오류 상태로 남긴다', async () => {
  const original = apiClient.get;
  try {
    apiClient.get = async () => { throw new ApiError(404, { message: '기업 정보를 찾을 수 없습니다.' }); };
    assert.equal(await getMyCompanyInfo(), null);
    for (const status of [401, 403, 500]) {
      apiClient.get = async () => { throw new ApiError(status, { message: '조회 실패' }); };
      await assert.rejects(getMyCompanyInfo());
    }
    apiClient.get = async () => { throw new ApiError(404, { message: '요청 경로 없음' }); };
    await assert.rejects(getMyCompanyInfo());
    apiClient.get = async () => ({ companyName: '누락된 ID' });
    await assert.rejects(getMyCompanyInfo());
  } finally { apiClient.get = original; }
});
