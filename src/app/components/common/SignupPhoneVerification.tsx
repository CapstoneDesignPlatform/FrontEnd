import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import type { useSignupPhoneVerification } from "../../hooks/useSignupPhoneVerification";

type Props = { verification: ReturnType<typeof useSignupPhoneVerification>; disabled?: boolean };
export function SignupPhoneVerification({ verification: v, disabled = false }: Props) {
  return <div className="space-y-3 rounded-lg border border-slate-200 p-3">
    <div className="flex flex-wrap items-center gap-3">
      <Button type="button" variant="outline" disabled={disabled || v.busy} onClick={() => void v.send()}>{v.sent ? "인증번호 재발송" : "인증번호 발송"}</Button>
      {v.valid && <span role="status" className="text-sm text-green-700">{v.phone} 인증 완료 · {Math.floor(v.remainingSeconds / 60)}분 {v.remainingSeconds % 60}초 남음</span>}
    </div>
    {v.sent && !v.valid && <div className="space-y-2">
      <Label htmlFor="signup-phone-code">인증번호</Label>
      <div className="flex gap-2"><Input id="signup-phone-code" inputMode="numeric" autoComplete="one-time-code" placeholder="6자리 인증번호" maxLength={6} value={v.code} disabled={disabled || v.busy} onChange={e => v.setCode(e.target.value.replace(/\D/g, ""))} />
      <Button type="button" disabled={disabled || v.busy || v.code.length !== 6} onClick={() => void v.verify()}>인증 확인</Button></div>
    </div>}
    {v.expired ? <p role="alert" className="text-sm text-red-600">휴대폰 인증이 만료되었습니다. 다시 인증해 주세요.</p> : v.message && <p role="status" className="text-sm">{v.message}</p>}
    <p className="text-xs text-slate-500">인증한 번호로 의뢰 안내를 받습니다. 번호를 변경하면 다시 인증해야 합니다.</p>
  </div>;
}
