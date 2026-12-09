import type { GuestClientInfo } from "../../../api/guestLookup";

export type GuestClientField = "representativeName" | "companyName" | "businessNumber" | "email" | "address" | "website";
export type GuestClientErrors = Partial<Record<GuestClientField, string>>;

export function validateGuestClientInfo(value: GuestClientInfo): GuestClientErrors {
  const errors: GuestClientErrors = {};
  if (!value.representativeName.trim()) errors.representativeName = "대표자명을 입력해 주세요.";
  else if (value.representativeName.trim().length > 50) errors.representativeName = "대표자명은 50자 이하로 입력해 주세요.";

  if (!value.email.trim()) errors.email = "이메일을 입력해 주세요.";
  else if (value.email.trim().length > 100) errors.email = "이메일은 100자 이하로 입력해 주세요.";
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.email.trim())) errors.email = "올바른 이메일 주소를 입력해 주세요.";

  if (value.companyName.trim().length > 100) errors.companyName = "회사명은 100자 이하로 입력해 주세요.";
  const businessDigits = value.businessNumber.replace(/\D/g, "");
  if (businessDigits && !/^\d{10}$/.test(businessDigits)) errors.businessNumber = "사업자등록번호 10자리를 입력해 주세요.";

  const addressLength = [value.address, value.addressDetail ?? ""].filter(Boolean).join(" ").trim().length;
  if (addressLength > 255) errors.address = "주소는 상세주소를 포함해 255자 이하로 입력해 주세요.";

  const website = value.website.trim();
  if (website) {
    if (website.length > 255) errors.website = "웹사이트 주소는 255자 이하로 입력해 주세요.";
    else {
      try {
        const parsed = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(website) ? website : `https://${website}`);
        if (!["http:", "https:"].includes(parsed.protocol) || !parsed.hostname.includes(".")) throw new Error("invalid URL");
      } catch {
        errors.website = "http:// 또는 https:// 형식의 웹사이트 주소를 입력해 주세요.";
      }
    }
  }
  return errors;
}
