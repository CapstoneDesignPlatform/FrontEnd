import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Check, ChevronRight, Landmark, LoaderCircle, LockKeyhole, Pencil, ShieldCheck, X } from 'lucide-react';
import { ApiError } from '../../../api/apiClient';
import { getAuthSessionId } from '../../../api/authTokens';
import { accountRequest, emptyAccountDraft, getAccountSettings, getSettlementAccounts, getSettlementContact, saveSettlementAccount, type AccountDraft } from '../../../api/settlementAccounts';
import { useAsyncData } from '../../hooks/useAsyncData';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import '../../../styles/settlements.css';

export function SettlementAccountCard({ onAccountStateChange }: { onAccountStateChange?: (registered: boolean) => void } = {}) {
  const [session] = useState(() => getAuthSessionId());
  const [blocked, setBlocked] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<AccountDraft>(emptyAccountDraft);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [formError, setFormError] = useState('');
  const lock = useRef(false);
  const mounted = useRef(true);
  const id = useId();
  const assertSession = useCallback(() => {
    if (!session || session !== getAuthSessionId()) throw new Error('로그인 계정이 변경되었습니다. 화면을 새로고침해 주세요.');
  }, [session]);
  const load = useCallback(async () => {
    assertSession();
    const [accounts, settings, contact] = await Promise.all([
      getSettlementAccounts(), getAccountSettings(), getSettlementContact().catch(() => ({ contactName: '', contactEmail: '', contactPhone: '' })),
    ]);
    assertSession();
    return { accounts, settings, contact };
  }, [assertSession]);
  const { data, setData, isLoading, error, reload } = useAsyncData(load);
  const current = data?.accounts[0];
  useEffect(() => {
    if (data && !error && !blocked) onAccountStateChange?.(!!data.accounts[0]);
  }, [data, error, blocked, onAccountStateChange]);
  useEffect(() => {
    mounted.current = true;
    const check = () => {
      if (getAuthSessionId() !== session) {
        setBlocked(true); setEditing(false); setDraft(emptyAccountDraft()); setData(null);
      }
    };
    window.addEventListener('auth-session-changed', check);
    window.addEventListener('storage', check);
    return () => { mounted.current = false; window.removeEventListener('auth-session-changed', check); window.removeEventListener('storage', check); };
  }, [session, setData]);

  function startEditing() {
    if (!data) return;
    setDraft({ bank: current?.bank ?? '', number: '', holder: current?.holder ?? '',
      contactName: current?.contact_name ?? data.contact.contactName,
      contactEmail: current?.contact_email ?? data.contact.contactEmail,
      contactPhone: current?.contact_phone ?? data.contact.contactPhone });
    setAgreed(false); setFormError(''); setMessage(''); setEditing(true);
  }
  function cancelEditing() { setEditing(false); setDraft(emptyAccountDraft()); setFormError(''); setAgreed(false); }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (lock.current || !data || !agreed) return;
    setFormError(''); setMessage('');
    let body;
    try { assertSession(); body = accountRequest(draft, current?.account_revision ?? 0, data.settings.banks); }
    catch (cause) { setFormError(accountError(cause)); return; }
    lock.current = true; setBusy(true);
    try {
      const saved = await saveSettlementAccount(body);
      assertSession();
      if (!mounted.current) return;
      setData(previous => previous ? { ...previous, accounts: [saved, ...previous.accounts.filter(a => a.id !== saved.id)] } : previous);
      cancelEditing();
      setMessage('정산 계좌를 등록했습니다. 예금주 확인과 지급 서비스 연결 전까지 송금은 보류됩니다.');
      reload();
    } catch (cause) {
      if (mounted.current) {
        setFormError(accountError(cause));
        setDraft(value => ({ ...value, number: '' }));
        setAgreed(false);
        // A lost write response may still have saved the account. Never resend automatically.
        try { const latest = await load(); if (mounted.current) setData(latest); } catch { /* Keep recovery available. */ }
      }
    } finally { lock.current = false; if (mounted.current) setBusy(false); }
  }
  const update = (key: keyof AccountDraft, value: string) => setDraft(previous => ({ ...previous, [key]: value }));
  if (blocked) return <section className="settlement-account"><p role="alert">로그인 계정이 변경되었습니다. 화면을 새로고침해 주세요.</p></section>;
  return <section className="settlement-account" aria-labelledby={`${id}-title`}>
    <div className="settlement-section-heading"><div className="settlement-icon"><Landmark size={21} /></div><div className="flex-1"><p className="settlement-eyebrow">PAYOUT ACCOUNT</p><h2 id={`${id}-title`}>정산받을 계좌</h2></div>{current && <span className="settlement-pill settlement-pill-green"><Check size={12} /> 등록 완료</span>}</div>
    {isLoading && <p className="settlement-muted flex items-center gap-2" role="status"><LoaderCircle className="animate-spin" size={16} />정산 계좌를 확인하고 있어요.</p>}
    {error && <div className="settlement-callout" role="alert"><p>{accountError(error)}</p><Button size="sm" variant="outline" onClick={reload}>계좌 다시 조회</Button></div>}
    {message && <div className="settlement-success" role="status"><ShieldCheck size={18} /><p>{message}</p></div>}
    {data && !isLoading && <>
      {!editing && (current ? <>
        <div className="settlement-bank"><div className="settlement-bank-mark"><Landmark size={25} /></div><div className="min-w-0 flex-1"><strong>{data.settings.banks.find(b => b.code === current.bank)?.name ?? current.bank}</strong><p className="settlement-bank-number">{current.masked_number}</p><p className="settlement-muted">예금주 {current.holder}</p></div><Button variant="ghost" size="sm" disabled={!data.settings.change_allowed} onClick={startEditing}><Pencil size={14} />변경</Button></div>
        <p className="settlement-small">{current.state === 'VERIFIED' && current.kyc_verified ? '계좌·명의 확인을 마쳤습니다.' : current.state === 'REJECTED' ? '계좌 확인이 거절되었습니다. 정보를 확인하고 변경해 주세요.' : '계좌 정보가 저장되었습니다. 예금주 확인은 아직 완료되지 않았습니다.'}</p>
      </> : <div className="settlement-account-empty"><div className="settlement-empty-icon"><Landmark size={30} /></div><h3>정산 계좌를 등록해 주세요</h3><p>은행과 예금주 정보를 미리 등록하면<br />지급 준비를 한곳에서 확인할 수 있어요.</p><Button className="settlement-primary" disabled={!data.settings.registration_enabled} onClick={startEditing}>정산 계좌 등록<ChevronRight size={16} /></Button></div>)}
      {!data.settings.registration_enabled && <p className="settlement-callout">현재 계좌 등록을 사용할 수 없습니다. 잠시 후 다시 조회해 주세요.</p>}
      {data.settings.registration_enabled && !data.settings.change_allowed && <p className="settlement-callout">진행 중인 지급 내역이 있어 계좌 변경이 잠겨 있습니다. 처리가 끝난 뒤 변경할 수 있습니다.</p>}
      {editing && <form onSubmit={submit} className="settlement-account-form" aria-label="정산 계좌 등록">
        <div className="flex items-center justify-between"><h3>{current ? '정산 계좌 변경' : '계좌 정보 입력'}</h3><Button type="button" variant="ghost" size="sm" disabled={busy} onClick={cancelEditing}><X size={15} />닫기</Button></div>
        <div className="settlement-form-grid">
          <label htmlFor={`${id}-bank`}>은행<select id={`${id}-bank`} aria-label="은행" value={draft.bank} required disabled={busy} onChange={e => update('bank', e.target.value)}><option value="">은행 선택</option>{data.settings.banks.map(bank => <option key={bank.code} value={bank.code}>{bank.name}</option>)}</select></label>
          <label htmlFor={`${id}-holder`}>예금주<Input id={`${id}-holder`} value={draft.holder} maxLength={100} autoComplete="off" required disabled={busy} onChange={e => update('holder', e.target.value)} placeholder="예금주명을 입력해 주세요" /></label>
          <label htmlFor={`${id}-number`} className="settlement-form-wide">계좌번호<Input id={`${id}-number`} value={draft.number} maxLength={40} inputMode="numeric" autoComplete="off" required disabled={busy} onChange={e => update('number', e.target.value)} placeholder="계좌번호 입력 · 숫자만" />{current && <span className="settlement-small">계좌 변경 시 전체 계좌번호를 다시 입력해 주세요.</span>}</label>
          <label htmlFor={`${id}-contact`}>정산 담당자<Input id={`${id}-contact`} value={draft.contactName} maxLength={100} autoComplete="name" required disabled={busy} onChange={e => update('contactName', e.target.value)} /></label>
          <label htmlFor={`${id}-phone`}>연락처<Input id={`${id}-phone`} value={draft.contactPhone} maxLength={30} type="tel" autoComplete="tel" required disabled={busy} onChange={e => update('contactPhone', e.target.value)} /></label>
          <label htmlFor={`${id}-email`} className="settlement-form-wide">정산 안내 이메일<Input id={`${id}-email`} value={draft.contactEmail} maxLength={200} type="email" autoComplete="email" required disabled={busy} onChange={e => update('contactEmail', e.target.value)} /></label>
        </div>
        <label className="settlement-consent"><input type="checkbox" checked={agreed} disabled={busy} onChange={e => setAgreed(e.target.checked)} required /><span>예금주와 계좌번호를 확인했으며, 정산 계좌 등록과 지급 안내를 위한 정보 저장에 동의합니다.</span></label>
        {formError && <p className="settlement-form-error" role="alert">{formError}</p>}
        <Button type="submit" className="settlement-primary w-full" disabled={busy || !agreed || !data.settings.change_allowed}>{busy ? <><LoaderCircle className="animate-spin" size={16} />저장 중…</> : current ? '변경한 계좌 저장' : '정산 계좌 등록하기'}</Button>
        <p className="settlement-security"><LockKeyhole size={13} />계좌번호는 암호화해 저장하고, 조회 시 일부만 표시합니다.</p>
      </form>}
      {!editing && <div className="settlement-account-footer"><LockKeyhole size={14} /><p>등록한 계좌는 다음 정산에도 사용할 수 있습니다.<br />{data.settings.payout_provider_available ? '정산 조건 확인 후 지급 절차가 진행됩니다.' : '지급 서비스 연결 전까지 실제 송금은 보류됩니다.'}</p></div>}
    </>}
  </section>;
}

function accountError(cause: unknown) {
  if (cause instanceof ApiError) {
    if (cause.status === 401 || cause.status === 403) return '전문가 계정의 로그인 상태를 확인해 주세요.';
    if (cause.status === 409) return '다른 화면에서 계좌가 변경됐거나 지급이 진행 중입니다. 최신 계좌를 조회한 후 다시 확인해 주세요.';
    if (cause.status === 503) return '현재 계좌 등록 서비스를 사용할 수 없습니다. 잠시 후 다시 조회해 주세요.';
    if (cause.status === 400) return '은행, 계좌번호와 담당자 정보를 확인해 주세요.';
  }
  if (cause instanceof DOMException && cause.name === 'AbortError') return '응답이 지연되었습니다. 저장됐을 수 있으니 계좌를 다시 조회한 후 확인해 주세요.';
  return cause instanceof Error ? cause.message : '정산 계좌를 처리하지 못했습니다. 다시 조회해 주세요.';
}
