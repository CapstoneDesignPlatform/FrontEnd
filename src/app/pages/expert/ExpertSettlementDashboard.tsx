import { useCallback, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, ChevronLeft, ChevronRight, Clock3, Landmark, RefreshCw, ShieldCheck, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatAmount } from '../../../api/clientAnnouncementsModel';
import { getSettlements, settlementBalanceLabel } from '../../../api/settlements';
import { useAsyncData } from '../../hooks/useAsyncData';
import { SettlementAccountCard } from '../../components/expert/SettlementAccountCard';
import { Button } from '../../components/ui/button';
import '../../../styles/settlements.css';

export function ExpertSettlementDashboard() {
  const [page, setPage] = useState(0);
  const load = useCallback(() => getSettlements('expert', page), [page]);
  const { data, isLoading, error, reload } = useAsyncData(load);
  const sum = (key: 'expert_amount' | 'paid' | 'estimated_available' | 'reserved') => data?.reduce((total, row) => total + row[key], 0) ?? 0;
  return <div className="expert-settlement settlement-dashboard">
    <header className="settlement-dashboard-heading"><div><p className="settlement-eyebrow">MY SETTLEMENTS</p><h1>내 정산 내역<span>일의 마무리까지, 한눈에.</span></h1><p className="settlement-muted">완료한 의뢰의 정산 금액을 확인하고, 입금받을 계좌를 등록하세요.</p></div><div className="flex gap-2"><Button variant="outline" size="sm" onClick={reload} disabled={isLoading}><RefreshCw size={14} />새로고침</Button><Button variant="ghost" size="sm" asChild><Link to="/expert/dashboard">마이페이지<ArrowUpRight size={14} /></Link></Button></div></header>
    <div className="settlement-workspace-grid"><div className="settlement-left-column">
      <section className="settlement-dashboard-hero" aria-label="현재 페이지 정산 요약"><div className="settlement-amount-top"><span className="settlement-overline"><Wallet size={17} />SETTLEMENT OVERVIEW</span><span className="settlement-hero-badge">테스트 환경</span></div><p className="settlement-amount-label">남은 정산금</p><div className="settlement-main-amount"><strong>{isLoading || error ? '—' : (sum('estimated_available') + sum('reserved')).toLocaleString('ko-KR')}</strong><span>원</span></div><p className="settlement-amount-caption">지급 대기 및 처리 중 금액 · 실제 입금 예정일은 아직 정해지지 않았습니다.</p><div className="settlement-overview-stats"><div><span>전문가 정산 금액</span><strong>{data && !error ? formatAmount(sum('expert_amount')) : '—'}</strong></div><div><span>{data?.some(row => row.simulated) ? '지급 완료 금액 (모의 정산 포함)' : '지급 완료 금액'}</span><strong>{data && !error ? formatAmount(sum('paid')) : '—'}</strong></div></div><p className="settlement-amount-reference">{page + 1}페이지 · 현재 조회된 {data?.length ?? 0}건 기준 합계</p></section>
      <div className="settlement-note"><ShieldCheck size={18} /><p>모의 정산 완료 건은 테스트용이며 실제 계좌 입금이 발생하지 않습니다. 실제 송금은 지급 서비스 연결 후 진행됩니다.</p></div>
      <section className="settlement-history" aria-labelledby="settlement-history-title"><div className="settlement-history-heading"><div><p className="settlement-eyebrow">STATEMENTS</p><h2 id="settlement-history-title">의뢰별 정산</h2></div><span className="settlement-count">{data?.length ?? 0}건</span></div>
        {isLoading && <p role="status" className="settlement-muted py-8">정산 내역을 불러오고 있어요.</p>}
        {error && <div className="settlement-callout" role="alert"><p>정산 내역을 불러오지 못했습니다. 로그인 상태를 확인하고 다시 조회해 주세요.</p><Button variant="outline" size="sm" onClick={reload}>다시 조회</Button></div>}
        {data && !isLoading && !error && (!data.length ? <div className="settlement-history-empty"><div className="settlement-empty-icon"><ArrowDownLeft size={28} /></div><h3>아직 정산 내역이 없어요</h3><p>의뢰인이 최종 결과물 수령을 확정하면<br />이곳에 정산 내역이 등록됩니다.</p></div> : data.map(row => <article className="settlement-statement" key={row.payment_id}>
          <div className="settlement-statement-top"><div className="settlement-statement-icon"><Landmark size={19} /></div><div className="min-w-0 flex-1"><p>{row.announcement_code ? `의뢰 ${row.announcement_code}` : `결제 #${row.payment_id}`}</p><span>결제 #{row.payment_id} · 최종 수령 확정</span></div><span className={`settlement-pill ${settlementBalanceLabel(row) === '지급 완료' ? 'settlement-pill-green' : 'settlement-pill-amber'}`}>{settlementBalanceLabel(row)}</span></div>
          <div className="settlement-statement-amount"><span>전문가 정산 금액</span><strong>{formatAmount(row.expert_amount)}</strong></div>
          <dl className="settlement-statement-details"><div><dt>결제 금액</dt><dd>{formatAmount(row.gross)}</dd></div><div><dt>진단매치 수수료 · 10%</dt><dd>− {formatAmount(row.platform_amount)}</dd></div>{row.refunded > 0 && <div><dt>환불 금액</dt><dd>− {formatAmount(row.refunded)}</dd></div>}<div><dt>{row.simulated ? '모의 지급 완료' : '지급 완료'}</dt><dd>{formatAmount(row.paid)}</dd></div><div><dt>남은 정산금</dt><dd>{formatAmount(row.estimated_available + row.reserved)}</dd></div></dl>
          {row.announcement_code && <Link className="settlement-statement-link" to={`/expert/jobs/${encodeURIComponent(row.announcement_code)}/manage`}>의뢰·정산 상세 보기<ArrowUpRight size={14} /></Link>}
        </article>))}
        {data && !error && <nav className="settlement-pagination" aria-label="정산 목록 페이지"><Button variant="outline" size="sm" disabled={isLoading || page === 0} onClick={() => setPage(p => p - 1)}><ChevronLeft size={14} />이전</Button><span>{page + 1}페이지</span><Button variant="outline" size="sm" disabled={isLoading || data.length < 20} onClick={() => setPage(p => p + 1)}>다음<ChevronRight size={14} /></Button></nav>}
      </section>
    </div><div className="settlement-sidebar"><SettlementAccountCard /><div className="settlement-sidebar-note"><Clock3 size={18} /><div><h3>계좌 등록 후에는요?</h3><p>계좌·명의와 정산 조건을 확인하고 지급을 준비합니다. 지급 서비스가 연결되기 전에는 송금이 진행되지 않습니다.</p></div></div></div></div>
  </div>;
}
