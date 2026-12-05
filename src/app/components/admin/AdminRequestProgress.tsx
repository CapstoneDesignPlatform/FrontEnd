import { useCallback, useState } from 'react';
import { apiClient } from '../../../api/apiClient';
import { parseAnnouncementDetail, progressSteps } from '../../../api/clientAnnouncementsModel';
import { useAsyncData } from '../../hooks/useAsyncData';
import { RequestProgressCard } from '../common/RequestProgressCard';
import { Button } from '../ui/button';

export function AdminRequestProgress({ code }: { code: string }) {
  const [target, setTarget] = useState<number | null>(null);
  const load = useCallback(async () => {
    const response = await apiClient.get<unknown>(`/announcements/${encodeURIComponent(code)}`);
    return parseAnnouncementDetail(response, code);
  }, [code]);
  const { data, error, isLoading, reload } = useAsyncData(load);

  return <section className="space-y-3" aria-label="관리자 의뢰 진행 관리">
    {isLoading ? <p role="status" className="rounded-xl border bg-white p-6 text-sm text-gray-500">진행 상태를 불러오는 중입니다.</p>
      : error || !data ? <div role="alert" className="rounded-xl border bg-white p-6 space-y-3"><p>진행 상태를 불러오지 못했습니다.</p><Button variant="outline" onClick={reload}>다시 시도</Button></div>
      : <RequestProgressCard status={data.status} progressStep={data.progress_step}
          selectedStep={target} onStepSelect={data.status === 'CANCELLED' ? undefined : setTarget}>
          {data.status !== 'CANCELLED' && <div className="mt-5 border-t pt-4 space-y-2">
            <p className="text-sm text-gray-500">도식의 단계를 클릭해 변경할 단계를 선택하세요. 실제 변경 기능은 준비 중입니다.</p>
            {target !== null && <div role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
              선택한 단계: {progressSteps[target - 1]} · 아직 저장되지 않았습니다.
              <Button type="button" variant="ghost" size="sm" className="ml-2" onClick={() => setTarget(null)}>선택 해제</Button>
            </div>}
          </div>}
        </RequestProgressCard>}
  </section>;
}
