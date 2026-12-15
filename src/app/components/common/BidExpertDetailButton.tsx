import { useState } from "react";
import { Button } from "../ui/button";
import { ExpertDetailDialog } from "./ExpertDetailDialog";

export function BidExpertDetailButton({ expertUserId, showContact = false }: { expertUserId?: number; showContact?: boolean }) {
  const [open, setOpen] = useState(false);
  const valid = typeof expertUserId === "number" && Number.isSafeInteger(expertUserId) && expertUserId > 0;
  return <><Button type="button" variant="outline" disabled={!valid} title={valid ? undefined : "전문가 ID가 제공되지 않았습니다."} onClick={() => setOpen(true)}>전문가 상세보기</Button>
    {open && valid && <ExpertDetailDialog key={expertUserId} id={expertUserId} hideContact={!showContact} onClose={() => setOpen(false)} />}</>;
}
