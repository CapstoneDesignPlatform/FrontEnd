import { progressSteps } from '../../../api/clientAnnouncementsModel';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { RequestProgressStepper } from '../expert/RequestProgressStepper';

export function RequestProgressCard({ status, progressStep, labels = progressSteps }: {
  status: string;
  progressStep?: number | null;
  labels?: string[];
}) {
  const steps = labels.map((label, index) => ({ id: String(index + 1), label }));
  const displayStep = labels.length === 6 && progressStep === 7 ? 6 : progressStep;
  const currentStep = Number.isInteger(displayStep) && displayStep! >= 1 && displayStep! <= steps.length
    ? displayStep! : null;
  const cancelled = status === 'CANCELLED';
  return <Card>
    <CardHeader>
      <CardTitle>진행 상태</CardTitle>
      <p className="text-sm text-slate-500">
        {cancelled ? '취소된 의뢰입니다. 진행 단계를 표시하지 않습니다.'
          : currentStep === null ? '서버에서 유효한 진행 단계가 제공되지 않았습니다.'
          : `현재 단계: ${labels[currentStep - 1]}`}
      </p>
    </CardHeader>
    <CardContent><RequestProgressStepper steps={steps} currentStep={cancelled ? null : currentStep} /></CardContent>
  </Card>;
}
