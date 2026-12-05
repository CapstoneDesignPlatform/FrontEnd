import { Outlet, NavLink } from 'react-router-dom';
import { Building2, LayoutDashboard } from 'lucide-react';

export function MyPageLayout() {
  return <div className="mx-auto max-w-6xl space-y-7 pb-10">
    <header>
      <p className="mb-2 text-xs font-semibold tracking-widest text-blue-600">MY PAGE</p>
      <h1 className="text-3xl font-bold tracking-tight text-slate-950">마이페이지</h1>
      <p className="mt-2 text-sm text-slate-500">의뢰의 시작부터 완료까지, 진행 상황을 한눈에 확인하세요.</p>
    </header>
    <nav aria-label="마이페이지 메뉴" className="flex gap-6 border-b border-slate-200">
      {[{ label: '의뢰 현황', path: '/client/mypage', icon: LayoutDashboard }, { label: '기업 정보', path: '/client/mypage/company-info', icon: Building2 }].map(({ label, path, icon: Icon }) =>
        <NavLink key={path} to={path} end className={({ isActive }) => `-mb-px flex items-center gap-2 border-b-2 px-1 pb-3 text-sm font-medium transition-colors ${isActive ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-900'}`}>
          <Icon className="h-4 w-4" aria-hidden="true" />{label}
        </NavLink>)}
    </nav>
    <Outlet />
  </div>;
}
