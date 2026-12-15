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

interface CommonPayload {
  industry: "CONSTRUCTION" | "ETC";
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

type Registration = "YES" | "NO" | "UNKNOWN";
type License = {
  licenseCategory?: "NEW" | "ADD";
  operatingIndustry?: "CONSTRUCTION_RELATED" | "NON_CONSTRUCTION_RELATED";
  operatingIndustryName?: string;
};
type Operating = { operatingBusiness?: boolean };
type Purpose = "NEW_REGISTRATION" | "ADDITIONAL_REGISTRATION" | "CHANGE_DIAGNOSIS" | "SURVEY_RESPONSE"
  | "NEW_PERMIT" | "BUSINESS_TRANSFER" | "CAPITAL_CHANGE" | "CAPITAL_CONFIRMATION"
  | "ACQUISITION_TRANSFER" | "MERGER" | "REGISTRATION_STANDARD_REPORT" | "ETC";

type DiagnosticForm =
  | { industry: "ELECTRICAL"; electrical: Operating & { otherPurpose?: string; additionalRequest?: string } }
  | { industry: "INFORMATION_COMMUNICATION"; informationCommunication: Operating & { registrationStatus: Registration } }
  | { industry: "FIRE_FIGHTING"; fireFighting: License & { registrationStatus: Registration; contractorType: "GENERAL" | "SPECIALIZED"; fields?: ("MECHANICAL" | "ELECTRICAL")[]; otherPurpose?: string } }
  | { industry: "PHARMACEUTICAL"; pharmaceutical: License & { registrationStatus: Registration; sector: "DRUG_WHOLESALER" | "MEDICAL_GAS" | "RADIOPHARMACEUTICAL"; otherPurpose?: string } }
  | { industry: "FORESTRY"; forestry: Operating & { registrationStatus?: Registration; sectors: string[]; additionalRequest?: string } }
  | { industry: "NATIONAL_HERITAGE"; nationalHeritage: { repairType: "GENERAL" | "SPECIALIZED" | "SUPERVISION" | "SURVEY_DESIGN"; sector?: string; otherPurpose?: string } };

export type AnnouncementCreatePayload = CommonPayload | (DiagnosticForm & {
  businessOwnerType: CommonPayload["businessOwnerType"];
  capital: number;
  capitalScale?: number;
  purpose?: Purpose;
  attachmentFileIds?: number[];
});

export function attachClientFiles<T extends AnnouncementCreatePayload>(payload: T, fileIds: number[]): T {
  return { ...payload, attachmentFileIds: fileIds };
}

interface NonConstructionInput {
  industry: string;
  registrationStatus: string;
  pharmaceuticalTarget: string;
  purpose: string;
  target: string;
  note: string;
  category: string;
  currentStatus: string;
  currentDetail: string;
  businessStatus: BusinessStatus;
  hasExistingBusiness: boolean | null;
  financial: ConstructionAnnouncementInput["financial"];
  fireType: string;
  fireFields: string[];
  forestryFields: string[];
  heritageSector: string;
}

function choice<const T extends string>(options: Record<string, T>, key: string, label: string): T {
  if (!Object.prototype.hasOwnProperty.call(options, key)) throw new Error(label + " 항목을 선택해 주세요.");
  return options[key];
}

function multiple<const T extends string>(options: Record<string, T>, keys: string[], label: string) {
  if (!keys?.length) throw new Error(label + " 항목을 선택해 주세요.");
  return [...new Set(keys)].map(key => choice(options, key, label));
}

export function requiresLicense(input: Pick<NonConstructionInput, "industry" | "purpose" | "pharmaceuticalTarget">) {
  return input.purpose === "new-license" && (input.industry === "fire" ||
    (input.industry === "pharmaceutical" && input.pharmaceuticalTarget === "pharmaceutical-wholesaler"));
}

function licenseDetails(input: NonConstructionInput): License {
  if (input.businessStatus === "startup" || !requiresLicense(input)) return {};
  const operatingIndustryName = input.currentDetail.trim();
  return {
    licenseCategory: choice({ NEW: "NEW", ADD: "ADD" }, input.category, "면허 등록 구분"),
    operatingIndustry: choice({
      CONSTRUCTION_RELATED: "CONSTRUCTION_RELATED", NON_CONSTRUCTION_RELATED: "NON_CONSTRUCTION_RELATED",
    }, input.currentStatus, "운영 중인 사업의 건설업 관련 여부"),
    ...(operatingIndustryName && { operatingIndustryName }),
  };
}

export function purposeRestriction(input: Pick<NonConstructionInput, "industry" | "purpose" | "registrationStatus">) {
  return input.industry === "fire" && input.purpose === "survey" && input.registrationStatus === "no"
    ? "소방 실태조사는 보유 면허가 필요합니다. 등록 보유 여부를 확인해 주세요." : null;
}

export function buildNonConstructionAnnouncementPayload(input: NonConstructionInput): AnnouncementCreatePayload {
  const restriction = purposeRestriction(input);
  if (restriction) throw new Error(restriction);
  const startup = input.businessStatus === "startup";
  const { capital, capitalScale } = input.financial;
  if (!startup && capitalScale == null) throw new Error("현재 총자산을 입력해 주세요.");
  const base = {
    businessOwnerType: OWNER_TYPE[input.businessStatus], capital,
    ...(!startup && capitalScale != null && { capitalScale }),
  };
  const operating = (): Operating => {
    if (startup) return {};
    if (typeof input.hasExistingBusiness !== "boolean") throw new Error("사업 운영 여부를 선택해 주세요.");
    return { operatingBusiness: input.hasExistingBusiness };
  };
  const registration = () => choice({ yes: "YES", no: "NO", unsure: "UNKNOWN" }, input.registrationStatus, "등록 보유 여부");
  const note = input.note.trim();
  const other = note ? { otherPurpose: note } : {};
  const additional = note ? { additionalRequest: note } : {};
  const { purpose } = input;

  switch (input.industry) {
    case "electrical":
      return { ...base, industry: "ELECTRICAL",
        purpose: startup ? "NEW_REGISTRATION" : choice({
          license: "NEW_REGISTRATION", periodic: "REGISTRATION_STANDARD_REPORT",
          survey: "SURVEY_RESPONSE", transfer: "BUSINESS_TRANSFER",
        }, purpose, "진단 목적"),
        electrical: startup ? additional : { ...operating(), ...other },
      };
    case "information": {
      const registrationStatus = registration();
      return { ...base, industry: "INFORMATION_COMMUNICATION",
        informationCommunication: { ...operating(), registrationStatus },
        ...(registrationStatus === "YES" && { purpose: choice({
          "capital-check": "CAPITAL_CONFIRMATION", transfer: "ACQUISITION_TRANSFER", merger: "MERGER", other: "ETC",
        }, purpose, "의뢰 목적") }),
      };
    }
    case "fire": {
      const contractorType = choice({ specialty: "SPECIALIZED", general: "GENERAL" }, input.fireType, "소방시설공사업 구분");
      return { ...base, industry: "FIRE_FIGHTING",
        purpose: choice({ "new-license": "NEW_REGISTRATION", change: "CHANGE_DIAGNOSIS",
          transfer: "BUSINESS_TRANSFER", survey: "SURVEY_RESPONSE" }, purpose, "진단 목적"),
        fireFighting: {
          registrationStatus: registration(), contractorType,
          ...(contractorType === "GENERAL" && { fields: multiple({
            mechanical: "MECHANICAL", electrical: "ELECTRICAL",
          }, input.fireFields, "소방 분야") }),
          ...licenseDetails(input), ...((purpose === "change" || purpose === "transfer") && other),
        },
      };
    }
    case "pharmaceutical":
      return { ...base, industry: "PHARMACEUTICAL",
        purpose: choice({ "new-license": "NEW_PERMIT", transfer: "BUSINESS_TRANSFER", "capital-change": "CAPITAL_CHANGE" }, purpose, "진단 목적"),
        pharmaceutical: {
          registrationStatus: registration(),
          sector: choice({ "pharmaceutical-wholesaler": "DRUG_WHOLESALER", "medical-gas": "MEDICAL_GAS",
            "radioactive-pharmaceutical": "RADIOPHARMACEUTICAL" }, input.pharmaceuticalTarget, "의약품 업종"),
          ...licenseDetails(input), ...(purpose !== "new-license" && other),
        },
      };
    case "forestry": {
      if (input.businessStatus === "individual") throw new Error("산림사업법인은 개인사업자로 등록할 수 없습니다.");
      const status = startup ? undefined : registration();
      if (status === "YES" && purpose === "new-registration") throw new Error("등록 보유 시 신규 등록을 선택할 수 없습니다.");
      return { ...base, industry: "FORESTRY",
        purpose: startup || status === "NO" ? "NEW_REGISTRATION" : choice({
          "new-registration": "NEW_REGISTRATION", "additional-registration": "ADDITIONAL_REGISTRATION",
          change: "CHANGE_DIAGNOSIS", survey: "SURVEY_RESPONSE",
        }, purpose, "진단 목적"),
        forestry: { ...operating(), ...(status && { registrationStatus: status }), ...additional,
          sectors: multiple({
            "forest-management-survey": "FOREST_MANAGEMENT_PLANNING_AND_SURVEY",
            "forest-tending-pest-control": "FOREST_TENDING_AND_PEST_CONTROL",
            "urban-forest": "URBAN_FOREST_CREATION_AND_MANAGEMENT",
            "forest-civil-engineering": "FOREST_CIVIL_ENGINEERING",
            "recreation-forest": "RECREATIONAL_FOREST_CREATION",
            "forest-trail": "FOREST_TRAIL_CREATION_AND_MANAGEMENT",
          }, input.forestryFields, "산림사업 분야"),
        },
      };
    }
    case "national-heritage": {
      const repairType = choice({
        "general-national-heritage-repair": "GENERAL", "specialty-national-heritage-repair": "SPECIALIZED",
        "national-heritage-design": "SURVEY_DESIGN", "national-heritage-supervision": "SUPERVISION",
      }, purpose, "국가유산수리업 구분");
      const sector = repairType === "GENERAL" ? "REPAIR_AND_DANCHEONG" : repairType === "SPECIALIZED" ? choice({
        landscaping: "LANDSCAPING", "conservation-science": "CONSERVATION_SCIENCE", "plant-protection": "PLANT_PROTECTION",
        dancheong: "DANCHEONG", woodwork: "CARPENTRY", stonework: "STONEWORK", "roof-tile": "ROOF_TILING",
        plastering: "PLASTERING", ondol: "ONDOL",
      }, input.heritageSector, "진단 대상 업종") : undefined;
      return { ...base, industry: "NATIONAL_HERITAGE", purpose: "ETC",
        nationalHeritage: { repairType, ...(sector && { sector }), ...other } };
    }
    case "other": {
      const target = input.target.trim();
      if (!target) throw new Error("진단 대상 업종을 입력해 주세요.");
      if (!note) throw new Error("진단 목적을 입력해 주세요.");
      return { ...base, industry: "ETC", purpose: "ETC", capitalScale: startup ? null : capitalScale,
        requiredLicense: null, heldLicense: null, category: null, currentIndustryStatus: startup ? "NONE" : null,
        currentIndustryDetail: null, diagnosisReason: "ETC", diagnosisReasonDetail: [target, "기타", note].join(" · ") };
    }
    default: throw new Error("진단 분야를 선택해 주세요.");
  }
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
