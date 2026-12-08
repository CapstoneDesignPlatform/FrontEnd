import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';
import { AxiosError } from 'axios';

const cacheDir = await mkdtemp(join(tmpdir(), 'capdi-http-test-'));
const vite = await createServer({
  configFile: false,
  envFile: false,
  cacheDir,
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, hmr: false, watch: null, ws: false },
});
after(async () => {
  await vite.close();
  await rm(cacheDir, { recursive: true });
});

const { expertHttpApi } = await vite.ssrLoadModule('/src/api/expertHttpApi.ts');
const { expertVerificationHttpApi } = await vite.ssrLoadModule('/src/api/expertVerificationHttpApi.ts');
const { getExpertFileOcr, describeFileRequestError } = await vite.ssrLoadModule('/src/api/expertFileOcr.ts');
const admin = await vite.ssrLoadModule('/src/api/admin/expertApi.ts');
const { loadAdminReview, describeAdminExpertError } = await vite.ssrLoadModule('/src/api/admin/adminReview.ts');
const { userInstance } = await vite.ssrLoadModule('/src/api/instance.ts');
const { authRefresh } = await vite.ssrLoadModule('/src/api/authRefresh.ts');
userInstance.defaults.adapter = async () => assert.fail('예상하지 않은 Axios 요청');

const ok = data => Response.json({ success: true, data });
const failure = status => Response.json({ success: false }, { status });
const noSignal = () => new AbortController().signal;
function http(t, steps, token = 'test-expert-token') {
  const remaining = [...steps];
  // These contracts assert terminal HTTP errors; recovery is covered by authRefreshCoordinator.test.mjs.
  t.mock.method(authRefresh, 'recover', async () => undefined);
  const storage = new Map(token ? [['serviceplatform.accessToken', token]] : []);
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const next = remaining.shift();
    assert.ok(next, '예상하지 않은 HTTP 요청');
    const [method, path, response] = next;
    assert.equal(options.method, method);
    assert.equal(url.pathname + url.search, path);
    assert.equal(options.headers.get('Authorization'), token ? 'Bearer ' + token : null);
    assert.equal(options.credentials, 'include');
    return typeof response === 'function' ? response(options) : response;
  });
  const previousWindow = globalThis.window;
  globalThis.window = {
    location: { origin: 'http://localhost:5173', pathname: '/admin/experts/approval/7' },
    localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) },
    sessionStorage: { removeItem: () => {} },
    dispatchEvent: () => true,
  };
  t.after(() => {
    globalThis.window = previousWindow;
    assert.equal(remaining.length, 0);
  });
}

const pendingAdminReview = {
  userId: 7, expertProfileId: 4, email: 'expert@example.test', expertField: null,
  verificationStatus: 'PENDING', reviewVersion: 2, reviewDocumentsCurrent: true, createdAt: null, updatedAt: null,
};
const reviewAttachments = {
  certificates: [{ certificateId: 1, fileId: 31 }, { certificateId: 2, fileId: 32 }],
  business: { businessRegistrationInfoId: 3, fileId: 33 },
};
const adapterResponse = (config, data, headers = {}) => ({ data, headers, config, status: 200, statusText: 'OK' });
const envelope = data => ({ success: true, data });

test('관리자 원본 Blob에 Bearer 토큰과 신청 버전을 보내고 UTF-8 원본명을 읽는다', async t => {
  http(t, [], 'test-admin-token');
  t.mock.method(userInstance.defaults, 'adapter', async config => {
    assert.equal(config.method, 'get');
    assert.equal(config.url, '/admin/experts/7/files/31/download');
    assert.equal(config.baseURL, '/api');
    assert.equal(config.headers.Authorization, 'Bearer test-admin-token');
    assert.equal(config.responseType, 'blob');
    assert.deepEqual(config.params, { expectedVersion: 2 });
    return adapterResponse(config, new Blob(['%PDF-synthetic']), {
      'content-type': 'application/pdf',
      'content-disposition': "attachment; filename*=UTF-8''" + encodeURIComponent('자격증.pdf'),
    });
  });
  const file = await admin.downloadReviewDocument(pendingAdminReview, 31, noSignal());
  assert.equal(file.mime, 'application/pdf');
  assert.equal(file.blob.type, 'application/pdf');
  assert.equal(await file.blob.text(), '%PDF-synthetic');
  assert.equal(file.filename, '자격증.pdf');
});

