import { useRef, useState, type ChangeEvent } from "react";
import { Download, FilePlus2, Trash2 } from "lucide-react";
import { ApiError } from "../../../api/apiClient";
import { clientAnnouncementFilesApi, type ClientAnnouncementFile } from "../../../api/clientAnnouncementFiles";
import { Button } from "../ui/button";
import { getClientAttachmentError } from "./clientAttachmentValidation";

const MAX_FILES = 5;

function fileErrorMessage(error: unknown) {
  if (!(error instanceof ApiError)) return error instanceof Error ? error.message : "파일 요청을 처리하지 못했습니다.";
  if (error.status === 401) return "로그인이 만료되었습니다. 다시 로그인해 주세요.";
  if (error.status === 403) return "이 파일을 처리할 권한이 없습니다.";
  if (error.status === 404) return "파일을 찾을 수 없습니다. 목록을 새로고침해 주세요.";
  if (error.status === 409) return "이미 의뢰에 연결된 파일은 삭제할 수 없습니다.";
  if (error.status === 413) return "파일은 10 MiB 이하로 첨부해 주세요.";
  if (error.status === 400 || error.status === 415 || error.status === 422) return "파일 형식 또는 보안 검증에 실패했습니다.";
  return "서버에서 파일을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.";
}

export function ClientAnnouncementAttachments({
  files,
  onChange,
  onBusyChange,
}: {
  files: ClientAnnouncementFile[];
  onChange: (files: ClientAnnouncementFile[]) => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function addFiles(event: ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!selected.length || busyRef.current) return;
    if (files.length + selected.length > MAX_FILES) {
      setError(`의뢰 파일은 최대 ${MAX_FILES}개까지 첨부할 수 있습니다.`);
      return;
    }
    for (const file of selected) {
      const validationError = getClientAttachmentError(file);
      if (validationError) { setError(validationError); return; }
    }

    busyRef.current = true;
    setBusy(true);
    onBusyChange?.(true);
    setError("");
    try {
      let current = files;
      for (const file of selected) {
        const response = await clientAnnouncementFilesApi.upload(file);
        if (!Number.isSafeInteger(response.fileId) || response.fileId <= 0) throw new Error("파일 ID 응답을 확인할 수 없습니다.");
        current = [...current, response];
        onChange(current);
      }
    } catch (uploadError) {
      setError(fileErrorMessage(uploadError));
    } finally {
      busyRef.current = false;
      setBusy(false);
      onBusyChange?.(false);
    }
  }

  async function removeFile(file: ClientAnnouncementFile) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    onBusyChange?.(true);
    setError("");
    try {
      await clientAnnouncementFilesApi.delete(file.fileId);
      onChange(files.filter((current) => current.fileId !== file.fileId));
    } catch (deleteError) {
      setError(fileErrorMessage(deleteError));
    } finally {
      busyRef.current = false;
      setBusy(false);
      onBusyChange?.(false);
    }
  }

  async function downloadFile(file: ClientAnnouncementFile) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    onBusyChange?.(true);
    setError("");
    try {
      const blob = await clientAnnouncementFilesApi.download(file.fileId);
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = file.fileName;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (downloadError) {
      setError(fileErrorMessage(downloadError));
    } finally {
      busyRef.current = false;
      setBusy(false);
      onBusyChange?.(false);
    }
  }

  return <section className="space-y-3 rounded-lg border border-blue-100 bg-blue-50/50 p-4" aria-labelledby="client-attachments-title">
    <div>
      <h3 id="client-attachments-title" className="text-sm font-semibold text-slate-900">의뢰 첨부파일 <span className="font-normal text-slate-500">(선택)</span></h3>
      <p className="mt-1 text-xs leading-5 text-slate-600">파일당 10 MiB 이하, 최대 5개입니다. PDF, JPG, PNG를 첨부할 수 있으며 의뢰 등록 시 함께 연결됩니다.</p>
    </div>
    <input ref={inputRef} className="sr-only" type="file" multiple accept="application/pdf,.pdf,image/jpeg,.jpg,.jpeg,image/png,.png" onChange={(event) => void addFiles(event)} disabled={busy || files.length >= MAX_FILES} />
    <Button type="button" variant="outline" size="sm" disabled={busy || files.length >= MAX_FILES} onClick={() => inputRef.current?.click()}>
      <FilePlus2 aria-hidden="true" /> {busy ? "파일 처리 중..." : "파일 추가"}
    </Button>
    {files.length > 0 && <ul className="space-y-2" aria-label="선택한 첨부파일">
      {files.map((file) => <li key={file.fileId} className="flex min-w-0 items-center gap-2 rounded-md border bg-white p-2 text-sm">
        <span className="min-w-0 flex-1 truncate" title={file.fileName}>{file.fileName} <span className="text-xs text-slate-500">({(file.size / 1024 / 1024).toFixed(2)} MiB)</span></span>
        <Button type="button" variant="ghost" size="icon" aria-label={`${file.fileName} 다운로드`} disabled={busy} onClick={() => void downloadFile(file)}><Download aria-hidden="true" /></Button>
        <Button type="button" variant="ghost" size="icon" aria-label={`${file.fileName} 삭제`} disabled={busy} onClick={() => void removeFile(file)}><Trash2 aria-hidden="true" /></Button>
      </li>)}
    </ul>}
    {error && <p role="alert" className="text-sm font-medium text-red-600">{error}</p>}
  </section>;
}
