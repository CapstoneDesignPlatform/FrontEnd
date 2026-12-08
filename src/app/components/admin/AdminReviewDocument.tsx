import { useEffect, useRef, useState } from "react";
import { downloadReviewDocument, type AdminExpertDetail, type ReviewDocumentType } from "../../../api/admin/expertApi";
import { adminExpertRequestStatus, reviewVersionIsCurrent } from "../../../api/admin/adminReview";
import { Button } from "../ui/button";

export function AdminReviewDocument({ detail, fileId, onAccess, onConflict, onConfirm, disabled }: {
  detail: AdminExpertDetail;
  fileId: number;
  onAccess: () => void;
  onConflict: () => void;
  onConfirm?: (fileId: number, confirmed: boolean) => void;
  disabled?: boolean;
}) {
  const request = useRef<AbortController | null>(null);
  const objectUrl = useRef("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [file, setFile] = useState<{ url: string; mime: ReviewDocumentType; filename: string } | null>(null);
  const [previewed, setPreviewed] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  useEffect(() => () => {
    request.current?.abort();
    request.current = null;
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = "";
  }, []);

  async function open() {
    if (request.current || disabled) return;
    const active = new AbortController();
    request.current = active;
    setLoading(true);
    setError("");
    try {
      const document = await downloadReviewDocument(detail, fileId, active.signal);
      if (active.signal.aborted) return;
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
      objectUrl.current = URL.createObjectURL(document.blob);
      setFile({ url: objectUrl.current, mime: document.mime, filename: document.filename });
      onAccess();
    } catch (reason) {
      if (active.signal.aborted) return;
      switch (adminExpertRequestStatus(reason)) {
        case 401: setError("관리자 로그인이 만료되었습니다. 다시 로그인해 주세요."); break;
        case 403: setError("이 서류를 열람할 관리자 권한이 없습니다."); break;
        case 404: setError("현재 제출본에서 이 파일을 찾을 수 없습니다."); break;
        case 409: onConflict(); break;
        default: setError("파일을 열람하지 못했습니다. 다시 시도해 주세요.");
      }
    } finally {
      if (request.current === active) {
        request.current = null;
        setLoading(false);
      }
    }
  }

  if (!reviewVersionIsCurrent(detail)) return <p className="text-xs text-slate-500">열람 가능한 현재 제출본이 없습니다.</p>;

  return <div className="mt-2 space-y-2">
    {!file && <Button type="button" size="sm" variant="outline" disabled={loading || disabled} onClick={() => void open()}>
      {loading ? "원본 불러오는 중…" : "원본 열람"}
    </Button>}
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {file && <>
      <p className="break-all text-xs text-slate-600">{file.filename}</p>
      {file.mime !== "application/pdf" && <img src={file.url} alt={file.filename}
        className="max-h-56 max-w-full rounded border object-contain" onLoad={() => setPreviewed(true)} />}
      <div className="flex flex-wrap gap-2">
        <Button asChild size="sm" variant="outline"><a href={file.url} target="_blank" rel="noopener noreferrer"
          onClick={() => setPreviewed(true)}>{file.mime === "application/pdf" ? "PDF 미리보기" : "이미지 새 탭에서 열기"}</a></Button>
        <Button asChild size="sm" variant="outline"><a href={file.url} download={file.filename}>다운로드</a></Button>
      </div>
      {onConfirm && <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={confirmed} disabled={!previewed || disabled} onChange={event => {
          const checked = event.target.checked;
          setConfirmed(checked);
          onConfirm(fileId, checked);
        }} />
        원본 내용을 확인했습니다.
      </label>}
    </>}
  </div>;
}