test('JPEG와 PNG는 서버 MIME으로 취급하고 HTML Blob은 원본으로 반환하지 않는다', async t => {
  const types = ['image/jpeg', 'image/png', 'text/html'];
  t.mock.method(userInstance.defaults, 'adapter', async config => adapterResponse(config, new Blob(['fixture']), {
    'content-type': types.shift(),
  }));
  assert.equal((await admin.downloadReviewDocument(pendingAdminReview, 31, noSignal())).filename, '제출서류-31.jpg');
  assert.equal((await admin.downloadReviewDocument(pendingAdminReview, 32, noSignal())).filename, '제출서류-32.png');
  await assert.rejects(admin.downloadReviewDocument(pendingAdminReview, 31, noSignal()), /원본 응답/);
});

for (const status of [401, 403, 404, 409]) {
  test('관리자 파일 HTTP ' + status + '는 원본 생성 없이 상태를 보존한다', async t => {
    t.mock.method(userInstance.defaults, 'adapter', async config => {
      assert.equal(config.method, 'get');
      throw new AxiosError('mock HTTP failure', 'ERR_BAD_REQUEST', config, {}, {
        status, data: new Blob(), headers: {}, config,
      });
    });
    await assert.rejects(admin.downloadReviewDocument(pendingAdminReview, 31, noSignal()),
      error => error.response?.status === status);
  });
}

test('유효한 제출본 버전 없이 원본 요청 또는 심사 결정을 전송하지 않는다', async () => {
  for (const reviewVersion of [undefined, 0, 1.5, -1]) {
    const detail = { ...pendingAdminReview, reviewVersion };
    await assert.rejects(admin.downloadReviewDocument(detail, 31, noSignal()), /버전/);
    await assert.rejects(admin.updateExpertVerificationStatus(detail, 'APPROVED'), /버전/);
  }
  await assert.rejects(admin.updateExpertVerificationStatus(
    { ...pendingAdminReview, reviewDocumentsCurrent: false }, 'APPROVED'), /버전/);
  await assert.rejects(admin.downloadReviewDocument(pendingAdminReview, 0, noSignal()), /파일 ID/);
});

test('승인과 반려는 camelCase와 같은 버전을 사용하고 승인에는 반려 사유를 보내지 않는다', async t => {
  const expected = [
    { verificationStatus: 'APPROVED', expectedVersion: 2 },
    { verificationStatus: 'REJECTED', expectedVersion: 2, rejectReason: '원본 확인 필요' },
  ];
  t.mock.method(userInstance.defaults, 'adapter', async config => {
    assert.equal(config.method, 'patch');
    assert.equal(config.url, '/admin/experts/7/verification-status');
    const body = expected.shift();
    assert.deepEqual(JSON.parse(config.data), body);
    return adapterResponse(config, envelope({ ...pendingAdminReview, ...body }));
  });
  await admin.updateExpertVerificationStatus(pendingAdminReview, 'APPROVED', '보내지 않을 값');
  await admin.updateExpertVerificationStatus(pendingAdminReview, 'REJECTED', ' 원본 확인 필요 ');
  assert.equal(expected.length, 0);
});

