import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CreditCard, ShieldCheck } from 'lucide-react';
import { ApiError } from '../../api/apiClient';
import { getAuthSessionId, getStoredAccessToken } from '../../api/authTokens';
import { GuestApiError, clearGuestSession, guestLookupApi, readGuestSession } from '../../api/guestLookup';
import { getMyAnnouncementDetail } from '../../api/clientAnnouncements';
import { announcementTitle, formatAmount, type AnnouncementDetail } from '../../api/clientAnnouncementsModel';
import { canOpenPayment, paymentLabels, selectedPaymentBid, type PaymentContext } from '../../api/paymentModel';
import { guestServicePayments, servicePayments } from '../../api/servicePayments';
import { payForService, paymentKeys, readServiceReturn, stripServiceReturn, verifyServicePayment, type ServiceCheckoutPorts } from '../utils/serviceCheckout';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';

export function Payment() {
  const { projectId = '' } = useParams();
  return <ServicePaymentScreen key={projectId} code={projectId} />;
}

export function GuestPayment() {
  const { projectId = '' } = useParams();
  return <ServicePaymentScreen key={`guest:${projectId}`} code={projectId} guest />;
}

function ServicePaymentScreen({ code, guest = false }: { code: string; guest?: boolean }) {
  const [session] = useState(() => guest ? readGuestSession()?.phoneToken : getAuthSessionId());
  const api = useMemo(() => guest ? guestServicePayments(session ?? '') : servicePayments, [guest, session]);
  const paymentPath = `${guest ? '/guest' : ''}/payment/${encodeURIComponent(code)}`;
  const verificationPath = `/check-request?method=phone&code=${encodeURIComponent(code)}`;
  const [context, setContext] = useState<PaymentContext | null>(null);
  const [project, setProject] = useState<AnnouncementDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [agreed, setAgreed] = useState(false);
  const lock = useRef(false);
  const alive = useRef(true);
  const returned = useRef(readServiceReturn(window.location.search));
  const returnHandled = useRef(false);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const assertSession = useCallback(() => {
    if (!session || (guest ? readGuestSession()?.phoneToken : getAuthSessionId()) !== session) throw new Error(guest ? '휴대폰 인증이 만료되었거나 변경되었습니다. 다시 인증한 후 기존 결제 결과를 확인해 주세요.' : '로그인 상태가 변경되었습니다. 의뢰인 계정으로 다시 로그인해 주세요.');
  }, [session, guest]);
  const load = useCallback(async () => {
    assertSession();
    const [next, detail] = await Promise.all([api.context(code), guest ? guestLookupApi.getAnnouncement(session!, code) : getMyAnnouncementDetail(code)]);
    assertSession();
    if (alive.current) { setContext(next); setProject(detail); }
  }, [code, assertSession, api, guest, session]);
  useEffect(() => {
    let active = true;
    if (!session) { setLoading(false); return; }
    load().catch(cause => { if (active) setError(paymentError(cause, guest, session)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [load, session]);

  const ports: ServiceCheckoutPorts = {
    ...api, assertSession,
    async open(checkout) {
      const PortOne = await import('@portone/browser-sdk/v2');
      assertSession();
      return PortOne.requestPayment({
        storeId: checkout.store_id, channelKey: checkout.channel_key, paymentId: checkout.payment_id,
        orderName: checkout.order_name, totalAmount: checkout.total_amount,
        currency: 'CURRENCY_KRW', payMethod: 'CARD',
        redirectUrl: `${window.location.origin}${paymentPath}`,
      });
    },
  };
  async function perform(action: () => Promise<PaymentContext | void>) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError(''); setNotice('');
    try {
      assertSession();
      const result = await action();
      assertSession();
      if (alive.current && result) {
        setContext(result);
        if (result.payment?.status !== 'PAID') setNotice('결제 결과가 아직 확정되지 않았습니다. 결제 결과 확인을 눌러 기존 주문을 확인해 주세요.');
      }
      await load();
    } catch (cause) {
      if (alive.current) setError(paymentError(cause, guest, session));
      // Recover IDs after a write whose response was lost, without making another order.
      try { await load(); } catch { /* Keep the error and the previous state for recovery. */ }
    } finally {
      lock.current = false;
      if (alive.current) { setBusy(false); setLoading(false); }
    }
  }

  useEffect(() => {
    if (!context || returnHandled.current || !returned.current.present) return;
    returnHandled.current = true;
    window.history.replaceState(window.history.state, '', window.location.pathname + stripServiceReturn(window.location.search));
    if (returned.current.failed) { setError(returned.current.message || '결제를 완료하지 않았습니다.'); return; }
    if (!returned.current.paymentId) { setError('결제창 복귀 정보를 확인하지 못했습니다. 결제 결과를 확인해 주세요.'); return; }
    void perform(() => verifyServicePayment(code, ports, returned.current.paymentId));
  }, [context]);

  const bid = project ? selectedPaymentBid(project) : null;
  const paid = context?.payment?.status === 'PAID';
  const terminal = context?.payment && ['FAILED', 'CANCELED'].includes(context.payment.status);
  const detailPath = guest ? `/client/guest-request-view/${encodeURIComponent(code)}` : `/client/projects/${encodeURIComponent(code)}`;
  if (guest && (!session || !readGuestSession())) return <div className="mx-auto max-w-xl space-y-4 py-12"><h1 className="text-2xl font-bold">휴대폰 인증이 필요합니다</h1><p className="text-sm text-slate-600">의뢰를 등록한 번호로 다시 인증하면 기존 주문과 결제 결과를 확인할 수 있습니다.</p><Button asChild><Link to={verificationPath}>휴대폰 인증하기</Link></Button></div>;
  if (!session || (!guest && !getStoredAccessToken())) return <div className="mx-auto max-w-xl space-y-4 py-12"><h1 className="text-2xl font-bold">의뢰인 로그인이 필요합니다</h1><Button asChild><Link to={`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`}>로그인</Link></Button></div>;

  return <div className="mx-auto max-w-2xl space-y-6 py-8 sm:py-12">
    <Link to={detailPath} className="text-sm text-blue-700 hover:underline">← 의뢰 상세로</Link>
    <div><h1 className="text-2xl font-bold">{paid ? '결제가 완료되었습니다' : '진단 서비스 결제'}</h1><p className="mt-2 text-sm text-slate-600">{paid ? '결제 확인을 마쳤습니다. 의뢰 상세에서 진단 진행 상황을 확인해 주세요.' : '선정한 전문가와 합의한 금액을 진단매치에 결제합니다.'}</p></div>
    <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">테스트 결제 환경입니다. 실제 금액은 출금되지 않습니다.</p>
    {loading && <p role="status">결제 정보를 불러오는 중입니다.</p>}
    {error && <div role="alert" className="space-y-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800"><p>{error}</p>{guest && <Button asChild variant="outline"><Link to={verificationPath}>휴대폰 다시 인증</Link></Button>}<Button variant="outline" disabled={busy} onClick={() => void perform(load)}>다시 조회</Button></div>}
    {!loading && context && project && <>
      <Card><CardHeader><CardTitle>결제 내용</CardTitle></CardHeader><CardContent className="space-y-4">
        <p className="font-medium">{announcementTitle(project)}</p>
        <dl className="space-y-3 text-sm">
          <Row label="의뢰 코드" value={code} />
          <Row label="선정 전문가" value={bid?.expert_name || project.bids.find(b => b.status === 'SELECTED' || b.result === 'SELECTED')?.expert_name || '선정 전문가'} />
          <Row label="결제 상태" value={context.payment ? paymentLabels[context.payment.status] : '결제 대기'} />
          {context.payment && <Row label="주문번호" value={context.payment.order_id} />}
          <Row label="최종 합의 금액" value={formatAmount(context.payment?.amount ?? bid?.final_amount ?? null)} />
        </dl>
        <div className="flex items-center justify-between border-t pt-4"><span className="font-semibold">총 결제 금액</span><strong className="text-2xl text-blue-700">{formatAmount(context.payment?.amount ?? bid?.final_amount ?? null)}</strong></div>
        <p className="text-xs leading-5 text-slate-500">최종 합의 금액 전액을 결제합니다. 결과물 수령 확정 후 진단매치 수수료 10%를 제외한 90%가 전문가 정산 대상이 됩니다.</p>
      </CardContent></Card>
      {paid ? <Card><CardContent className="space-y-4 pt-6"><div className="flex items-center gap-2 font-semibold text-green-700"><ShieldCheck className="size-5" />서버에서 결제 완료를 확인했습니다.</div><Button asChild><Link to={detailPath}>의뢰 진행 상황 보기</Link></Button></CardContent></Card> : <Card><CardContent className="space-y-4 pt-6">
        <div className="flex items-center gap-2 font-medium"><CreditCard className="size-5 text-blue-700" />신용·체크카드</div>
        {bid && canOpenPayment(context) ? <>
          <p className="text-sm leading-6 text-slate-600">결제하기를 누르면 카드사의 결제창이 열립니다. 결제 확인을 마치면 진단이 시작되고 선정 전문가의 연락처가 공개됩니다.</p>
          <label className="flex items-start gap-2 text-sm leading-6"><input type="checkbox" className="mt-1.5" checked={agreed} disabled={busy} onChange={e => setAgreed(e.target.checked)} />위 의뢰와 최종 합의 금액을 확인했으며 결제에 동의합니다.</label>
          <Button className="w-full" disabled={busy || !agreed} onClick={() => void perform(async () => {
            assertSession();
            const keys = paymentKeys(guest ? window.sessionStorage : window.localStorage, guest ? 'guest' : session, code, project.selection_round!);
            return payForService(code, bid.bid_id!, project.selection_round!, keys, ports);
          })}>{busy ? '결제 처리 중…' : `${formatAmount(context.payment?.amount ?? bid.final_amount)} 결제하기`}</Button>
        </> : <p className="text-sm leading-6 text-slate-600">{terminal ? '결제가 취소되었거나 실패했습니다. 의뢰 상세에서 상태를 확인해 주세요.' : context.payment ? '기존 결제 결과를 확인하고 있습니다. 새로 결제하지 말고 아래에서 결과를 확인해 주세요.' : '3단계에서 전문가 한 명을 선정한 의뢰만 결제할 수 있습니다.'}</p>}
        {context.payment && !terminal && <Button className="w-full" variant="outline" disabled={busy} onClick={() => void perform(() => verifyServicePayment(code, ports))}>결제 결과 확인</Button>}
        {notice && <p role="status" className="text-sm text-slate-600">{notice}</p>}
      </CardContent></Card>}
    </>}
  </div>;
}

function Row({ label, value }: { label: string; value: string }) {
  return <div className="flex flex-wrap justify-between gap-2"><dt className="text-slate-500">{label}</dt><dd className="break-all font-medium">{value}</dd></div>;
}
function paymentError(cause: unknown, guest = false, session?: string) {
  if (cause instanceof DOMException && ['AbortError', 'TimeoutError'].includes(cause.name)) return '결제 서버의 응답 시간이 초과됐습니다. 새 결제 전에 기존 결제 결과를 확인해 주세요.';
  if (cause instanceof DOMException && ['QuotaExceededError', 'SecurityError'].includes(cause.name)) return '결제 진행 정보를 보관하지 못했습니다. 브라우저 저장 공간을 확인하고 기존 주문을 다시 조회해 주세요.';
  if (cause instanceof ApiError || cause instanceof GuestApiError) {
    if (guest && cause.status === 401 && readGuestSession()?.phoneToken === session) clearGuestSession();
    if (cause.status === 401) return guest ? '휴대폰 인증이 만료되었습니다. 다시 인증하면 기존 결제 결과를 확인할 수 있습니다.' : '로그인이 만료되었습니다. 다시 로그인해 주세요.';
    if (cause.status === 403) return guest ? '이 의뢰를 등록한 휴대폰 번호로 인증해 주세요.' : '이 의뢰를 등록한 의뢰인 계정으로 결제해 주세요.';
    if (cause.status === 409) return '결제 또는 선정 상태가 변경되었습니다. 기존 결제 결과를 확인해 주세요.';
    if (cause.status >= 500) return '결제 서버에 연결하지 못했습니다. 이미 승인됐을 수 있으니 기존 결제 결과를 먼저 확인해 주세요.';
  }
  return cause instanceof Error ? cause.message : '결제를 처리하지 못했습니다. 기존 결제 결과를 확인해 주세요.';
}
