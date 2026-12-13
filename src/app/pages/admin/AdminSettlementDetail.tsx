import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ExternalLink, RefreshCw, ShieldCheck } from 'lucide-react';
import { simulationAmount, canSimulate, simulatePayout, canPay, executePayout, getSettlementQueueDetail, payoutError, queueLabels, reconcilePayout, requestPayout, type FinancialResult } from '../../../api/admin/settlementQueue';
import { getAuthSessionId } from '../../../api/authTokens';
import { formatAmount } from '../../../api/clientAnnouncementsModel';
import { useAsyncData } from '../../hooks/useAsyncData';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';

const operationLabels: Record<string, string> = { READY: '지급 실행 대기', REQUESTED: '지급 요청 중', PENDING: '지급 처리 중', SUCCEEDED: '지급 성공', FAILED: '지급 실패', UNKNOWN: '결과 확인 필요', BLOCKED: '지급 보류' };
export function AdminSettlementDetail() {
  const { paymentId } = useParams();
  return <SettlementDetail key={paymentId} payment={Number(paymentId)} />;
}
function SettlementDetail({ payment }: { payment: number }) {
  const [session] = useState(getAuthSessionId);
  const [sessionChanged, setSessionChanged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<number | 'new' | 'simulation' | null>(null);
  const [message, setMessage] = useState('');
  const [actionError, setActionError] = useState('');
  const lock = useRef(false);
  const mounted = useRef(true);
  const load = useCallback(() => getSettlementQueueDetail(payment), [payment]);
  const { data, error, isLoading, reload } = useAsyncData(load);
  useEffect(() => {
    mounted.current = true;
    const check = () => { if (session !== getAuthSessionId()) { setSessionChanged(true); setConfirm(null); } };
    window.addEventListener('auth-session-changed', check); window.addEventListener('storage', check);
    return () => { mounted.current = false; window.removeEventListener('auth-session-changed', check); window.removeEventListener('storage', check); };
  }, [session]);
  function assertSession() { if (!session || session !== getAuthSessionId()) throw new Error('로그인 계정이 변경되었습니다. 화면을 새로고침해 주세요.'); }
  async function act(kind: 'pay' | 'execute' | 'reconcile' | 'simulation', id?: number) {
    if (lock.current || !data) return;
    lock.current = true; setBusy(true); setActionError(''); setMessage('');
    try {
      assertSession();
      let result: FinancialResult;
      if (kind === 'simulation') result = await simulatePayout(data, assertSession);
      else if (kind === 'pay') result = await requestPayout(data, assertSession);
      else if (kind === 'execute') {
        const fresh = await getSettlementQueueDetail(payment); assertSession();
        const operation = fresh.operations.find(o => o.id === id);
        if (!fresh.provider_available || operation?.state !== 'READY' || operation.submit_claimed) throw new Error('지급 작업 상태가 변경되었습니다. 새로 조회해 주세요.');
        result = await executePayout(id!, assertSession);
      } else result = await reconcilePayout(id!, assertSession);
      assertSession();
      if (mounted.current) setMessage(result.simulated ? '모의 정산을 완료했습니다. 실제 송금은 발생하지 않았습니다.' : result.execution_state === 'PENDING_EXTERNAL_PROVIDER' ? '지급 승인을 저장했습니다. 지급 서비스 연결을 기다리고 있습니다.' : result.state === 'SUCCEEDED' ? '지급 성공 응답을 확인했습니다. 최신 정산 내역을 조회합니다.' : result.state === 'FAILED' ? '지급에 실패했습니다. 지급 이력과 정산 상태를 확인해 주세요.' : '지급 작업을 접수했습니다. 최신 지급 상태를 확인해 주세요.');
    } catch (cause) { if (mounted.current) setActionError(payoutError(cause)); }
    finally {
      lock.current = false;
      if (mounted.current) { setBusy(false); setConfirm(null); reload(); }
    }
  }
  const simulationMode = data?.simulation_supported ?? data?.simulation_available ?? false;
  const selectedOperation = typeof confirm === 'number' ? data?.operations.find(o => o.id === confirm) : null;
  if (sessionChanged) return <p role="alert" className="py-8">로그인 계정이 변경되었습니다. 화면을 새로고침해 주세요.</p>;
  return <div className="space-y-6 py-6">
    <header className="flex flex-wrap items-center justify-between gap-3"><div><Link className="mb-3 inline-flex items-center gap-1 text-sm text-slate-600 hover:underline" to={`/admin/settlements${data?.request.state === 'COMPLETED' ? '?status=COMPLETED' : ''}`}><ArrowLeft size={15} />정산 목록으로</Link><h1 className="text-2xl font-bold">의뢰 정산 상세</h1></div><Button variant="outline" disabled={busy || isLoading} onClick={() => { setConfirm(null); reload(); }}><RefreshCw size={15} />새로고침</Button></header>
    {message && <p role="status" className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-800">{message}</p>}
    {actionError && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">{actionError}</p>}
    {isLoading && <p role="status" className="py-8 text-center text-slate-500">정산 상세를 불러오는 중입니다.</p>}
    {error && <div role="alert" className="space-y-3 rounded-lg border p-4"><p>{payoutError(error)}</p><Button variant="outline" onClick={reload}>다시 조회</Button></div>}
    {!isLoading && !error && data && <>
      <Card><CardHeader><div className="flex flex-wrap items-start justify-between gap-3"><div><CardTitle>{data.request.title}</CardTitle><p className="mt-2 text-sm text-slate-500">{data.request.announcement_code} · 결제 #{payment}</p></div><span className="rounded-full bg-blue-50 px-3 py-1 text-sm text-blue-800">{queueLabels[data.request.state]}</span></div></CardHeader><CardContent className="space-y-5"><dl className="grid gap-5 text-sm sm:grid-cols-3"><Field label="의뢰인" value={data.request.client_name} /><Field label="회사" value={data.request.company_name || '미등록'} /><Field label="정산받을 전문가" value={data.request.expert_name} /></dl><Button variant="outline" asChild><Link to={`/admin/projects/${encodeURIComponent(data.request.announcement_code)}`}>의뢰 상세보기<ExternalLink size={15} /></Link></Button></CardContent></Card>
      <div className="grid gap-5 lg:grid-cols-2"><Card><CardHeader><CardTitle>정산 금액</CardTitle></CardHeader><CardContent><dl className="grid grid-cols-2 gap-5 text-sm"><Field label="결제 금액" value={formatAmount(data.request.gross)} /><Field label="진단매치 수수료" value={formatAmount(simulationMode ? data.simulation_platform_amount ?? data.request.platform_amount : data.request.platform_amount)} /><Field label="전문가 정산금" value={formatAmount(simulationMode ? simulationAmount(data) : data.request.expert_amount)} /><Field label="지급 완료" value={formatAmount(data.request.paid)} /><Field label="지급 처리 중" value={formatAmount(data.request.reserved)} /><Field label={simulationMode ? "모의 정산 금액" : "현재 지급 가능 잔액"} value={formatAmount(simulationMode ? simulationAmount(data) : data.available)} /></dl></CardContent></Card>
      <Card><CardHeader><CardTitle>전문가 정산 계좌</CardTitle></CardHeader><CardContent>{data.account ? <dl className="grid grid-cols-2 gap-5 text-sm"><Field label="은행" value={data.account.bank} /><Field label="예금주" value={data.account.holder} /><Field label="계좌번호" value={data.account.masked_number} /><Field label="계좌·명의 확인" value={data.account.state === 'VERIFIED' && data.account.kyc_verified ? '확인 완료' : '확인 필요'} /></dl> : <p className="text-sm text-slate-500">전문가가 정산 계좌를 등록하지 않았습니다.</p>}</CardContent></Card></div>
      <Card><CardHeader><CardTitle>{data.request.state === 'COMPLETED' ? '정산 완료 · 종료된 의뢰' : '전문가에게 정산하기'}</CardTitle></CardHeader><CardContent className="space-y-4">
        {data.request.state === 'COMPLETED' ? <p className="flex items-center gap-2 text-sm text-green-700"><ShieldCheck size={18} />{data.request.simulated ? '모의 정산 완료로 종료된 의뢰입니다. 실제 송금은 발생하지 않았습니다.' : '정산금 전액 지급이 확인되어 종료된 의뢰입니다.'}</p> : <>
          {simulationMode ? <div className="space-y-3 rounded-lg border border-blue-200 bg-blue-50 p-4">
            <p className="font-medium text-blue-900">테스트 결제 · 모의 정산</p>
            <p className="text-sm leading-6 text-blue-900">등록 계좌를 기준으로 정산 완료와 의뢰 종료 흐름을 테스트합니다. 실제 출금이나 계좌 입금은 발생하지 않습니다.</p>
            {data.simulation_amount !== undefined && data.simulation_amount !== data.available && <p className="text-sm leading-6 text-blue-900">테스트 정산은 수수료의 원 미만을 버립니다. 수수료 {formatAmount(data.simulation_platform_amount ?? data.request.platform_amount)} · 전문가 정산금 {formatAmount(simulationAmount(data))}</p>}
            {!!data.simulation_blockers?.length && <ul className="list-disc space-y-1 pl-5 text-sm text-amber-900">{data.simulation_blockers.map(reason => <li key={reason}>{reason}</li>)}</ul>}
            <Button disabled={busy || !canSimulate(data)} onClick={() => setConfirm('simulation')}>테스트 정산 실행</Button>
          </div> : <>
            {data.blockers.length > 0 && <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><p className="mb-2 font-medium">지급 전 확인이 필요합니다.</p><ul className="list-disc space-y-1 pl-5">{data.blockers.map(reason => <li key={reason}>{reason}</li>)}</ul></div>}
            <p className="text-sm leading-6 text-slate-600">등록 계좌와 지급 금액을 확인한 뒤 지급을 요청하세요. 지급 성공 및 잔액 반영이 확인되면 종료된 의뢰 목록으로 이동합니다.</p>
            <Button disabled={busy || !canPay(data)} onClick={() => setConfirm('new')}>전문가에게 정산하기</Button>
          </>}
        </>}
        {confirm !== null && <div role="region" aria-label="정산 지급 최종 확인" className="space-y-4 rounded-lg border-2 border-blue-200 bg-blue-50 p-5"><p className="font-semibold">{data.request.expert_name} 전문가에게 {formatAmount(confirm === 'simulation' ? simulationAmount(data) : selectedOperation?.amount ?? data.available)}을 {confirm === 'simulation' ? '모의 정산합니다. 실제 송금은 없습니다.' : '지급합니다.'}</p><p className="text-sm">예금주 {selectedOperation?.holder ?? data.account?.holder} · {selectedOperation?.bank ?? data.account?.bank} {selectedOperation?.masked_number ?? data.account?.masked_number}</p><div className="flex gap-2"><Button disabled={busy} onClick={() => void act(confirm === 'simulation' ? 'simulation' : confirm === 'new' ? 'pay' : 'execute', typeof confirm === 'number' ? confirm : undefined)}>{busy ? '처리 중…' : confirm === 'simulation' ? '확인 후 테스트 정산' : '확인 후 지급 요청'}</Button><Button variant="outline" disabled={busy} onClick={() => setConfirm(null)}>취소</Button></div></div>}
      </CardContent></Card>
      <Card><CardHeader><CardTitle>지급 이력</CardTitle></CardHeader><CardContent>{data.operations.length === 0 ? <p className="text-sm text-slate-500">지급 실행 이력이 없습니다.</p> : <div className="space-y-3">{data.operations.map(operation => <div key={operation.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4"><div><p className="text-sm font-medium">지급 #{operation.id} · {operation.simulated ? '모의 정산 완료 · 실제 송금 없음' : operationLabels[operation.state] || operation.state}</p><p className="mt-1 text-xs text-slate-500">{operation.created_at?.replace('T', ' ')}{operation.provider_environment === 'TEST' ? ' · 테스트 지급' : ''}{!operation.simulated && operation.failure_code && operation.failure_code !== 'NONE' ? ` · ${operation.failure_code}` : ''}</p></div>{operation.state === 'READY' && !operation.submit_claimed ? <Button size="sm" disabled={busy || !data.provider_available || confirm !== null || data.request.state === 'COMPLETED'} onClick={() => setConfirm(operation.id)}>지급 실행</Button> : operation.submit_claimed && ['REQUESTED', 'PENDING', 'UNKNOWN', 'BLOCKED'].includes(operation.state) ? <Button size="sm" variant="outline" disabled={busy || confirm !== null} onClick={() => void act('reconcile', operation.id)}>지급 결과 확인</Button> : null}</div>)}</div>}</CardContent></Card>
    </>}
  </div>;
}
function Field({ label, value }: { label: string; value: string }) { return <div><dt className="text-slate-500">{label}</dt><dd className="mt-1 break-words font-medium">{value}</dd></div>; }