test('관리자 문서 구조화 조회는 Bearer와 필수 reviewVersion을 GET으로 전달하고 현재 파일·revision 응답을 검증한다', async t => {
  http(t, [], 'test-admin-token');
  const result = {
    userId: 7, fileId: 31, documentType: 'CERTIFICATE', reviewVersion: 2, ocrRevision: 4,
    ocrStatus: 'SUCCEEDED', analyzedAt: '2026-12-06T10:00:00', overallStatus: 'INSUFFICIENT_EVIDENCE',
    requiresHumanReview: true, fields: [{ field: 'certificateName', label: '자격증명', extractionStatus: 'VALUE_FOUND',
      extractedValue: '합성 자격', submittedValue: '합성 자격', comparisonStatus: 'MATCH', candidates: [] }],
  };
  t.mock.method(userInstance.defaults, 'adapter', async config => {
    assert.equal(config.method, 'get');
    assert.equal(config.url, '/admin/experts/7/files/31/document-verification');
    assert.equal(config.baseURL, '/api');
    assert.equal(config.headers.Authorization, 'Bearer test-admin-token');
    assert.deepEqual(config.params, { expectedVersion: 2 });
    assert.equal(config.data, undefined);
    return adapterResponse(config, envelope(result));
  });
  assert.deepEqual(await admin.getExpertDocumentVerification(pendingAdminReview, 31, noSignal()), result);
});

test('관리자 문서 구조화는 버전·파일 불일치와 HTTP 권한/충돌 오류를 숨기지 않는다', async t => {
  http(t, [], 'test-admin-token');
  const result = { userId: 7, fileId: 31, documentType: 'CERTIFICATE', reviewVersion: 2, ocrRevision: 1,
    ocrStatus: 'EMPTY', analyzedAt: '2026-12-06T10:00:00', overallStatus: 'INSUFFICIENT_EVIDENCE',
    requiresHumanReview: true, fields: [] };
  let httpStatus = 0;
  t.mock.method(userInstance.defaults, 'adapter', async config => {
    if (httpStatus) throw new AxiosError('mock HTTP failure', 'ERR_BAD_REQUEST', config, {}, {
      status: httpStatus, data: { success: false }, headers: {}, config,
    });
    return adapterResponse(config, envelope(result));
  });
  await assert.rejects(admin.getExpertDocumentVerification({ ...pendingAdminReview, reviewVersion: 1 }, 31, noSignal()), /일치하지 않습니다/);
  await assert.rejects(admin.getExpertDocumentVerification(pendingAdminReview, 32, noSignal()), /일치하지 않습니다/);
  for (const status of [401, 403, 404, 409]) {
    httpStatus = status;
    await assert.rejects(admin.getExpertDocumentVerification(pendingAdminReview, 31, noSignal()),
      error => error.response?.status === status);
  }
});

test('반려 사유는 공백과 500자 초과를 거절하고 완료된 신청은 결정하지 않는다', async () => {
  for (const reason of ['', '   ', '가'.repeat(501)]) {
    await assert.rejects(admin.updateExpertVerificationStatus(pendingAdminReview, 'REJECTED', reason), /반려 사유/);
  }
  await assert.rejects(admin.updateExpertVerificationStatus(
    { ...pendingAdminReview, verificationStatus: 'APPROVED' }, 'REJECTED', '사유'), /승인 대기/);
});

test('동일 전문가의 동시 결정은 PATCH 한 건만 보내고 409를 자동 재시도하지 않는다', async t => {
  let requests = 0;
  let finish;
  const held = new Promise(resolve => { finish = resolve; });
  t.mock.method(userInstance.defaults, 'adapter', async config => {
    requests++;
    await held;
    throw new AxiosError('mock conflict', 'ERR_BAD_REQUEST', config, {}, {
      status: 409, data: {}, headers: {}, config,
    });
  });
  const first = admin.updateExpertVerificationStatus(pendingAdminReview, 'APPROVED');
  await assert.rejects(admin.updateExpertVerificationStatus(pendingAdminReview, 'REJECTED', '사유'), /이미/);
  finish();
  await assert.rejects(first, error => error.response?.status === 409);
  assert.equal(requests, 1);
});

