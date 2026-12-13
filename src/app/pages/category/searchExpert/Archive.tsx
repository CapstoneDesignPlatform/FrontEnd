import { FileText } from 'lucide-react';
import { Card, CardContent } from '../../../components/ui/card';

export function Archive() {
  return <div className="container mx-auto max-w-6xl px-4 py-8">
    <h1 className="mb-6 text-2xl font-bold">자료실</h1>
    <Card><CardContent className="py-14 text-center">
      <FileText aria-hidden="true" className="mx-auto mb-4 h-9 w-9 text-slate-400" />
      <p className="font-medium text-slate-700">등록된 자료가 없습니다.</p>
      <p className="mt-2 text-sm text-slate-500">공유할 자료가 등록되면 이곳에서 확인할 수 있습니다.</p>
    </CardContent></Card>
  </div>;
}
