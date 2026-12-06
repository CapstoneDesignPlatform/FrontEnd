import type { ExpertJobDetailVM } from "../../../types/expert";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";

type RequestInfo = Pick<ExpertJobDetailVM,
  "announcementCode" | "industry" | "businessType" | "classification" |
  "requiredLicense" | "currentIndustry" | "currentIndustryDetail" | "currentLicense" |
  "reason" | "reasonDetail" | "capital" | "assetScale" | "deadline"> & { type: string };

export function ExpertRequestInfo({ request }: { request: RequestInfo }) {
  const fields = [
    ["의뢰 코드", request.announcementCode],
    ["업종", request.industry],
    ["의뢰 목적", request.type],
    ["사업자 유형", request.businessType],
    ["등록 구분", request.classification],
    ["필요 면허", request.requiredLicense],
    ["현재 업종", request.currentIndustry],
    ["현재 업종 상세", request.currentIndustryDetail],
    ["보유 면허", request.currentLicense],
    ["진단 사유", request.reason],
    ["진단 사유 상세", request.reasonDetail],
    ["자본금", request.capital],
    ["총자산", request.assetScale],
    ["마감일", request.deadline],
  ];

  return (
    <Card className="min-w-0">
      <CardHeader><CardTitle className="text-base md:text-lg">의뢰 정보</CardTitle></CardHeader>
      <CardContent>
        <dl className="grid gap-4 text-sm sm:grid-cols-2">
          {fields.filter(([, value]) => value && value !== "-").map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-slate-500">{label}</dt>
              <dd className="mt-1 whitespace-pre-wrap font-medium [overflow-wrap:anywhere]">{value}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}
