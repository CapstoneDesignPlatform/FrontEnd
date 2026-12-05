import test from 'node:test';
import assert from 'node:assert/strict';
import { requireSelectedJob } from '../src/api/selectedJobModel.ts';
const job = { announcement_code: 'CODE', my_bid: { id: 42, status: 'SELECTED', bid_amount: 2500000, submitted_at: '2026-10-30T12:00:00' } };
test('본인의 선정 입찰과 같은 코드일 때만 상세 조회를 진행한다', () => {
  assert.equal(requireSelectedJob(job, 'CODE').id, 42);
  for (const status of ['PENDING', 'REJECTED', 'UNKNOWN']) assert.throws(() => requireSelectedJob({ ...job, my_bid: { ...job.my_bid, status } }, 'CODE'));
  assert.throws(() => requireSelectedJob(job, 'OTHER'));
  assert.throws(() => requireSelectedJob({ ...job, my_bid: null }, 'CODE'));
});
test('전문가 상세 응답의 최종 금액과 진행 단계를 사용한다', () => {
  const result = requireSelectedJob({
    ...job, progress_step: 6, my_bid: { ...job.my_bid, final_amount: 2700000 },
  }, 'CODE');
  assert.equal(result.finalAmount, 2700000);
  assert.equal(result.progressStep, 6);
  assert.equal(requireSelectedJob({ ...job, final_amount: 2700000 }, 'CODE').finalAmount, 2700000);
});
test('미제공 금액과 단계를 임의 값으로 채우지 않는다', () => {
  for (const progress_step of [undefined, null, 0, 8, 4.5]) {
    const result = requireSelectedJob({ ...job, progress_step }, 'CODE');
    assert.equal(result.finalAmount, null);
    assert.equal(result.progressStep, null);
  }
});
