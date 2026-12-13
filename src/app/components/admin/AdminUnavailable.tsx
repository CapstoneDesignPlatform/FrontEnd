import { Link } from 'react-router-dom';
export function AdminUnavailable({ title, description }: { title: string; description: string }) {
  return <section className="space-y-4 py-4"><h1 className="text-xl font-bold">{title}</h1>
    <p className="rounded-lg border bg-white p-6 text-sm text-gray-600">{description}</p>
    <Link to="/admin/projects" className="text-sm text-blue-700 hover:underline">의뢰현황으로</Link>
  </section>;
}
