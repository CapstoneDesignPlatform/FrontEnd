import { useRef, useState, type FormEvent } from "react";
import { ClipboardCheck } from "lucide-react";
import { toast } from "sonner";
import { type AnnouncementDetail } from "../../../api/clientAnnouncementsModel";
import { clearGuestSession, GuestApiError, guestAnnouncementActions, readGuestSession } from "../../../api/guestLookup";
import { Button } from "../../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { Textarea } from "../../components/ui/textarea";
import { formatGuestContact } from "../../utils/phoneVerification";
import { GuestClientFields } from "./GuestClientFields";
import { TemporaryPayment } from "../../components/common/TemporaryPayment";
import { ExpertSelection } from "./ExpertSelection";

export function GuestRequestActions({ project, reload, onBusyChange }: {
  project: AnnouncementDetail;
  reload: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [cancelBid, setCancelBid] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  const info = project.client_info;
  const [company, setCompany] = useState({
    representativeName: info.representative_name ?? "",
    contact: info.contact ?? "",
    email: info.email ?? "",
    companyName: info.company_name ?? "",
    businessNumber: info.business_number ?? "",
    address: info.address ?? "",
    website: info.website ?? "",
    description: info.description ?? "",
  });
  const code = project.announcement_code;
  const round = project.selection_round;
  const preparing = (project.progress_step ?? 0) < 3;

  async function run(action: (token: string, phone: string) => Promise<unknown>, message: string) {
    if (lock.current) return;
    const session = readGuestSession();
    if (!session) {
      reload();
      return;
    }
    lock.current = true;
    setBusy(true);
    onBusyChange(true);
    try {
      await action(session.phoneToken, session.phone);
      toast.success(message);
      reload();
    } catch (error) {
      if (error instanceof GuestApiError && error.status === 401) {
        clearGuestSession();
        reload();
      }
      if (error instanceof GuestApiError && error.status === 409) reload();
      toast.error(error instanceof Error ? error.message : "요청을 처리하지 못했습니다.");
    } finally {
      lock.current = false;
      setBusy(false);
      onBusyChange(false);
    }
  }

  function saveCompany(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run((token, phone) => guestAnnouncementActions.updateClientInfo(token, code, {
      ...company, contact: phone,
    }), "기업 정보를 수정했습니다.");
  }

  return <>
    <TemporaryPayment project={project} viewer="guest" reload={reload} disabled={busy || editing} onBusyChange={value => { setBusy(value); onBusyChange(value); }} />
    {(project.progress_step ?? 0) >= 2 && <ExpertSelection project={project} disabled={busy || editing} busy={busy}
      onClose={() => void run((token) => guestAnnouncementActions.close(token, code), "공고를 마감했습니다. 전문가를 선정해 주세요.")}
      onSelect={(bidId, finalAmount) => void run((token) => guestAnnouncementActions.select(token, code, bidId, finalAmount), "전문가를 선정했습니다.")} />}
    {project.status !== "CANCELLED" && preparing && <Card className="registration-theme border-blue-100">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><ClipboardCheck className="size-5 text-primary" />기업 프로필 확인</CardTitle>
        <p className="text-sm text-slate-600">공고에 사용할 기업 정보를 확인하고 수정해 주세요.</p>
      </CardHeader>
      <CardContent>
        {editing ? <form className="space-y-4" onSubmit={saveCompany}>
          <fieldset disabled={busy} className="space-y-4">
            <label className="block text-sm">인증된 연락처<Input type="tel" readOnly value={formatGuestContact(company.contact)} /></label>
            <GuestClientFields value={company} onChange={setCompany} />
            <div className="flex gap-2">
              <Button type="submit">저장</Button>
              <Button type="button" variant="outline" onClick={() => setEditing(false)}>취소</Button>
            </div>
          </fieldset>
        </form> : <Button variant="outline" disabled={busy} onClick={() => setEditing(true)}>기업 정보 수정</Button>}
      </CardContent>
    </Card>}

    {project.status === "CLOSED" && project.progress_step === 4 && round !== undefined && Number.isSafeInteger(round) && round > 0 &&
      project.bids.filter(bid => bid.status === "SELECTED" && bid.bid_id !== undefined && Number.isSafeInteger(bid.bid_id) && bid.bid_id > 0).map(bid =>
        <Card key={bid.bid_id}><CardContent className="space-y-3 pt-6">
          <Button variant="outline" disabled={busy || editing} onClick={() => { setCancelBid(bid.bid_id!); setReason(""); }}>전문가 선정 취소</Button>
          {cancelBid === bid.bid_id && <form className="space-y-2" onSubmit={event => {
            event.preventDefault();
            if (reason.trim()) void run(token => guestAnnouncementActions.cancelSelection(token, code, cancelBid, round, reason.trim()), "전문가 선정을 취소했습니다.");
          }}>
            <label className="block text-sm">선정 취소 사유<Textarea value={reason} disabled={busy} onChange={event => setReason(event.target.value)} required /></label>
            <div className="flex gap-2"><Button type="submit" disabled={busy || !reason.trim()}>선정 취소 확정</Button><Button type="button" variant="outline" disabled={busy} onClick={() => setCancelBid(null)}>닫기</Button></div>
          </form>}
        </CardContent></Card>)}

  </>;
}
