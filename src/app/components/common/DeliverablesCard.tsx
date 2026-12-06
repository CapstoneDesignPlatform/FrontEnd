import { CheckCircle2, CircleAlert, CloudUpload, Download, FileText, FolderOpen, History, MessageSquare, X } from 'lucide-react';
import { useId, useMemo, useRef, useState } from 'react';
import { ApiError } from '../../../api/apiClient';
import { categories, deliverablesApi, reviewLabels, type Revision, type Viewer } from '../../../api/deliverables';
import { useAsyncData } from '../../hooks/useAsyncData';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { Button } from '../ui/button';
import { Badge } from '../ui/badge';
import { Textarea } from '../ui/textarea';

type Props = {
  code: string;
  viewer: Viewer;
  step: number;
  completionNote?: string | null;
  completedAt?: string | null;
  reload: () => void;
};
const limit = 50 * 1024 * 1024;
function validate(files: File[]) {
  if (!files.length || files.length > 10) throw new Error('파일을 1개 이상 10개 이하로 선택해 주세요.');
  if (files.some(f => !f.size)) throw new Error('빈 파일은 등록할 수 없습니다.');
  if (files.reduce((n, f) => n + f.size, 0) > limit) throw new Error('파일 합계는 50 MB까지 가능합니다.');
}

function ReplaceFile({ revision, onSubmit }: { revision: boolean; onSubmit: (file: File) => void }) {
  const picker = useRef<HTMLInputElement>(null);
  const [selected, setSelected] = useState<File | null>(null);
  const [error, setError] = useState('');
  return <div className="space-y-2">
    <input ref={picker} type="file" hidden onChange={event => {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (!file) return;
      try {
        validate([file]);
        setSelected(file);
        setError('');
      } catch (cause) {
        setSelected(null);
        setError((cause as Error).message);
      }
    }} />
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" variant={revision && !selected ? 'default' : 'outline'} onClick={() => picker.current?.click()}>
        <FolderOpen aria-hidden="true" />{selected ? '다른 파일 선택' : revision ? '수정본 파일 선택' : '교체할 파일 선택'}
      </Button>
      {selected && <span className="min-w-0 break-all text-sm font-medium">{selected.name}</span>}
    </div>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {selected && <div className="flex flex-wrap gap-2">
      <Button onClick={() => onSubmit(selected)}><CloudUpload aria-hidden="true" />{revision ? '수정본 제출' : '초안 교체'}</Button>
      <Button variant="ghost" onClick={() => setSelected(null)}>취소</Button>
    </div>}
  </div>;
}

export function DeliverablesCard(props: Props) {
  if (props.step < 4 || props.step > 6) return null;
  if (props.step === 4 && props.viewer !== 'expert') return <Card><CardHeader><CardTitle>서비스 결과물</CardTitle></CardHeader><CardContent>전문가가 진단 중입니다. 제출이 완료되면 이곳에서 결과물을 검토할 수 있습니다.</CardContent></Card>;
  return <FilePanel key={props.code + props.viewer + props.step} {...props} />;
}

