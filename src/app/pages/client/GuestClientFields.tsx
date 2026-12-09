import type { GuestClientInfo } from "../../../api/guestLookup";
import { Input } from "../../components/ui/input";
import { formatBusinessNumber } from "../../utils/businessNumber";
import { Textarea } from "../../components/ui/textarea";

const fields = [
  ["representativeName", "대표자명", "text", true],
  ["companyName", "회사명", "text", false],
  ["businessNumber", "사업자등록번호", "text", false],
  ["address", "주소 (선택)", "text", false],
  ["email", "이메일", "email", true],
  ["website", "웹사이트", "url", false],
] as const;

export const emptyGuestClientInfo: GuestClientInfo = {
  representativeName: "", contact: "", email: "", companyName: "",
  businessNumber: "", address: "", website: "", description: "",
};

export function GuestClientFields({ value, onChange }: {
  value: GuestClientInfo;
  onChange: (value: GuestClientInfo) => void;
}) {
  return <div className="grid gap-3 sm:grid-cols-2">
    {fields.map(([key, label, type, required]) => (
      <label key={key} className="space-y-1 text-sm">
        <span>{label}</span>
        <Input type={type} required={required}
          inputMode={key === "businessNumber" ? "numeric" : undefined}
          value={key === "businessNumber" ? formatBusinessNumber(value[key]) : value[key]}
          onChange={(event) => {
            const input = event.target.value;
            onChange({ ...value, [key]: key === "businessNumber" ? formatBusinessNumber(input) : input });
          }} />
      </label>
    ))}
    <label className="space-y-1 text-sm sm:col-span-2">
      <span>회사 설명</span>
      <Textarea value={value.description} onChange={(event) => onChange({ ...value, description: event.target.value })} />
    </label>
  </div>;
}
