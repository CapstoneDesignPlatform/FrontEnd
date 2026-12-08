import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, Check, CheckCircle2, Clock, CreditCard } from "lucide-react";

import { shouldUseMockApi } from "../../../api/apiMode";
import { isPortOneConfigured } from "../../../api/portone";
import {
  captureCardWindowReturn,
  hasCheckoutToResume,
  recheckSubscriptionPayment,
  resumeSubscriptionCheckout,
  startSubscription,
  subscriptionApi,
  type CheckoutResult,
  type FirstPaymentAttempt,
  type ResumedCheckout,
} from "../../../api/subscription";
import {
  membershipGradeNames,
  paymentOutcome,
  subscriptionState,
  type CurrentSubscription,
  type MembershipGrade,
  type SubscriptionPayment,
} from "../../../api/subscriptionMappers";
import { AsyncStateCard } from "../../components/common/AsyncStateCard";
import { AutoRenewControl } from "../../components/expert/subscription/AutoRenewControl";
import { DetailRow } from "../../components/expert/subscription/DetailRow";
import { PaymentHistory } from "../../components/expert/subscription/PaymentHistory";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { cn } from "../../components/ui/utils";
import { mockExpertPlans } from "../../../mocks/expert";
import {
  payMockSubscription,
  resetMockExpertAlertBalance,
  setMockAutoRenew,
  useMockExpertAlertBalance,
  type MockSubscriptionPayment,
} from "../../../mocks/expertAlertBalance";
import { addMonths, formatDate, formatWon } from "../../utils/subscription";
import { hasCardWindowParams, stripCardWindowParams } from "../../utils/subscriptionCheckout";

type Step = "select" | "checkout" | "pending" | "done";

const steps: { id: Exclude<Step, "pending">; label: string }[] = [
  { id: "select", label: "등급 선택" },
  { id: "checkout", label: "결제 확인" },
  { id: "done", label: "결제 완료" },
];

/** 예시 모드가 아니면 실제 서버와 포트원 결제창을 쓴다. */
const isLive = !shouldUseMockApi;

const gradeOrder: MembershipGrade[] = ["business", "special", "premium"];
const gradeName = (grade: MembershipGrade) => membershipGradeNames[grade];

/** 등급 카드 하나. 구독료와 기간은 실제 모드에서는 서버 값, 예시 모드에서는 예시 값이다. */
interface PlanOption {
  grade: MembershipGrade;
  price: number;
  periodMonths: number;
  /** 실제 모드에서만 있다. */
  planId?: number;
  /** 알림 횟수는 서버에 아직 없어 예시 모드에서만 보여준다. */
  alertAllowance?: string;
}

/** 구독 1건을 화면에 보여줄 때 쓰는 값. 없는 항목은 표시하지 않는다. */
interface Summary {
  orderId?: string;
  amount?: number;
  paidAt?: number | null;
  periodStart?: number | null;
  periodEnd?: number | null;
  /** null이면 자동 결제가 꺼져 있다. */
  nextBillingAt?: number | null;
}

/** 지금 이용 중인 구독. */
interface ActiveSubscription {
  grade: MembershipGrade;
  summary: Summary;
  autoRenew: boolean;
  periodEnd: number | null;
  /** 다음에 자동 결제될 금액. 가장 최근에 결제한 금액과 같고, 모르면 null이다. */
  renewalAmount: number | null;
}

interface SourceData {
  phase: "loading" | "error" | "unavailable" | "ready";
  message: string;
  options: PlanOption[];
  currentGrade: MembershipGrade;
  active: ActiveSubscription | null;
  /** 이전에 시작해 아직 결과가 정해지지 않은 결제. */
  pending: SubscriptionPayment | null;
}

interface Source extends SourceData {
  reload: () => void;
  /** 결제 내역 한 쪽(최근 결제부터). page는 1부터 센다. */
  loadPayments: (page: number) => Promise<SubscriptionPayment[]>;
  loadPayment: (orderId: string) => Promise<SubscriptionPayment>;
  /** 자동 결제를 켜거나 끈다. 실패하면 화면에 보여줄 안내를 담은 Error를 던진다. */
  setAutoRenew: (enabled: boolean) => Promise<void>;
}

