import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowLeft, Check, CheckCircle2, CreditCard } from "lucide-react";

import { AsyncStateCard } from "../../components/common/AsyncStateCard";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { cn } from "../../components/ui/utils";
import { mockExpertPlans } from "../../../mocks/expert";
import {
  payMockSubscription,
  resetMockExpertAlertBalance,
  useMockExpertAlertBalance,
  type ExpertPlanGrade,
  type MockSubscriptionPayment,
} from "../../../mocks/expertAlertBalance";
import { addMonths, formatDate, formatWon, type SubscriptionReceipt } from "../../utils/subscription";

type Step = "select" | "checkout" | "done";

const steps: { id: Step; label: string }[] = [
  { id: "select", label: "등급 선택" },
  { id: "checkout", label: "결제 확인" },
  { id: "done", label: "결제 완료" },
];

const grades = Object.keys(mockExpertPlans) as ExpertPlanGrade[];

const failureMessages: Record<Extract<MockSubscriptionPayment, { ok: false }>["reason"], string> = {
  declined: "카드사에서 결제를 승인하지 않았습니다. 카드를 확인하거나 다른 카드로 다시 시도해 주세요.",
  "already-subscribed": "이미 구독 중인 등급이 있습니다. 마이페이지에서 구독 정보를 확인해 주세요.",
  "not-payable": "구독료가 없는 등급입니다.",
};

function alertAllowance(grade: ExpertPlanGrade) {
  const limit = mockExpertPlans[grade].alertLimit;
  return typeof limit === "number" ? `${limit}회` : limit;
}

/** 결제 주기를 "월" 또는 "3개월"처럼 적는다. */
function billingCycle(grade: ExpertPlanGrade) {
  const months = mockExpertPlans[grade].periodMonths;
  return months === 1 ? "월" : `${months}개월`;
}

/**
 * 전문가 구독료 결제. 서버 연동 전이라 예시 모드에서만 동작하고, 카드 승인 결과는 화면에서 고른다.
 * 구독료는 스페셜·프리미엄 등급에서만 내고, 비즈니스 등급일 때만 새로 구독할 수 있다.
 */