test('필수 서류가 모두 확인되어야 하고 승인 직후 새 상세 상태로는 버튼을 활성화하지 않는다', async t => {
  const { hasConfirmedReviewDocuments } = await vite.ssrLoadModule('/src/api/admin/adminReview.ts');
  let detail = pendingAdminReview;
  t.mock.method(userInstance.defaults, 'adapter', async config => {
    if (config.method === 'patch') detail = { ...detail, verificationStatus: 'APPROVED', reviewedAt: '2026-12-06T16:00:00' };
    const data = config.url.endsWith('/certificates') ? reviewAttachments.certificates
      : config.url.endsWith('/business-registration-info') ? reviewAttachments.business : detail;
    return adapterResponse(config, envelope(data));
  });
  const before = await loadAdminReview(detail.userId, admin);
  assert.equal(hasConfirmedReviewDocuments(before, new Set([31, 33])), false);
  assert.equal(hasConfirmedReviewDocuments(before, new Set([31, 32, 33])), true);
  await admin.updateExpertVerificationStatus(before.detail, 'APPROVED');
  const after = await loadAdminReview(detail.userId, admin);
  assert.equal(after.detail.verificationStatus, 'APPROVED');
  assert.equal(after.detail.reviewedAt, '2026-12-06T16:00:00');
  assert.equal(hasConfirmedReviewDocuments(after, new Set([31, 32, 33])), false);
});

test('관리자 심사 이력을 페이지 단위로 읽고 열람과 심사 변경을 구분한다', async t => {
  const actions = ['EXPERT_REVIEW_DOCUMENT_ACCESSED', 'EXPERT_VERIFICATION_STATUS_UPDATE'];
  t.mock.method(userInstance.defaults, 'adapter', async config => {
    assert.equal(config.method, 'get');
    assert.equal(config.url, '/admin/experts/7/verification-history');
    assert.deepEqual(config.params, { page: 0, size: 20 });
    return adapterResponse(config, envelope({
      totalPages: 1, content: actions.map((actionType, i) => ({ id: i + 1, actionType, adminId: 6, description: 'fixture detail' })),
    }));
  });
  const history = await admin.getExpertReviewHistory(7);
  assert.deepEqual(history.content.map(item => item.actionType), actions);
  assert.ok(history.content.every(item => !('description' in item)));
});

test('원본 충돌 후 최신 제출본을 읽고 이전 확인 상태로 결정하지 않는다', async t => {
  const { hasConfirmedReviewDocuments } = await vite.ssrLoadModule('/src/api/admin/adminReview.ts');
  const latest = { ...pendingAdminReview, reviewVersion: 3 };
  t.mock.method(userInstance.defaults, 'adapter', async config => {
    assert.equal(config.method, 'get');
    if (config.responseType === 'blob') {
      assert.deepEqual(config.params, { expectedVersion: 2 });
      throw new AxiosError('mock conflict', 'ERR_BAD_REQUEST', config, {}, { status: 409, data: {}, headers: {}, config });
    }
    const result = config.url.endsWith('/certificates') ? [{ certificateId: 1, fileId: 34 }]
      : config.url.endsWith('/business-registration-info') ? reviewAttachments.business : latest;
    return adapterResponse(config, envelope(result));
  });
  await assert.rejects(admin.downloadReviewDocument(pendingAdminReview, 31, noSignal()), error => error.response?.status === 409);
  const refreshed = await loadAdminReview(latest.userId, admin);
  assert.equal(refreshed.detail.reviewVersion, 3);
  assert.equal(refreshed.certificates[0].fileId, 34);
  assert.equal(hasConfirmedReviewDocuments(refreshed, new Set([31, 32, 33])), false);
});

const profile = {
  user: { id: 7, name: '테스트', email: 'expert@example.test', phone: '01000000000' },
  expert_profile: { id: 4, user_id: 7, company_name: '시험 회사', is_verified: true,
    stats: { active_bids: 0, selected_count: 1, completed_projects: 0, total_earned: 0 } },
};
test('전문가 프로필 GET과 PATCH에서 서버의 프로필 및 변경 필드를 사용한다', async t => {
  http(t, [
    ['GET', '/api/expert/me/profile', ok(profile)],
    ['PATCH', '/api/expert/me/profile', options => {
      assert.deepEqual(JSON.parse(options.body), { name: '수정', phone: profile.user.phone, company_name: '시험 회사' });
      return ok({ ...profile, user: { ...profile.user, name: '서버 저장값' } });
    }],
  ]);
  const result = await expertHttpApi.getExpertProfile();
  assert.equal(result.stats.wonProjects, 1);
  assert.equal(result.verificationStatus, 'APPROVED');
  assert.equal((await expertHttpApi.updateExpertProfile({ ...result, name: '수정' })).name, '서버 저장값');
});