const emptyData: SourceData = {
  phase: "unavailable",
  message: "구독 결제는 준비 중입니다.",
  options: [],
  currentGrade: "business",
  active: null,
  pending: null,
};

const freeOption: PlanOption = { grade: "business", price: 0, periodMonths: 0 };

function useMockSource(): Source {
  const balance = useMockExpertAlertBalance();
  // 구독료를 내는 등급일 때만 구독(결제 1건)이 있다.
  const receipt = balance && balance.grade !== "business" ? balance.subscription : undefined;
  const payments: SubscriptionPayment[] = balance && receipt
    ? [{
        orderId: receipt.orderId,
        grade: balance.grade,
        amount: receipt.amount,
        status: "PAID",
        failureCode: null,
        paidAt: receipt.paidAt,
        periodStart: receipt.periodStart,
        periodEnd: receipt.periodEnd,
      }]
    : [];

  const actions = {
    reload: () => {},
    loadPayments: async (page: number) => (page === 1 ? payments : []),
    loadPayment: async (orderId: string) => {
      const payment = payments.find((item) => item.orderId === orderId);
      if (!payment) throw new Error("결제 내역을 찾지 못했습니다.");
      return payment;
    },
    setAutoRenew: async (enabled: boolean) => {
      let saved: boolean;
      try {
        saved = await setMockAutoRenew(enabled);
      } catch {
        throw new Error("이 브라우저에 변경사항을 저장할 수 없습니다. 브라우저 저장 공간을 확인해 주세요.");
      }
      if (!saved) throw new Error("구독 중이 아니어서 자동 결제 설정을 바꿀 수 없습니다.");
    },
  };
  if (!balance) return { ...emptyData, ...actions };

  return {
    ...emptyData,
    ...actions,
    phase: "ready",
    message: "",
    options: gradeOrder.map((grade) => {
      const { price, periodMonths, alertLimit } = mockExpertPlans[grade];
      return { grade, price, periodMonths, alertAllowance: typeof alertLimit === "number" ? `${alertLimit}회` : alertLimit };
    }),
    currentGrade: balance.grade,
    active: receipt
      ? {
          grade: balance.grade,
          autoRenew: balance.autoRenew,
          periodEnd: receipt.periodEnd,
          renewalAmount: receipt.amount,
          summary: {
            periodStart: receipt.periodStart,
            periodEnd: receipt.periodEnd,
            nextBillingAt: balance.autoRenew ? receipt.periodEnd : null,
          },
        }
      : null,
  };
}

function activeFrom(current: CurrentSubscription, renewalAmount: number | null): ActiveSubscription | null {
  if (subscriptionState(current) !== "active") return null;
  return {
    grade: current.membershipGrade,
    autoRenew: current.autoRenew,
    periodEnd: current.periodEnd,
    renewalAmount,
    summary: {
      periodStart: current.periodStart,
      periodEnd: current.periodEnd,
      // 자동 결제가 켜져 있으면 이용 기간이 끝나는 날 결제된다.
      nextBillingAt: current.autoRenew ? current.nextBillingAt ?? current.periodEnd ?? undefined : null,
    },
  };
}