function FilePanel({ code, viewer, step, completionNote, completedAt, reload }: Props) {
  const api = useMemo(() => deliverablesApi(code, viewer), [code, viewer]);
  const { data, error, isLoading, reload: refresh } = useAsyncData(api.list);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [feedback, setFeedback] = useState('');
  const [notice, setNotice] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [types, setTypes] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [editing, setEditing] = useState<number | null>(null);
  const [message, setMessage] = useState('');
  const [history, setHistory] = useState<{id: number; entries: Revision[]} | null>(null);
  const expert = viewer === 'expert';
  const drafting = expert && step === 4;
  const receiptHintId = useId();
  const pendingFiles = data?.filter(file => file.review_status !== 'PENDING_REVIEW') ?? [];
  const receiptBlocked = !data?.length || pendingFiles.length > 0;
  async function run(action: () => Promise<unknown>, after?: () => void) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setNotice('');
    setFeedback('');
    try { await action(); after?.(); }
    catch (e) {
      setFeedback(e instanceof Error ? e.message : '요청을 처리하지 못했습니다.');
      if (e instanceof ApiError && e.status === 409) refresh();
    } finally { lock.current = false; setBusy(false); }
  }
  const picker = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  function addFiles(chosen: File[]) {
    if (!chosen.length || lock.current) return;
    const next = [...files, ...chosen];
    try {
      validate(next);
      setFiles(next);
      setFeedback('');
    } catch (err) {
      setFeedback((err as Error).message);
    }
  }
  function upload() {
    return run(async () => {
      validate(files);
      const body = new FormData();
      files.forEach(file => body.append('files', file));
      await api.upload(body, files.map((_, i) => types[i] || 'OTHER'));
      setFiles([]);
      setTypes([]);
      refresh();
    });
  }
  const visibleFiles = expert && step === 5
    ? data?.slice().sort((a, b) => Number(b.review_status === 'REVISION_REQUESTED') - Number(a.review_status === 'REVISION_REQUESTED'))
    : data;
  return <Card className="registration-theme min-w-0"><CardHeader><CardTitle>서비스 결과물</CardTitle></CardHeader><CardContent className="space-y-4">
    {!expert && step >= 5 && typeof completionNote === 'string' && completionNote.trim() && <section aria-label="전문가 제출 코멘트" className="rounded-xl border border-blue-100 bg-blue-50/60 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-blue-900"><MessageSquare aria-hidden="true" className="size-4" />전문가 제출 코멘트</h3>
        {completedAt && <time dateTime={completedAt} className="text-xs text-slate-600">{completedAt.replace('T', ' ').slice(0, 16)}</time>}
      </div>
      <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-800">{completionNote}</p>
    </section>}
    {notice && <p role="status" className="flex items-center gap-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800"><CheckCircle2 className="size-4 shrink-0" />{notice}</p>}
    {feedback && <p role="alert" className="text-sm text-red-700">{feedback} <Button variant="link" onClick={reload}>진행 상태 새로고침</Button></p>}
    {isLoading && <p role="status">결과물을 불러오는 중입니다.</p>}
    {error && <p role="alert">{error.message} <Button variant="outline" onClick={refresh}>다시 조회</Button></p>}
    {data && <fieldset disabled={busy || isLoading} className="min-w-0 space-y-4">
      {!data.length && <p className="text-sm text-slate-500">등록된 결과물이 없습니다.</p>}
      {visibleFiles?.map(file => <article key={file.id} className={`min-w-0 space-y-4 rounded-xl border p-4 sm:p-5 ${file.review_status === 'REVISION_REQUESTED' ? 'border-amber-300 bg-amber-50/30' : 'border-slate-200 bg-white'}`}>
        <div className="flex items-start gap-3">
          <div className="rounded-lg bg-slate-100 p-2.5 text-slate-600"><FileText aria-hidden="true" className="size-5" /></div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2"><strong className="break-all text-slate-900">{file.original_name}</strong>
              <Badge variant="outline" className={{
                REVISION_REQUESTED: 'border-amber-200 bg-amber-100 text-amber-900',
                PENDING_REVIEW: 'border-blue-200 bg-blue-50 text-blue-800',
                ACCEPTED: 'border-emerald-200 bg-emerald-50 text-emerald-800',
                DRAFT: '', SUPERSEDED: '', WITHDRAWN: '',
              }[file.review_status]}>{reviewLabels[file.review_status]}</Badge></div>
            <p className="mt-1 text-sm text-slate-600">{categories[file.document_type]} · 버전 {file.revision_no} · {Math.ceil(file.size / 1024).toLocaleString()} KB</p>
          </div>
        </div>
        {file.latest_revision_request && <div className="rounded-lg border-l-4 border-amber-400 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <p className="font-semibold">의뢰인 수정 요청</p>
          <p className="mt-1 whitespace-pre-wrap break-words">{file.latest_revision_request.message}</p>
        </div>}
        {((drafting && file.review_status === 'DRAFT') || (expert && step === 5 && file.review_status === 'REVISION_REQUESTED')) &&
          <ReplaceFile revision={!drafting} onSubmit={replacement => run(async () => {
            const body = new FormData();
            body.append('file', replacement);
            await api.replace(file.id, body);
          }, () => {
            setNotice(drafting ? '초안을 교체했습니다.' : '수정본을 제출했습니다. 의뢰인이 새 버전을 검토할 수 있습니다.');
            refresh();
          })} />}
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3">
          <Button variant="outline" onClick={() => run(() => api.download(file))}><Download aria-hidden="true" />다운로드</Button>
          {expert && step >= 5 && <Button variant="outline" aria-expanded={history?.id === file.id} onClick={() => run(async () => setHistory(history?.id === file.id ? null : { id: file.id, entries: await api.history(file.id) }))}><History aria-hidden="true" />수정 요청 이력</Button>}
          {drafting && file.review_status === 'DRAFT' && <Button variant="outline" size="sm" onClick={() => run(() => api.withdraw(file.id), refresh)}>초안 철회</Button>}
          {!expert && step === 5 && file.review_status === 'PENDING_REVIEW' && <Button variant="outline" size="sm" onClick={() => { setEditing(editing === file.id ? null : file.id); setMessage(''); }} aria-expanded={editing === file.id}><MessageSquare aria-hidden="true" />{editing === file.id ? '작성 닫기' : '수정 요청'}</Button>}
        </div>
        {editing === file.id && file.review_status === 'PENDING_REVIEW' && <div className="space-y-2 rounded-lg bg-slate-50 p-3"><label className="block text-sm font-semibold" htmlFor={'revision-' + file.id}>수정 요청 내용</label><Textarea id={'revision-' + file.id} autoFocus aria-label="수정 요청 내용" placeholder="수정할 부분을 알려 주세요." maxLength={1000} value={message} onChange={e => setMessage(e.target.value)} /><Button disabled={!message.trim()} onClick={() => run(() => api.reject(file.id, message.trim()), () => { setEditing(null); setNotice('전문가에게 수정 요청을 남겼습니다.'); refresh(); })}>수정 요청 보내기</Button></div>}
        {history?.id === file.id && <div className="rounded-md bg-slate-50 p-3 text-sm">{history.entries.length ? history.entries.map(entry => <div key={entry.id} className="py-1"><p>{entry.requested_at.replace('T', ' ')} · {{ OPEN: '요청됨', RESUBMITTED: '재제출됨', RESOLVED: '해결됨' }[entry.status]}</p><p className="whitespace-pre-wrap break-words">{entry.message}</p></div>) : '수정 요청 이력이 없습니다.'}</div>}
      </article>)}
      {drafting && <>
        <section aria-label="초안 파일 등록" className="space-y-3">
          <input ref={picker} type="file" multiple hidden onChange={event => {
            addFiles(Array.from(event.target.files ?? []));
            event.target.value = '';
          }} />
          <button type="button" onClick={() => picker.current?.click()}
            onDragOver={event => { event.preventDefault(); setDragging(true); }}
            onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false); }}
            onDrop={event => {
              event.preventDefault();
              setDragging(false);
              addFiles(Array.from(event.dataTransfer.files));
            }}
            className={`group flex w-full flex-col items-center gap-3 rounded-xl border-2 border-dashed px-5 py-6 text-center transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 sm:flex-row sm:gap-4 sm:text-left ${dragging ? 'border-blue-500 bg-blue-100' : 'border-blue-200 bg-blue-50/50 hover:border-blue-400 hover:bg-blue-50'}`}>
            <span className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-blue-100 bg-white text-blue-600 shadow-sm"><CloudUpload aria-hidden="true" className="size-6" /></span>
            <span className="flex-1"><span className="block font-semibold text-slate-900">초안 파일 업로드</span>
              <span className="mt-1 block text-sm text-slate-600">파일을 끌어다 놓거나 선택하세요.</span>
              <span className="mt-1 block text-xs text-slate-500">한 번에 최대 10개 · 합계 50 MB</span>
            </span>
            <span className="inline-flex items-center gap-2 rounded-md border border-blue-200 bg-white px-3 py-2 text-sm font-medium text-blue-700"><FolderOpen aria-hidden="true" className="size-4" />파일 선택</span>
          </button>
          {!!files.length && <div className="overflow-hidden rounded-xl border">
            <div className="flex items-center justify-between border-b bg-slate-50 px-4 py-2 text-sm font-medium">선택한 파일 {files.length}개
              <Button size="sm" variant="ghost" onClick={() => { setFiles([]); setTypes([]); }}>전체 해제</Button>
            </div>
            <ul className="divide-y">{files.map((file, i) => <li key={i} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <FileText aria-hidden="true" className="size-5 shrink-0 text-slate-500" />
              <div className="min-w-0 flex-1"><p className="break-all text-sm font-medium">{file.name}</p>
                <p className="text-xs text-slate-500">{Math.ceil(file.size / 1024).toLocaleString()} KB</p>
              </div>
              <select aria-label={file.name + ' 문서 분류'} className="max-w-full rounded-md border bg-white px-2 py-1.5 text-sm" value={types[i] || 'OTHER'} onChange={event => {
                setTypes(files.map((_, index) => index === i ? event.target.value : types[index] || 'OTHER'));
              }}>{Object.entries(categories).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
              <Button size="icon" variant="ghost" aria-label={file.name + ' 선택 해제'} onClick={() => {
                setFiles(files.filter((_, index) => index !== i));
                setTypes(types.filter((_, index) => index !== i));
              }}><X aria-hidden="true" /></Button>
            </li>)}</ul>
            <div className="flex justify-end border-t px-4 py-3"><Button onClick={upload}><CloudUpload aria-hidden="true" />초안 {files.length}개 등록</Button></div>
          </div>}
        </section>
        <label className="block space-y-2 font-medium"><span>서비스 완료 내용</span><Textarea maxLength={1000} placeholder="진단 및 수행 내용을 입력해 주세요." value={note} onChange={e => setNote(e.target.value)} /></label>
        <Button disabled={!note.trim() || !data.length || !!files.length} onClick={() => run(() => api.complete(note.trim()), reload)}>의뢰인에게 결과물 제출</Button>
      </>}
      {!expert && step === 5 && <div className="space-y-2">
        {receiptBlocked && <div id={receiptHintId} role="status" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <div className="min-w-0">
            {data.length ? <>
              <p className="font-medium">아래 파일이 모두 검토 대기 상태가 되면 수령을 확인할 수 있습니다.</p>
              <ul className="mt-1 space-y-1">{pendingFiles.map(file =>
                <li key={file.id} className="break-all">
                  <strong>{file.original_name}</strong> · {file.review_status === 'REVISION_REQUESTED'
                    ? '전문가의 수정본 제출을 기다리고 있습니다.'
                    : file.review_status === 'DRAFT' ? '전문가가 아직 초안을 제출하지 않았습니다.' : reviewLabels[file.review_status]}
                </li>
              )}</ul>
            </> : <p>전문가가 결과물을 제출하면 수령을 확인할 수 있습니다.</p>}
          </div>
        </div>}
        <Button disabled={receiptBlocked} aria-describedby={receiptBlocked ? receiptHintId : undefined} onClick={() => run(api.receive, reload)}>결과물 수령 확인</Button>
      </div>}
    </fieldset>}
  </CardContent></Card>;
}
