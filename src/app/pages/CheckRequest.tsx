import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { ArrowRight, ClipboardList, LogIn, Smartphone } from "lucide-react";
import { guestLookupApi } from "../../api/guestLookup";
import { guestRequestSteps, type GuestRequestSummary } from "../../types/guestLookup";
import { CODE_LENGTH, phoneError as validatePhone, type ConfirmFailure } from "../utils/phoneVerification";

type LookupMethod = "phone" | "login" | null;

interface SentCode {
  expiresAt: number;
  resendAt: number;
  /** 예시 모드에서만 화면에 보여주는 확인번호. */
  previewCode?: string;
}

const confirmFailureMessages: Record<ConfirmFailure, (remainingAttempts: number) => string> = {
  mismatch: (remainingAttempts) => `확인번호가 일치하지 않습니다. ${remainingAttempts}번 더 시도할 수 있습니다.`,
  expired: () => "확인번호 유효시간이 지났습니다. 확인번호를 다시 받아 주세요.",
  locked: () => "확인번호를 여러 번 잘못 입력했습니다. 확인번호를 다시 받아 주세요.",
  "not-requested": () => "확인번호를 먼저 받아 주세요.",
};

const secondsLeft = (until: number, now: number) => Math.max(0, Math.ceil((until - now) / 1000));

const formatCountdown = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

const formatPhoneNumber = (value: string) => {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  if (digits.length <= 3) return digits;
  if (digits.length <= 7) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
};

const maskPhoneNumber = (value: string) => {
  const digits = value.replace(/\D/g, "");
  if (digits.length !== 11) return "확인된 휴대폰 번호";
  return `${digits.slice(0, 3)}-****-${digits.slice(7)}`;
};

