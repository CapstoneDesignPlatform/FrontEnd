import { Badge } from "../ui/badge";
import { Card, CardHeader, CardTitle } from "../ui/card";

export function RequestTitleCard({ status, title, code, registeredAt }: {
  status: string;
  title: string;
  code: string;
  registeredAt?: string | null;
}) {
  return <Card className="min-w-0 gap-0">
    <CardHeader className="min-w-0 grid-cols-[minmax(0,1fr)] gap-3 p-5 sm:p-6">
      <Badge variant="outline" className="max-w-full whitespace-normal text-left leading-relaxed [overflow-wrap:anywhere]">{status}</Badge>
      <CardTitle className="min-w-0 whitespace-normal text-lg leading-relaxed [overflow-wrap:anywhere]">{title}</CardTitle>
      <div className="flex min-w-0 flex-col gap-1 text-sm leading-relaxed text-slate-500 sm:flex-row sm:flex-wrap sm:gap-x-6 sm:gap-y-2">
        <p className="min-w-0 [overflow-wrap:anywhere]">의뢰 코드: {code}</p>
        {registeredAt && <p className="min-w-0 [overflow-wrap:anywhere]">등록일: {registeredAt}</p>}
      </div>
    </CardHeader>
  </Card>;
}
