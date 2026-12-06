import { useEffect, useRef, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { ArrowLeft, Building2, Check, Clock3, LockKeyhole, ShieldCheck } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import Cookies from 'js-cookie';
import { loginAdmin, verifyAdminOtp } from '../../../api/adminAuth';
import type { AdminLoginChallenge } from '../../../api/adminAuth';
import { clearAuthTokens, getStoredAccessToken, persistAuthTokens } from '../../../api/authTokens';
import type { RootOutletContext } from '../../types/rootContext';

type Challenge = AdminLoginChallenge & { expiresAt: number; previousToken: string | undefined };
const inputClass = 'w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-50 disabled:bg-slate-50';

export function AdminLogin() {
  const navigate = useNavigate();
  const { setUser } = useOutletContext<RootOutletContext>();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [remaining, setRemaining] = useState(0);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => { active.current?.abort(); active.current = null; }, []);

  useEffect(() => {
    if (!challenge) return;
    const tick = () => {
      const seconds = Math.max(0, Math.ceil((challenge.expiresAt - Date.now()) / 1000));
      setRemaining(seconds);
      if (seconds === 0) {
        active.current?.abort();
        active.current = null;
        setPending(false);
        setChallenge(null);
        setCode('');
        setError('인증 시간이 만료되었습니다. 이메일과 비밀번호로 다시 로그인해 주세요.');
      }
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [challenge]);

  function restart() {
    active.current?.abort();
    active.current = null;
    setPending(false);
    setChallenge(null);
    setCode('');
    setPassword('');
    setError('');
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (active.current) return;
    if (challenge && Date.now() >= challenge.expiresAt) {
      restart();
      setError('인증 시간이 만료되었습니다. 다시 로그인해 주세요.');
      return;
    }
    const controller = new AbortController();
    active.current = controller;
    const previousToken = challenge ? challenge.previousToken : getStoredAccessToken();
    setPending(true);
    setError('');
    const timeout = setTimeout(() => controller.abort(), 15000);
    const baseUrl = import.meta.env.VITE_API_BASE_URL ?? '/api';
    try {
      if (!challenge) {
        const result = await loginAdmin(email, password, controller.signal, baseUrl);
        if (controller.signal.aborted || active.current !== controller) return;
        if (getStoredAccessToken() !== previousToken) throw new Error('다른 화면에서 로그인 상태가 변경되었습니다. 다시 시도해 주세요.');
        setPassword('');
        setCode('');
        setRemaining(Math.ceil(result.expiresIn));
        setChallenge({ ...result, previousToken, expiresAt: Date.now() + result.expiresIn * 1000 });
      } else {
        const result = await verifyAdminOtp(challenge.challengeToken, code, controller.signal, baseUrl);
        if (controller.signal.aborted || active.current !== controller) return;
        if (getStoredAccessToken() !== previousToken) {
          setChallenge(null);
          setCode('');
          throw new Error('다른 화면에서 로그인 상태가 변경되었습니다. 처음부터 다시 로그인해 주세요.');
        }
        clearAuthTokens();
        persistAuthTokens({ accessToken: result.accessToken });
        Cookies.set('USER_ROLE', 'ADMIN', { expires: result.expiresIn / 86400 });
        setUser({ type: 'admin', name: result.name });
        setChallenge(null);
        setCode('');
        navigate('/admin/projects', { replace: true });
      }
    } catch (reason) {
      if (active.current === controller) {
        setError(controller.signal.aborted
          ? '로그인 응답이 지연되고 있습니다. 다시 시도해 주세요.'
          : reason instanceof TypeError ? '서버에 연결하지 못했습니다. 네트워크 상태를 확인해 주세요.'
          : reason instanceof Error ? reason.message : '로그인하지 못했습니다.');
        if (challenge) setCode('');
      }
    } finally {
      clearTimeout(timeout);
      if (active.current === controller) { active.current = null; setPending(false); }
    }
  }

  const setup = challenge?.status === 'SETUP_REQUIRED';
  return <div className="flex min-h-[calc(100svh-180px)] items-center justify-center px-1 py-10 sm:px-4">
    <div className="w-full max-w-md">
      <div className="mb-7 text-center">
        <div className="mb-3 flex items-center justify-center gap-2 text-blue-700"><Building2 className="h-7 w-7" /><span className="text-2xl font-bold tracking-tight">진단매치</span></div>
        <p className="text-sm text-slate-500">관리자 전용 접속</p>
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white px-6 py-7 shadow-sm sm:p-8">
        <ol aria-label="로그인 단계" className="mb-8 flex items-center gap-3 text-xs font-medium">
          <li className="flex items-center gap-2 text-blue-700"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-600 text-white">{challenge ? <Check className="h-3.5 w-3.5" /> : '1'}</span>계정 확인</li>
          <li aria-hidden="true" className="h-px flex-1 bg-slate-200" />
          <li aria-current={challenge ? 'step' : undefined} className={`flex items-center gap-2 ${challenge ? 'text-blue-700' : 'text-slate-400'}`}><span className={`flex h-6 w-6 items-center justify-center rounded-full ${challenge ? 'bg-blue-600 text-white' : 'bg-slate-100'}`}>2</span>OTP 인증</li>
        </ol>
        <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600">{challenge ? <ShieldCheck className="h-6 w-6" /> : <LockKeyhole className="h-5 w-5" />}</div>
        <h1 className="text-xl font-bold text-slate-900">{setup ? 'OTP를 처음 등록해 주세요' : challenge ? 'OTP 인증' : '관리자 로그인'}</h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">{setup ? 'Google Authenticator에서 아래 QR을 스캔한 후 6자리 인증 코드를 입력해 주세요.' : challenge ? `${challenge.name}님, Google Authenticator에 표시된 6자리 인증 코드를 입력해 주세요.` : '이메일과 비밀번호를 입력해 주세요.'}</p>
        {challenge && <div className="mt-4 flex items-center gap-1.5 text-xs font-medium text-slate-500" role="timer" aria-label="인증 남은 시간"><Clock3 className="h-3.5 w-3.5" />인증 남은 시간 <span className={remaining <= 60 ? 'text-red-600' : 'text-blue-700'}>{Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}</span></div>}
        {challenge?.status === 'SETUP_REQUIRED' && <div className="mt-5 flex justify-center rounded-xl border border-slate-100 bg-slate-50 p-4"><div className="rounded-xl bg-white p-3"><QRCodeSVG value={challenge.otpAuthUri} size={176} marginSize={4} title="Google Authenticator OTP 등록 QR 코드" /></div></div>}
        <form onSubmit={handleSubmit} className="mt-6 space-y-4" aria-busy={pending}>
          {!challenge ? <>
            <div><label htmlFor="admin-email" className="mb-2 block text-sm font-medium text-slate-700">이메일</label><input id="admin-email" type="email" autoComplete="username" required disabled={pending} value={email} onChange={e => { setEmail(e.target.value); setError(''); }} placeholder="이메일을 입력하세요" className={inputClass} /></div>
            <div><label htmlFor="admin-password" className="mb-2 block text-sm font-medium text-slate-700">비밀번호</label><input id="admin-password" type="password" autoComplete="current-password" required disabled={pending} value={password} onChange={e => { setPassword(e.target.value); setError(''); }} placeholder="비밀번호를 입력하세요" className={inputClass} /></div>
          </> : <div><label htmlFor="admin-otp" className="mb-2 block text-sm font-medium text-slate-700">6자리 인증 코드</label><input key={challenge.challengeToken} id="admin-otp" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} autoFocus required disabled={pending} value={code} onChange={e => { setCode(e.target.value.replace(/\D/g, '').slice(0, 6)); setError(''); }} placeholder="000000" aria-describedby="otp-help" className={`${inputClass} text-center text-2xl tracking-[0.35em] tabular-nums`} /><p id="otp-help" className="mt-2 text-xs leading-5 text-slate-500">앱의 코드가 변경되었다면 새 코드를 입력해 주세요.</p></div>}
          {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2.5 text-sm leading-5 text-red-600">{error}</p>}
          <button type="submit" disabled={pending || (!!challenge && code.length !== 6)} className="w-full rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-50">{pending ? '확인 중…' : challenge ? '인증하고 로그인' : '다음'}</button>
          {challenge && <button type="button" onClick={restart} className="flex w-full items-center justify-center gap-1.5 py-2 text-sm text-slate-500 hover:text-slate-800"><ArrowLeft className="h-4 w-4" />처음부터 다시 로그인</button>}
        </form>
      </div>
      <p className="mt-5 text-center text-xs leading-5 text-slate-400">관리자 계정 보호를 위해 OTP 인증 후 접속할 수 있습니다.</p>
    </div>
  </div>;
}
