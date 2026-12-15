export interface ClientCompanyInfo {
  id: number;
  companyName?: string | null;
  businessNumber?: string | null;
  representativeName?: string | null;
  managerName?: string | null;
  contact?: string | null;
  email?: string | null;
  address?: string | null;
  website?: string | null;
  description?: string | null;
}

export function hasCompleteCompanyInfo(info: ClientCompanyInfo) {
  return !!info.companyName?.trim() && !!info.businessNumber?.trim();
}

export function requestReturnPath(value: string | null) {
  return value && /^\/client\/create-project(?:\/[a-z-]+)?$/.test(value) ? value : "/client/create-project";
}

export function companyInfoPath(next: string) {
  return `/client/company-info?next=${encodeURIComponent(requestReturnPath(next))}`;
}

export function businessNumberError(value: string) {
  return value && !/^\d{3}-\d{2}-\d{5}$/.test(value) ? "사업자등록번호는 숫자 10자리로 입력해 주세요." : "";
}

export function companyInfoPayload(existing: ClientCompanyInfo | null, fields: {
  companyName: string; businessNumber: string; representativeName: string; managerName: string;
  contact: string; email: string; address: string;
}) {
  return {
    ...fields,
    companyName: fields.companyName.trim() || null,
    businessNumber: fields.businessNumber.trim() || null,
    address: fields.address || existing?.address || null,
    website: existing?.website ?? null,
    description: existing?.description ?? null,
  };
}