export function ExpertSubscription() {
  const balance = useMockExpertAlertBalance();
  const { search } = useLocation();
  const dashboard = { pathname: "/expert/dashboard", search };
  const [step, setStep] = useState<Step>("select");
  const [selected, setSelected] = useState<ExpertPlanGrade | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [mockApproved, setMockApproved] = useState(true);
  const [isPaying, setIsPaying] = useState(false);
  const [error, setError] = useState("");
  const [paid, setPaid] = useState<{ grade: ExpertPlanGrade; receipt: SubscriptionReceipt } | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const hasMounted = useRef(false);

  // 단계가 바뀌면 새 단계의 제목으로 포커스를 옮긴다. 처음 들어왔을 때는 옮기지 않는다.
  useEffect(() => {
    if (hasMounted.current) headingRef.current?.focus();
    hasMounted.current = true;
  }, [step]);

  const backLink = (
    <Link to={dashboard} className="inline-flex items-center gap-1 text-sm text-blue-700 hover:underline">
      <ArrowLeft className="h-4 w-4" />
      전문가 마이페이지
    </Link>
  );

  if (!balance) {
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        {backLink}
        <AsyncStateCard message="구독 결제는 준비 중입니다." />
      </div>
    );
  }

  const header = (
    <div>
      {backLink}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <h1 className="text-2xl font-semibold tracking-normal text-slate-950">구독 결제</h1>
        <Badge variant="outline">예시 데이터</Badge>
      </div>
      <p className="mt-1 text-sm text-slate-600">
        회원등급에 따라 구독료를 결제합니다. 비즈니스 등급은 구독료가 없습니다.
      </p>
    </div>
  );

  // 이미 구독 중이면 결제 흐름 대신 구독 정보를 보여준다. 방금 결제를 마친 경우는 완료 화면이 우선이다.
  if (step !== "done" && balance.grade !== "business" && balance.subscription) {
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        {header}
        <Card className="gap-4 border-slate-200 p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-950">구독 중인 등급</h2>
          <ReceiptDetails grade={balance.grade} receipt={balance.subscription} />
          <p className="text-sm text-slate-600">등급 변경과 구독 해지는 준비 중입니다.</p>
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-3">
            <p className="text-sm text-slate-700">
              예시 모드 전용: 구독을 지우고 결제 흐름을 처음부터 다시 볼 수 있습니다. 등급과 알림 횟수도 처음 상태로 돌아갑니다.
            </p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isPaying}
              onClick={async () => {
                setError("");
                try {
                  await resetMockExpertAlertBalance();
                  setSelected(null);
                  setAgreed(false);
                } catch {
                  setError("이 브라우저에 변경사항을 저장할 수 없습니다. 브라우저 저장 공간을 확인해 주세요.");
                }
              }}
            >
              예시 구독 초기화
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  const stepIndex = steps.findIndex((item) => item.id === step);
  const plan = selected ? mockExpertPlans[selected] : null;
  const today = Date.now();

  const pay = async () => {
    if (!selected || isPaying) return;
    if (!agreed) {
      setError("정기결제에 동의해 주세요.");
      return;
    }
    setIsPaying(true);
    setError("");
    try {
      const result = await payMockSubscription(selected, mockApproved);
      if (!result.ok) {
        setError(failureMessages[result.reason]);
        return;
      }
      setPaid({ grade: selected, receipt: result.receipt });
      setStep("done");
    } catch {
      setError("이 브라우저에 결제 결과를 저장할 수 없습니다. 브라우저 저장 공간을 확인해 주세요.");
    } finally {
      setIsPaying(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {header}

      <ol className="flex flex-wrap items-center gap-2 text-sm">
        {steps.map((item, index) => (
          <li
            key={item.id}
            className="flex items-center gap-2"
            aria-current={index === stepIndex ? "step" : undefined}
          >
            <span
              className={cn(
                "flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold",
                index <= stepIndex ? "bg-blue-600 text-white" : "bg-slate-200 text-slate-600",
              )}
            >
              {index < stepIndex ? <Check className="h-3.5 w-3.5" aria-label="완료" /> : index + 1}
            </span>
            <span className={index === stepIndex ? "font-semibold text-slate-950" : "text-slate-600"}>
              {item.label}
            </span>
            {index < steps.length - 1 && <span aria-hidden="true" className="mx-1 h-px w-6 bg-slate-300 sm:w-10" />}
          </li>
        ))}
      </ol>

      {step === "select" && (
        <Card className="gap-4 border-slate-200 p-5 shadow-sm">
          <h2 ref={headingRef} tabIndex={-1} className="text-lg font-semibold text-slate-950 outline-none">
            구독할 등급을 선택해 주세요
          </h2>
          <fieldset>
            <legend className="sr-only">회원등급</legend>
            <div className="grid gap-3 sm:grid-cols-3">
              {grades.map((grade) => {
                const item = mockExpertPlans[grade];
                const details = (
                  <>
                    <span className="flex flex-wrap items-center gap-2">
                      {item.price > 0 && (
                        <input
                          type="radio"
                          name="subscription-grade"
                          value={grade}
                          checked={selected === grade}
                          onChange={() => setSelected(grade)}
                          className="accent-blue-700"
                        />
                      )}
                      <span className="font-semibold text-slate-950">{item.grade}</span>
                      {balance.grade === grade && <Badge variant="outline">현재 등급</Badge>}
                    </span>
                    <span className="mt-3 block text-sm text-slate-700">새 의뢰 알림 {alertAllowance(grade)}</span>
                    <span className="mt-1 block font-semibold tabular-nums text-slate-950">
                      {item.price > 0 ? `${billingCycle(grade)} ${formatWon(item.price)}` : "구독료 없음"}
                    </span>
                  </>
                );
                return item.price > 0 ? (
                  <label
                    key={grade}
                    className={cn(
                      "cursor-pointer rounded-lg border p-4 focus-within:ring-2 focus-within:ring-blue-600",
                      selected === grade ? "border-blue-600 bg-blue-50" : "border-slate-200 bg-white hover:border-slate-400",
                    )}
                  >
                    {details}
                  </label>
                ) : (
                  <div key={grade} className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4">
                    {details}
                    <span className="mt-2 block text-xs text-slate-600">기본 등급이라 결제가 필요 없습니다.</span>
                  </div>
                );
              })}
            </div>
          </fieldset>
          <p className="text-xs text-slate-600">구독료와 알림 횟수는 예시입니다.</p>
          <div className="flex justify-end">
            <Button type="button" disabled={!selected} onClick={() => setStep("checkout")}>
              결제 단계로
            </Button>
          </div>
        </Card>
      )}

      {step === "checkout" && selected && plan && (
        <Card className="gap-5 border-slate-200 p-5 shadow-sm">
          <h2 ref={headingRef} tabIndex={-1} className="text-lg font-semibold text-slate-950 outline-none">
            결제 내용을 확인해 주세요
          </h2>

          <dl className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
            <Row label="구독 등급">{plan.grade}</Row>
            <Row label="새 의뢰 알림">{alertAllowance(selected)}</Row>
            <Row label="이용 기간">
              {formatDate(today)} ~ {formatDate(addMonths(today, plan.periodMonths))}
            </Row>
            <Row label="다음 결제 예정일">{formatDate(addMonths(today, plan.periodMonths))}</Row>
            <Row label="결제 금액" strong>{formatWon(plan.price)}</Row>
          </dl>

          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-950">결제 수단</h3>
            <div className="flex items-start gap-3 rounded-lg border border-slate-200 p-4">
              <CreditCard className="mt-0.5 h-5 w-5 shrink-0 text-slate-600" aria-hidden="true" />
              <div>
                <p className="font-medium text-slate-950">신용·체크카드 정기결제</p>
                <p className="mt-1 text-sm text-slate-600">
                  결제하기를 누르면 결제 대행사 창에서 카드를 등록합니다. 등록한 카드로{" "}
                  {plan.periodMonths === 1 ? "매월" : `${plan.periodMonths}개월마다`} 자동 결제됩니다.
                </p>
              </div>
            </div>
          </section>

          <fieldset className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4">
            <legend className="px-1 text-xs font-medium text-slate-600">예시 모드 전용</legend>
            <p className="text-sm text-slate-700">
              실제 카드 창 대신 카드 승인 결과를 고릅니다. 실제 결제는 일어나지 않습니다.
            </p>
            <div className="mt-2 flex flex-wrap gap-4 text-sm">
              {[
                { approved: true, label: "카드 승인" },
                { approved: false, label: "카드 거절" },
              ].map((option) => (
                <label key={option.label} className="flex cursor-pointer items-center gap-2">
                  <input
                    type="radio"
                    name="mock-card-result"
                    checked={mockApproved === option.approved}
                    disabled={isPaying}
                    onChange={() => setMockApproved(option.approved)}
                    className="accent-blue-700"
                  />
                  {option.label}
                </label>
              ))}
            </div>
          </fieldset>

          <label className="flex cursor-pointer items-start gap-2 text-sm text-slate-800">
            <input
              type="checkbox"
              checked={agreed}
              disabled={isPaying}
              onChange={(event) => {
                setAgreed(event.target.checked);
                setError("");
              }}
              className="mt-1 accent-blue-700"
            />
            <span>
              {plan.periodMonths === 1 ? "매월" : `${plan.periodMonths}개월마다`} {formatWon(plan.price)}이 자동으로
              결제되는 정기결제에 동의합니다.
            </span>
          </label>

          {error && (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {error}
            </p>
          )}

          <div className="flex flex-wrap justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={isPaying}
              onClick={() => {
                setError("");
                setStep("select");
              }}
            >
              등급 다시 선택
            </Button>
            <Button type="button" disabled={isPaying} onClick={pay}>
              {isPaying ? "결제 처리 중…" : `${formatWon(plan.price)} 결제하기`}
            </Button>
          </div>
        </Card>
      )}

      {step === "done" && paid && (
        <Card className="gap-4 border-slate-200 p-6 shadow-sm">
          <div className="flex flex-col items-center gap-2 text-center">
            <CheckCircle2 className="h-10 w-10 text-blue-600" aria-hidden="true" />
            <h2 ref={headingRef} tabIndex={-1} className="text-lg font-semibold text-slate-950 outline-none">
              결제가 완료되었습니다
            </h2>
            <p className="text-sm text-slate-600">{mockExpertPlans[paid.grade].grade} 등급 구독이 시작되었습니다.</p>
          </div>
          <ReceiptDetails grade={paid.grade} receipt={paid.receipt} />
          <div className="flex justify-center">
            <Button asChild>
              <Link to={dashboard}>마이페이지로</Link>
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}

function Row({ label, strong = false, children }: { label: string; strong?: boolean; children: ReactNode }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-3", strong && "border-t border-slate-200 pt-2")}>
      <dt className={strong ? "font-semibold text-slate-950" : "text-slate-600"}>{label}</dt>
      <dd className={cn("text-right tabular-nums text-slate-950", strong ? "text-lg font-semibold" : "font-medium")}>
        {children}
      </dd>
    </div>
  );
}

function ReceiptDetails({ grade, receipt }: { grade: ExpertPlanGrade; receipt: SubscriptionReceipt }) {
  return (
    <dl className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
      <Row label="주문번호">
        <span className="font-mono text-xs">{receipt.orderId}</span>
      </Row>
      <Row label="구독 등급">{mockExpertPlans[grade].grade}</Row>
      <Row label="새 의뢰 알림">{alertAllowance(grade)}</Row>
      <Row label="결제일">{formatDate(receipt.paidAt)}</Row>
      <Row label="이용 기간">
        {formatDate(receipt.periodStart)} ~ {formatDate(receipt.periodEnd)}
      </Row>
      <Row label="다음 결제 예정일">{formatDate(receipt.periodEnd)}</Row>
      <Row label="결제 금액" strong>{formatWon(receipt.amount)}</Row>
    </dl>
  );
}
