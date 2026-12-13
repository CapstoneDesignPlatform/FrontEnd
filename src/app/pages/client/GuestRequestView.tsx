import { announcementCapital } from '../../../api/clientAnnouncementsModel';
import { ServiceSettlementCard } from '../../components/common/ServiceSettlementCard';
import { DeliverablesCard } from '../../components/common/DeliverablesCard';
import { clientProgressSteps } from "../../../api/clientAnnouncementsModel";
import { useCallback, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { ArrowLeft, Plus } from "lucide-react";

import {
  announcementStatus,
  announcementTitle,
  formatAmount,
} from "../../../api/clientAnnouncementsModel";
import {
  clearGuestSession,
  GuestApiError,
  guestLookupApi,
  readGuestSession,
} from "../../../api/guestLookup";
import { RequestProgressCard } from "../../components/common/RequestProgressCard";
import { RequestTitleCard } from "../../components/common/RequestTitleCard";
import { Button } from "../../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../../components/ui/card";
import { useAsyncData } from "../../hooks/useAsyncData";
import { GuestRequestActions } from "./GuestRequestActions";
import { shouldUseMockApi } from "../../../api/apiMode";
import { BidSummary } from "./AnnouncementViews";

/**
 * 비회원 의뢰 상세. 휴대폰 인증으로 받은 토큰(X-Phone-Token)으로 조회하며,
 * 토큰이 없거나 만료됐으면 의뢰 확인 화면에서 인증부터 다시 한다.
 */
export function GuestRequestView() {
  const { projectCode = "" } = useParams();
  return <GuestRequestContent key={projectCode} code={projectCode} />;
}

function GuestRequestContent({ code }: { code: string }) {
  const [isUpdating, setIsUpdating] = useState(false);
  const load = useCallback(async () => {
    const session = readGuestSession();
    if (!session) throw new GuestApiError(401, "휴대폰 인증이 필요합니다.");
    try {
      return await guestLookupApi.getAnnouncement(session.phoneToken, code);
    } catch (error) {
      // 서버가 토큰을 받아주지 않으면 지우고 인증부터 다시 한다.
      if (error instanceof GuestApiError && error.status === 401) clearGuestSession();
      throw error;
    }
  }, [code]);
  const { data: project, error, isLoading, reload } = useAsyncData(load);
  const status = error instanceof GuestApiError ? error.status : null;

  if (status === 401) return <Navigate to={`/check-request?method=phone&code=${encodeURIComponent(code)}`} replace />;

  return (
    <div className="space-y-6">
      <Link to="/check-request" className="inline-flex items-center gap-1 text-sm text-blue-600 hover:underline">
        <ArrowLeft className="h-4 w-4" />
        비회원 의뢰 목록
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl">비회원 의뢰 조회</h1>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={reload} disabled={isLoading || isUpdating}>새로고침</Button>
          <Button asChild><Link to="/client/create-project/construction?mode=guest"><Plus className="size-4" />새 의뢰 추가</Link></Button>
        </div>
      </div>

      {isLoading && <p role="status" className="py-8 text-slate-500">의뢰 정보를 불러오는 중입니다.</p>}

      {!isLoading && error && (
        <div role="alert" className="space-y-3 rounded-lg border p-5">
          <p>
            {status === 403
              ? "인증한 휴대폰 번호로 등록한 의뢰가 아닙니다. 의뢰할 때 사용한 번호로 다시 확인해 주세요."
              : status === 404
                ? "의뢰를 찾을 수 없습니다. 의뢰 코드를 확인해 주세요."
                : error.message}
          </p>
          <div className="flex flex-wrap gap-2">
            {status !== 403 && status !== 404 && <Button variant="outline" onClick={reload}>다시 조회</Button>}
            <Button variant="outline" asChild>
              <Link to="/check-request">의뢰 목록으로</Link>
            </Button>
          </div>
        </div>
      )}

      {!isLoading && !error && project && (
        <>
          <RequestProgressCard labels={clientProgressSteps} status={project.status} progressStep={project.progress_step} />
          {shouldUseMockApi && (project.progress_step ?? 0) >= 3 ? <Card>
            <CardHeader>
              <CardTitle>전문가 제안</CardTitle>
            </CardHeader>
            <CardContent>
              <BidSummary progressStep={project.progress_step} bids={project.bids} />
            </CardContent>
          </Card> : <GuestRequestActions project={project} reload={reload} onBusyChange={setIsUpdating} />}
      {project.status !== "CANCELLED" && <ServiceSettlementCard code={code} step={project.progress_step ?? 0} viewer="guest" />}
      {project.status !== "CANCELLED" && <DeliverablesCard code={code} viewer="guest" step={project.progress_step ?? 0} completionNote={project.service_completion_note} completedAt={project.service_completed_at} reload={reload} />}
          <RequestTitleCard status={announcementStatus(project)} title={announcementTitle(project)} code={project.announcement_code} registeredAt={project.registered_at} />
          <div className="grid gap-6 lg:grid-cols-2">
            <InfoCard
              title="의뢰 정보"
              fields={[
                ["업종", project.industry],
                ["의뢰 목적", project.purpose],
                ["필요 면허", project.required_license],
                ["사업자 유형", project.business_owner_type],
                ["현재 업종", project.current_industry],
                ["총자산", formatAmount(project.capital_scale, "억원")],
              ]}
            />
            <InfoCard
              title="의뢰 기업 정보"
              fields={[
                ["회사명", project.client_info.company_name],
                ["사업자등록번호", project.client_info.business_number],
                ["대표자", project.client_info.representative_name],
                ["주소", project.client_info.address],
                ["연락처", project.client_info.contact],
                ["이메일", project.client_info.email],
                ["설립일", project.client_info.founded_date],
                ["웹사이트", project.client_info.website],
                ["회사 설명", project.client_info.description],
                ["자본금", formatAmount(announcementCapital(project), "억원")],
              ]}
            />
          </div>

        </>
      )}
    </div>
  );
}

function InfoCard({ title, fields }: { title: string; fields: [string, string | null | undefined][] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="grid gap-4 sm:grid-cols-2">
          {fields.map(([label, value]) => (
            <div key={label}>
              <dt className="text-sm text-slate-500">{label}</dt>
              <dd className="mt-1 break-words">{value || "미제공"}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}