function useLiveSource(): Source {
  const [loaded, setLoaded] = useState<SourceData>({ ...emptyData, phase: "loading", message: "" });
  const [round, setRound] = useState(0);

  useEffect(() => {
    // 결제창 설정(Store ID, Channel Key)이 없으면 결제를 시작할 수 없다.
    if (!isPortOneConfigured) {
      setLoaded(emptyData);
      return;
    }

    let ignore = false;
    setLoaded((current) => ({ ...current, phase: "loading", message: "" }));
    (async () => {
      try {
        const [plans, current] = await Promise.all([subscriptionApi.getPlans(), subscriptionApi.getCurrent()]);
        let pending: SubscriptionPayment | null = null;
        let renewalAmount: number | null = null;
        if (subscriptionState(current) === "active") {
          // 다음 자동 결제 금액은 가장 최근에 결제한 금액과 같다. 받아오지 못해도 화면은 그대로 보여준다.
          const payments = await subscriptionApi.getPayments().catch((): SubscriptionPayment[] => []);
          renewalAmount = payments.find((payment) => paymentOutcome(payment.status) === "paid")?.amount ?? null;
        } else if (current.status !== null && !["ACTIVE", "FAILED", "EXPIRED"].includes(current.status)) {
          // 결제를 시작했지만 끝나지 않은 구독이면 결과를 기다리는 주문을 찾는다.
          pending = (await subscriptionApi.getPayments()).find((payment) => paymentOutcome(payment.status) === "pending") ?? null;
        }
        if (ignore) return;

        setLoaded({
          phase: "ready",
          message: "",
          options: [
            freeOption,
            ...gradeOrder.flatMap((grade) => {
              const plan = plans.find((item) => item.grade === grade);
              return plan ? [{ grade, price: plan.amount, periodMonths: plan.periodMonths, planId: plan.planId }] : [];
            }),
          ],
          currentGrade: current.membershipGrade,
          active: activeFrom(current, renewalAmount),
          pending,
        });
      } catch (error) {
        if (ignore) return;
        setLoaded({
          ...emptyData,
          phase: "error",
          message: error instanceof Error && error.message ? error.message : "구독 정보를 불러오지 못했습니다.",
        });
      }
    })();
    return () => {
      ignore = true;
    };
  }, [round]);

  return {
    ...loaded,
    reload: () => setRound((value) => value + 1),
    loadPayments: (page) => subscriptionApi.getPayments(page),
    loadPayment: (orderId) => subscriptionApi.getPayment(orderId),
    setAutoRenew: async (enabled) => {
      const current = await subscriptionApi.setAutoRenew(enabled);
      if (current.autoRenew !== enabled) {
        throw new Error(enabled
          ? "자동 결제가 켜지지 않았습니다. 잠시 후 다시 시도해 주세요."
          : "자동 결제가 해제되지 않았습니다. 잠시 후 다시 시도해 주세요.");
      }
      // 화면 전체를 다시 불러오지 않고 바뀐 구독 정보만 반영한다.
      setLoaded((previous) => ({
        ...previous,
        currentGrade: current.membershipGrade,
        active: activeFrom(current, previous.active?.renewalAmount ?? null),
      }));
    },
  };
}

// 모드는 빌드할 때 정해지므로 화면이 떠 있는 동안 바뀌지 않는다.
const useSubscriptionSource = isLive ? useLiveSource : useMockSource;

const mockFailureMessages: Record<Extract<MockSubscriptionPayment, { ok: false }>["reason"], string> = {
  declined: "카드사에서 결제를 승인하지 않았습니다. 카드를 확인하거나 다른 카드로 다시 시도해 주세요.",
  "already-subscribed": "이미 구독 중인 등급이 있습니다. 마이페이지에서 구독 정보를 확인해 주세요.",
  "not-payable": "구독료가 없는 등급입니다.",
};

/** 결제 주기를 "월" 또는 "3개월"처럼 적는다. */
function billingCycle(months: number) {
  return months === 1 ? "월" : `${months}개월`;
}

function everyCycle(months: number) {
  return months === 1 ? "매월" : `${months}개월마다`;
}

/** 자동 결제를 다시 켤 때 동의를 받는 문구. */
function renewalConsent(amount: number | null) {
  return amount === null
    ? "이용 기간이 끝나는 날마다 구독료가 등록한 카드로 자동 결제되는 정기결제에 동의합니다."
    : `이용 기간이 끝나는 날마다 구독료 ${formatWon(amount)}이 등록한 카드로 자동 결제되는 정기결제에 동의합니다.`;
}

/**
 * 전문가 구독료 결제와 구독 관리. 구독료는 스페셜·프리미엄 등급에서만 내고, 비즈니스 등급일 때만 새로 구독할 수 있다.
 * 구독 중이면 결제 흐름 대신 구독 정보와 자동 결제 설정, 결제 내역을 보여준다.
 * 예시 모드에서는 카드 승인 결과를 화면에서 고르고, 실제 모드에서는 포트원 창에서 카드를 등록한 뒤 서버가 결제한다.
 */
