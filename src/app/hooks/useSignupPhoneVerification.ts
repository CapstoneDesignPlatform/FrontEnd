import { useEffect, useRef, useState } from "react";
import { sendSignupPhoneCode, verifySignupPhoneCode } from "../../api/phoneVerification";
import { phoneDigits } from "../utils/phoneVerification";
import { validSignupVerification, type SignupVerification } from "../utils/signupPhoneVerification";

export function useSignupPhoneVerification(phone: string) {
  const digits = phoneDigits(phone);
  const currentPhone = useRef(digits);
  currentPhone.current = digits;
  const generation = useRef(0);
  const locked = useRef(false);
  const mounted = useRef(true);
  const [verified, setVerified] = useState<SignupVerification | null>(null);
  const [sentPhone, setSentPhone] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [now, setNow] = useState(Date.now());

  function reset() {
    generation.current += 1;
    locked.current = false;
    setBusy(false);
    setVerified(null);
    setSentPhone("");
    setCode("");
    setMessage("");
  }
  useEffect(() => { reset(); }, [digits]);
  useEffect(() => {
    mounted.current = true;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => { mounted.current = false; generation.current += 1; window.clearInterval(timer); };
  }, []);

  async function request(verify: boolean) {
    if (locked.current) return;
    if (!/^\d{10,11}$/.test(digits)) { setMessage("연락처는 숫자 10~11자리로 입력해 주세요."); return; }
    if (verify && (sentPhone !== digits || !/^\d{6}$/.test(code))) { setMessage("인증번호를 발송한 뒤 6자리 인증번호를 입력해 주세요."); return; }
    locked.current = true;
    const requestId = ++generation.current;
    const requestedPhone = digits;
    const active = () => mounted.current && generation.current === requestId && currentPhone.current === requestedPhone;
    setBusy(true);
    setMessage("");
    setVerified(null);
    try {
      if (verify) {
        const data = await verifySignupPhoneCode(requestedPhone, code);
        if (active()) {
          setVerified({ phone: requestedPhone, phoneToken: data.phoneToken, expiresAt: Date.now() + data.expiresIn * 1000 });
          setNow(Date.now());
          setCode("");
          setMessage("휴대폰 인증이 완료되었습니다.");
        }
      } else {
        await sendSignupPhoneCode(requestedPhone);
        if (active()) { setSentPhone(requestedPhone); setCode(""); setMessage("인증번호를 발송했습니다."); }
      }
    } catch (error) {
      if (active()) setMessage(error instanceof Error ? error.message : "인증 요청에 실패했습니다.");
    } finally {
      if (active()) { locked.current = false; setBusy(false); }
    }
  }
  const valid = validSignupVerification(verified, digits, now);
  return {
    phone: digits, code, setCode, busy, message, sent: sentPhone === digits && !!digits, valid,
    remainingSeconds: valid && verified ? Math.max(0, Math.floor((verified.expiresAt - now) / 1000)) : 0,
    expired: !!verified && !valid,
    send: () => request(false), verify: () => request(true), reset,
    getToken: () => validSignupVerification(verified, phoneDigits(phone), Date.now()) ? verified!.phoneToken : null,
  };
}
