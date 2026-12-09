import { useState } from "react";
import DaumPostcodeEmbed from "react-daum-postcode";
import type { GuestClientInfo } from "../../../api/guestLookup";
import { Input } from "../../components/ui/input";
import { Button } from "../../components/ui/button";
import { formatBusinessNumber } from "../../utils/businessNumber";
import { Textarea } from "../../components/ui/textarea";
import { validateGuestClientInfo, type GuestClientField } from "./guestClientValidation";

export const emptyGuestClientInfo: GuestClientInfo = {
  representativeName: "", contact: "", email: "", companyName: "",
  businessNumber: "", address: "", addressDetail: "", website: "", description: "",
};

const visibleFields: Array<{ key: GuestClientField; label: string; type?: string; required?: boolean }> = [
  { key: "representativeName", label: "대표자명", required: true },
  { key: "companyName", label: "회사명" },
  { key: "businessNumber", label: "사업자등록번호" },
  { key: "email", label: "이메일", type: "email", required: true },
  { key: "website", label: "웹사이트", type: "text" },
];

export function GuestClientFields({ value, onChange, validateOnSubmit = false, disabled = false }: {
  value: GuestClientInfo;
  onChange: (value: GuestClientInfo) => void;
  validateOnSubmit?: boolean;
  disabled?: boolean;
}) {
  const [touched, setTouched] = useState<Partial<Record<GuestClientField, boolean>>>({});
  const [showAddressSearch, setShowAddressSearch] = useState(false);
  const errors = validateGuestClientInfo(value);

  function setField<K extends keyof GuestClientInfo>(key: K, next: GuestClientInfo[K]) {
    onChange({ ...value, [key]: next });
  }

  function inputError(key: GuestClientField) {
    return validateOnSubmit || touched[key] ? errors[key] : undefined;
  }

  function fieldClass(key: GuestClientField) {
    return inputError(key) ? "border-red-500 focus-visible:border-red-500 focus-visible:ring-red-500/30" : undefined;
  }

  return <div className="grid min-w-0 gap-3 sm:grid-cols-2">
    {visibleFields.map(({ key, label, type = "text", required }) => {
      const error = inputError(key);
      return <label key={key} className="min-w-0 space-y-1 text-sm">
        <span className="font-medium">{label}{required && <span className="ml-1 text-red-600">* 필수</span>}</span>
        <Input type={type} required={required} disabled={disabled} maxLength={key === "representativeName" ? 50 : key === "companyName" ? 100 : key === "email" ? 100 : key === "website" ? 255 : undefined}
          inputMode={key === "businessNumber" ? "numeric" : undefined}
          value={key === "businessNumber" ? formatBusinessNumber(value[key]) : value[key]}
          onBlur={() => {
            setTouched((current) => ({ ...current, [key]: true }));
            if (key === "website" && value.website.trim() && !/^[a-z][a-z\d+.-]*:\/\//i.test(value.website.trim()) && !errors.website) {
              setField("website", `https://${value.website.trim()}`);
            }
          }}
          onChange={(event) => {
            const input = event.target.value;
            setField(key, key === "businessNumber" ? formatBusinessNumber(input) : input);
          }} aria-invalid={Boolean(error)} aria-describedby={error ? `guest-${key}-error` : undefined}
          className={fieldClass(key)} />
        {key === "businessNumber" && <p className="text-xs text-slate-500">숫자 10자리를 입력하면 000-00-00000 형식으로 표시됩니다. 선택 항목입니다.</p>}
        {error && <p id={`guest-${key}-error`} role="alert" className="text-xs text-red-600">{error}</p>}
      </label>;
    })}

    <div className="min-w-0 space-y-1 text-sm sm:col-span-2">
      <label htmlFor="guest-company-address" className="font-medium">주소 <span className="font-normal text-slate-500">(선택)</span></label>
      <div className="flex min-w-0 gap-2">
        <Input id="guest-company-address" value={value.address} readOnly disabled={disabled} placeholder="주소 검색으로 선택해 주세요" aria-invalid={Boolean(inputError("address"))}
          aria-describedby={inputError("address") ? "guest-address-error" : undefined} className={fieldClass("address")} />
        <Button type="button" variant="outline" disabled={disabled} onClick={() => { setTouched((current) => ({ ...current, address: true })); setShowAddressSearch((open) => !open); }}>주소 검색</Button>
      </div>
      <Input aria-label="상세주소" value={value.addressDetail ?? ""} disabled={disabled} maxLength={255} placeholder="상세주소 (선택)"
        onChange={(event) => setField("addressDetail", event.target.value)} onBlur={() => setTouched((current) => ({ ...current, address: true }))}
        aria-invalid={Boolean(inputError("address"))} className={fieldClass("address")} />
      {inputError("address") && <p id="guest-address-error" role="alert" className="text-xs text-red-600">{inputError("address")}</p>}
      {showAddressSearch && <div className="max-h-72 overflow-y-auto rounded-md border bg-white" aria-label="주소 검색 결과">
        <DaumPostcodeEmbed onComplete={(result) => {
          const selected = result.roadAddress || result.jibunAddress || result.address;
          if (selected) setField("address", selected);
          setShowAddressSearch(false);
        }} style={{ width: "100%", height: 280 }} />
      </div>}
    </div>

    <label className="min-w-0 space-y-1 text-sm sm:col-span-2">
      <span className="font-medium">회사 설명 <span className="font-normal text-slate-500">(선택)</span></span>
      <Textarea value={value.description} disabled={disabled} maxLength={2000} rows={3} onChange={(event) => setField("description", event.target.value)} />
    </label>
  </div>;
}
