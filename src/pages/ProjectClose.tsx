import { ProjectLoader } from '@/components/ProjectLoader';
import { projectsApi, type ProjectResponse } from '@/api/projects';
import { ApiError } from '@/api/client';
import { useAuth } from '@/auth/context';
import { useRef, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { X } from 'lucide-react';
import { Btn, Divider, NavBack } from '@/components/ds';

export function ProjectClose() {
  const { projectId } = useParams();
  if (projectId) return <ProjectLoader key={projectId} id={projectId}>{(project, reload) => <CloseForm key={`${project.id}:${project.updatedAt}`} project={project} reload={reload} />}</ProjectLoader>;
  return <Navigate to="/projects" replace />;
}

function CloseForm({ project, reload }: { project: ProjectResponse; reload: () => void }) {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [locked, setLocked] = useState(false);
  const canClose = project.myRole !== 'MEMBER' && project.status !== 'CLOSED' && !locked;
  const settingsPath = `/projects/${project.id}/settings`;
  const [confirmed, setConfirmed] = useState(false);

  const close = async () => {
    if (!confirmed || !canClose || inFlight.current) return;
    inFlight.current = true; setBusy(true); setError('');
    try {
      await projectsApi.close(String(project.id));
      navigate('/projects', { replace: true });
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 401) { logout(); return; }
        if ([403, 404, 409].includes(error.status)) setLocked(true);
      }
      setError(error instanceof Error ? error.message : '프로젝트를 종료하지 못했습니다.');
    } finally { inFlight.current = false; setBusy(false); }
  };

  return (
    <div className="min-h-screen bg-white">
      <header className="h-12 border-b border-[#E5E7EB] bg-white sticky top-0 z-20 flex items-center">
        <div className="max-w-2xl mx-auto px-6 w-full flex items-center gap-3">
          <NavBack fallback={settingsPath} />
          <div className="h-4 w-px bg-[#E5E7EB]" />
          <span className="text-[13px] font-semibold text-[#DC2626]">프로젝트 종료</span>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-6 py-6 space-y-5">
        <h1 className="text-lg font-semibold">{project.title}</h1>
        {project.myRole === 'MEMBER' && <p role="status">프로젝트 종료는 팀장·공동 팀장만 가능합니다.</p>}
        {project.status === 'CLOSED' && <p role="status">이미 종료된 프로젝트입니다.</p>}
        {error && <div className="space-y-2"><p role="alert" className="text-destructive">{error}</p><Btn disabled={busy} onClick={reload}>최신 상태 불러오기</Btn></div>}
        {/* Disabled features */}
        <section className="border border-[#FECACA] bg-[#FEF2F2] rounded-md overflow-hidden">
          <div className="px-5 py-3 border-b border-[#FECACA]">
            <span className="text-[12px] font-semibold text-[#991B1B]">종료 후 비활성화되는 기능</span>
          </div>
          <div className="px-5 py-4 space-y-1.5">
            {[
              '체크인 제출',
              '작업 추가 및 수정',
              '담당자 배정 변경',
              '팀원 추가 및 초대',
              '프로젝트 설정 변경',
            ].map(item => (
              <div key={item} className="flex items-center gap-2 text-[12px] text-[#991B1B]">
                <X className="w-3.5 h-3.5 text-[#FECACA] shrink-0" />
                {item}
              </div>
            ))}
            <p className="text-[11px] text-[#B91C1C] mt-2">종료 후에도 최종 리포트를 볼 수 있습니다.</p>
          </div>
        </section>

        {/* Confirmation checkbox */}
        <section className="border border-[#E5E7EB] rounded-md px-5 py-4">
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              disabled={busy || !canClose}
              checked={confirmed}
              onChange={e => setConfirmed(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded border-[#D1D5DB]"
            />
            <p className="text-[13px] text-[#374151]">
              위 내용을 모두 확인했으며, 프로젝트를 종료하면 되돌릴 수 없음을 이해합니다.
            </p>
          </label>
        </section>

        <Divider />

        <div className="flex gap-2">
          <Btn variant="secondary" className="flex-1 h-10" disabled={busy} onClick={() => navigate(settingsPath, { replace: true })}>취소</Btn>
          <Btn
            variant="danger"
            className="flex-1 h-10"
            disabled={!confirmed || busy || !canClose}
            onClick={close}
          >
            {busy ? '종료 중…' : '프로젝트 종료'}
          </Btn>
        </div>
      </main>
    </div>
  );
}
