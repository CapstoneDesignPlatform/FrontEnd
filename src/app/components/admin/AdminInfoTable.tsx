import { adminText } from '../../utils/adminDisplay';
export function AdminInfoTable({ title, rows }: { title: string; rows: Array<[string, unknown]> }) {
  return <section className="overflow-hidden rounded border border-gray-300 bg-white">
    <h2 className="border-b bg-gray-50 px-4 py-3 text-sm font-semibold">{title}</h2>
    <table className="w-full border-collapse text-sm"><tbody>{rows.map(([label, value]) => <tr key={label} className="border-b last:border-b-0">
      <th scope="row" className="w-36 border-r px-4 py-2 text-left font-medium text-gray-600">{label}</th>
      <td className="whitespace-pre-wrap break-words px-4 py-2">{adminText(value)}</td>
    </tr>)}</tbody></table>
  </section>;
}