export function ExpertSubscription() {
  const source = useSubscriptionSource();
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  // 결제창이 주소에 붙인 값(빌링키 등)은 다른 화면으로 가는 링크에 싣지 않는다.
  const dashboard = { pathname: "/expert/dashboard", search: stripCardWindowParams(search) };
  const [step, setStep] = useState<Step>("select");
  const [selected, setSelected] = useState<MembershipGrade | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [mockApproved, setMockApproved] = useState(true);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState("");
  const [paid, setPaid] = useState<{ grade: MembershipGrade | null; summary: Summary } | null>(null);
  // 결제는 됐지만 자동 갱신 설정을 저장하지 못한 경우.
  const [renewalFailed, setRenewalFailed] = useState(false);
  const [pendingPayment, setPendingPayment] = useState<SubscriptionPayment | null>(null);
  // 결과를 받지 못한 첫 결제 요청. 있으면 새로 결제하지 않고 같은 요청으로 다시 확인한다.
  const [unconfirmed, setUnconfirmed] = useState<FirstPaymentAttempt | null>(null);
  // 결제창에서 돌아왔거나 결제 도중 화면이 다시 열렸으면, 그 결제를 먼저 마무리한다.
  const [resuming, setResuming] = useState(() => isLive && hasCheckoutToResume(window.location.search));
  const headingRef = useRef<HTMLHeadingElement>(null);
  const hasMounted = useRef(false);

  const isReady = source.phase === "ready";
  const option = source.options.find((item) => item.grade === selected && item.price > 0) ?? null;
  const hasPaidOption = source.options.some((item) => item.price > 0);
  const stepIndex = steps.findIndex((item) => item.id === (step === "pending" ? "checkout" : step));
  const today = Date.now();
  const allowanceOf = (grade: MembershipGrade) => source.options.find((item) => item.grade === grade)?.alertAllowance;
  // 구독 중이면 결제 흐름 대신 구독 관리 화면을 보여준다. 방금 결제를 마친 경우는 완료 화면이 우선이다.
  const active = isReady && !resuming && step !== "done" ? source.active : null;

  /**
   * 실제 모드의 결제 결과를 화면에 반영한다.
   * grade: 결제 응답에 등급이 없을 때 쓸 값. fromPending: 확인 중이던 결제를 다시 확인한 결과인지.
   */
  const applyResult = (result: CheckoutResult, grade: MembershipGrade | null, fromPending = false) => {
    if (result.kind === "paid") {
      const { payment, renewal } = result;
      setUnconfirmed(null);
      setPendingPayment(null);
      setError("");
      setPaid({
        grade: payment.grade ?? grade,
        summary: {
          orderId: payment.orderId,
          amount: payment.amount,
          paidAt: payment.paidAt,
          periodStart: payment.periodStart,
          periodEnd: payment.periodEnd,
          nextBillingAt: renewal?.autoRenew ? renewal.nextBillingAt ?? payment.periodEnd ?? undefined : null,
        },
      });
      setRenewalFailed(!renewal?.autoRenew);
      setStep("done");
    } else if (result.kind === "pending") {
      setUnconfirmed(null);
      setError(fromPending ? "아직 결제 결과가 확인되지 않았습니다. 잠시 후 다시 확인해 주세요." : "");
      setPendingPayment(result.payment);
      setStep("pending");
    } else if (result.kind === "failed") {
      setUnconfirmed(null);
      setPendingPayment(null);
      setError(result.message);
      if (fromPending) {
        // 확인 중이던 결제가 실패로 끝났다. 처음부터 다시 구독할 수 있게 최신 상태를 받아온다.
        setStep("select");
        source.reload();
      }
    } else {
      setUnconfirmed(result.attempt);
      setError(result.message);
    }
  };

  /** 화면을 다시 열어 이어서 처리한 결제의 결과를 반영한다. */
  const applyResumed = ({ grade, result }: ResumedCheckout) => {
    if (result.kind === "failed" || result.kind === "stopped") {
      // 결제가 끝나지 않았다. 어떤 등급이었는지 알면 결제 확인 단계에서 안내를 보여준다.
      const known = grade !== null && source.options.some((item) => item.grade === grade && item.price > 0);
      setSelected(known ? grade : null);
      // 같은 요청을 다시 보내 결과만 확인할 때는 처음에 한 동의가 그대로다. 새로 결제하려면 다시 동의를 받는다.
      setAgreed(result.kind === "stopped" && result.attempt !== null);
      setStep(known ? "checkout" : "select");
    }
    applyResult(result, grade);
  };

  const pay = async () => {
    if (!option || isBusy) return;
    if (!agreed && !unconfirmed) {
      setError("정기결제에 동의해 주세요.");
      return;
    }
    setIsBusy(true);
    setError("");
    try {
      if (isLive) {
        if (!option.planId || option.grade === "business") return;
        const plan = { planId: option.planId, grade: option.grade, amount: option.price, periodMonths: option.periodMonths };
        applyResult(await startSubscription(plan, gradeName(option.grade), unconfirmed), option.grade);
        return;
      }

      const result = await payMockSubscription(option.grade, mockApproved);
      if (!result.ok) {
        setError(mockFailureMessages[result.reason]);
        return;
      }
      setPaid({ grade: option.grade, summary: { ...result.receipt, nextBillingAt: result.receipt.periodEnd } });
      setStep("done");
    } catch {
      setError(isLive
        ? "결제를 진행하지 못했습니다. 잠시 후 다시 시도해 주세요."
        : "이 브라우저에 결제 결과를 저장할 수 없습니다. 브라우저 저장 공간을 확인해 주세요.");
    } finally {
      setIsBusy(false);
    }
  };

  const recheck = async () => {
    if (!pendingPayment || isBusy) return;
    setIsBusy(true);
    setError("");
    try {
      applyResult(await recheckSubscriptionPayment(pendingPayment.orderId), pendingPayment.grade, true);
    } finally {
      setIsBusy(false);
    }
  };

  /** 결제 완료 화면에서 자동 결제 설정만 다시 저장한다. 결제할 때 이미 정기결제에 동의했다. */
  const retryRenewal = async () => {
    if (isBusy) return;
    setIsBusy(true);
    setError("");
    try {
      const renewal = await subscriptionApi.setAutoRenew(true);
      if (!renewal.autoRenew) throw new Error("자동 결제가 켜지지 않았습니다. 잠시 후 다시 시도해 주세요.");
      setPaid((current) => current && {
        ...current,
        summary: { ...current.summary, nextBillingAt: renewal.nextBillingAt ?? current.summary.periodEnd ?? undefined },
      });
      setRenewalFailed(false);
    } catch (reason) {
      setError(reason instanceof Error && reason.message ? reason.message : "자동 결제를 설정하지 못했습니다.");
    } finally {
      setIsBusy(false);
    }
  };

  /** 결제 완료 화면에서 구독 관리 화면으로 넘어간다. */
  const showManagement = () => {
    setError("");
    setSelected(null);
    setAgreed(false);
    setStep("select");
    source.reload();
  };

  // 단계가 바뀌면 새 단계의 제목으로 포커스를 옮긴다. 처음 들어왔을 때는 옮기지 않는다.
  useEffect(() => {
    if (hasMounted.current) headingRef.current?.focus();
    hasMounted.current = true;
  }, [step, resuming]);

  // 휴대폰에서는 결제창으로 화면이 통째로 넘어간다. 거기서 "뒤로"를 누르면 브라우저가 넘어가기 직전 화면을
  // 그대로 되살리기도 해서(뒤로 가기 캐시), 결제 버튼이 "처리 중"인 채로 멈춘다. 그때는 화면을 새로 연다.
  useEffect(() => {
    if (!isBusy) return;
    const reopen = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener("pageshow", reopen);
    return () => window.removeEventListener("pageshow", reopen);
  }, [isBusy]);

  // 결제창에서 돌아온 주소면 결과는 기억해 두고, 빌링키가 주소창에 남지 않게 주소에서 바로 지운다.
  useEffect(() => {
    if (!isLive || !hasCardWindowParams(search)) return;
    captureCardWindowReturn(search);
    navigate({ pathname, search: stripCardWindowParams(search) }, { replace: true });
  }, [navigate, pathname, search]);

  // 이전에 시작한 결제가 아직 확인 중이면 그 화면부터 보여준다.
  useEffect(() => {
    if (!source.pending) return;
    setPendingPayment(source.pending);
    setStep("pending");
  }, [source.pending]);

  // 이어서 처리할 결제는 구독 정보를 받은 뒤 한 번만 처리한다.
  useEffect(() => {
    if (!resuming || !isReady) return;
    let ignore = false;
    void resumeSubscriptionCheckout().then((resumed) => {
      if (ignore) return;
      if (resumed) applyResumed(resumed);
      setResuming(false);
    });
    return () => {
      ignore = true;
    };
    // applyResumed는 구독 정보를 받은 그 시점의 값만 쓰면 된다.
  }, [resuming, isReady]);

  const backLink = (
    <Link to={dashboard} className="inline-flex items-center gap-1 text-sm text-blue-700 hover:underline">
      <ArrowLeft className="h-4 w-4" />
      전문가 마이페이지
    </Link>
  );

  if (!isReady) {
    const loadingMessage = resuming ? "결제를 마무리하고 있습니다. 잠시만 기다려 주세요." : "구독 정보를 불러오는 중입니다.";
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        {backLink}
        <AsyncStateCard
          message={source.phase === "loading" ? loadingMessage : source.message}
          tone={source.phase === "error" ? "danger" : "neutral"}
          action={source.phase === "error" ? (
            <Button type="button" variant="outline" onClick={source.reload}>
              다시 시도
            </Button>
          ) : undefined}
        />
      </div>
    );
  }

  const header = (
    <div>
      {backLink}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <h1 className="text-2xl font-semibold tracking-normal text-slate-950">{active ? "구독 관리" : "구독 결제"}</h1>
        {!isLive && <Badge variant="outline">예시 데이터</Badge>}
      </div>
      <p className="mt-1 text-sm text-slate-600">
        {active
          ? "구독 중인 등급과 자동 결제 설정, 결제 내역을 확인합니다."
          : "회원등급에 따라 구독료를 결제합니다. 비즈니스 등급은 구독료가 없습니다."}
      </p>
    </div>
  );

  const errorBox = error && (
    <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
      {error}
    </p>
  );

  if (resuming) {
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        {header}
        <Card role="status" className="items-center gap-2 border-slate-200 p-6 text-center shadow-sm">
          <Clock className="h-10 w-10 text-slate-500" aria-hidden="true" />
          <h2 className="text-lg font-semibold text-slate-950">결제를 마무리하고 있습니다</h2>
          <p className="text-sm text-slate-600">잠시만 기다려 주세요. 이 화면을 닫거나 새로고침하지 마세요.</p>
        </Card>
      </div>
    );
  }

  if (active) {
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        {header}
        <Card className="gap-4 border-slate-200 p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-950">구독 중인 등급</h2>
          <SummaryDetails grade={active.grade} alertAllowance={allowanceOf(active.grade)} summary={active.summary} />
          <AutoRenewControl
            enabled={active.autoRenew}
            periodEnd={active.periodEnd}
            consentText={renewalConsent(active.renewalAmount)}
            onChange={source.setAutoRenew}
          />
          <p className="text-sm text-slate-600">등급 변경은 준비 중입니다.</p>
          {errorBox}
          {!isLive && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-3">
              <p className="text-sm text-slate-700">
                예시 모드 전용: 구독을 지우고 결제 흐름을 처음부터 다시 볼 수 있습니다. 등급과 알림 횟수도 처음 상태로 돌아갑니다.
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isBusy}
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
          )}
        </Card>
        <PaymentHistory loadPage={source.loadPayments} loadOne={source.loadPayment} />
      </div>
    );
  }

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
              {source.options.map((item) => {
                const details = (
                  <>
                    <span className="flex flex-wrap items-center gap-2">
                      {item.price > 0 && (
                        <input
                          type="radio"
                          name="subscription-grade"
                          value={item.grade}
                          checked={selected === item.grade}
                          onChange={() => setSelected(item.grade)}
                          className="accent-blue-700"
                        />
                      )}
                      <span className="font-semibold text-slate-950">{gradeName(item.grade)}</span>
                      {source.currentGrade === item.grade && <Badge variant="outline">현재 등급</Badge>}
                    </span>
                    {item.alertAllowance && (
                      <span className="mt-3 block text-sm text-slate-700">새 의뢰 알림 {item.alertAllowance}</span>
                    )}
                    <span className={cn("block font-semibold tabular-nums text-slate-950", item.alertAllowance ? "mt-1" : "mt-3")}>
                      {item.price > 0 ? `${billingCycle(item.periodMonths)} ${formatWon(item.price)}` : "구독료 없음"}
                    </span>
                  </>
                );
                return item.price > 0 ? (
                  <label
                    key={item.grade}
                    className={cn(
                      "cursor-pointer rounded-lg border p-4 focus-within:ring-2 focus-within:ring-blue-600",
                      selected === item.grade ? "border-blue-600 bg-blue-50" : "border-slate-200 bg-white hover:border-slate-400",
                    )}
                  >
                    {details}
                  </label>
                ) : (
                  <div key={item.grade} className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4">
                    {details}
                    <span className="mt-2 block text-xs text-slate-600">기본 등급이라 결제가 필요 없습니다.</span>
                  </div>
                );
              })}
            </div>
          </fieldset>
          {!isLive && <p className="text-xs text-slate-600">구독료와 알림 횟수는 예시입니다.</p>}
          {!hasPaidOption && <p className="text-sm text-slate-700">지금 구독할 수 있는 등급이 없습니다.</p>}
          {errorBox}
          <div className="flex justify-end">
            <Button
              type="button"
              disabled={!option}
              onClick={() => {
                setError("");
                setStep("checkout");
              }}
            >
              결제 단계로
            </Button>
          </div>
        </Card>
      )}

      {/* 예전에 결제한 적이 있을 때만 보인다. */}
      {step === "select" && <PaymentHistory loadPage={source.loadPayments} loadOne={source.loadPayment} hideWhenEmpty />}

      {step === "checkout" && option && (
        <Card className="gap-5 border-slate-200 p-5 shadow-sm">
          <h2 ref={headingRef} tabIndex={-1} className="text-lg font-semibold text-slate-950 outline-none">
            결제 내용을 확인해 주세요
          </h2>

          <dl className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
            <DetailRow label="구독 등급">{gradeName(option.grade)}</DetailRow>
            {option.alertAllowance && <DetailRow label="새 의뢰 알림">{option.alertAllowance}</DetailRow>}
            <DetailRow label="이용 기간(예정)">
              {formatDate(today)} ~ {formatDate(addMonths(today, option.periodMonths))}
            </DetailRow>
            <DetailRow label="다음 결제 예정일">{formatDate(addMonths(today, option.periodMonths))}</DetailRow>
            <DetailRow label="결제 금액" strong>{formatWon(option.price)}</DetailRow>
          </dl>

          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-950">결제 수단</h3>
            <div className="flex items-start gap-3 rounded-lg border border-slate-200 p-4">
              <CreditCard className="mt-0.5 h-5 w-5 shrink-0 text-slate-600" aria-hidden="true" />
              <div>
                <p className="font-medium text-slate-950">신용·체크카드 정기결제</p>
                <p className="mt-1 text-sm text-slate-600">
                  결제하기를 누르면 결제 대행사 창에서 카드를 등록합니다. 등록한 카드로{" "}
                  {everyCycle(option.periodMonths)} 자동 결제되며, 자동 결제는 구독 관리에서 언제든 해제할 수 있습니다.
                </p>
              </div>
            </div>
          </section>

          {!isLive && (
            <fieldset className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4">
              <legend className="px-1 text-xs font-medium text-slate-600">예시 모드 전용</legend>
              <p className="text-sm text-slate-700">
                실제 카드 창 대신 카드 승인 결과를 고릅니다. 실제 결제는 일어나지 않습니다.
              </p>
              <div className="mt-2 flex flex-wrap gap-4 text-sm">
                {[
                  { approved: true, label: "카드 승인" },
                  { approved: false, label: "카드 거절" },
                ].map((choice) => (
                  <label key={choice.label} className="flex cursor-pointer items-center gap-2">
                    <input
                      type="radio"
                      name="mock-card-result"
                      checked={mockApproved === choice.approved}
                      disabled={isBusy}
                      onChange={() => setMockApproved(choice.approved)}
                      className="accent-blue-700"
                    />
                    {choice.label}
                  </label>
                ))}
              </div>
            </fieldset>
          )}

          <label className="flex cursor-pointer items-start gap-2 text-sm text-slate-800">
            <input
              type="checkbox"
              checked={agreed}
              disabled={isBusy || !!unconfirmed}
              onChange={(event) => {
                setAgreed(event.target.checked);
                setError("");
              }}
              className="mt-1 accent-blue-700"
            />
            <span>
              {everyCycle(option.periodMonths)} {formatWon(option.price)}이 자동으로 결제되는 정기결제에 동의합니다.
            </span>
          </label>

          {errorBox}

          <div className="flex flex-wrap justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              // 결과를 받지 못한 결제가 있으면 다른 등급으로 새로 시작하지 못하게 한다.
              disabled={isBusy || !!unconfirmed}
              onClick={() => {
                setError("");
                setStep("select");
              }}
            >
              등급 다시 선택
            </Button>
            <Button type="button" disabled={isBusy} onClick={pay}>
              {isBusy ? "결제 처리 중…" : unconfirmed ? "결제 결과 다시 확인" : `${formatWon(option.price)} 결제하기`}
            </Button>
          </div>
        </Card>
      )}

      {step === "pending" && pendingPayment && (
        <Card className="gap-4 border-slate-200 p-6 shadow-sm">
          <div className="flex flex-col items-center gap-2 text-center">
            <Clock className="h-10 w-10 text-slate-500" aria-hidden="true" />
            <h2 ref={headingRef} tabIndex={-1} className="text-lg font-semibold text-slate-950 outline-none">
              결제 결과를 확인하고 있습니다
            </h2>
            <p className="text-sm text-slate-600">
              결제가 이미 승인됐을 수 있으니 새로 결제하지 마세요. 계속 확인되지 않으면 주문번호와 함께 문의해 주세요.
            </p>
          </div>
          <SummaryDetails
            grade={pendingPayment.grade}
            summary={{ orderId: pendingPayment.orderId, amount: pendingPayment.amount }}
          />
          {errorBox}
          <div className="flex justify-center">
            <Button type="button" disabled={isBusy} onClick={recheck}>
              {isBusy ? "확인 중…" : "결과 다시 확인"}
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
            <p className="text-sm text-slate-600">
              {paid.grade ? `${gradeName(paid.grade)} 등급 구독이 시작되었습니다.` : "구독이 시작되었습니다."}
            </p>
          </div>
          <SummaryDetails
            grade={paid.grade}
            alertAllowance={paid.grade ? allowanceOf(paid.grade) : undefined}
            summary={paid.summary}
          />
          {renewalFailed && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3">
              <p className="text-sm text-amber-900">
                결제는 완료됐지만 자동 결제 설정을 저장하지 못했습니다. 이대로 두면 이용 기간이 끝난 뒤 자동으로 결제되지 않습니다.
              </p>
              <Button type="button" size="sm" variant="outline" disabled={isBusy} onClick={retryRenewal}>
                {isBusy ? "설정 중…" : "자동 결제 다시 설정"}
              </Button>
            </div>
          )}
          {errorBox}
          <div className="flex flex-wrap justify-center gap-2">
            <Button type="button" variant="outline" disabled={isBusy} onClick={showManagement}>
              구독 관리 보기
            </Button>
            <Button asChild>
              <Link to={dashboard}>마이페이지로</Link>
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}