test('프로필 조회와 저장 실패는 성공 응답으로 처리하지 않는다', async t => {
  http(t, [
    ['GET', '/api/expert/me/profile', failure(401)],
    ['PATCH', '/api/expert/me/profile', failure(422)],
  ]);
  await assert.rejects(expertHttpApi.getExpertProfile(), { status: 401 });
  await assert.rejects(expertHttpApi.updateExpertProfile({ name: '테스트', phone: '', companyName: '' }), { status: 422 });
});

const certificate = {
  licenseType: '행정사', licenseNumber: 'TEST1', issueDate: '2025-01-01', expiryDate: '2029-01-01',
  holderName: '시험', file: new File(['%PDF-synthetic'], 'certificate.pdf', { type: 'application/pdf' }),
};
const businessLicense = {
  businessNumber: '0000000000', ownerName: '시험', companyName: '시험 회사',
  file: new File(['%PDF-synthetic'], 'business.pdf', { type: 'application/pdf' }),
};
const verification = (verification_status, extra = {}) => ok({ verification_request: { status: false, verification_status, ...extra } });

test('인증 신청은 PDF를 purpose별 multipart로 업로드하고 반환된 파일 ID로 서류를 저장한다', async t => {
  const upload = (filename, id) => options => {
    assert.equal(options.headers.has('Content-Type'), false);
    assert.equal(options.body.get('file').name, filename);
    assert.equal(options.body.get('file').type, 'application/pdf');
    return ok({ file: { id } });
  };
  http(t, [
    ['GET', '/api/expert/me/verification-status', verification('NOT_APPLIED')],
    ['POST', '/api/files?purpose=CERTIFICATE', upload('certificate.pdf', 30)],
    ['POST', '/api/expert/me/certificates', options => {
      const body = JSON.parse(options.body);
      assert.equal(body.certificate_name, '행정사');
      assert.equal(body.file_id, 30);
      return ok({ id: 2 });
    }],
    ['POST', '/api/files?purpose=BUSINESS_REGISTRATION', upload('business.pdf', 31)],
    ['POST', '/api/expert/me/business-registration-info', options => {
      assert.equal(JSON.parse(options.body).file_id, 31);
      return ok({ id: 3 });
    }],
    ['POST', '/api/expert/me/verification-requests', options => {
      assert.deepEqual(JSON.parse(options.body), { specialty: '행정사' });
      return ok(null);
    }],
    ['GET', '/api/expert/me/verification-status', verification('PENDING')],
    ['GET', '/api/expert/me/verification-status', verification('REJECTED', { rejected_reason: '파일을 교체해 주세요.' })],
  ]);
  const progress = [];
  const result = await expertVerificationHttpApi.submitExpertVerification({
    licenseType: '행정사', certificates: [certificate], businessLicense,
    onProgress: entry => progress.push(entry),
  });
  assert.equal(result.status, 'PENDING');
  assert.deepEqual(progress.map(entry => [entry.fileId, entry.id]), [[30, undefined], [30, 2], [31, undefined], [31, 3]]);
  assert.equal((await expertVerificationHttpApi.getExpertVerificationStatus()).rejectedReason, '파일을 교체해 주세요.');
});

test('서버가 PDF를 거절하면 서류 등록과 인증 신청을 중단한다', async t => {
  http(t, [
    ['GET', '/api/expert/me/verification-status', verification('REJECTED')],
    ['POST', '/api/files?purpose=CERTIFICATE', failure(400)],
  ]);
  await assert.rejects(expertVerificationHttpApi.submitExpertVerification({ certificates: [certificate] }), /PDF 보안 검증/);
});

test('서버가 이미 심사 중이면 파일 업로드와 인증 요청을 다시 보내지 않는다', async t => {
  http(t, [['GET', '/api/expert/me/verification-status', verification('PENDING')]]);
  await assert.rejects(expertVerificationHttpApi.submitExpertVerification({ certificates: [certificate] }), /재신청/);
});