export function CheckRequest() {
  const navigate = useNavigate();
  // 공용 Input이 ref를 전달하지 않아 id로 찾아 포커스를 옮긴다.
  const focusCodeInput = () => document.getElementById("lookup-verification-code")?.focus();
  const [selectedMethod, setSelectedMethod] = useState<LookupMethod>(null);
  const [phoneNumber, setPhoneNumber] = useState("");
  const [phoneError, setPhoneError] = useState("");
  const [verificationCode, setVerificationCode] = useState("");
  const [verificationError, setVerificationError] = useState("");
  const [sentCode, setSentCode] = useState<SentCode | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [isBusy, setIsBusy] = useState(false);
  const [isVerified, setIsVerified] = useState(false);
  const [requests, setRequests] = useState<GuestRequestSummary[]>([]);
  const phoneDigits = phoneNumber.replace(/\D/g, "");
  const verificationRequested = sentCode !== null;
  const expiresIn = sentCode ? secondsLeft(sentCode.expiresAt, now) : 0;
  const resendIn = sentCode ? secondsLeft(sentCode.resendAt, now) : 0;

  // 이미 휴대폰 확인을 마친 조회 세션이 있으면 의뢰 목록부터 보여준다.
  useEffect(() => {
    let active = true;
    guestLookupApi?.getSession().then((session) => {
      if (!active || !session) return;
      setSelectedMethod("phone");
      setPhoneNumber(formatPhoneNumber(session.phone));
      setRequests(session.requests);
      setIsVerified(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (verificationRequested) focusCodeInput();
  }, [verificationRequested]);

  useEffect(() => {
    if (!verificationRequested) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [verificationRequested]);

  const resetPhoneLookup = () => {
    void guestLookupApi?.endSession();
    setPhoneNumber("");
    setPhoneError("");
    setVerificationCode("");
    setVerificationError("");
    setSentCode(null);
    setIsVerified(false);
    setRequests([]);
  };

  const handleVerificationRequest = async () => {
    const invalidPhone = validatePhone(phoneDigits);
    if (invalidPhone) {
      setPhoneError(invalidPhone);
      return;
    }
    if (!guestLookupApi) {
      setPhoneError("휴대폰 인증과 비회원 의뢰 조회는 준비 중입니다.");
      return;
    }
    if (isBusy) return;

    const showError = verificationRequested ? setVerificationError : setPhoneError;
    setIsBusy(true);
    try {
      const result = await guestLookupApi.requestCode(phoneDigits);
      const sentAt = Date.now();
      setNow(sentAt);
      if (!result.ok) {
        showError(`확인번호는 ${result.retryAfterSeconds}초 후에 다시 받을 수 있습니다.`);
        return;
      }
      setSentCode({
        expiresAt: sentAt + result.expiresInSeconds * 1000,
        resendAt: sentAt + result.resendAfterSeconds * 1000,
        previewCode: result.previewCode,
      });
      setPhoneError("");
      setVerificationCode("");
      setVerificationError("");
      focusCodeInput();
    } catch {
      showError("확인번호를 보내지 못했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setIsBusy(false);
    }
  };

  const handleVerification = async () => {
    if (!guestLookupApi || isBusy) return;
    if (verificationCode.length !== CODE_LENGTH) {
      setVerificationError(`${CODE_LENGTH}자리 확인번호를 입력해 주세요.`);
      return;
    }

    setIsBusy(true);
    try {
      const result = await guestLookupApi.confirmCode(phoneDigits, verificationCode);
      setVerificationCode("");
      if (!result.ok) {
        setVerificationError(confirmFailureMessages[result.reason](result.remainingAttempts));
        focusCodeInput();
        return;
      }
      setRequests(result.requests);
      setSentCode(null);
      setVerificationError("");
      setIsVerified(true);
    } catch {
      setVerificationError("확인번호를 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="desktop-lookup min-h-screen flex items-center justify-center bg-gray-50 px-4 py-12">
      <div className="w-full max-w-4xl">
        <div className="text-center mb-8">
          <h1 className="text-3xl mb-2">의뢰 확인하기</h1>
          <p className="text-gray-600">비회원은 휴대폰 확인 후, 회원은 로그인 후 의뢰를 확인할 수 있습니다.</p>
        </div>

        {!selectedMethod ? (
          <div className="grid md:grid-cols-2 gap-6">
            <Card
              className="lookup-method lookup-phone cursor-pointer hover:shadow-lg transition-shadow border-2 hover:border-blue-500"
              onClick={() => setSelectedMethod("phone")}
            >
              <CardHeader className="text-center">
                <div className="flex justify-center mb-4">
                  <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center">
                    <Smartphone className="w-8 h-8 text-blue-600" />
                  </div>
                </div>
                <CardTitle className="text-xl">비회원 의뢰 조회</CardTitle>
                <CardDescription className="text-base break-keep text-balance">
                  의뢰 시 사용한 휴대폰 번호를 확인하면 등록한 의뢰와 전문가 제안을 확인할 수 있습니다.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3 text-sm text-gray-600">
                  {["회원가입 없이 간편하게 조회", "전문가 제안 및 진행 상황 확인", "의뢰한 휴대폰 번호로 안전하게 확인"].map((text) => (
                    <div key={text} className="flex items-start gap-2">
                      <ArrowRight className="w-4 h-4 mt-0.5 flex-shrink-0 text-blue-600" />
                      <span>{text}</span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* 회원 로그인 방식은 기존대로 유지 */}
            <Card
              className="lookup-method lookup-member cursor-pointer hover:shadow-lg transition-shadow border-2 hover:border-green-500"
              onClick={() => setSelectedMethod("login")}
            >
              <CardHeader className="text-center">
                <div className="flex justify-center mb-4">
                  <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center">
                    <LogIn className="w-8 h-8 text-green-600" />
                  </div>
                </div>
                <CardTitle className="text-xl">회원 로그인</CardTitle>
                <CardDescription className="text-base">회원으로 로그인하여 모든 의뢰를 관리할 수 있습니다.</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3 text-sm text-gray-600">
                  {["모든 의뢰 내역 한눈에 확인", "기업 정보 관리", "추가 혜택 및 알림 서비스"].map((text) => (
                    <div key={text} className="flex items-start gap-2">
                      <ArrowRight className="w-4 h-4 mt-0.5 flex-shrink-0 text-green-600" />
                      <span>{text}</span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        ) : selectedMethod === "phone" ? (
          <Card className="max-w-lg mx-auto">
            <CardHeader>
              <CardTitle>{isVerified ? "비회원 의뢰 목록" : "휴대폰 번호 확인"}</CardTitle>
              {isVerified ? (
                <CardDescription>{maskPhoneNumber(phoneDigits)} 확인 완료</CardDescription>
              ) : (
                <CardDescription>
                  {guestLookupApi
                    ? "의뢰할 때 사용한 휴대폰 번호를 입력하면 카카오톡으로 확인번호를 보내드립니다."
                    : "휴대폰 인증과 비회원 의뢰 조회는 준비 중입니다. 회원 의뢰는 로그인 후 확인해 주세요."}
                </CardDescription>
              )}
            </CardHeader>
            <CardContent className="space-y-6">
              {isVerified ? (
                <div className="space-y-6">
                  {requests.length > 0 ? (
                    <ul className="space-y-3">
                      {requests.map((request) => (
                        <li key={request.projectCode} className="rounded-lg border border-gray-200 bg-white p-4">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="font-medium text-gray-900 break-keep">{request.title}</p>
                              <p className="mt-1 text-xs text-gray-500">
                                <span className="font-mono">{request.projectCode}</span> · {request.registrationDate} 등록
                              </p>
                            </div>
                            <span className="shrink-0 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700">
                              {guestRequestSteps[request.currentStep - 1] ?? "진행 중"}
                            </span>
                          </div>
                          <div className="mt-3 flex items-center justify-between gap-3">
                            <p className="text-sm text-gray-600">전문가 제안 {request.bidCount}건</p>
                            <Button
                              type="button"
                              size="sm"
                              className="bg-blue-600 hover:bg-blue-700"
                              onClick={() => navigate(`/client/guest-request-view/${request.projectCode}`)}
                            >
                              진행 상황 보기
                            </Button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="rounded-lg border border-gray-200 bg-gray-50 px-5 py-8 text-center">
                      <ClipboardList className="mx-auto mb-3 h-9 w-9 text-gray-400" />
                      <p className="font-medium text-gray-800">이 번호로 등록된 비회원 의뢰가 없습니다.</p>
                      <p className="mt-2 text-sm text-gray-500">의뢰할 때 사용한 휴대폰 번호가 맞는지 확인해 주세요.</p>
                    </div>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    onClick={() => {
                      resetPhoneLookup();
                      setSelectedMethod(null);
                    }}
                  >
                    다른 번호로 조회
                  </Button>
                </div>
              ) : (
                <form
                  className="space-y-5"
                  onSubmit={(event) => {
                    event.preventDefault();
                    verificationRequested ? handleVerification() : handleVerificationRequest();
                  }}
                >
                  <div className="space-y-2">
                    <Label htmlFor="lookup-phone">휴대폰 번호</Label>
                    <Input
                      id="lookup-phone"
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel"
                      placeholder="휴대폰 번호를 입력해 주세요"
                      value={phoneNumber}
                      readOnly={verificationRequested}
                      aria-invalid={Boolean(phoneError)}
                      onChange={(event) => {
                        setPhoneNumber(formatPhoneNumber(event.target.value));
                        setPhoneError("");
                      }}
                      autoFocus
                    />
                    {phoneError && <p role="alert" className="text-sm text-red-600">{phoneError}</p>}
                  </div>

                  {!verificationRequested ? (
                    guestLookupApi ? (
                      <Button type="submit" disabled={isBusy} className="w-full bg-blue-600 hover:bg-blue-700">
                        카카오톡으로 확인번호 받기
                      </Button>
                    ) : (
                      <Button type="submit" disabled className="w-full bg-blue-600 hover:bg-blue-700">휴대폰 조회 준비 중</Button>
                    )
                  ) : (
                    <div className="space-y-4">
                      <div className="space-y-1 text-sm">
                        <p className="text-blue-600">카카오톡으로 새 확인번호를 보내드렸습니다.</p>
                        <p className={expiresIn > 0 ? "text-gray-600" : "text-red-600"}>
                          {expiresIn > 0
                            ? <>남은 시간 <span className="font-medium tabular-nums">{formatCountdown(expiresIn)}</span></>
                            : "확인번호 유효시간이 지났습니다. 확인번호를 다시 받아 주세요."}
                        </p>
                      </div>
                      {sentCode?.previewCode && (
                        <p className="rounded-lg border border-dashed border-gray-300 bg-gray-50 px-3 py-2 text-sm text-gray-700">
                          예시 모드 확인번호 <span className="font-mono font-semibold tracking-widest">{sentCode.previewCode}</span>
                          <span className="mt-0.5 block text-xs text-gray-500">실제 서비스에서는 카카오톡으로만 전달됩니다.</span>
                        </p>
                      )}
                      <div className="space-y-2">
                        <Label htmlFor="lookup-verification-code">확인번호</Label>
                        <Input
                          id="lookup-verification-code"
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          maxLength={6}
                          autoComplete="one-time-code"
                          placeholder="6자리 확인번호"
                          value={verificationCode}
                          aria-invalid={Boolean(verificationError)}
                          onChange={(event) => {
                            setVerificationCode(event.target.value.replace(/\D/g, "").slice(0, 6));
                            setVerificationError("");
                          }}
                        />
                        {verificationError && <p role="alert" className="text-sm text-red-600">{verificationError}</p>}
                      </div>
                      <Button type="submit" disabled={isBusy} className="w-full bg-blue-600 hover:bg-blue-700">확인하고 의뢰 조회하기</Button>
                      <Button
                        type="button"
                        variant="outline"
                        className="w-full"
                        disabled={isBusy || resendIn > 0}
                        onClick={handleVerificationRequest}
                      >
                        카카오톡으로 확인번호 다시 받기{resendIn > 0 && ` (${resendIn}초 후)`}
                      </Button>
                    </div>
                  )}

                  <Button
                    type="button"
                    variant="ghost"
                    className="w-full"
                    onClick={() => {
                      resetPhoneLookup();
                      setSelectedMethod(null);
                    }}
                  >
                    이전
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>
        ) : (
          <Card className="max-w-lg mx-auto">
            <CardHeader>
              <CardTitle>회원 로그인</CardTitle>
              <CardDescription>로그인 페이지로 이동합니다.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                <p className="text-sm text-green-800">회원으로 로그인하시면 모든 의뢰 내역을 한 번에 관리하고, 추가 혜택을 받으실 수 있습니다.</p>
              </div>
              <div className="flex gap-3">
                <Button variant="outline" className="flex-1" onClick={() => setSelectedMethod(null)}>이전</Button>
                <Button className="flex-1" onClick={() => navigate("/login")}>로그인하기</Button>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
