import { ArrowDownLeft, ArrowUpRight, Check, Clock3, FileCheck2, Info, RefreshCw, ShieldCheck, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useCallback, useState } from 'react';
import { formatAmount } from '../../../api/clientAnnouncementsModel';
import { settlementLabels, type PaymentContext } from '../../../api/paymentModel';
import { SettlementAccountCard } from './SettlementAccountCard';
import { Button } from '../ui/button';
import { getExpertSettlement } from '../../../api/settlements';
import { useAsyncData } from '../../hooks/useAsyncData';
import '../../../styles/settlements.css';

interface SettlementFigures {
  gross: number | null; platform: number | null; expert: number | null;
  paid: number | null; remaining: number | null; reserved?: number | null;
  refunded?: number; held?: boolean; simulated?: boolean;
}
export function SettlementAmountCard({ figures, state, reference, title = '이번 의뢰 정산 금액' }: {
  figures: SettlementFigures; state: string; reference: string; title?: string;
}) {
  return <section className="settlement-amount-card" aria-label={title}>
    <div className="settlement-amount-top"><span className="settlement-overline"><span className="settlement-live-dot" />SETTLEMENT</span><span className={`settlement-hero-badge ${figures.held ? 'is-held' : ''}`}>{state}</span></div>
    <p className="settlement-amount-label">{title}</p>
    <div className="settlement-main-amount">{figures.expert === null ? <span className="settlement-amount-pending">금액 확인 중</span> : <><strong>{figures.expert.toLocaleString('ko-KR')}</strong><span>원</span></>}</div>
    <p className="settlement-amount-caption">최종 합의 금액에서 진단매치 수수료를 제외한 전문가 정산 금액</p>
    <dl className="settlement-amount-breakdown">
      <div><dt>의뢰인 결제 금액</dt><dd>{formatAmount(figures.gross)}</dd></div>
      {figures.refunded !== undefined && figures.refunded > 0 && <div><dt>환불 금액</dt><dd>− {formatAmount(figures.refunded)}</dd></div>}
      <div><dt>진단매치 수수료 <span>10%</span></dt><dd>{figures.platform === null ? '확인 중' : `− ${formatAmount(figures.platform)}`}</dd></div>
      <div className="settlement-amount-total"><dt>전문가 정산 금액 <span>90%</span></dt><dd>{formatAmount(figures.expert)}</dd></div>
    </dl>
    <div className="settlement-amount-bottom"><div><span><ArrowUpRight size={14} />{figures.simulated ? '모의 지급 완료' : '지급 완료'}</span><strong>{formatAmount(figures.paid)}</strong></div><div><span><Clock3 size={14} />남은 정산금</span><strong>{formatAmount(figures.remaining)}</strong></div></div>
    <p className="settlement-amount-reference">{reference}{figures.reserved != null && figures.reserved > 0 ? ` · 지급 처리 중 ${formatAmount(figures.reserved)}` : ''}</p>
  </section>;
}

export function ExpertSettlementPanel({ context, refresh, refreshing }: { context: PaymentContext; refresh: () => void; refreshing: boolean }) {
  const { payment, settlement } = context;
  const [accountRegistered, setAccountRegistered] = useState(false);
  const load = useCallback(() => payment?.status === 'PAID' && settlement.expert_amount !== null
    ? getExpertSettlement(payment.payment_id) : Promise.resolve(null), [payment?.payment_id, payment?.status, settlement.expert_amount, settlement.state, settlement.simulated]);
  const { data: balance, error: balanceError, isLoading: balanceLoading } = useAsyncData(load);
  const hasSettlement = !!balance;
  const held = !!balance && (balance.calculation_state === 'POLICY_HOLD' || balance.recoverable > 0);
  const simulated = settlement.simulated || balance?.simulated;
  const completed = settlement.state === 'PAID' && !held;
  return <section className="expert-settlement settlement-workspace" aria-label="의뢰 완료 정산">
    <div className="settlement-panel-heading"><div><p className="settlement-eyebrow"><FileCheck2 size={14} />SERVICE COMPLETED</p><h2>수고하셨습니다.<br className="sm:hidden" /> 이제 정산을 준비하세요.</h2><p className="settlement-muted">의뢰인이 결과물 수령을 확정했습니다. 정산 금액과 입금받을 계좌를 확인해 주세요.</p></div><Button variant="outline" size="sm" onClick={refresh} disabled={refreshing}><RefreshCw size={14} />새로고침</Button></div>
    <div className="settlement-workspace-grid"><div className="settlement-left-column">
      {balanceError && <div className="settlement-callout" role="alert">정산 금액을 확인하지 못했습니다. 새로고침해 주세요.</div>}
      <SettlementAmountCard state={balanceLoading ? '정산 금액 확인 중' : held ? '정산 보류' : hasSettlement ? simulated && settlement.state === 'PAID' ? '모의 정산 완료' : settlementLabels[settlement.state] : '정산 내역 확인 필요'} reference={`의뢰 ${context.announcement_code}${payment ? ` · 결제 #${payment.payment_id}` : ''}`}
        figures={{ gross: balance?.gross ?? payment?.amount ?? null, platform: balance?.platform_amount ?? null, expert: balance?.expert_amount ?? null,
          paid: balance?.paid ?? null, reserved: balance?.reserved ?? null, refunded: balance?.refunded,
          remaining: balance ? balance.estimated_available + balance.reserved : null,
          held, simulated: !!simulated }} />
      <div className="settlement-note"><Info size={17} /><p>{balanceLoading ? '서버에 저장된 정산 금액과 지급 상태를 확인하고 있습니다.' : balanceError ? '정산 내역을 다시 조회해 주세요. 금액이 확인되기 전에는 지급 준비 상태를 확정하지 않습니다.' : !hasSettlement ? '확인된 결제·정산 내역이 없습니다. 관리자에게 문의해 주세요.' : completed ? simulated ? '테스트 결제의 모의 정산이 완료되었습니다. 실제 계좌 입금은 발생하지 않았습니다.' : '전문가 지급이 완료되었습니다. 상세 내역은 내 정산 내역에서 확인할 수 있습니다.' : held ? '환불 또는 정산 조건 확인이 필요해 지급을 보류했습니다. 계좌 등록만으로 보류가 해제되지는 않습니다.' : settlement.state === 'PROCESSING' ? '지급 처리가 진행 중입니다. 결과가 확정되면 지급 상태가 갱신됩니다.' : '현재 테스트 결제 환경입니다. 계좌를 등록해도 지급 서비스 연결 전에는 실제 송금이 발생하지 않습니다.'}</p></div>
      <div className="settlement-journey"><span className="is-done"><Check size={15} />수령 확정</span><Chevron /><span className={accountRegistered ? 'is-done' : ''}>{accountRegistered ? <Check size={15} /> : <Wallet size={15} />}계좌 등록</span><Chevron /><span className={completed ? 'is-done' : ''}>{completed ? <Check size={15} /> : <Clock3 size={15} />}지급 {completed ? '완료' : '준비'}</span></div>
      <Link className="settlement-text-link" to="/expert/settlements">전체 정산 내역 보기<ArrowUpRight size={15} /></Link>
    </div><SettlementAccountCard onAccountStateChange={setAccountRegistered} /></div>
    <div className="settlement-assurance"><ShieldCheck size={17} /><p>정산 금액은 서버에서 확정한 내역을 표시합니다. 계좌 등록, 예금주 확인, 실제 지급은 각각의 상태로 관리됩니다.</p></div>
  </section>;
}
function Chevron() { return <ArrowDownLeft size={13} className="settlement-journey-arrow" />; }
