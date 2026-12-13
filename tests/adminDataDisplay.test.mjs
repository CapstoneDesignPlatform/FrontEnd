import test from 'node:test';
import assert from 'node:assert/strict';
import { adminText, adminAmount, adminProgress } from '../src/app/utils/adminDisplay.ts';
import { mapAdminPayment, mapAdminPaymentPage } from '../src/api/admin/paymentManagementModel.ts';

test('관리자 화면은 미등록과 실제 0원을 구분하고 재무 입력의 억원 단위를 유지한다', () => {
  for (const value of [null, undefined, '', ' ', '-', '—']) assert.equal(adminText(value), '미등록');
  assert.equal(adminText(0), '0');
  assert.equal(adminAmount(0), '0원');
  assert.equal(adminAmount('2.5', '억원'), '2.5억원');
  assert.equal(adminAmount(null), '미등록');
});
test('의뢰 상태는 실제 진행 단계와 취소를 반영하며 미지의 값을 입찰 중으로 오인하지 않는다', () => {
  assert.equal(adminProgress('ACTIVE', 'STEP_1_REGISTERED'), '입찰 중');
  assert.equal(adminProgress('CLOSED', 'STEP_3_EXPERT_SELECTION'), '전문가 선택');
  assert.equal(adminProgress('CLOSED', 'STEP_4_DIAGNOSIS_STARTED'), '진단 시작');
  assert.equal(adminProgress('CLOSED', 'STEP_5_SERVICE_PERFORMED'), '서비스 수행');
  assert.equal(adminProgress('CLOSED', 'STEP_6_RECEIVED'), '결과물 수령');
  assert.equal(adminProgress('CLOSED', 'STEP_7_COMPLETED'), '결과물 수령');
  assert.equal(adminProgress('CANCELLED', 'STEP_4_DIAGNOSIS_STARTED'), '취소');
  assert.equal(adminProgress('UNKNOWN'), '상태 확인 필요');
  assert.equal(adminProgress('CLOSED', 'FUTURE_STEP'), '상태 확인 필요');
});
const payment = { payment_id: 3, amount: '100000', currency: 'KRW', payment_status: 'PAID', platform_fee_amount: '10000', expert_settlement_amount: '90000', client: { user_id: 1, name: '의뢰인' }, expert: { user_id: 2, name: '전문가', business_name: '업체' } };
test('수수료는 서버 금액을 그대로 표시하고 누락된 산정액을 0원으로 만들지 않는다', () => {
  const result = mapAdminPayment(payment);
  assert.equal(result.platform_fee_amount, 10000);
  assert.equal(result.expert_settlement_amount, 90000);
  assert.equal(mapAdminPayment({ ...payment, platform_fee_amount: null }).platform_fee_amount, null);
  assert.equal(mapAdminPayment({ ...payment, platform_fee_amount: 0 }).platform_fee_amount, 0);
  assert.equal(mapAdminPayment({ ...payment, client: null }).client, null);
});
test('잘못된 금액과 페이지 형식을 실제 데이터로 표시하지 않는다', () => {
  for (const amount of [-1, '', ' ', 'invalid', Infinity, true, null]) assert.throws(() => mapAdminPayment({ ...payment, amount }));
  assert.throws(() => mapAdminPayment({ ...payment, payment_id: 0 }));
  assert.throws(() => mapAdminPaymentPage({ content: [], totalElements: -1, totalPages: 0 }));
  assert.deepEqual(mapAdminPaymentPage({ content: [], totalElements: 0, totalPages: 0 }), { content: [], total: 0, totalPages: 0 });
});
