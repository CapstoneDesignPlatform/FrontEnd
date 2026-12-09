export const MAX_EXPERT_VERIFICATION_FILE_BYTES = 10 * 1024 * 1024;

export function getExpertVerificationFileError(file: Pick<File, "name" | "type" | "size">) {
  if (!file.name.toLowerCase().endsWith(".pdf") || file.type.toLowerCase() !== "application/pdf") {
    return "PDF 파일만 업로드할 수 있습니다. 파일 확장자와 형식을 확인해 주세요.";
  }
  if (file.size <= 0 || file.size > MAX_EXPERT_VERIFICATION_FILE_BYTES) {
    return "비어 있지 않은 10 MiB 이하의 PDF를 선택해 주세요.";
  }
  return "";
}
