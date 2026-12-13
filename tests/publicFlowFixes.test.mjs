import test from 'node:test';
import assert from 'node:assert/strict';
import { loadExpertJobCatalog } from '../src/app/utils/expertJobCatalog.ts';
import { validateDocumentFiles } from '../src/app/utils/documentFiles.ts';
import { announcementCapital } from '../src/api/clientAnnouncementsModel.ts';

const page = (number, items, last = false) => ({ page: number, size: 100, totalCount: 2, totalPages: 2, hasNext: !last, items });
test('전문가 검색 대상에는 첫 페이지와 이후 페이지의 의뢰가 모두 포함된다', async () => {
  const calls = [];
  const data = await loadExpertJobCatalog(async query => {
    calls.push(query);
    return page(query.page, [{ id: query.page, requiredLicense: query.page === 2 ? '특수면허' : '일반면허' }], query.page === 2);
  });
  assert.deepEqual(data.map(job => job.id), [1, 2]);
  assert.deepEqual(calls.map(query => query.page), [1, 2]);
  assert.equal(calls[0].size, 100);
  assert.equal(data.filter(job => job.requiredLicense.includes('특수')).length, 1);
});
test('잘못된 페이지·중복 페이지를 완전한 검색 결과처럼 표시하지 않으며 취소 후 추가 조회하지 않는다', async () => {
  await assert.rejects(loadExpertJobCatalog(async () => page(1, [{ id: 1 }])));
  await assert.rejects(loadExpertJobCatalog(async query => page(query.page, [{ id: 1 }], query.page === 2)));
  const controller = new AbortController(); let calls = 0;
  await assert.rejects(loadExpertJobCatalog(async () => { calls++; controller.abort(); return page(1, [{ id: 1 }]); }, controller.signal), { name: 'AbortError' });
  assert.equal(calls, 1);
  assert.deepEqual(await loadExpertJobCatalog(async () => ({ page: 1, size: 100, items: [], hasNext: false, totalCount: 0, totalPages: 0 })), []);
});
test('결과물 신규·교체에 사용할 파일 제한은 형식·파일당 10MiB·합계 50MiB를 검사한다', () => {
  const pdf = { name: '보고서.PDF', type: 'application/pdf', size: 10 * 1024 * 1024 };
  assert.doesNotThrow(() => validateDocumentFiles([pdf]));
  assert.doesNotThrow(() => validateDocumentFiles([{ ...pdf, type: '' }]));
  assert.doesNotThrow(() => validateDocumentFiles([{ name: '사진.jpeg', type: 'image/jpeg', size: 1024 }]));
  assert.throws(() => validateDocumentFiles([{ name: '서류.xlsx', type: 'application/octet-stream', size: 1024 }]));
  assert.throws(() => validateDocumentFiles([{ ...pdf, type: 'text/html' }]));
  assert.throws(() => validateDocumentFiles([{ ...pdf, size: 10 * 1024 * 1024 + 1 }]));
  assert.throws(() => validateDocumentFiles([{ ...pdf, size: 0 }]));
  assert.throws(() => validateDocumentFiles(Array.from({ length: 6 }, () => pdf)), /50 MiB/);
  assert.throws(() => validateDocumentFiles(Array.from({ length: 11 }, () => ({ ...pdf, size: 1 }))), /10개/);
});
test('의뢰의 자본금이 0이어도 유지하며 기존 회사 자본금은 의뢰 값이 없을 때만 사용한다', () => {
  assert.equal(announcementCapital({ capital: 2.5, client_info: { capital: null } }), 2.5);
  assert.equal(announcementCapital({ capital: 0, client_info: { capital: 8 } }), 0);
  assert.equal(announcementCapital({ client_info: { capital: 8 } }), 8);
});
