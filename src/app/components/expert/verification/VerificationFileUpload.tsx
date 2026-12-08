import { useState, type ChangeEvent, type DragEvent } from "react";
import { FileText, Upload } from "lucide-react";

import { cn } from "../../ui/utils";
import { createFilePreview } from "./filePreview";
import type {
  VerificationFilePreview,
  VerificationPreviewKind,
} from "./filePreview";

const ACCEPTED_VERIFICATION_FILE_TYPES =
  "application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png";
const ACCEPTED_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
]);
const ACCEPTED_FILE_EXTENSIONS = [".pdf", ".jpg", ".jpeg", ".png"];

interface VerificationFileUploadProps {
  disabled?: boolean;
  file?: File | null;
  fileName: string;
  /** Applies to the file preview; the empty drop zone grows with its instructions. */
  heightClassName?: string;
  inputId: string;
  previewAlt: string;
  previewKind: VerificationPreviewKind | null;
  previewUrl: string;
  uploadLabel: string;
  onPreviewChange: (preview: VerificationFilePreview) => void;
}

export function VerificationFileUpload({
  disabled = false,
  file,
  fileName,
  heightClassName = "h-[220px]",
  inputId,
  previewAlt,
  previewKind,
  previewUrl,
  uploadLabel,
  onPreviewChange,
}: VerificationFileUploadProps) {
  const hasPreview = Boolean(previewKind);
  const [dragActive, setDragActive] = useState(false);
  const [fileError, setFileError] = useState("");

  const handleFileUpload = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    handleSelectedFile(file);
  };

  const handleSelectedFile = (file?: File) => {
    if (!file) return;

    if (!isAcceptedVerificationFile(file)) {
      setFileError("PDF, JPG, PNG 파일만 업로드할 수 있습니다.");
      return;
    }
    if (file.size === 0 || file.size > 10 * 1024 * 1024) {
      setFileError('비어 있지 않은 10 MiB 이하의 파일을 선택해 주세요.');
      return;
    }

    setFileError("");
    onPreviewChange(createFilePreview(file));
  };

  const handleDragEnter = (event: DragEvent<HTMLDivElement>) => {
    if (disabled) return;

    event.preventDefault();
    event.stopPropagation();
    setDragActive(true);
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (disabled) return;

    event.preventDefault();
    event.stopPropagation();
    setDragActive(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    if (disabled) return;

    event.preventDefault();
    event.stopPropagation();
    setDragActive(false);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    if (disabled) return;

    event.preventDefault();
    event.stopPropagation();
    setDragActive(false);
    handleSelectedFile(event.dataTransfer.files?.[0]);
  };

  return (
    <div
      className={cn(
        "relative min-w-0 overflow-hidden rounded-lg bg-gray-50 transition-shadow focus-within:ring-2 focus-within:ring-blue-500 focus-within:ring-offset-2",
        dragActive ? "ring-2 ring-blue-500 ring-offset-2" : "",
      )}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {dragActive ? (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-blue-50/90 px-4 py-6 text-center text-[14px] font-medium leading-relaxed text-blue-700">
          파일을 놓아 업로드
        </div>
      ) : null}

      {previewKind === "image" ? (
        <div className={`${heightClassName} border border-black/5 bg-gray-100`}>
          <img
            src={previewUrl}
            alt={previewAlt}
            className="h-full w-full object-contain"
          />
        </div>
      ) : null}

      {previewKind === "pdf" ? (
        <div
          className={`${heightClassName} overflow-hidden border border-black/5 bg-gray-100`}
        >
          <iframe
            src={previewUrl}
            sandbox=""
            title={`${fileName} 미리보기`}
            className="h-full w-full"
          />
        </div>
      ) : null}

      {previewKind === "file" ? (
        <div
          className={`flex ${heightClassName} flex-col items-center justify-center gap-3 border border-black/5 bg-gray-100 px-6 text-center`}
        >
          <FileText className="h-8 w-8 text-muted-foreground" />
          <p className="break-all text-[14px] text-gray-600">{fileName}</p>
        </div>
      ) : null}

      {hasPreview ? (
        <div className="mt-2 flex items-center justify-between gap-3">
          <p className="truncate text-[12px] text-muted-foreground">
            {fileName}{file && ` · ${new Intl.NumberFormat('ko-KR').format(file.size)} B`}
          </p>
          <label
            htmlFor={inputId}
            className={`shrink-0 rounded-md border border-black/10 px-2 py-1 text-[12px] text-gray-600 transition-colors hover:bg-gray-50 ${
              disabled ? "pointer-events-none opacity-50" : "cursor-pointer"
            }`}
          >
            파일 변경
          </label>
        </div>
      ) : (
        <label
          htmlFor={inputId}
          className={`flex min-h-[192px] w-full flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed border-black/15 bg-white px-4 py-6 text-center transition-colors hover:border-blue-600 hover:bg-blue-50 sm:min-h-[208px] sm:px-6 sm:py-8 ${
            disabled ? "pointer-events-none opacity-50" : "cursor-pointer"
          }`}
        >
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600" aria-hidden="true">
            <Upload className="h-6 w-6" />
          </span>
          <span className="min-w-0 max-w-full space-y-1 break-keep [overflow-wrap:anywhere]">
            <span className="block text-[14px] font-medium leading-6 text-gray-700">{uploadLabel}</span>
            <span className="block text-[12px] font-normal leading-5 text-gray-500">또는 파일을 이 영역으로 드래그</span>
            <span className="block text-[12px] font-normal leading-5 text-gray-500">PDF · JPG · PNG</span>
          </span>
        </label>
      )}

      {fileError ? (
        <p className="mt-2 text-[12px] font-medium text-red-600">
          {fileError}
        </p>
      ) : null}

      <input
        id={inputId}
        type="file"
        accept={ACCEPTED_VERIFICATION_FILE_TYPES}
        onChange={handleFileUpload}
        disabled={disabled}
        className="sr-only"
      />
    </div>
  );
}

function isAcceptedVerificationFile(file: File) {
  const fileName = file.name.toLowerCase();

  return (
    ACCEPTED_MIME_TYPES.has(file.type) ||
    ACCEPTED_FILE_EXTENSIONS.some((extension) => fileName.endsWith(extension))
  );
}