function SummaryDetails({
  grade,
  alertAllowance,
  summary,
}: {
  grade: MembershipGrade | null;
  alertAllowance?: string;
  summary: Summary;
}) {
  const { orderId, amount, paidAt, periodStart, periodEnd, nextBillingAt } = summary;
  return (
    <dl className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
      {orderId && (
        <DetailRow label="주문번호">
          <span className="break-all font-mono text-xs">{orderId}</span>
        </DetailRow>
      )}
      {grade && <DetailRow label="구독 등급">{gradeName(grade)}</DetailRow>}
      {alertAllowance && <DetailRow label="새 의뢰 알림">{alertAllowance}</DetailRow>}
      {paidAt != null && <DetailRow label="결제일">{formatDate(paidAt)}</DetailRow>}
      {periodStart != null && periodEnd != null && (
        <DetailRow label="이용 기간">
          {formatDate(periodStart)} ~ {formatDate(periodEnd)}
        </DetailRow>
      )}
      {nextBillingAt !== undefined && (
        <DetailRow label="다음 결제 예정일">{nextBillingAt === null ? "자동 결제 꺼짐" : formatDate(nextBillingAt)}</DetailRow>
      )}
      {amount != null && <DetailRow label="결제 금액" strong>{formatWon(amount)}</DetailRow>}
    </dl>
  );
}
