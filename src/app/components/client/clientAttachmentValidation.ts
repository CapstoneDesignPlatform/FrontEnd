const MAX_CLIENT_FILE_BYTES = 10 * 1024 * 1024;

export function getClientAttachmentError(file: Pick<File, "name" | "type" | "size">) {
  const name = file.name.toLowerCase();
  const extensionType = name.endsWith(".pdf") ? "application/pdf"
    : name.endsWith(".jpg") || name.endsWith(".jpeg") ? "image/jpeg"
    : name.endsWith(".png") ? "image/png" : null;
  if (!extensionType) return "PDF, JPG, JPEG, PNG 파일만 첨부할 수 있습니다.";
  const mime = file.type.toLowerCase();
  if (mime && mime !== "application/octet-stream" && mime !== extensionType && !(extensionType === "image/jpeg" && mime === "image/jpg")) {
    return "파일 확장자와 형식이 일치하지 않습니다.";
  }
  if (file.size === 0 || file.size > 10 * 1024 * 1024) return "비어 있지 않은 10 MiB 이하의 파일을 선택해 주세요.";
  return "";
}
