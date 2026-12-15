import test from 'node:test';
import assert from 'node:assert/strict';
import { businessNumberError, companyInfoPayload, hasCompleteCompanyInfo, requestReturnPath } from '../src/api/clientCompanyInfo.ts';
import { formatBusinessNumber } from '../src/app/utils/businessNumber.ts';
import { canViewBidContact } from '../src/api/clientBidRules.ts';

test('사업자번호 없이 의뢰를 계속하고 입력한 번호는 숫자 10자리를 검증한다', () => {
  assert.equal(businessNumberError(''), '');
  assert.equal(businessNumberError(formatBusinessNumber('1234567890')), '');
  for (const value of ['123-45-6789', 'abc', '12345678901']) assert.ok(businessNumberError(value));
  assert.equal(formatBusinessNumber('1234567890'), '123-45-67890');
  assert.equal(hasCompleteCompanyInfo({ id: 1, companyName: '회사', businessNumber: null }), false);
  assert.equal(hasCompleteCompanyInfo({ id: 1, companyName: '회사', businessNumber: '123-45-67890' }), true);
});

test('기존 기업 정보 보완 시 주소, 웹사이트, 소개를 보존하고 빈 번호는 null로 보낸다', () => {
  const existing = { id: 1, address: '서울 원래 주소', website: 'https://example.test', description: '기존 소개' };
  const fields = { companyName: '회사', businessNumber: '', representativeName: '대표', managerName: '담당', contact: '010-0000-0000', email: 'test@example.test', address: '' };
  assert.deepEqual(companyInfoPayload(existing, fields), { ...fields, businessNumber: null, address: existing.address, website: existing.website, description: existing.description });
  assert.equal(companyInfoPayload(existing, { ...fields, address: '새 주소' }).address, '새 주소');
});

test('기업 정보 입력 후 선택 업종을 유지하고 외부 주소로 이동하지 않는다', () => {
  assert.equal(requestReturnPath('/client/create-project/forestry'), '/client/create-project/forestry');
  for (const value of [null, 'https://example.test', '//example.test', '/expert/dashboard', '/client/create-project?mode=guest']) assert.equal(requestReturnPath(value), '/client/create-project');
});

test('입찰 진행 중 연락처를 숨기고 마감 후 선정 전부터 진단 완료까지 표시한다', () => {
  for (const step of [undefined, 0, 1, 2]) assert.equal(canViewBidContact(step), false);
  for (const step of [3, 4, 5, 6, 7]) assert.equal(canViewBidContact(step), true);
});