const meta = (mime_type = 'PDF', id = 9) => ok({ file: { id, mime_type, download_url: 'http://example.invalid/ignored' } });
test('OCR POST가 텍스트를 반환하지 않아도 GET에서 실제 결과를 읽고 동시 실행을 차단한다', async t => {
  http(t, [
    ['GET', '/api/files/9/download-url', meta()],
    ['POST', '/api/files/9/ocr', options => {
      assert.equal(options.body, undefined);
      assert.equal(options.redirect, 'error');
      return ok(null);
    }],
    ['GET', '/api/files/9/ocr', options => {
      assert.equal(options.cache, 'no-store');
      return ok({ status: 'SUCCEEDED', revision: 1, text: 'synthetic OCR result' });
    }],
  ]);
  const task = getExpertFileOcr(9, noSignal(), true);
  await assert.rejects(getExpertFileOcr(9, noSignal(), true), /진행 중/);
  assert.equal((await task).text, 'synthetic OCR result');
});

test('OCR은 메타데이터가 PDF이고 파일 ID가 일치할 때만 실행한다', async t => {
  http(t, [
    ['GET', '/api/files/9/download-url', meta('JPG')],
    ['GET', '/api/files/9/download-url', meta('PDF', 10)],
  ]);
  await assert.rejects(getExpertFileOcr(9, noSignal(), true), /PDF/);
  await assert.rejects(getExpertFileOcr(9, noSignal(), true), /PDF/);
});

for (const [httpStatus, status] of [[422, 'EMPTY'], [409, 'RUNNING'], [502, 'FAILED'], [504, 'FAILED']]) {
  test('OCR HTTP ' + httpStatus + '는 서버의 ' + status + ' 상태로 표시한다', async t => {
    http(t, [
      ['GET', '/api/files/9/download-url', meta()],
      ['POST', '/api/files/9/ocr', failure(httpStatus)],
      ['GET', '/api/files/9/ocr', ok({ status, revision: 2 })],
    ]);
    assert.equal((await getExpertFileOcr(9, noSignal(), true)).status, status);
  });
}

test('OCR 조회 권한 오류는 텍스트 결과와 구분하며 POST를 전송하지 않는다', async t => {
  http(t, [['GET', '/api/files/9/download-url', failure(403)]]);
  await assert.rejects(getExpertFileOcr(9, noSignal()), error => {
    assert.match(describeFileRequestError(error, '오류'), /권한/);
    return error.status === 403;
  });
});

test('관리자 심사 조회는 목록·상세·자격증·사업자등록 계약을 사용한다', async t => {
  http(t, [], 'test-admin-token');
  const detail = { userId: 7, expertProfileId: 4, email: 'expert@example.test', verificationStatus: 'PENDING' };
  const routes = new Map([
    ['/admin/experts', { content: [detail], number: 0, size: 20, totalElements: 1, totalPages: 1, first: true, last: true }],
    ['/admin/experts/7', detail],
    ['/admin/experts/7/certificates', [{ certificateId: 2, fileId: 30 }]],
    ['/admin/experts/7/business-registration-info', { businessRegistrationInfoId: 3, fileId: 31 }],
  ]);
  t.mock.method(userInstance.defaults, 'adapter', async config => {
    assert.equal(config.method, 'get');
    assert.equal(config.baseURL, '/api');
    assert.equal(config.headers.Authorization, 'Bearer test-admin-token');
    if (config.url === '/admin/experts') assert.deepEqual(config.params, { page: 0, size: 20 });
    assert.ok(routes.has(config.url));
    return { data: { success: true, data: routes.get(config.url) }, status: 200, statusText: 'OK', headers: {}, config };
  });
  assert.equal((await admin.getExpertList()).data.content[0].userId, 7);
  const review = await loadAdminReview(7, admin);
  assert.equal(review.detail.verificationStatus, 'PENDING');
  assert.equal(review.certificates[0].fileId, 30);
  assert.equal(review.business.fileId, 31);
});

