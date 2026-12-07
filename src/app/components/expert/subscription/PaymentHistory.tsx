import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";

import {
  appendPayments,
  hasMorePayments,
  membershipGradeNames,
  paymentFailureMessage,
  paymentOutcome,
  paymentStatusLabel,
  type SubscriptionPayment,
} from "../../../../api/subscriptionMappers";
import { formatDate, formatWon } from "../../../utils/subscription";
import { Badge } from "../../ui/badge";
import { Button } from "../../ui/button";
import { Card } from "../../ui/card";
import { cn } from "../../ui/utils";
import { DetailRow } from "./DetailRow";

interface PaymentHistoryProps {
  /** 결제 내역 한 쪽(최근 결제부터 20건씩). page는 1부터 센다. */
  loadPage: (page: number) => Promise<SubscriptionPayment[]>;
  /** 주문 1건의 최신 정보. */
  loadOne: (orderId: string) => Promise<SubscriptionPayment>;
  /** 내역이 한 건도 없으면 아무것도 그리지 않는다. */
  hideWhenEmpty?: boolean;
}

/** 펼쳐 본 주문. 최신 정보를 받기 전에는 목록에 있던 값을 보여준다. */
interface OpenPayment {
  orderId: string;
  phase: "loading" | "ready" | "error";
}

const statusClassName = {
  paid: "border-blue-200 bg-blue-50 text-blue-700",
  failed: "border-red-200 bg-red-50 text-red-700",
  pending: "border-amber-200 bg-amber-50 text-amber-800",
} as const;

const messageOf = (error: unknown, fallback: string) => (error instanceof Error && error.message ? error.message : fallback);

