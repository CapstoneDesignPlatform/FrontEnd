import { useState } from 'react';
import type { ReactNode } from 'react';
import { Pencil, ChevronUp } from 'lucide-react';
import type { ExpertVerificationStatusVM } from '../../../../types/expertVerification';
import { Button } from '../../ui/button';
import { DocumentDownload } from '../ExpertSubmittedDocuments';
import { CertificateCard } from './CertificateCard';
import { BusinessLicenseCard } from './BusinessLicenseCard';
import { QualificationTypeToggle } from './ExpertVerificationFormCard';
import type { ExpertVerificationFormCardProps } from './ExpertVerificationFormCard';
import { MANAGEMENT_CONSULTANT_CERTIFICATE_TYPE, MULTIPLE_CERTIFICATE_REQUIRED_TYPE } from './verificationConstants';

function Summary({ rows }: { rows: [string, string | undefined][] }) {
  return <dl className="grid gap-4 text-sm sm:grid-cols-2">
    {rows.map(([label, value]) => <div key={label}><dt className="text-gray-500">{label}</dt><dd className="mt-1 break-words font-medium text-gray-900">{value || '미제공'}</dd></div>)}
  </dl>;
}

function DocumentCard({ title, editable, busy, summary, children, fileId, filename }: {
  title: string; editable: boolean; busy: boolean; summary: ReactNode; children: ReactNode;
  fileId?: number; filename?: string;
}) {
  const [editing, setEditing] = useState(false);
  return <section className="rounded-xl border border-gray-200 bg-white p-5 sm:p-6 space-y-5" aria-label={title}>
    <div className="flex items-center justify-between gap-3">
      <h2 className="text-lg font-semibold">{title}</h2>
      {editable && <Button type="button" variant="outline" size="sm" disabled={busy} aria-expanded={editing} aria-label={`${title} ${editing ? '수정 닫기' : '수정'}`} onClick={() => setEditing(value => !value)}>
        {editing ? <ChevronUp className="mr-2 h-4 w-4" /> : <Pencil className="mr-2 h-4 w-4" />}{editing ? '수정 닫기' : '수정'}
      </Button>}
    </div>
    {summary}
    <DocumentDownload fileId={fileId} filename={filename} label={`${title} · 기존 제출 파일`} />
    {editing && <div className="border-t pt-5 space-y-3">
      <p className="text-sm text-gray-500">정보를 수정하거나 새 파일을 선택해 교체할 수 있습니다. 수정 닫기는 입력 영역만 접으며, 변경사항을 저장하지 않습니다.</p>
      {children}
    </div>}
  </section>;
}

export function ExpertVerificationEditForm(props: ExpertVerificationFormCardProps & { verificationRequest?: ExpertVerificationStatusVM }) {
  const { verificationRequest: saved, certificates, businessLicense, qualificationType, canSubmit, isSubmitting, pendingDraft } = props;
  const [editingType, setEditingType] = useState(false);
  const disabled = !canSubmit || isSubmitting;
  return <form onSubmit={props.onSubmit} className="space-y-5">
    <section className="rounded-xl border bg-white p-5 space-y-4" aria-label="신청 전문가 유형">
      <div className="flex items-center justify-between gap-3"><div><p className="text-sm text-gray-500">신청 전문가 유형</p><p className="mt-1 font-semibold">{qualificationType || '미선택'}</p></div>
        {canSubmit && <Button type="button" variant="outline" size="sm" disabled={isSubmitting} aria-expanded={editingType} onClick={() => setEditingType(value => !value)}>{editingType ? '수정 닫기' : '유형 수정'}</Button>}
      </div>
      {editingType && <QualificationTypeToggle value={qualificationType} onChange={props.onQualificationTypeChange} disabled={disabled} />}
    </section>
    {certificates.map((certificate, index) => {
      const original = saved?.certificates?.find(item => item.id !== undefined && item.id === certificate.serverId) ?? saved?.certificates?.[index];
      return <DocumentCard key={certificate.id} title={`자격증 ${index + 1}`} editable={canSubmit} busy={isSubmitting}
        fileId={original?.fileId} filename={original?.fileName}
        summary={<Summary rows={[
          ['자격 종류', certificate.type], ['성명', certificate.name], ['등록번호', certificate.number],
          ['발급일', certificate.issueDate], ['유효기간', certificate.expiryDate],
        ]} />}>
        <CertificateCard certificate={certificate} disabled={disabled} isPrimary={index === 0}
          certificateTypeOptions={qualificationType === MULTIPLE_CERTIFICATE_REQUIRED_TYPE ? [MANAGEMENT_CONSULTANT_CERTIFICATE_TYPE] : undefined}
          onChange={value => props.onCertificateChange(certificate.id, value)} />
        {certificate.file && <p className="text-sm text-amber-700">교체할 파일: {certificate.file.name} · 아직 저장되지 않았습니다.</p>}
      </DocumentCard>;
    })}
    <DocumentCard title="사업자등록증" editable={canSubmit} busy={isSubmitting}
      fileId={saved?.businessLicense?.fileId} filename={saved?.businessLicense?.fileName}
      summary={<Summary rows={[
        ['상호명', businessLicense.companyName], ['대표자명', businessLicense.name], ['사업자등록번호', businessLicense.businessNumber],
      ]} />}>
      <BusinessLicenseCard license={businessLicense} disabled={disabled} onChange={props.onBusinessLicenseChange} />
      {businessLicense.file && <p className="text-sm text-amber-700">교체할 파일: {businessLicense.file.name} · 아직 저장되지 않았습니다.</p>}
    </DocumentCard>
    {pendingDraft ? <Button type="button" disabled className="w-full">수정 저장 준비 중</Button>
      : canSubmit && <Button type="submit" className="w-full" disabled={isSubmitting}>{isSubmitting ? '서류 저장 및 신청 중…' : '수정 후 재신청하기'}</Button>}
  </form>;
}