test('관리자 전문가 목록은 서버 필터와 검색어를 전달하고 전체 페이지 메타데이터를 검증한다', async t => {
  const payload = { content: [{ userId: 7, email: 'expert@example.test', name: '전문가', phone: '01000000000', businessName: 'CAPDI', representativeName: '대표', businessNumber: '0000000000', membershipGrade: 'BUSINESS', certificates: [], verificationStatus: 'PENDING', createdAt: null }], number: 2, size: 10, totalElements: 27, totalPages: 3, first: false, last: true };
  t.mock.method(userInstance.defaults, 'adapter', async config => {
    assert.deepEqual(config.params, { page: 2, size: 10, status: 'PENDING', keyword: '전문가' });
    return { data: { success: true, data: payload }, status: 200, statusText: 'OK', headers: {}, config };
  });
  const result = await admin.getExpertList(2, 10, { status: 'PENDING', keyword: ' 전문가 ' });
  assert.equal(result.data.totalElements, 27);
  assert.equal(result.data.content[0].businessName, 'CAPDI');
});

test('전체 전문가 통계 API는 Bearer 인증으로 모든 상태 건수를 받고 합계가 맞는지 검증한다', async t => {
  http(t, [], 'test-admin-token');
  const statistics = { totalExperts: 21, notSubmittedCount: 17, pendingCount: 1, approvedCount: 2, rejectedCount: 1 };
  t.mock.method(userInstance.defaults, 'adapter', async config => {
    assert.equal(config.method, 'get');
    assert.equal(config.url, '/admin/experts/statistics');
    assert.equal(config.baseURL, '/api');
    assert.equal(config.headers.Authorization, 'Bearer test-admin-token');
    return adapterResponse(config, envelope(statistics));
  });
  assert.deepEqual(await admin.getExpertStatistics(), statistics);
});

test('전체 전문가 통계의 음수·불일치 합계는 사용하지 않는다', async t => {
  const invalidResponses = [
    { totalExperts: 4, notSubmittedCount: 1, pendingCount: 1, approvedCount: 1, rejectedCount: 0 },
    { totalExperts: 1, notSubmittedCount: -1, pendingCount: 1, approvedCount: 0, rejectedCount: 1 },
  ];
  t.mock.method(userInstance.defaults, 'adapter', async config => adapterResponse(config, envelope(invalidResponses.shift())));
  for (let i = 0; i < 2; i++) {
    await assert.rejects(admin.getExpertStatistics(), /전체 통계 응답/);
  }
});

for (const [status, message] of [[401, /로그인/], [403, /권한/], [409, /충돌/]]) {
  test('관리자 심사 HTTP ' + status + '는 원본 접근이나 상태 변경 없이 조회 오류를 표시한다', async t => {
    t.mock.method(userInstance.defaults, 'adapter', async config => {
      assert.equal(config.method, 'get');
      assert.match(config.url, /^\/admin\/experts\/7/);
      throw new AxiosError('mock HTTP failure', 'ERR_BAD_REQUEST', config, {}, { status, data: {}, headers: {}, config });
    });
    await assert.rejects(loadAdminReview(7, admin), error => {
      assert.match(describeAdminExpertError(error), message);
      return error.response.status === status;
    });
  });
}

test('admin expert list adapts the latest list response for client pagination', async t => {
  const rows = Array.from({ length: 5 }, (_, index) => ({ userId: index + 1, expertProfileId: index + 1, email: `e${index}@example.test`, expertField: null, verificationStatus: 'PENDING', createdAt: null }));
  t.mock.method(userInstance.defaults, 'adapter', async config => {
    assert.deepEqual(config.params, { page: 1, size: 2 });
    return { data: { success: true, data: rows }, status: 200, statusText: 'OK', headers: {}, config };
  });
  const result = await admin.getExpertList(1, 2);
  assert.deepEqual(result.data.content.map(item => item.userId), [3, 4]);
  assert.equal(result.data.totalElements, 5);
  assert.equal(result.data.totalPages, 3);
  assert.equal(result.data.last, false);
});