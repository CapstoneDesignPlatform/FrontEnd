import { useCallback } from "react";
import { Link } from "react-router-dom";

import { shouldUseMockApi } from "../../../api/apiMode";
import { subscriptionApi } from "../../../api/subscription";
import {
  membershipGradeNames,
  subscriptionState,
  type CurrentSubscription,
  type MembershipGrade,
} from "../../../api/subscriptionMappers";
import { mockExpertProfileDto } from "../../../mocks/expert";
import { useMockExpertAlertBalance } from "../../../mocks/expertAlertBalance";
import { useAsyncData } from "../../hooks/useAsyncData";
import { formatDate } from "../../utils/subscription";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Card } from "../ui/card";

/** 카드에 보여줄 이용권 정보. 예시 모드와 실제 모드가 같은 모양으로 맞춘다. */
interface Membership {
  grade: MembershipGrade;
  /** 구독 중일 때만 있다. nextBillingAt이 null이면 자동 결제가 꺼져 있다. */
  subscription: { periodStart: number; periodEnd: number; nextBillingAt: number | null } | null;
  /** 첫 결제를 보냈지만 결과가 아직 정해지지 않았다. */
  checking: boolean;
  /** 새 의뢰 알림 횟수. 서버에 조회 기능이 아직 없어 예시 모드에서만 있다. */
  alerts: { unlimited: boolean; remaining: number; used: number; suspended: boolean } | null;
}

function fromServer(current: CurrentSubscription): Membership {
  const active = subscriptionState(current) === "active" && current.periodStart !== null && current.periodEnd !== null;
  return {
    grade: current.membershipGrade,
    subscription: active
      ? {
          periodStart: current.periodStart!,
          periodEnd: current.periodEnd!,
          nextBillingAt: current.autoRenew ? current.nextBillingAt ?? current.periodEnd : null,
        }
      : null,
    checking: subscriptionState(current) === "checking",
    alerts: null,
  };
}

interface MembershipCardProps {
  /** 지금 보고 있는 전문가의 회원 번호. 예시 모드에서 예시 회원인지 확인하는 데 쓴다. */
  profileUserId: number;
  /** 구독 결제 화면으로 갈 때 이어 붙일 검색어(예시 모드의 ?status=). */
  search: string;
}

