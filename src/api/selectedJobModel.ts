export function requireSelectedJob(value: unknown, code: string) {
  if (!value || typeof value !== 'object') throw new Error('의뢰 정보를 확인할 수 없습니다.');
  const job = value as Record<string, unknown>;
  const bid = job.my_bid as Record<string, unknown> | null;
  if (job.announcement_code !== code || !bid || typeof bid !== 'object'
    || bid.status !== 'SELECTED' || !Number.isSafeInteger(bid.id) || Number(bid.id) <= 0) {
    throw new Error('본인이 선정된 의뢰만 확인할 수 있습니다.');
  }
  const finalAmount = bid.final_amount ?? job.final_amount;
  const step = job.progress_step;
  return {
    id: bid.id as number,
    amount: typeof bid.bid_amount === 'number' && Number.isFinite(bid.bid_amount) ? bid.bid_amount : null,
    finalAmount: typeof finalAmount === 'number' && Number.isFinite(finalAmount) ? finalAmount : null,
    progressStep: typeof step === 'number' && Number.isInteger(step) && step >= 1 && step <= 7 ? step : null,
    submittedAt: typeof bid.submitted_at === 'string' ? bid.submitted_at : null,
  };
}
