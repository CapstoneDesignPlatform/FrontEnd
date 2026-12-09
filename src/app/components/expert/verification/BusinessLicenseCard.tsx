import { useEffect, useState } from "react";
import { ApiError } from "../../../../api/apiClient";
import {
  businessVerificationHttpError,
  describeBusinessVerification,
  executeBusinessVerification,
  getLatestBusinessVerification,
  persistConfirmedBusinessInfo,
  uploadBusinessRegistrationPdf,
  type BusinessVerificationKind,
  type BusinessVerificationResult,
} from "../../../../api/businessVerification";
import { getBusinessRegistrationOcrExtraction, runBusinessRegistrationOcr, type BusinessRegistrationOcrExtraction } from "../../../../api/businessRegistrationOcr";
import { Button } from "../../../components/ui/button";
import { formatBusinessNumber } from "../../../utils/businessNumber";
import { VerificationFileUpload } from "./VerificationFileUpload";
import { VerificationTextField } from "./VerificationFields";
import type { VerificationBusinessLicenseData } from "./types";
import { validateBusinessOpeningDate, validateBusinessRegistrationNumber } from "./verificationFieldValidation";

interface BusinessLicenseCardProps {
  license: VerificationBusinessLicenseData;
  disabled?: boolean;
  onChange: (data: VerificationBusinessLicenseData) => void;
}

function ocrErrorMessage(error: unknown) {
  if (!(error instanceof ApiError)) return error instanceof Error ? error.message : "OCR 요청을 완료하지 못했습니다.";
  if (error.status === 401) return "로그인이 만료되었습니다. 다시 로그인해 주세요.";
  if (error.status === 403) return "본인 사업자등록증 파일만 조회할 수 있습니다.";
  if (error.status === 404) return "사업자등록증 파일을 찾을 수 없습니다.";
  if (error.status === 409) return "파일 또는 OCR revision이 변경됐습니다. 파일과 정보를 다시 확인해 주세요.";
  if (error.status === 413) return "파일이 서버 업로드 용량 제한을 초과했습니다.";
  if (error.status === 503) return "현재 OCR 제공자를 사용할 수 없습니다.";
  return "OCR 처리가 실패했습니다. 파일 보안 검증과 서버 상태를 확인해 주세요.";
}

function formatRequestedAt(value?: string | null) {
  if (!value) return "시각 정보 없음";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "시각 정보 없음" : date.toLocaleString("ko-KR");
}

