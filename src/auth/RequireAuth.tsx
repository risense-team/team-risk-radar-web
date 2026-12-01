import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { matchPath, Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from './context';
import { ProjectLoadingScreen } from "@/components/ProjectLoader";
import { Btn } from '@/components/ds';
import { ReportLoadingScreen } from '@/pages/FinalReport';

export function RequireAuth() {
  const { status, error, retry, logout } = useAuth();
  const location = useLocation();
  if (status === 'checking') {
    const report = matchPath('/projects/:projectId/report', location.pathname);
    if (report?.params.projectId) {
      return <ReportLoadingScreen boardPath={`/projects/${report.params.projectId}/tasks`} />;
    }
    const isProjectBoard = ['/projects/:projectId', '/projects/:projectId/tasks', '/projects/:projectId/calendar']
      .some(path => matchPath(path, location.pathname));
    return isProjectBoard
      ? <ProjectLoadingScreen />
      : <LoadingSkeleton label="로그인 정보 확인" className="mx-auto max-w-5xl px-6 py-8" />;
  }
  if (status === 'error')
    return (
      <div className="p-8 space-y-3">
        <p role="alert" className="text-sm text-[#DC2626]">
          {error}
        </p>
        <Btn onClick={() => void retry()}>다시 시도</Btn>{' '}
        <Btn onClick={logout}>로그인 화면으로</Btn>
      </div>
    );
  if (status !== 'authenticated')
    return (
      <Navigate
        to="/auth"
        state={{ from: location.pathname + location.search + location.hash }}
        replace
      />
    );
  return (
    <div className="flex min-h-screen flex-col">
      <div className="flex-1">
        <Outlet />
      </div>
      <footer className="border-t border-border bg-background">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-3 gap-y-1 px-6 py-4 text-xs text-muted-foreground">
          <span className="font-semibold text-foreground">Risense</span>
          <span>팀 일정과 위험을 한눈에</span>
        </div>
      </footer>
    </div>
  );
}
