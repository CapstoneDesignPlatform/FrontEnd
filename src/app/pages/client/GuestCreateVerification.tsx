import { useRef, useState } from "react";
import { toast } from "sonner";
import { guestLookupApi, saveGuestSession } from "../../../api/guestLookup";
import { CODE_LENGTH, createGuestSession, phoneDigits, phoneError, RESEND_COOLDOWN_SECONDS } from "../../utils/phoneVerification";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";

export function GuestCreateVerification({ onVerified }: { onVerified: (phone: string) => void }) {
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [sentPhone, setSentPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const lastSent = useRef(0);
  const digits = phoneDigits(phone);

  async function authenticate(verify: boolean) {
    const invalid = phoneError(digits);
    if (invalid) return toast.error(invalid);
    if (busy) return;
    if (!verify && sentPhone === digits && Date.now() - lastSent.current < RESEND_COOLDOWN_SECONDS * 1000) {
      return toast.error("인증번호는 1분 뒤 다시 보낼 수 있습니다.");
    }
    setBusy(true);
    try {
      if (verify) {
        const { phoneToken, expiresIn } = await guestLookupApi.verifyCode(digits, code);
        saveGuestSession(createGuestSession(digits, phoneToken, expiresIn, Date.now()));
        onVerified(digits);
      } else {
        const { previewCode } = await guestLookupApi.sendCode(digits, "CREATE");
        lastSent.current = Date.now();
        setSentPhone(digits);
        setCode("");
        toast.success(previewCode ? `예시 인증번호 ${previewCode}` : "인증번호를 보냈습니다.");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "휴대폰 인증에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="space-y-2">
    <label className="block text-sm">휴대폰 번호
      <Input type="tel" autoComplete="tel" value={phone} disabled={busy} onChange={(event) => setPhone(event.target.value)} />
    </label>
    <Button type="button" variant="outline" disabled={busy} onClick={() => void authenticate(false)}>인증번호 발송</Button>
    {sentPhone && sentPhone === digits && <>
      <label className="block text-sm">인증번호
        <Input inputMode="numeric" autoComplete="one-time-code" value={code} disabled={busy}
          onChange={(event) => setCode(phoneDigits(event.target.value).slice(0, CODE_LENGTH))} />
      </label>
      <Button type="button" variant="outline" disabled={busy || code.length !== CODE_LENGTH}
        onClick={() => void authenticate(true)}>인증번호 확인</Button>
    </>}
  </div>;
}
