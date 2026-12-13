/** Missing member input is distinct from an unknown workflow state or a zero amount. */
export function adminText(value: unknown): string {
  return value == null || (typeof value === 'string' && (!value.trim() || ['-', '—'].includes(value.trim())))
    ? '미등록' : String(value);
}
export function adminDate(value?: string | null) { return value ? value.replace('T', ' ').replace(/\.\d+(Z)?$/, '$1') : '미등록'; }
export function adminAmount(value: unknown, unit = '원') {
  if (value == null || value === '') return '미등록';
  const amount = Number(value);
  return Number.isFinite(amount) ? `${amount.toLocaleString('ko-KR')}${unit}` : '확인 필요';
}
export function adminProgress(status: string, step?: string | null) {
  if (status === 'CANCELLED') return '취소';
  if (!['ACTIVE', 'CLOSED'].includes(status)) return '상태 확인 필요';
  const labels: Record<string, string> = {
    STEP_1_REGISTERED: status === 'ACTIVE' ? '입찰 중' : '마감', STEP_2_BID_CLOSED: '마감',
    STEP_3_EXPERT_SELECTION: '전문가 선택', STEP_4_DIAGNOSIS_STARTED: '진단 시작',
    STEP_5_SERVICE_PERFORMED: '서비스 수행', STEP_6_RECEIVED: '결과물 수령',
    STEP_5_ASSOCIATION_REVIEW: '서비스 수행', STEP_6_REPORT_SENT: '서비스 수행', STEP_7_COMPLETED: '결과물 수령',
  };
  return step ? labels[step] || '상태 확인 필요' : status === 'ACTIVE' ? '입찰 중' : '마감';
}
