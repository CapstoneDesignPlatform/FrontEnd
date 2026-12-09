import { useState } from "react";
import { X } from "lucide-react";

import { VerificationFileUpload } from "./VerificationFileUpload";
import {
  VerificationSelectField,
  VerificationTextField,
} from "./VerificationFields";
import type { VerificationCertificateData } from "./types";
import { CERTIFICATE_TYPE_OPTIONS } from "./verificationConstants";
import { validateCertificateExpiryDate, validateCertificateIssueDate } from "./verificationFieldValidation";

interface CertificateCardProps {
  certificate: VerificationCertificateData;
  certificateTypeOptions?: string[];
  disabled?: boolean;
  isPrimary?: boolean;
  onChange: (data: VerificationCertificateData) => void;
  onDelete?: () => void;
}

export function CertificateCard({
  certificate,
  certificateTypeOptions = CERTIFICATE_TYPE_OPTIONS,
  disabled = false,
  isPrimary = false,
  onChange,
  onDelete,
}: CertificateCardProps) {
  const fieldIdPrefix = `certificate-${certificate.id}`;
  const fileInputId = `${fieldIdPrefix}-file`;
  const [issueDateTouched, setIssueDateTouched] = useState(false);
  const [expiryDateTouched, setExpiryDateTouched] = useState(false);
  const today = new Date().toISOString().slice(0, 10);

  const handleFieldChange = (
    field: keyof VerificationCertificateData,
    value: string,
  ) => {
    onChange({
      ...certificate,
      [field]: value,
    });
  };

  return (
    <div className="relative h-full rounded-lg border border-black/10 bg-white p-6 shadow-sm transition-shadow hover:shadow-md">
      {onDelete ? (
        <button
          type="button"
          onClick={onDelete}
          disabled={disabled}
          aria-label="등록증 삭제"
          className="absolute right-4 top-4 z-10 rounded-full p-2 text-muted-foreground transition-colors hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <X className="h-4 w-4" />
        </button>
      ) : null}

      <div className="mb-4 flex items-center justify-between">
        <div className="space-y-1">
          <p className="text-[14px] font-medium text-foreground">
            {isPrimary ? "등록증" : "추가 등록증"}
          </p>
          <p className="text-[12px] text-muted-foreground">
            PDF 파일만 업로드할 수 있습니다. 등록번호와 발급 정보를 서류와 동일하게 입력해 주세요.
          </p>
        </div>
        {isPrimary ? (
          <span className="rounded-full bg-blue-50 px-3 py-1 text-[12px] font-medium text-blue-700">
            신청 기준
          </span>
        ) : null}
      </div>

      <div className="space-y-4">
        <VerificationFileUpload
          disabled={disabled}
          file={certificate.file}
          fileName={certificate.fileName}
          heightClassName="h-[110px]"
          inputId={fileInputId}
          previewAlt="등록증 미리보기"
          previewKind={certificate.previewKind}
          previewUrl={certificate.previewUrl}
          uploadLabel="클릭하여 등록증 업로드"
          onPreviewChange={(preview) =>
            onChange({
              ...certificate,
              ...preview,
              fileId: undefined,
            })
          }
        />

        <div className="space-y-3">
          <VerificationSelectField
            id={`${fieldIdPrefix}-type`}
            label="자격증 종류"
            value={certificate.type}
            onChange={(value) => handleFieldChange("type", value)}
            options={certificateTypeOptions}
            placeholder="자격증 종류 선택"
            required={isPrimary}
            disabled={disabled}
          />

          <div className="grid gap-3 md:grid-cols-3">
            <VerificationTextField
              id={`${fieldIdPrefix}-number`}
              label="등록번호"
              value={certificate.number}
              onChange={(value) => handleFieldChange("number", value)}
              placeholder="등록번호"
              required={isPrimary}
              maxLength={100}
              helperText="등록증에 표시된 번호를 그대로 입력해 주세요."
              disabled={disabled}
            />

            <VerificationTextField
              id={`${fieldIdPrefix}-issue-date`}
              label="발급일"
              type="date"
              value={certificate.issueDate}
              onChange={(value) => handleFieldChange("issueDate", value)}
              max={today}
              onBlur={() => setIssueDateTouched(true)}
              error={issueDateTouched ? validateCertificateIssueDate(certificate.issueDate, today) : undefined}
              helperText="등록증의 발급일을 선택해 주세요."
              required={isPrimary}
              disabled={disabled}
            />

            <VerificationTextField
              id={`${fieldIdPrefix}-expiry-date`}
              label="유효기간"
              type="date"
              value={certificate.expiryDate}
              onChange={(value) => handleFieldChange("expiryDate", value)}
              min={certificate.issueDate || undefined}
              onBlur={() => setExpiryDateTouched(true)}
              error={expiryDateTouched ? validateCertificateExpiryDate(certificate.issueDate, certificate.expiryDate) : undefined}
              helperText="유효기간을 입력해 주세요. 현재 백엔드 계약상 만료일은 필수입니다."
              required={isPrimary}
              disabled={disabled}
            />
          </div>

          <VerificationTextField
            id={`${fieldIdPrefix}-name`}
            label="성명"
            value={certificate.name}
            onChange={(value) => handleFieldChange("name", value)}
            placeholder="성명"
            maxLength={100}
            disabled={disabled}
          />
        </div>
      </div>
    </div>
  );
}
