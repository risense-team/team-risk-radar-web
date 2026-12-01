import { InviteLinkPanel } from '@/components/InviteLinkPanel';
import { useRef, useState, type FormEvent } from 'react';
import { ProjectLoader } from '@/components/ProjectLoader';
import { projectsApi, DAY_LABELS, type CheckinDay, type ProjectResponse } from '@/api/projects';
import { ApiError } from '@/api/client';
import { useAuth } from '@/auth/context';
import { Navigate, useNavigate, useParams } from 'react-router';
import { AlertOctagon } from 'lucide-react';
import { Btn, Input, NavBack } from '@/components/ds';

const DAYS = ['월', '화', '수', '목', '금', '토', '일'];

export function ProjectSettings() {
  const { projectId } = useParams();
  if (projectId) return <ProjectLoader key={projectId} id={projectId}>{(project, reload) => <SettingsForm key={`${project.id}:${project.updatedAt}`} project={project} reload={reload} />}</ProjectLoader>;
  return <Navigate to="/projects" replace />;
}

function SettingsForm({ project, reload }: { project: ProjectResponse; reload: () => void }) {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [locked, setLocked] = useState(false);
  const inFlight = useRef(false);
  const manager = project.myRole !== 'MEMBER';
  const writable = manager && project.status === 'IN_PROGRESS' && !locked;
  const backPath = `/projects/${project.id}/tasks`;
  const [title, setTitle] = useState(project.title);
  const [className, setClassName] = useState(project.className ?? '');
  const [deadline, setDeadline] = useState(project.deadline);
  const [checkinFreq, setCheckinFreq] = useState(project.checkinFrequency);
  const [checkinDays, setCheckinDays] = useState<string[]>(project.checkinDays.map(day => DAY_LABELS[day]));
  const [checkinTime, setCheckinTime] = useState(project.checkinTime.slice(0, 5));
  const [saved, setSaved] = useState(false);

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (inFlight.current || !writable) return;
    setSaved(false); setError(''); setFieldErrors({});
    if (!title.trim()) { setError('프로젝트명을 입력해주세요.'); return; }
    if (checkinDays.length !== checkinFreq) { setError('체크인 주기와 선택한 요일 수를 맞춰주세요.'); return; }
    inFlight.current = true; setBusy(true);
    try {
      await projectsApi.update(String(project.id), {
        title: title.trim(), className: className.trim(), deadline,
        checkinTime: `${checkinTime}:00`, checkinFrequency: checkinFreq,
        checkinDays: (Object.keys(DAY_LABELS) as CheckinDay[]).filter(day => checkinDays.includes(DAY_LABELS[day])),
      });
      setSaved(true);
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 401) { logout(); return; }
        if ([403, 404, 409].includes(error.status)) setLocked(true);
        setFieldErrors(error.fieldErrors);
      }
      setError(error instanceof Error ? error.message : '설정을 저장하지 못했습니다.');
    } finally { inFlight.current = false; setBusy(false); }
  };

  const toggleDay = (day: string) => {
    setCheckinDays(prev =>
      prev.includes(day)
        ? prev.filter(d => d !== day)
        : prev.length < checkinFreq ? [...prev, day] : prev
    );
  };

  return (
    <div className="min-h-screen bg-white">
      <header className="h-12 border-b border-[#E5E7EB] bg-white sticky top-0 z-20 flex items-center">
        <div className="max-w-2xl mx-auto px-6 w-full flex items-center justify-between">
          <div className="flex items-center gap-3">
            <NavBack fallback={backPath} />
            <div className="h-4 w-px bg-[#E5E7EB]" />
            <span className="text-[13px] font-semibold text-[#111827]">프로젝트 설정</span>
          </div>
          <Btn
            variant="primary"
            size="sm"
            type="submit" form="project-settings-form" disabled={busy || !writable}
          >
            {busy ? '저장 중…' : saved ? '저장됨 ✓' : '설정 저장'}
          </Btn>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-6 py-6 space-y-5">
        {!manager && <p role="status">설정 변경은 팀장·공동 팀장만 가능합니다.</p>}
        {project.status !== 'IN_PROGRESS' && <p role="status">완료·종료된 프로젝트는 설정을 변경할 수 없습니다.</p>}
        {error && <div className="space-y-2"><p role="alert" className="text-destructive">{error}</p>{locked && <Btn onClick={reload}>최신 상태 불러오기</Btn>}</div>}
        {Object.entries(fieldErrors).map(([key, message]) => <p key={key} role="alert" className="text-destructive">{message}</p>)}
        {saved && <p role="status" className="text-brand-blue">설정이 저장되었습니다.</p>}
        <form id="project-settings-form" onSubmit={save} onChange={() => setSaved(false)}>
        <fieldset disabled={busy || !writable} className="space-y-5 min-w-0">
        {/* Basic info */}
        <section className="border border-[#E5E7EB] rounded-md overflow-hidden">
          <div className="px-5 py-3 bg-[#F9FAFB] border-b border-[#E5E7EB]">
            <span className="text-[12px] font-semibold text-[#374151]">기본 정보</span>
          </div>
          <div className="px-5 py-4 space-y-3">
            <Input required maxLength={100} label="프로젝트명" value={title} onChange={e => setTitle(e.target.value)} />
            <Input maxLength={100} label="수업명" value={className} onChange={e => setClassName(e.target.value)} />
            <Input required label="최종 마감일" type="date" value={deadline} onChange={e => setDeadline(e.target.value)} />
          </div>
        </section>

        {/* Check-in settings */}
        <section className="border border-[#E5E7EB] rounded-md overflow-hidden">
          <div className="px-5 py-3 bg-[#F9FAFB] border-b border-[#E5E7EB]">
            <span className="text-[12px] font-semibold text-[#374151]">체크인 설정</span>
          </div>
          <div className="px-5 py-4 space-y-4">
            {/* Frequency */}
            <div>
              <label className="block text-[13px] font-medium text-[#374151] mb-2">체크인 주기</label>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5, 6, 7].map(n => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => { setCheckinFreq(n); setCheckinDays([]); setSaved(false); }}
                    className={`w-9 h-9 rounded-md border text-[13px] font-medium transition-colors ${
                      checkinFreq === n ? 'bg-primary text-white border-primary' : 'border-[#E5E7EB] hover:bg-[#F3F4F6] text-[#374151]'
                    }`}
                  >
                    {n}
                  </button>
                ))}
                <span className="text-[12px] text-[#9CA3AF] ml-1">회/주</span>
              </div>
            </div>

            {/* Days */}
            <div>
              <label className="block text-[13px] font-medium text-[#374151] mb-2">
                체크인 요일 <span className="text-[11px] text-[#9CA3AF] font-normal">({checkinDays.length}/{checkinFreq})</span>
              </label>
              <div className="flex gap-1.5">
                {DAYS.map(d => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => { toggleDay(d); setSaved(false); }}
                    className={`w-9 h-9 rounded-md border text-[12px] font-medium transition-colors ${
                      checkinDays.includes(d) ? 'bg-primary text-white border-primary' : 'border-[#E5E7EB] hover:bg-[#F3F4F6] text-[#374151]'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            {/* Time */}
            <div>
              <label htmlFor="settings-checkin-time" className="block text-[13px] font-medium text-[#374151] mb-1.5">체크인 마감 시간</label>
              <input
                id="settings-checkin-time" required type="time"
                value={checkinTime}
                onChange={e => setCheckinTime(e.target.value)}
                className="h-8 px-3 text-[13px] bg-[#F9FAFB] border border-[#E5E7EB] rounded-md outline-none focus:ring-1 focus:ring-ring"
              />
              <p className="text-[11px] text-[#9CA3AF] mt-1">마감 이후 제출 시 지각 체크인으로 기록됩니다</p>
            </div>
          </div>
        </section>

        </fieldset>
        </form>

        {/* Invite link */}
        {manager && <InviteLinkPanel project={project} reload={reload} />}

        {/* Member management */}
        <section className="border border-[#E5E7EB] rounded-md overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4">
            <div>
              <p className="text-[13px] font-medium text-[#111827]">팀원 관리</p>
              <p className="text-[12px] text-[#9CA3AF]">가입 승인, 역할 변경, 팀원 내보내기</p>
            </div>
            <Btn variant="secondary" size="sm" onClick={() => navigate(`/projects/${project.id}/members`)}>
              팀원 관리 →
            </Btn>
          </div>
        </section>

        {/* Danger zone */}
        <section className="border border-[#FECACA] rounded-md overflow-hidden">
          <div className="px-5 py-3 bg-[#FEF2F2] border-b border-[#FECACA]">
            <span className="text-[12px] font-semibold text-[#991B1B]">위험 영역</span>
          </div>
          <div className="px-5 py-4">
            <p className="text-[13px] text-[#374151] mb-3">
              프로젝트를 종료하면 체크인, 작업 수정, 팀원 추가, 설정 변경이 불가능해집니다.
            </p>
            <Btn
              variant="secondary"
              size="sm"
              disabled={busy || !manager || locked || project.status === 'CLOSED'}
              onClick={() => navigate(`/projects/${project.id}/close`)}
              className="text-[#DC2626] border-[#FECACA] hover:bg-[#FEF2F2]"
            >
              <AlertOctagon className="w-3.5 h-3.5" />
              프로젝트 종료
            </Btn>
          </div>
        </section>
      </main>
    </div>
  );
}
