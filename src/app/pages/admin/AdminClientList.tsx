import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Download } from "lucide-react";
import { getClientList, type AdminClientSummary } from "../../../api/admin/clientApi";
import { downloadClientListExcel } from "../../../api/admin/excelApi";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";

interface Client {
  id: number;
  name: string;
  company: string;
  businessNumber: string;
  email: string;
  phone: string;
  registeredAt: string;
}

interface ClientPage {
  content: AdminClientSummary[];
  totalElements: number;
  totalPages: number;
}

function mapToClient(client: AdminClientSummary): Client {
  return {
    id: client.userId,
    name: client.name || "미등록",
    company: client.companyName || "미등록",
    businessNumber: client.businessNumber || "미등록",
    email: client.email || "미등록",
    phone: client.phone || "미등록",
    registeredAt: client.createdAt?.slice(0, 10) || "미등록",
  };
}

export function AdminClientList() {
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [retry, setRetry] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError(null);
      getClientList(search, page, 20)
        .then((response: { data: ClientPage }) => {
          if (!active) return;
          setClients((response.data.content ?? []).map(mapToClient));
          setTotalElements(response.data.totalElements ?? 0);
          setTotalPages(response.data.totalPages ?? 0);
        })
        .catch(() => {
          if (active) setError("회원 데이터를 불러오지 못했습니다. 권한과 연결 상태를 확인해 주세요.");
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [search, page, retry]);

  const handleSearch = (value: string) => {
    setSearch(value);
    setPage(0);
  };

  const handleExport = async () => {
    setExporting(true);
    setExportError(null);
    try {
      await downloadClientListExcel(search);
    } catch {
      setExportError("Excel 다운로드에 실패했습니다. 권한과 연결 상태를 확인해 주세요.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">회원 현황 조회</h1>
          <p className="mt-0.5 text-xs text-gray-500">
            이름, 이메일 또는 업체명으로 의뢰인 회원을 검색할 수 있습니다.
          </p>
        </div>
        <Button size="sm" variant="outline" className="gap-1 text-xs" disabled={exporting} onClick={handleExport}>
          <Download className="h-3 w-3" />
          {exporting ? "Excel 생성 중" : search.trim() ? "검색 결과 Excel 다운로드" : "전체 회원 Excel 다운로드"}
        </Button>
      </div>

      <div className="flex items-center gap-2">
        <Input
          aria-label="회원 검색"
          placeholder="이름, 이메일 또는 업체명 검색"
          value={search}
          onChange={(event) => handleSearch(event.target.value)}
          className="h-7 w-64 text-xs"
        />
        <span className="ml-auto text-xs text-gray-400">전체 {totalElements}명</span>
      </div>

      {error && (
        <div role="alert" className="flex items-center justify-center gap-3 py-5 text-sm text-red-600">
          <span>{error}</span>
          <Button size="sm" variant="outline" onClick={() => setRetry((value) => value + 1)}>다시 불러오기</Button>
        </div>
      )}
      {exportError && <p role="alert" className="text-xs text-red-600">{exportError}</p>}

      <div className="overflow-hidden rounded border border-gray-300">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-gray-100">
                {["업체명", "담당자", "사업자등록번호", "이메일", "연락처", "등록일", "상세"].map((heading) => (
                  <th key={heading} className="whitespace-nowrap border-b border-r border-gray-300 px-2 py-1.5 text-left font-semibold text-gray-700 last:border-r-0">{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody aria-busy={loading}>
              {loading ? (
                <tr><td colSpan={7} className="py-8 text-center text-gray-500">불러오는 중…</td></tr>
              ) : error ? (
                <tr><td colSpan={7} className="py-8 text-center text-gray-500">목록을 조회하지 못했습니다.</td></tr>
              ) : clients.length === 0 ? (
                <tr><td colSpan={7} className="py-8 text-center text-gray-400">검색 결과가 없습니다.</td></tr>
              ) : clients.map((client, index) => (
                <tr key={client.id} className={`transition-colors hover:bg-blue-50 ${index % 2 ? "bg-gray-50" : "bg-white"}`}>
                  <td className="whitespace-nowrap border-b border-r border-gray-200 px-2 py-1 font-medium">{client.company}</td>
                  <td className="whitespace-nowrap border-b border-r border-gray-200 px-2 py-1">{client.name}</td>
                  <td className="border-b border-r border-gray-200 px-2 py-1 font-mono">{client.businessNumber}</td>
                  <td className="border-b border-r border-gray-200 px-2 py-1">{client.email}</td>
                  <td className="border-b border-r border-gray-200 px-2 py-1">{client.phone}</td>
                  <td className="whitespace-nowrap border-b border-r border-gray-200 px-2 py-1">{client.registeredAt}</td>
                  <td className="border-b border-gray-200 px-2 py-1"><Link to={`/admin/clients/${client.id}`} className="whitespace-nowrap text-blue-600 hover:underline">상세 보기</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t px-3 py-2 text-xs">
          <span>{totalElements}명 중 {totalElements === 0 ? 0 : page * 20 + 1}–{Math.min((page + 1) * 20, totalElements)}명</span>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" disabled={page === 0 || loading} onClick={() => setPage((value) => Math.max(0, value - 1))}>이전</Button>
            <span>{totalPages === 0 ? 0 : page + 1} / {totalPages}</span>
            <Button size="sm" variant="outline" disabled={page + 1 >= totalPages || loading} onClick={() => setPage((value) => value + 1)}>다음</Button>
          </div>
        </div>
      </div>
    </div>
  );
}
