import { useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { canSelectExpert } from "../../../api/clientBidRules";
import { type AnnouncementDetail, type AnnouncementBid } from "../../../api/clientAnnouncementsModel";
import { clearGuestSession, GuestApiError, guestAnnouncementActions, readGuestSession } from "../../../api/guestLookup";
import { Button } from "../../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { Textarea } from "../../components/ui/textarea";
import { formatGuestContact } from "../../utils/phoneVerification";
import { GuestClientFields } from "./GuestClientFields";
import { BidSummary } from "./AnnouncementViews";

export function GuestRequestActions({ project, reload, onBusyChange }: {
  project: AnnouncementDetail;
  reload: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [candidate, setCandidate] = useState<AnnouncementBid | null>(null);
  const [amount, setAmount] = useState("");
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
  const canStart = project.status === "ACTIVE" && project.progress_step === 2;
  const finalAmount = Number(amount);
  const validAmount = /^\d+$/.test(amount) && Number.isSafeInteger(finalAmount) && finalAmount > 0;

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
    {project.status !== "CANCELLED" && <Card>
      <CardHeader><CardTitle>기업 정보 관리</CardTitle></CardHeader>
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
    {canStart ? <div className="flex justify-end">
      <Button type="button" disabled={busy || editing} onClick={() => {
        void run((token) => guestAnnouncementActions.close(token, code), "전문가 선정 단계로 이동했습니다.");
      }}>의뢰 시작</Button>
    </div> : <Card>
      <CardHeader><CardTitle>전문가 제안</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        {project.bids.length === 0 && <BidSummary bids={[]} />}
        {project.bids.map((bid, index) => {
          const bidId = bid.bid_id;
          const canCancel = project.status === "CLOSED" && project.progress_step === 4 &&
            bid.status === "SELECTED" && bidId !== undefined && Number.isSafeInteger(bidId) && bidId > 0 &&
            round !== undefined && Number.isSafeInteger(round) && round > 0;
          return <div key={bidId ?? index} className="space-y-2">
            <BidSummary bids={[bid]} />
            {canSelectExpert(project, bid) && <Button variant="outline" disabled={busy} onClick={() => {
              setCandidate(bid);
              setAmount(String(bid.bid_amount ?? ""));
              setCancelBid(null);
            }}>이 전문가 선택</Button>}
            {canCancel && <Button variant="outline" disabled={busy} onClick={() => {
              setCancelBid(bidId);
              setReason("");
              setCandidate(null);
            }}>전문가 선정 취소</Button>}
          </div>;
        })}
        {candidate?.bid_id !== undefined && <form className="space-y-2" onSubmit={(event) => {
          event.preventDefault();
          const bidId = candidate.bid_id;
          if (bidId !== undefined && validAmount) {
            void run((token) => guestAnnouncementActions.select(token, code, bidId, finalAmount), "전문가를 선정했습니다.");
          }
        }}>
          <label className="block text-sm">{candidate.expert_name || "선택한 전문가"}의 최종 금액(원)
            <Input inputMode="numeric" value={amount} disabled={busy} onChange={(event) => setAmount(event.target.value)} />
          </label>
          <Button type="submit" disabled={busy || !validAmount}>선정 확정</Button>
        </form>}
        {cancelBid !== null && round !== undefined && <form className="space-y-2" onSubmit={(event) => {
          event.preventDefault();
          if (reason.trim()) {
            void run((token) => guestAnnouncementActions.cancelSelection(token, code, cancelBid, round, reason.trim()), "전문가 선정을 취소했습니다.");
          }
        }}>
          <label className="block text-sm">선정 취소 사유
            <Textarea value={reason} disabled={busy} onChange={(event) => setReason(event.target.value)} required />
          </label>
          <Button type="submit" disabled={busy || !reason.trim()}>선정 취소 확정</Button>
        </form>}
      </CardContent>
    </Card>}
  </>;
}
