// 백엔드 AnnouncementCreateRequest 계약 (CapstoneDesignPlatform/BackEnd)
// - IndustryTypeEnum, AnnouncementPurposeEnum, BusinessOwnerTypeEnum 값과 일치해야 한다.
// - PurposeDependentFieldsValidator / BusinessOwnerTypeDependentFieldsValidator 규칙을 따른다.

export type BusinessStatus = "corporation" | "individual" | "startup";
export type ConstructionRegistrationStatus = "no" | "yes" | "unsure";
export type ConstructionPurpose = "construction-registration" | "survey-response" | "";
export type ConstructionRegistrationType = "new-registration" | "additional-business" | "";

export interface ConstructionAnnouncementInput {
  businessStatus: BusinessStatus;
  hasExistingBusiness: boolean | null;
  registrationStatus: ConstructionRegistrationStatus;
  constructionPurpose: ConstructionPurpose;
  registrationType: ConstructionRegistrationType;
  /** 화면에서 선택한 진단 대상 업종 이름 (예: "실내건축공사업") */
  targetBusinessLabel: string;
  /** "그 외 진단 목적" 직접 입력값 */
  otherPurpose: string;
  financial: { capital: number; capitalScale: number | null };
}

export interface AnnouncementCreatePayload {
  industry: "CONSTRUCTION" | "ELECTRICAL" | "INFORMATION_COMMUNICATION" | "FIRE_FIGHTING" | "PHARMACEUTICAL" | "ETC";
  purpose: "REQUIRED_LICENSE" | "STATUS_INVESTIGATION" | "ETC";
  businessOwnerType: "CORPORATION" | "INDIVIDUAL" | "STARTUP";
  capital: number;
  capitalScale: number | null;
  category: "NEW" | "ADD" | null;
  requiredLicense: string | null;
  currentIndustryStatus: "CONSTRUCTION_RELATED" | "NON_CONSTRUCTION_RELATED" | "NONE" | null;
  currentIndustryDetail: string | null;
  heldLicense: string | null;
  diagnosisReason: "TRANSFER" | "MERGER" | "CAPITAL_CHANGE" | "ETC" | null;
  diagnosisReasonDetail: string | null;
  attachmentFileIds?: number[];
}

export function attachClientFiles<T extends AnnouncementCreatePayload>(payload: T, fileIds: number[]): T {
  return { ...payload, attachmentFileIds: fileIds };
}

const industryCodes = new Map<string, AnnouncementCreatePayload["industry"]>([
  ["electrical", "ELECTRICAL"], ["information", "INFORMATION_COMMUNICATION"],
  ["fire", "FIRE_FIGHTING"], ["pharmaceutical", "PHARMACEUTICAL"], ["other", "ETC"],
]);

export function industryRestriction(industry: string, pharmaceuticalTarget: string) {
  if (industry && industry !== "construction" && !industryCodes.has(industry)) {
    return "이 분야는 등록 API에서 아직 지원하지 않습니다.";
  }
  if (industry === "pharmaceutical" && pharmaceuticalTarget && pharmaceuticalTarget !== "pharmaceutical-wholesaler") {
    return "의약품 관련 업종은 현재 의약품 도매상만 등록할 수 있습니다.";
  }
  return null;
}

interface NonConstructionInput {
  industry: string;
  registrationStatus: string;
  pharmaceuticalTarget: string;
  purpose: string;
  target: string;
  note: string;
  heldLicense: string;
  category: string;
  currentStatus: string;
  currentDetail: string;
  businessStatus: BusinessStatus;
  hasExistingBusiness: boolean | null;
  financial: ConstructionAnnouncementInput["financial"];
}

export function purposeRestriction(input: Pick<NonConstructionInput, "industry" | "purpose" | "registrationStatus" | "note">) {
  if (input.industry === "fire" && input.purpose === "survey" && input.registrationStatus !== "yes") {
    return "소방 실태조사는 보유 면허가 필요합니다. 등록 보유 여부와 면허 종류를 확인해 주세요.";
  }
  if (["survey", "new-license", "license"].includes(input.purpose) && input.note.trim()) {
    return "이 목적은 추가 내용을 저장할 수 없습니다. 추가 입력을 비우거나 목적을 변경해 주세요.";
  }
  return null;
}

const purposesByIndustry: Record<string, readonly string[]> = {
  electrical: ["license", "periodic", "survey", "transfer"],
  information: ["license", "capital-check", "transfer", "merger", "other"],
  fire: ["new-license", "change", "transfer", "survey"],
  pharmaceutical: ["new-license", "transfer", "capital-change"],
  other: ["custom"],
};

const otherPurposes: Record<string, [NonNullable<AnnouncementCreatePayload["diagnosisReason"]>, string]> = {
  periodic: ["ETC", "등록기준 신고"], "capital-check": ["ETC", "자본금 확인"],
  transfer: ["TRANSFER", "양도·양수"], merger: ["MERGER", "합병"],
  "capital-change": ["CAPITAL_CHANGE", "자본금 변경"], change: ["ETC", "변경 관련 진단"],
  other: ["ETC", "기타"], custom: ["ETC", "기타"],
};

