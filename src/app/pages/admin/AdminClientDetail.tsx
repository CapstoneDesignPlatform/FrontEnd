import { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import {
  getClientDetail,
  getAnnouncementsByClient,
} from "../../../api/admin/clientApi";
import { Download } from "lucide-react";
import { downloadClientDetailExcel } from "../../../api/admin/excelApi";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../../components/ui/card";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import {
  ArrowLeft,
  User,
  Mail,
  Phone,
  Building2,
  MapPin,
  Calendar,
  FileText,
} from "lucide-react";

interface Project {
  id: number;
  code: string;
  title: string;
  status: string;
  createdAt: string;
}

interface Client {
  id: string;
  memberNumber: string;
  name: string;
  company: string;
  businessNumber: string;
  phone: string;
  email: string;
  address: string;
  registeredAt: string;
  projects: Project[];
}

function describeClientRequestError(error: unknown): string {
  const status = (error as { response?: { status?: number } })?.response?.status;
  if (status === 401) return "로그인 세션이 만료되었습니다. 관리자 로그인 후 다시 시도해 주세요.";
  if (status === 403) return "이 회원 정보를 조회할 관리자 권한이 없습니다.";
  if (status === 404) return "회원을 찾을 수 없습니다.";
  if (status && status >= 500) return "서버 오류로 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.";
  return "요청에 실패했습니다. 연결 상태를 확인하고 다시 시도해 주세요.";
}

