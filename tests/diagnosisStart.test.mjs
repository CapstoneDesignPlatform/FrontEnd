import test from 'node:test';
import assert from 'node:assert/strict';
import { canStartDiagnosis } from '../src/api/diagnosisStartRules.ts';

const project = { status: 'CLOSED', progress_step: 3, bids: [{ status: 'SELECTED' }, { status: 'REJECTED' }] };
test('마감된 3단계 공고에 선정 입찰이 정확히 1건일 때만 임시 결제 가능', () => {
  assert.equal(canStartDiagnosis(project), true);
  for (const change of [
    { status: 'ACTIVE' }, { status: 'CANCELLED' }, { progress_step: 2 }, { progress_step: 4 },
    { bids: [] }, { bids: [{ status: 'PENDING' }] }, { bids: [{ status: 'SELECTED' }, { status: 'SELECTED' }] },
  ]) assert.equal(canStartDiagnosis({ ...project, ...change }), false);
});