/** 구독료 결제 내역. 내역을 누르면 그 주문의 결제 상세(영수증)를 펼쳐 보여준다. */
export function PaymentHistory({ loadPage, loadOne, hideWhenEmpty = false }: PaymentHistoryProps) {
  const titleId = useId();
  const detailId = useId();
  // 부모가 다시 그려질 때마다 목록을 새로 받지 않도록 불러오는 함수는 최신 것만 기억해 둔다.
  const loaders = useRef({ loadPage, loadOne });
  loaders.current = { loadPage, loadOne };

  const [items, setItems] = useState<SubscriptionPayment[]>([]);
  const [phase, setPhase] = useState<"loading" | "ready" | "error">("loading");
  const [message, setMessage] = useState("");
  // 다음에 받을 쪽 번호. null이면 더 받을 내역이 없다.
  const [nextPage, setNextPage] = useState<number | null>(null);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState("");
  const [open, setOpen] = useState<OpenPayment | null>(null);
  const [round, setRound] = useState(0);

  useEffect(() => {
    let ignore = false;
    setPhase("loading");
    setOpen(null);
    setMoreError("");
    loaders.current.loadPage(1).then(
      (page) => {
        if (ignore) return;
        setItems(page);
        setNextPage(hasMorePayments(page) ? 2 : null);
        setPhase("ready");
      },
      (error) => {
        if (ignore) return;
        setMessage(messageOf(error, "결제 내역을 불러오지 못했습니다."));
        setPhase("error");
      },
    );
    return () => {
      ignore = true;
    };
  }, [round]);

  const loadMore = async () => {
    if (nextPage === null || isLoadingMore) return;
    setIsLoadingMore(true);
    setMoreError("");
    try {
      const page = await loaders.current.loadPage(nextPage);
      setItems((current) => appendPayments(current, page));
      setNextPage(hasMorePayments(page) ? nextPage + 1 : null);
    } catch (error) {
      setMoreError(messageOf(error, "결제 내역을 더 불러오지 못했습니다."));
    } finally {
      setIsLoadingMore(false);
    }
  };

  /** 주문의 최신 정보를 받아 목록에도 반영한다. 그 사이 다른 주문을 펼쳤으면 화면 상태는 건드리지 않는다. */
  const refresh = async (orderId: string) => {
    setOpen({ orderId, phase: "loading" });
    try {
      const latest = await loaders.current.loadOne(orderId);
      setItems((current) => current.map((item) => (item.orderId === orderId ? latest : item)));
      setOpen((current) => (current?.orderId === orderId ? { orderId, phase: "ready" } : current));
    } catch {
      setOpen((current) => (current?.orderId === orderId ? { orderId, phase: "error" } : current));
    }
  };

  const toggle = (orderId: string) => {
    if (open?.orderId === orderId) {
      setOpen(null);
      return;
    }
    void refresh(orderId);
  };

  if (hideWhenEmpty && (phase !== "ready" || items.length === 0)) return null;

  return (
    <Card className="gap-3 border-slate-200 p-5 shadow-sm">
      <div>
        <h2 id={titleId} className="text-lg font-semibold text-slate-950">결제 내역</h2>
        {phase === "ready" && items.length > 0 && (
          <p className="mt-1 text-sm text-slate-600">내역을 누르면 결제 상세를 볼 수 있습니다.</p>
        )}
      </div>

      {phase === "loading" && <p className="text-sm text-slate-600">결제 내역을 불러오는 중입니다.</p>}

      {phase === "error" && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p role="alert" className="text-sm text-red-700">{message}</p>
          <Button type="button" variant="outline" size="sm" onClick={() => setRound((value) => value + 1)}>
            다시 시도
          </Button>
        </div>
      )}

      {phase === "ready" && items.length === 0 && <p className="text-sm text-slate-600">결제 내역이 없습니다.</p>}

      {phase === "ready" && items.length > 0 && (
        <ul aria-labelledby={titleId} className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {items.map((payment) => {
            const outcome = paymentOutcome(payment.status);
            const isOpen = open?.orderId === payment.orderId;
            const panelId = `${detailId}-${payment.orderId}`;
            return (
              <li key={payment.orderId}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => toggle(payment.orderId)}
                  className="flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-3 text-left hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-600"
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-slate-950">
                      {payment.grade ? `${membershipGradeNames[payment.grade]} 구독료` : "구독료"}
                    </span>
                    {/* 결제되지 않은 건은 날짜가 없다. 상태는 오른쪽 배지가 알려준다. */}
                    {payment.paidAt !== null && (
                      <span className="block text-xs tabular-nums text-slate-600">{formatDate(payment.paidAt)} 결제</span>
                    )}
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span className="text-sm font-semibold tabular-nums text-slate-950">{formatWon(payment.amount)}</span>
                    <Badge variant="outline" className={statusClassName[outcome]}>
                      {paymentStatusLabel(payment.status)}
                    </Badge>
                    <ChevronDown
                      aria-hidden="true"
                      className={cn("h-4 w-4 text-slate-500 transition-transform", isOpen && "rotate-180")}
                    />
                  </span>
                </button>

                {isOpen && (
                  <div id={panelId} className="space-y-2 border-t border-slate-100 bg-slate-50 px-4 py-3">
                    <dl className="space-y-2 text-sm">
                      <DetailRow label="주문번호">
                        <span className="break-all font-mono text-xs">{payment.orderId}</span>
                      </DetailRow>
                      {payment.grade && <DetailRow label="구독 등급">{membershipGradeNames[payment.grade]}</DetailRow>}
                      <DetailRow label="결제일">{payment.paidAt !== null ? formatDate(payment.paidAt) : "-"}</DetailRow>
                      {payment.periodStart !== null && payment.periodEnd !== null && (
                        <DetailRow label="이용 기간">
                          {formatDate(payment.periodStart)} ~ {formatDate(payment.periodEnd)}
                        </DetailRow>
                      )}
                      <DetailRow label="결제 상태">{paymentStatusLabel(payment.status)}</DetailRow>
                      <DetailRow label="결제 금액" strong>{formatWon(payment.amount)}</DetailRow>
                    </dl>
                    {outcome === "failed" && (
                      <p className="text-sm text-red-700">{paymentFailureMessage(payment.failureCode)}</p>
                    )}
                    {outcome === "pending" && (
                      <p className="text-sm text-amber-800">
                        결제 결과를 확인하고 있습니다. 계속 확인되지 않으면 주문번호와 함께 문의해 주세요.
                      </p>
                    )}
                    <p aria-live="polite" className="text-xs text-slate-600">
                      {open?.phase === "loading" && "최신 정보를 확인하는 중입니다."}
                      {open?.phase === "error" && (
                        <>
                          최신 정보를 확인하지 못해 목록에 있던 내용을 보여드립니다.{" "}
                          <button
                            type="button"
                            className="font-medium text-blue-700 underline"
                            onClick={() => void refresh(payment.orderId)}
                          >
                            다시 확인
                          </button>
                        </>
                      )}
                    </p>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {phase === "ready" && nextPage !== null && (
        <div className="flex flex-col items-center gap-2">
          {moreError && <p role="alert" className="text-sm text-red-700">{moreError}</p>}
          <Button type="button" variant="outline" size="sm" disabled={isLoadingMore} onClick={loadMore}>
            {isLoadingMore ? "불러오는 중…" : "이전 내역 더 보기"}
          </Button>
        </div>
      )}
    </Card>
  );
}