/** 전문가 마이페이지의 "내 이용권". 등급과 구독 기간, 다음 결제 예정일을 보여준다. */
export function MembershipCard({ profileUserId, search }: MembershipCardProps) {
  const mockBalance = useMockExpertAlertBalance();
  const loadCurrent = useCallback(
    // 예시 모드에서는 서버를 부르지 않는다.
    async () => (shouldUseMockApi ? null : subscriptionApi.getCurrent()),
    [],
  );
  const { data: current, error, isLoading, reload } = useAsyncData(loadCurrent);

  let membership: Membership | null = null;
  if (shouldUseMockApi) {
    if (mockBalance && profileUserId === mockExpertProfileDto.user.id) {
      // 구독료를 내는 등급일 때만 이용 기간이 있다.
      const receipt = mockBalance.grade !== "business" ? mockBalance.subscription : undefined;
      membership = {
        grade: mockBalance.grade,
        subscription: receipt
          ? {
              periodStart: receipt.periodStart,
              periodEnd: receipt.periodEnd,
              nextBillingAt: mockBalance.autoRenew ? receipt.periodEnd : null,
            }
          : null,
        checking: false,
        alerts: {
          unlimited: mockBalance.unlimited,
          remaining: mockBalance.remainingCount,
          used: mockBalance.usedCount,
          suspended: mockBalance.suspended,
        },
      };
    }
  } else if (current) {
    membership = fromServer(current);
  }

  const subscriptionPath = `/expert/subscription${search}`;
  const subscription = membership?.subscription ?? null;

  return (
    <Card className="gap-3 border-slate-200 p-4 shadow-sm">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-base font-semibold text-slate-950">내 이용권</h2>
        {shouldUseMockApi && membership && <Badge variant="outline">예시 데이터</Badge>}
        {subscription && (
          <Link to={subscriptionPath} className="ml-auto text-sm text-blue-700 hover:underline">
            구독 관리
          </Link>
        )}
      </div>

      {membership ? (
        <>
          <dl className="grid grid-cols-1 gap-3 rounded-lg bg-slate-50 px-4 py-3 sm:grid-cols-3">
            <div>
              <dt className="text-sm text-slate-600">내 등급</dt>
              <dd className="mt-1 font-semibold text-slate-950">{membershipGradeNames[membership.grade]}</dd>
            </div>
            {membership.alerts ? (
              <>
                <div>
                  <dt className="text-sm text-slate-600">남은 의뢰 알림 횟수</dt>
                  <dd className="mt-1 font-semibold tabular-nums text-blue-700">
                    {membership.alerts.unlimited ? "무제한" : `${membership.alerts.remaining.toLocaleString("ko-KR")}회`}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-slate-600">받은 의뢰 알림 횟수</dt>
                  <dd className="mt-1 font-semibold tabular-nums text-slate-950">
                    {membership.alerts.used.toLocaleString("ko-KR")}회
                  </dd>
                </div>
              </>
            ) : subscription ? (
              <>
                <div>
                  <dt className="text-sm text-slate-600">이용 기간</dt>
                  <dd className="mt-1 font-semibold tabular-nums text-slate-950">
                    {formatDate(subscription.periodStart)} ~ {formatDate(subscription.periodEnd)}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-slate-600">다음 결제 예정일</dt>
                  <dd className="mt-1 font-semibold tabular-nums text-slate-950">
                    {subscription.nextBillingAt === null ? "자동 결제 꺼짐" : formatDate(subscription.nextBillingAt)}
                  </dd>
                </div>
              </>
            ) : null}
          </dl>

          {membership.alerts?.suspended && (
            <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              알림 서비스가 정지된 상태입니다. 정지 중에는 새 의뢰 알림을 받지 않으며 횟수도 차감되지 않습니다.
            </p>
          )}
          {membership.checking && (
            <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              구독료 결제 결과를 확인하고 있습니다.{" "}
              <Link to={subscriptionPath} className="font-medium underline">
                구독 결제에서 확인하기
              </Link>
            </p>
          )}

          {subscription ? (
            <p className="text-sm text-slate-700">
              {/* 알림 횟수를 보여주는 예시 모드에서는 이용 기간을 여기에 적는다. */}
              {membership.alerts && (
                <>
                  이용 기간 {formatDate(subscription.periodStart)} ~ {formatDate(subscription.periodEnd)} ·{" "}
                </>
              )}
              {subscription.nextBillingAt === null
                ? `자동 결제가 꺼져 있어 ${formatDate(subscription.periodEnd)} 이후에는 결제되지 않습니다.`
                : membership.alerts
                  ? `다음 결제 예정일 ${formatDate(subscription.nextBillingAt)}`
                  : `${formatDate(subscription.nextBillingAt)}에 등록한 카드로 자동 결제됩니다.`}
            </p>
          ) : (
            !membership.checking && (
              <p className="text-sm text-slate-700">
                스페셜·프리미엄 등급은 아래 구독 결제에서 구독료를 결제하면 이용할 수 있습니다.
              </p>
            )
          )}
          {!membership.alerts && (
            <p className="text-xs text-slate-500">새 의뢰 알림 횟수 확인은 준비 중입니다.</p>
          )}
        </>
      ) : shouldUseMockApi ? (
        <p className="text-sm text-slate-600">이용권 조회를 준비 중입니다.</p>
      ) : error ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p role="alert" className="text-sm text-red-700">이용권 정보를 불러오지 못했습니다.</p>
          <Button type="button" variant="outline" size="sm" className="h-7 px-2 text-xs" onClick={reload}>
            다시 시도
          </Button>
        </div>
      ) : (
        <p className="text-sm text-slate-600">{isLoading ? "이용권 정보를 불러오는 중입니다." : "이용권 정보가 없습니다."}</p>
      )}
    </Card>
  );
}