export function BusinessLicenseCard({ license, disabled = false, onChange }: BusinessLicenseCardProps) {
  const fileInputId = "business-license-file";
  const [ocrResult, setOcrResult] = useState<BusinessRegistrationOcrExtraction | null>(null);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrError, setOcrError] = useState("");
  const [numberTouched, setNumberTouched] = useState(false);
  const [representativeTouched, setRepresentativeTouched] = useState(false);
  const [companyTouched, setCompanyTouched] = useState(false);
  const [openingDateTouched, setOpeningDateTouched] = useState(false);
  const [verificationKind, setVerificationKind] = useState<BusinessVerificationKind>("VALIDATE");
  const [verificationResult, setVerificationResult] = useState<BusinessVerificationResult | null>(null);
  const [verificationLoading, setVerificationLoading] = useState(false);
  const [verificationError, setVerificationError] = useState("");
  const [previousResultInvalidated, setPreviousResultInvalidated] = useState(false);

  function handleFieldChange(field: keyof VerificationBusinessLicenseData, value: string) {
    if (verificationResult) {
      setVerificationResult(null);
      setPreviousResultInvalidated(true);
    }
    setVerificationError("");
    onChange({ ...license, [field]: value, confirmationCurrent: false });
  }

  function handleFileChange(preview: Parameters<React.ComponentProps<typeof VerificationFileUpload>["onPreviewChange"]>[0]) {
    setOcrResult(null);
    setOcrError("");
    setVerificationResult(null);
    setPreviousResultInvalidated(true);
    onChange({ ...license, ...preview, fileId: undefined, serverId: undefined, inputRevision: undefined, ocrRevision: undefined, confirmationCurrent: false });
  }

  useEffect(() => {
    if (!license.serverId) return;
    let active = true;
    getLatestBusinessVerification(license.serverId).then((result) => {
      if (!active) return;
      setVerificationResult(result);
      setPreviousResultInvalidated(result.validity === "STALE");
    }).catch((error: unknown) => {
      if (!active) return;
      if (error instanceof ApiError && error.status === 404) return;
      setVerificationError(businessVerificationHttpError(error));
    });
    return () => { active = false; };
  }, [license.serverId]);

  async function loadOcr() {
    if (ocrLoading || disabled) return;
    setOcrLoading(true);
    setOcrError("");
    setOcrResult(null);
    try {
      let fileId = license.fileId;
      if (!fileId && license.file) {
        fileId = await uploadBusinessRegistrationPdf(license.file);
        onChange({ ...license, file: null, fileId, fileName: license.file.name, confirmationCurrent: false });
      }
      if (!fileId) throw new Error("먼저 사업자등록증 PDF를 선택해 주세요.");

      let extraction = await getBusinessRegistrationOcrExtraction(fileId);
      if (extraction.ocr_status !== "SUCCEEDED") {
        try {
          await runBusinessRegistrationOcr(fileId);
        } catch (runError) {
          const current = await getBusinessRegistrationOcrExtraction(fileId).catch(() => null);
          if (current && ["EMPTY", "FAILED"].includes(current.ocr_status)) {
            setOcrResult(current);
            setOcrError(current.ocr_status === "EMPTY" ? "문서에서 OCR 텍스트를 찾지 못했습니다." : ocrErrorMessage(runError));
            return;
          }
          throw runError;
        }
        extraction = await getBusinessRegistrationOcrExtraction(fileId);
      }
      setOcrResult(extraction);
      if (extraction.ocr_status !== "SUCCEEDED") {
        setOcrError(extraction.ocr_status === "EMPTY" ? "문서에서 OCR 텍스트를 찾지 못했습니다." : "OCR 결과가 아직 준비되지 않았습니다. 다시 조회해 주세요.");
      }
    } catch (error) {
      setOcrError(ocrErrorMessage(error));
    } finally {
      setOcrLoading(false);
    }
  }

  async function verifyBusinessInfo() {
    if (verificationLoading || disabled) return;
    setNumberTouched(true);
    setRepresentativeTouched(true);
    setCompanyTouched(true);
    setOpeningDateTouched(true);
    const numberError = validateBusinessRegistrationNumber(license.businessNumber);
    const openingError = validateBusinessOpeningDate(license.openingDate);
    if (numberError || openingError || !license.name.trim() || !license.companyName.trim()) {
      setVerificationError("필수 사업자정보가 부족합니다. 빨간색으로 표시된 사업자번호, 대표자명, 상호와 사업 개시일을 입력해 주세요.");
      return;
    }
    if (!license.fileId || !ocrResult || ocrResult.file_id !== license.fileId || ocrResult.ocr_status !== "SUCCEEDED") {
      setVerificationError("현재 사업자등록증 파일의 OCR 성공 결과를 먼저 확인해 주세요.");
      return;
    }

    setVerificationLoading(true);
    setVerificationError("");
    setVerificationResult(null);
    try {
      const info = await persistConfirmedBusinessInfo({
        id: license.serverId,
        fileId: license.fileId,
        businessNumber: formatBusinessNumber(license.businessNumber),
        representativeName: license.name.trim(),
        companyName: license.companyName.trim(),
        openingDate: license.openingDate,
      });
      onChange({
        ...license,
        serverId: info.id,
        fileId: info.file_id,
        openingDate: info.opening_date ?? license.openingDate,
        inputRevision: info.input_revision,
        ocrRevision: info.ocr_revision,
        confirmationCurrent: info.confirmation_current,
      });
      if (info.ocr_revision !== ocrResult.ocr_revision) {
        setOcrResult(null);
        throw new Error("저장 중 OCR revision이 변경됐습니다. 최신 OCR 후보를 다시 확인해 주세요.");
      }
      const result = await executeBusinessVerification(info.id, info, verificationKind);
      setVerificationResult(result);
      setPreviousResultInvalidated(result.validity === "STALE");
      try {
        setVerificationResult(await getLatestBusinessVerification(info.id));
      } catch {
        // Keep the successful POST response visible if the follow-up read alone fails.
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setOcrResult(null);
        setVerificationResult(null);
        setPreviousResultInvalidated(true);
      }
      setVerificationError(businessVerificationHttpError(error));
    } finally {
      setVerificationLoading(false);
    }
  }

  function applyCandidate(target: "businessNumber" | "name" | "companyName" | "openingDate", candidate: string) {
    handleFieldChange(target, target === "businessNumber" ? formatBusinessNumber(candidate) : candidate);
    if (target === "businessNumber") setNumberTouched(true);
    if (target === "openingDate") setOpeningDateTouched(true);
  }

  const ocrFields = ocrResult?.extracted;
  const suggestedFields = [
    ["사업자등록번호", ocrFields?.business_number, "businessNumber"],
    ["대표자명", ocrFields?.representative_name, "name"],
    ["상호", ocrFields?.company_name, "companyName"],
    ["개업일", ocrFields?.opening_date, "openingDate"],
  ] as const;
  const openingDateError = openingDateTouched ? validateBusinessOpeningDate(license.openingDate) : "";

  return <div className="rounded-lg border border-black/10 bg-white p-6 shadow-sm transition-shadow hover:shadow-md">
    <div className="mb-4 space-y-1">
      <p className="text-[14px] font-medium text-foreground">사업자등록증 <span className="text-red-600">* 필수</span></p>
      <p className="text-[12px] text-muted-foreground">사업자등록증 PDF 원본을 제출해 주세요. 입력 정보는 서류 내용과 확인해 주세요.</p>
    </div>

    <div className="space-y-4">
      <VerificationFileUpload
        disabled={disabled || ocrLoading || verificationLoading}
        file={license.file}
        fileName={license.fileName}
        heightClassName="h-[110px]"
        inputId={fileInputId}
        previewAlt="사업자등록증 PDF 미리보기"
        previewKind={license.previewKind}
        previewUrl={license.previewUrl}
        uploadLabel="클릭하여 사업자등록증 PDF 업로드"
        onPreviewChange={handleFileChange}
      />

      <div className="grid min-w-0 gap-3 md:grid-cols-4">
        <VerificationTextField
          id="business-number"
          label="사업자등록번호"
          value={formatBusinessNumber(license.businessNumber)}
          onChange={(value) => handleFieldChange("businessNumber", formatBusinessNumber(value))}
          placeholder="123-45-67890"
          inputMode="numeric"
          maxLength={12}
          required
          onBlur={() => setNumberTouched(true)}
          error={numberTouched ? validateBusinessRegistrationNumber(license.businessNumber) : undefined}
          helperText="숫자 10자리입니다. 검증 시 국가세무정보 API 입력값으로 사용됩니다."
          disabled={disabled || verificationLoading}
        />
        <VerificationTextField id="business-owner-name" label="대표자명" value={license.name}
          onChange={(value) => handleFieldChange("name", value)} placeholder="대표자명" required maxLength={100}
          onBlur={() => setRepresentativeTouched(true)} error={representativeTouched && !license.name.trim() ? "대표자명을 입력해 주세요." : undefined}
          disabled={disabled || verificationLoading} />
        <VerificationTextField id="business-company-name" label="상호" value={license.companyName}
          onChange={(value) => handleFieldChange("companyName", value)} placeholder="상호" required maxLength={100}
          onBlur={() => setCompanyTouched(true)} error={companyTouched && !license.companyName.trim() ? "상호를 입력해 주세요." : undefined}
          disabled={disabled || verificationLoading} />
        <VerificationTextField id="business-opening-date" label="사업 개시일" type="date" value={license.openingDate}
          onChange={(value) => handleFieldChange("openingDate", value)} max={new Date().toISOString().slice(0, 10)}
          onBlur={() => setOpeningDateTouched(true)} error={openingDateError || undefined}
          helperText="진위확인 요청에 필요한 날짜입니다." required disabled={disabled || verificationLoading} />
      </div>

      <div className="space-y-3 rounded-md border border-slate-200 bg-slate-50 p-3" aria-labelledby="business-ocr-title">
        <p className="text-xs text-amber-800">OCR를 실행하면 PDF가 먼저 서버에 업로드됩니다. 사업자정보 저장 전에 페이지를 떠나거나 파일을 교체해도 서버 파일은 자동 삭제되지 않습니다. OCR revision과 심사 증거를 보존하기 위해 임의 삭제하지 않습니다.</p>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 id="business-ocr-title" className="text-sm font-medium">사업자등록증 OCR 참고 정보</h3>
            <p className="text-xs text-slate-600">OCR 후보는 참고용입니다. 직접 확인하고 선택한 값만 입력 정보에 반영됩니다.</p>
          </div>
          <Button type="button" variant="outline" size="sm" disabled={disabled || ocrLoading || verificationLoading || (!license.fileId && !license.file)} onClick={() => void loadOcr()}>
            {ocrLoading ? "OCR 처리 중…" : ocrResult?.ocr_status === "SUCCEEDED" ? "OCR 결과 다시 조회" : "파일 저장 후 OCR 실행"}
          </Button>
        </div>
        {ocrError && <p role="alert" className="text-sm text-red-600">{ocrError}</p>}
        {ocrResult && <>
          <p role="status" className="text-xs text-slate-600">
            OCR {ocrResult.ocr_status} · revision {ocrResult.ocr_revision} · {ocrResult.extraction_status === "AVAILABLE" ? "후보를 직접 검토해 주세요." : ocrResult.extraction_status === "OCR_NOT_SUCCEEDED" ? "OCR이 완료되지 않아 추출값이 없습니다." : "추출 텍스트를 사용할 수 없습니다."}
          </p>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {suggestedFields.map(([label, field, target]) => <div key={label} className="min-w-0 rounded border bg-white p-2">
              <p className="text-xs font-medium text-slate-600">{label} · {field?.status ?? "MISSING"}</p>
              {(field?.candidates ?? []).length === 0 && <p className="mt-1 text-sm text-slate-500">추출 후보 없음</p>}
              {(field?.candidates ?? []).map((candidate, index) => <div key={`${label}-${index}`} className="mt-2 space-y-1">
                <p className="break-words text-sm">{candidate.value ?? "확인할 수 없는 값"}</p>
                <Button type="button" variant="outline" size="sm" disabled={disabled || !candidate.valid || candidate.value == null || verificationLoading}
                  onClick={() => applyCandidate(target, String(candidate.value))}>선택해 입력</Button>
              </div>)}
            </div>)}
          </div>
        </>}
      </div>

      <section className="space-y-3 rounded-md border border-indigo-100 bg-indigo-50/40 p-3" aria-labelledby="business-verification-title">
        <div>
          <h3 id="business-verification-title" className="text-sm font-semibold">국세청 사업자정보 확인</h3>
          <p className="mt-1 text-xs leading-5 text-slate-600">OCR 후보를 검토하고 입력 정보를 확인한 뒤 요청하세요. 국세청 조회는 사업자 상태/입력 정보만 확인하며 PDF 원본의 위·변조를 판정하지 않습니다.</p>
        </div>
        <label className="block max-w-sm space-y-1 text-sm">
          <span className="font-medium">확인 종류</span>
          <select className="w-full rounded-md border bg-white px-3 py-2" value={verificationKind} disabled={disabled || verificationLoading}
            onChange={(event) => setVerificationKind(event.target.value as BusinessVerificationKind)}>
            <option value="VALIDATE">입력 정보 진위확인 (/validate)</option>
            <option value="STATUS">사업자 상태조회 (/status)</option>
          </select>
        </label>
        <p className="text-xs text-slate-600">{verificationKind === "VALIDATE" ? "사업자번호·개업일·대표자명·상호를 국세청 정보와 대조합니다." : "사업자번호로 계속·휴업·폐업 등 등록 상태를 조회합니다."}</p>
        {!license.fileId || ocrResult?.ocr_status !== "SUCCEEDED" ? <p className="text-xs text-amber-700">현재 파일의 OCR 성공 결과를 확인한 뒤 검증을 진행할 수 있습니다.</p> : null}
        <Button type="button" disabled={disabled || verificationLoading || ocrLoading || !license.fileId || ocrResult?.ocr_status !== "SUCCEEDED"}
          onClick={() => void verifyBusinessInfo()}>
          {verificationLoading ? "사업자정보 저장 및 확인 중…" : "입력 정보 저장 후 국세청 확인"}
        </Button>
        {verificationError && <p role="alert" className="text-sm text-red-600">{verificationError}</p>}
        {previousResultInvalidated && !verificationResult && <p role="status" className="text-sm text-amber-700">입력 정보가 수정되어 이전 검증 결과는 더 이상 현재 결과로 표시하지 않습니다. 다시 검증해 주세요.</p>}
        {verificationResult && <div className={`space-y-1 rounded border bg-white p-3 text-sm ${verificationResult.validity === "STALE" || verificationResult.failure !== "NONE" ? "border-amber-300" : "border-slate-200"}`}>
          <p className="font-semibold">{describeBusinessVerification(verificationResult)}</p>
          <p className="text-xs text-slate-600">처리 상태 {verificationResult.execution_status} · 검증 종류 {verificationResult.kind} · 결과 유효성 {verificationResult.validity}</p>
          <p className="text-xs text-slate-600">요청 {formatRequestedAt(verificationResult.requested_at)}{verificationResult.completed_at ? ` · 완료 ${formatRequestedAt(verificationResult.completed_at)}` : ""}</p>
          <p className="text-xs text-slate-600">문서 fileId {verificationResult.file_id} · OCR revision {verificationResult.ocr_revision} · 입력 revision {verificationResult.input_revision}</p>
          {verificationResult.status_lookup_performed && <p className="text-xs text-slate-600">입력 확인이 되지 않아 사업자 상태조회도 수행된 응답입니다.</p>}
          <p className="text-xs text-slate-500">결과는 국세청 API 응답의 해석이며 전문가 인증 승인/반려나 문서 진위 판정이 아닙니다.</p>
        </div>}
      </section>
    </div>
  </div>;
}