export function buildNonConstructionAnnouncementPayload(input: NonConstructionInput): AnnouncementCreatePayload {
  const restriction = industryRestriction(input.industry, input.pharmaceuticalTarget) || purposeRestriction(input);
  if (restriction) throw new Error(restriction);
  const industry = industryCodes.get(input.industry);
  if (!industry || !purposesByIndustry[input.industry]?.includes(input.purpose)) throw new Error("진단 목적을 선택해 주세요.");
  if (industry === "PHARMACEUTICAL" && !input.pharmaceuticalTarget) throw new Error("의약품 세부 업종을 선택해 주세요.");
  const target = input.target.trim();
  const note = input.note.trim();
  if (!target) throw new Error("진단 대상 업종을 입력해 주세요.");
  const startup = input.businessStatus === "startup";
  if (!startup && input.financial.capitalScale === null) throw new Error("현재 총자산을 입력해 주세요.");
  const base: AnnouncementCreatePayload = {
    industry, businessOwnerType: OWNER_TYPE[input.businessStatus], capital: input.financial.capital,
    capitalScale: startup ? null : input.financial.capitalScale, purpose: "ETC",
    requiredLicense: null, heldLicense: null, category: null, currentIndustryStatus: startup ? "NONE" : null,
    currentIndustryDetail: null, diagnosisReason: null, diagnosisReasonDetail: null,
  };
  if (input.purpose === "survey" || input.purpose === "new-license" || input.purpose === "license") {
    if (input.purpose === "survey") {
      const heldLicense = input.heldLicense.trim();
      if (!heldLicense || heldLicense.length > 100) throw new Error("보유 면허를 100자 이내로 입력해 주세요.");
      return { ...base, purpose: "STATUS_INVESTIGATION", heldLicense };
    }
    const category = startup ? "NEW" : input.category;
    if (category !== "NEW" && category !== "ADD") throw new Error("신규 등록 또는 업종 추가를 선택해 주세요.");
    if (!startup && input.hasExistingBusiness === null) throw new Error("사업 운영 여부를 선택해 주세요.");
    const status = startup || !input.hasExistingBusiness ? "NONE" : input.currentStatus;
    if (status !== "NONE" && status !== "CONSTRUCTION_RELATED" && status !== "NON_CONSTRUCTION_RELATED") {
      throw new Error("운영 중인 사업의 건설업 관련 여부를 선택해 주세요.");
    }
    const detail = status === "NONE" ? null : input.currentDetail.trim();
    if (detail === "") throw new Error("운영 중인 업종명을 입력해 주세요.");
    return { ...base, purpose: "REQUIRED_LICENSE", category, requiredLicense: target, currentIndustryStatus: status, currentIndustryDetail: detail };
  }
  const [diagnosisReason, label] = otherPurposes[input.purpose];
  if ((input.purpose === "custom" || input.purpose === "other") && !note) throw new Error("진단 목적을 입력해 주세요.");
  return { ...base, diagnosisReason, diagnosisReasonDetail: [target, label, note].filter(Boolean).join(" · ") };
}

const OWNER_TYPE: Record<BusinessStatus, AnnouncementCreatePayload["businessOwnerType"]> = {
  corporation: "CORPORATION",
  individual: "INDIVIDUAL",
  startup: "STARTUP",
};

function currentIndustryFor(input: ConstructionAnnouncementInput) {
  if (input.businessStatus === "startup") {
    return { status: "NONE" as const, detail: null };
  }
  if (input.registrationStatus === "yes") {
    return { status: "CONSTRUCTION_RELATED" as const, detail: "건설업 등록 보유" };
  }
  if (input.hasExistingBusiness) {
    return {
      status: "NON_CONSTRUCTION_RELATED" as const,
      detail: input.registrationStatus === "unsure"
        ? "운영 중인 사업 있음 (건설업 등록 여부 확인 필요)"
        : "건설업 외 사업 운영 중",
    };
  }
  return { status: "NONE" as const, detail: null };
}

export function buildConstructionAnnouncementPayload(
  input: ConstructionAnnouncementInput,
): AnnouncementCreatePayload {
  const target = input.targetBusinessLabel.trim();
  if (!target) throw new Error("진단 대상 업종을 선택해 주세요.");

  const base = {
    industry: "CONSTRUCTION" as const,
    businessOwnerType: OWNER_TYPE[input.businessStatus],
    capital: input.financial.capital,
    capitalScale: input.businessStatus === "startup" ? null : input.financial.capitalScale,
    category: null,
    requiredLicense: null,
    currentIndustryStatus: null,
    currentIndustryDetail: null,
    heldLicense: null,
    diagnosisReason: null,
    diagnosisReasonDetail: null,
  };

  if (input.businessStatus !== "startup" && base.capitalScale === null) {
    throw new Error("현재 총자산을 입력해 주세요.");
  }

  const otherPurpose = input.otherPurpose.trim();
  const purpose = input.businessStatus === "startup" || input.registrationStatus === "no"
    ? "construction-registration"
    : otherPurpose ? "" : input.constructionPurpose;

  if (purpose === "construction-registration") {
    const category = input.businessStatus === "startup" || input.registrationStatus === "no"
      ? "NEW"
      : input.registrationType === "new-registration"
        ? "NEW"
        : input.registrationType === "additional-business"
          ? "ADD"
          : null;
    if (!category) throw new Error("등록 구분(신규 등록/업종 추가)을 선택해 주세요.");
    const current = currentIndustryFor(input);
    return {
      ...base,
      purpose: "REQUIRED_LICENSE",
      category,
      requiredLicense: target,
      currentIndustryStatus: current.status,
      currentIndustryDetail: current.detail,
    };
  }

  if (purpose === "survey-response") {
    return { ...base, purpose: "STATUS_INVESTIGATION", heldLicense: target };
  }

  if (otherPurpose) {
    return {
      ...base,
      purpose: "ETC",
      diagnosisReason: "ETC",
      diagnosisReasonDetail: `${otherPurpose} (진단 대상 업종: ${target})`,
    };
  }

  throw new Error("진단 목적을 선택하거나 그 외 진단 목적을 입력해 주세요.");
}