export function AdminClientDetail() {
  const { id } = useParams();
  const [client, setClient] = useState<Client>({
    id: id ?? "",
    memberNumber: "-",
    name: "-",
    company: "-",
    businessNumber: "-",
    phone: "-",
    email: "-",
    address: "-",
    registeredAt: "-",
    projects: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [excelError, setExcelError] = useState<string | null>(null);

  const [projectsError, setProjectsError] = useState<string | null>(null);
  const [projectsLoading, setProjectsLoading] = useState(true);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!id || !/^\d+$/.test(id) || Number(id) <= 0) {
      setError("Invalid member ID.");
      setLoading(false);
      return;
    }
    let active = true;
    const userId = Number(id);
    setLoading(true);
    setError(null);
    setProjectsLoading(true);
    setProjectsError(null);

    getClientDetail(userId).then((response) => {
      if (!active) return;
      const c = response.data;
      setClient((current) => ({ ...current, id: String(c.userId), memberNumber: "CL-" + c.userId, name: c.name ?? "-", company: c.companyName ?? "-", businessNumber: c.businessNumber ?? "-", phone: c.phone ?? c.contact ?? "-", email: c.email ?? "-", address: c.address ?? "-", registeredAt: c.createdAt?.slice(0, 10) ?? "-" }));
    }).catch((requestError) => { if (active) setError(describeClientRequestError(requestError)); }).finally(() => { if (active) setLoading(false); });

    getAnnouncementsByClient(userId).then((response) => {
      if (!active) return;
      const projects = (response.data ?? []).map((announcement: any) => ({ id: announcement.id, code: announcement.announcementCode, title: announcement.industry + " - " + announcement.purpose, status: announcement.status, createdAt: announcement.createdAt?.slice(0, 10) ?? "-" }));
      setClient((current) => ({ ...current, projects }));
    }).catch((requestError) => { if (active) setProjectsError(describeClientRequestError(requestError)); }).finally(() => { if (active) setProjectsLoading(false); });

    return () => { active = false; };
  }, [id, retry]);

  if (loading)
    return (
      <div className="flex items-center justify-center py-20 text-sm text-gray-500">
        불러오는 중...
      </div>
    );
  if (error)
    return (
      <div role="alert" className="flex flex-col items-center justify-center gap-3 py-20 text-sm text-red-500">
        {error}
        <Button variant="outline" onClick={() => setRetry((value) => value + 1)}>다시 불러오기</Button>
      </div>
    );

  const getProjectStatusBadge = (status: string) => {
    switch (status) {
      case "matched":
        return (
          <Badge className="bg-blue-100 text-blue-700">전문가 매칭됨</Badge>
        );
      case "completed":
        return <Badge className="bg-green-100 text-green-700">완료</Badge>;
      case "unmatched":
        return (
          <Badge variant="outline" className="bg-gray-100 text-gray-700">
            매칭 대기
          </Badge>
        );
      default:
        return <Badge variant="outline">알 수 없음</Badge>;
    }
  };


  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-3">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/admin/clients">
                <ArrowLeft className="h-4 w-4 mr-1" />
                의뢰인 목록으로
              </Link>
            </Button>
          </div>
          <div className="flex items-center gap-3 mb-3">
            <span className="text-sm text-gray-500">
              회원번호: {client.memberNumber}
            </span>
          </div>
          <h1 className="text-3xl mb-2">{client.name}</h1>
          <p className="text-gray-600">{client.company}</p>
        </div>
        <div className="flex flex-col gap-2 items-end">
          <Button
            size="sm"
            variant="outline"
            className="gap-1 text-xs"
            onClick={() => { setExcelError(null); void downloadClientDetailExcel(Number(client.id)).catch(() => setExcelError("엑셀 다운로드에 실패했습니다. 잠시 후 다시 시도해 주세요.")); }}
          >
            <Download className="h-3 w-3" />
            Excel 다운로드
          </Button>
          <Button size="sm" variant="outline" disabled title="No account status API is available.">Status change unavailable</Button>
          {excelError && <p role="alert" className="text-xs text-red-600">{excelError}</p>}
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 space-y-4">
          {/* 기본 정보 - 엑셀 (관)의뢰인 회원카드 시트 기준 */}
          <div className="border border-gray-300 rounded overflow-hidden">
            <div className="bg-gray-100 border-b border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-700">
              기본 정보
            </div>
            <table className="w-full text-xs border-collapse">
              <tbody>
                <tr className="bg-white">
                  <td className="border-b border-r border-gray-200 px-3 py-1.5 font-semibold text-gray-600 whitespace-nowrap w-28">
                    이름
                  </td>
                  <td className="border-b border-r border-gray-200 px-3 py-1.5">
                    {client.name}
                  </td>
                  <td className="border-b border-r border-gray-200 px-3 py-1.5 font-semibold text-gray-600 whitespace-nowrap w-28">
                    회원번호
                  </td>
                  <td className="border-b border-gray-200 px-3 py-1.5 font-mono">
                    {client.memberNumber}
                  </td>
                </tr>
                <tr className="bg-gray-50">
                  <td className="border-b border-r border-gray-200 px-3 py-1.5 font-semibold text-gray-600">
                    업체명
                  </td>
                  <td className="border-b border-r border-gray-200 px-3 py-1.5">
                    {client.company}
                  </td>
                  <td className="border-b border-r border-gray-200 px-3 py-1.5 font-semibold text-gray-600">
                    사업자등록번호
                  </td>
                  <td className="border-b border-gray-200 px-3 py-1.5 font-mono">
                    {client.businessNumber}
                  </td>
                </tr>
                <tr className="bg-white">
                  <td className="border-b border-r border-gray-200 px-3 py-1.5 font-semibold text-gray-600">
                    연락처
                  </td>
                  <td className="border-b border-r border-gray-200 px-3 py-1.5">
                    {client.phone}
                  </td>
                  <td className="border-b border-r border-gray-200 px-3 py-1.5 font-semibold text-gray-600">
                    이메일
                  </td>
                  <td className="border-b border-gray-200 px-3 py-1.5">
                    {client.email}
                  </td>
                </tr>
                <tr className="bg-gray-50">
                  <td className="border-b border-r border-gray-200 px-3 py-1.5 font-semibold text-gray-600">
                    주소
                  </td>
                  <td
                    colSpan={3}
                    className="border-b border-gray-200 px-3 py-1.5"
                  >
                    {client.address}
                  </td>
                </tr>
                <tr className="bg-white">
                  <td className="border-r border-gray-200 px-3 py-1.5 font-semibold text-gray-600">
                    가입일
                  </td>
                  <td colSpan={3} className="px-3 py-1.5">
                    {client.registeredAt}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* 의뢰 목록 - 엑셀 스타일 */}
          <div className="border border-gray-300 rounded overflow-hidden">
            <div className="bg-gray-100 border-b border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-700">
              의뢰 목록
            </div>
            {projectsLoading ? (
              <div role="status" className="py-6 text-center text-xs text-gray-500">공고 목록을 불러오는 중입니다.</div>
            ) : projectsError ? (
              <div role="alert" className="flex flex-col items-center gap-3 py-6 text-xs text-red-600">
                <span>{projectsError}</span>
                <Button size="sm" variant="outline" onClick={() => setRetry((value) => value + 1)}>공고 목록 다시 조회</Button>
              </div>
            ) : client.projects.length === 0 ? (
              <div className="text-center py-6 text-xs text-gray-400">
                등록된 의뢰가 없습니다.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-gray-50">
                      {["의뢰코드", "의뢰명", "상태", "등록일", "상세"].map(
                        (h) => (
                          <th
                            key={h}
                            className="border-b border-r border-gray-300 px-2 py-1.5 text-left font-semibold text-gray-700 whitespace-nowrap last:border-r-0"
                          >
                            {h}
                          </th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {client.projects.map((project, i) => (
                      <tr
                        key={project.id}
                        className={`hover:bg-blue-50 transition-colors ${i % 2 === 1 ? "bg-gray-50" : "bg-white"}`}
                      >
                        <td className="border-b border-r border-gray-200 px-2 py-1 font-mono whitespace-nowrap">
                          {project.code}
                        </td>
                        <td className="border-b border-r border-gray-200 px-2 py-1">
                          {project.title}
                        </td>
                        <td className="border-b border-r border-gray-200 px-2 py-1">
                          {project.status === "matched" && (
                            <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-700">
                              전문가 매칭됨
                            </span>
                          )}
                          {project.status === "completed" && (
                            <span className="px-1.5 py-0.5 rounded bg-green-100 text-green-700">
                              완료
                            </span>
                          )}
                          {project.status === "unmatched" && (
                            <span className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-700">
                              매칭 대기
                            </span>
                          )}
                        </td>
                        <td className="border-b border-r border-gray-200 px-2 py-1 whitespace-nowrap">
                          {project.createdAt}
                        </td>
                        <td className="border-b border-gray-200 px-2 py-1">
                          <Link
                            to={`/admin/projects/${project.code}`}
                            className="text-blue-600 hover:underline whitespace-nowrap"
                          >
                            상세 →
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <div className="space-y-4">
          {/* 가입 정보 - 엑셀 스타일 */}
          <div className="border border-gray-300 rounded overflow-hidden">
            <div className="bg-gray-100 border-b border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-700">
              가입 정보
            </div>
            <table className="w-full text-xs border-collapse">
              <tbody>
                {[
                  ["가입일", client.registeredAt],

                ].map(([label, value], i) => (
                  <tr
                    key={label}
                    className={i % 2 === 0 ? "bg-white" : "bg-gray-50"}
                  >
                    <td className="border-b border-r border-gray-200 px-3 py-1.5 font-semibold text-gray-600 whitespace-nowrap last:border-b-0">
                      {label}
                    </td>
                    <td
                      className="border-b border-gray-200 px-3 py-1.5 last:border-b-0"
                    >
                      {value}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
