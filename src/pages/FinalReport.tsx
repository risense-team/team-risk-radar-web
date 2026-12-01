import { useCallback } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import { reportsApi, type PlanComparison } from '@/api/reports';
import { projectsApi, ROLE_LABELS } from '@/api/projects';
import { LoadingSkeleton } from '@/components/LoadingSkeleton';
import { useApiQuery } from '@/hooks/useApiQuery';
import { Badge, Btn, RoleBadgeDs, NavBack } from '@/components/ds';

type ReportSummary = {
  name: string; course: string; startDate: string; endDate: string;
  totalTasks: number; completedTasks: number; totalCheckins: number; completedCheckins: number;
};
type ReportMember = {
  id: string; name: string; role: string; checkinRate: number | null;
  completedTasks: number; delayedTasks: number; lateCheckins: number; missedCheckins: number;
};
type ReportActivity = {
  date: string; title: string; detail: string; label: string;
  variant: 'safe' | 'caution' | 'critical' | 'default';
  id?: string;
};

const eventLabels: Record<string, [string, ReportActivity['variant']]> = {
  ISSUE_REPORTED: ['막힘 보고', 'caution'],
  ISSUE_RESOLVED: ['막힘 해결', 'safe'],
  CHECKIN_MISSED: ['체크인 누락', 'critical'],
  TASK_CANCELLED: ['작업 취소', 'default'],
  ASSIGNEE_CHANGED: ['담당자 변경', 'default'],
  ASSIGNEE_ASSIGNED: ['담당자 배정', 'default'],
  ASSIGNEE_UNASSIGNED: ['담당자 해제', 'default'],
};
const percent = (eligible: number, submitted: number) =>
  eligible ? Math.round(submitted / eligible * 100) : null;

export function FinalReport() {
  const { projectId } = useParams();
  return projectId ? <LiveReport key={projectId} projectId={projectId} /> : <Navigate to="/projects" replace />;
}

function LiveReport({ projectId }: { projectId: string }) {
  const load = useCallback((signal: AbortSignal) => reportsApi.detail(projectId, signal), [projectId]);
  const query = useApiQuery(load);
  const loadOverview = useCallback((signal: AbortSignal) => projectsApi.overview(projectId, signal), [projectId]);
  const closedAt = query.data?.project.closedAt;
  const overview = useApiQuery(loadOverview, false, !!closedAt);
  const boardPath = `/projects/${projectId}/tasks`;
  if (query.loading || !query.data) {
    return <ReportLoadingScreen boardPath={boardPath} error={query.error} retry={query.retry} />;
  }

  const report = query.data;
  return <ReportView boardPath={boardPath} delayedTasks={report.tasks.overdueTasks}
    closed={!!closedAt}
    openIssueTasks={closedAt && overview.data?.asOf === closedAt ? overview.data.openIssueTasks : undefined}
    projectSummary={{
      name: report.project.title,
      course: report.project.className ?? '',
      startDate: report.project.startDate,
      endDate: report.project.deadline,
      totalTasks: report.tasks.totalTasks,
      completedTasks: report.tasks.completedTasks,
      totalCheckins: report.checkins.eligible,
      completedCheckins: report.checkins.submitted,
    }}
    memberSummary={report.members.map(member => ({
      id: String(member.memberId),
      name: member.nickname,
      role: ROLE_LABELS[member.role],
      checkinRate: percent(member.checkins.eligible, member.checkins.submitted),
      completedTasks: member.completedTasks,
      delayedTasks: member.overdueTasks,
      lateCheckins: member.checkins.late,
      missedCheckins: member.checkins.missed,
    }))}
    activity={report.events.map(event => {
      const [label, variant] = eventLabels[event.type] ?? ['활동', 'default'];
      return {
        id: event.id,
        date: event.occurredAt,
        title: event.taskTitle || event.nickname || event.actorNickname || label,
        detail: [event.taskTitle && event.nickname, event.content].filter(Boolean).join(' · '),
        label,
        variant,
      };
    }).sort((a, b) => Date.parse(b.date) - Date.parse(a.date))}
    eventsTruncated={report.eventsTruncated} planComparison={report.planComparison} />;
}

const completedDate = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', timeZone: 'Asia/Seoul' });
const reportDate = (date: string | null) => date ? completedDate.format(new Date(date)) : '—';

function PlanComparisonView({ comparison }: { comparison: PlanComparison }) {
  return <section className="mt-9 space-y-3" aria-labelledby="plan-comparison-title">
    <h2 id="plan-comparison-title" className="text-xl font-semibold">계획과 실제 완료 비교</h2>
    {comparison.hasUnconfirmedChanges && <p className="text-sm text-muted-foreground">최종 확정에 반영되지 않은 변경이 있어요.</p>}
    {comparison.tasks.length > 0 && <div className="overflow-x-auto">
      <table className="w-full min-w-[28rem] text-left text-sm">
        <thead className="bg-muted text-muted-foreground"><tr>{['작업', '확정 마감', '실제 완료일'].map(label =>
          <th key={label} scope="col" className="px-3 py-2.5 font-medium">{label}</th>)}</tr></thead>
        <tbody>{comparison.tasks.map(task => <tr key={task.taskId} className="border-t border-border">
          <th scope="row" className="px-3 py-3 align-top font-medium">{task.title}</th>
          <td className="whitespace-nowrap px-3 py-3 align-top tabular-nums">
            {task.initialDueDate !== task.finalDueDate && <span className="text-muted-foreground">{reportDate(task.initialDueDate)} → </span>}
            <strong className="font-semibold">{reportDate(task.finalDueDate)}</strong>
            {task.initialDueDate !== task.finalDueDate && <span className="ml-2"><Badge variant="outline">변경</Badge></span>}
            {task.currentDueDate !== task.finalDueDate && <p className="mt-1 text-xs text-muted-foreground">
              미확정 마감: {task.currentDueDate ? reportDate(task.currentDueDate) : '없음'}
            </p>}
          </td>
          <td className="whitespace-nowrap px-3 py-3 align-top tabular-nums">
            {task.actualCompletedAt ? reportDate(task.actualCompletedAt) : <span className="text-muted-foreground">
              {task.status === 'CANCELLED' ? '취소' : '미완료'}
            </span>}
          </td>
        </tr>)}</tbody>
      </table>
    </div>}
    <details className="text-xs text-muted-foreground">
      <summary className="cursor-pointer">비교 기준 보기</summary>
      <p className="mt-1">최초 확정 v{comparison.initialPlan?.version} · 최종 확정 v{comparison.finalPlan?.version}</p>
    </details>
  </section>;
}

export function ReportLoadingScreen({ boardPath, error, retry }: {
  boardPath: string;
  error?: string;
  retry?: () => void;
}) {
  return (
    <div className="min-h-screen bg-white">
      <ReportHeader boardPath={boardPath} />
      <main className="mx-auto max-w-4xl space-y-4 px-6 py-8 sm:py-12">
        {error ? <><p role="alert">{error}</p><Btn onClick={retry}>다시 시도</Btn></>
          : <LoadingSkeleton label="최종 리포트" className="max-w-lg" />}
      </main>
    </div>
  );
}

function ReportHeader({ boardPath }: { boardPath: string }) {
  return (
    <header className="border-b border-border">
      <div className="mx-auto flex h-12 max-w-5xl items-center justify-between gap-3 pr-6">
        <div className="flex h-full min-w-0 items-center gap-2">
          <NavBack fallback={boardPath} />
          <span className="truncate text-sm font-medium">최종 리포트</span>
        </div>
        <Link to={boardPath} className="shrink-0 rounded-md border border-border px-3 py-1.5 text-xs font-medium hover:bg-muted">
          작업 보드
        </Link>
      </div>
    </header>
  );
}

function ReportView({ projectSummary, delayedTasks, closed, openIssueTasks, memberSummary, activity, boardPath, eventsTruncated, planComparison }: {
  projectSummary: ReportSummary;
  delayedTasks: number;
  closed?: boolean;
  openIssueTasks?: number;
  memberSummary: ReportMember[];
  activity: ReportActivity[];
  boardPath: string;
  eventsTruncated?: boolean;
  planComparison?: PlanComparison;
}) {
  const checkinRate = percent(projectSummary.totalCheckins, projectSummary.completedCheckins);
  const ringRate = checkinRate ?? 0;
  return (
    <div className="min-h-screen bg-white">
      <ReportHeader boardPath={boardPath} />

      <main className="mx-auto max-w-4xl px-6 py-8 sm:py-12">
        <section aria-labelledby="report-title">
          <h1 id="report-title" className="text-3xl font-semibold tracking-tight sm:text-4xl">{projectSummary.name}</h1>
          <p className="mt-2 flex flex-wrap gap-x-2 gap-y-1 text-base text-muted-foreground">
            {projectSummary.course && <><span>{projectSummary.course}</span><span aria-hidden="true">·</span></>}
            <span>{projectSummary.startDate} ~ {projectSummary.endDate}</span>
          </p>
          <div className="mt-7 grid gap-5 rounded-xl border border-border bg-slate-50/70 p-5 sm:grid-cols-2 sm:gap-0 sm:p-6">
            <dl className="grid grid-cols-2 items-center gap-4 sm:pr-6">
              <div>
                <dt className="text-sm font-medium text-muted-foreground sm:text-base">완료 작업</dt>
                <dd className="mt-2 text-3xl font-semibold tabular-nums sm:text-4xl">
                  {projectSummary.completedTasks}<span className="text-base font-medium text-muted-foreground"> / {projectSummary.totalTasks}</span>
                </dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-muted-foreground sm:text-base">{closed ? '종료 시 지연 작업' : '지연 작업'}</dt>
                <dd className="mt-2 text-3xl font-semibold tabular-nums sm:text-4xl">{delayedTasks}<span className="ml-1 text-base font-medium text-muted-foreground">개</span></dd>
              </div>
              {openIssueTasks !== undefined && <div className="col-span-2 border-t border-border pt-3 text-sm">
                <dt className="inline text-muted-foreground">종료 시 미해결 이슈 작업</dt>
                <dd className="ml-2 inline font-semibold tabular-nums">{openIssueTasks}개</dd>
              </div>}
            </dl>
            <dl className="grid grid-cols-[1fr_auto] items-center gap-x-4 border-t border-border pt-5 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-6">
              <dt className="self-end text-sm font-medium text-muted-foreground sm:text-base">체크인 완료율</dt>
              <dd className="col-start-2 row-span-2 row-start-1">
                <div className="grid size-16 place-items-center rounded-full sm:size-20"
                  style={{ background: `conic-gradient(var(--color-blue-600) 0 ${ringRate}%, var(--color-slate-200) ${ringRate}% 100%)` }}>
                  <span className="grid size-[3.25rem] place-items-center rounded-full bg-white text-lg font-semibold tabular-nums sm:size-[4.125rem] sm:text-2xl">
                    {checkinRate === null ? '—' : `${checkinRate}%`}
                  </span>
                </div>
              </dd>
              <dd className="mt-1 self-start text-base font-semibold tabular-nums">
                {projectSummary.totalCheckins}건 중 {projectSummary.completedCheckins}건 완료
              </dd>
            </dl>
          </div>
        </section>

        <section className="mt-9" aria-labelledby="participation-title">
          <h2 id="participation-title" className="text-xl font-semibold">팀원별 참여 <span className="ml-1 text-sm font-normal text-muted-foreground">{memberSummary.length}명</span></h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[36rem] text-left text-base" aria-labelledby="participation-title">
              <thead className="border-y border-border bg-slate-50/70 text-sm text-muted-foreground">
                <tr>
                  <th scope="col" className="px-2 py-2.5 font-medium">팀원</th>
                  <th scope="col" className="px-2 py-2.5 font-medium">체크인율</th>
                  <th scope="col" className="px-2 py-2.5 text-right font-medium">완료 작업</th>
                  <th scope="col" className="px-2 py-2.5 text-right font-medium">지연 작업</th>
                  <th scope="col" className="px-2 py-2.5 text-right font-medium">지각</th>
                  <th scope="col" className="px-2 py-2.5 text-right font-medium">누락</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border border-b border-border">
                {memberSummary.map(summary => {
                  return (
                    <tr key={summary.id}>
                      <th scope="row" className="px-2 py-3 font-medium">
                        <div className="flex flex-wrap items-center gap-2">
                          {summary.name}
                          <RoleBadgeDs role={summary.role} />
                        </div>
                      </th>
                      <td className="px-2 py-3 font-medium tabular-nums">{summary.checkinRate === null ? '—' : `${summary.checkinRate}%`}</td>
                      <td className="px-2 py-3 text-right tabular-nums">{summary.completedTasks}개</td>
                      <td className="px-2 py-3 text-right tabular-nums">{summary.delayedTasks}개</td>
                      <td className="px-2 py-3 text-right tabular-nums">{summary.lateCheckins}회</td>
                      <td className="px-2 py-3 text-right tabular-nums">{summary.missedCheckins}회</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="mt-9" aria-labelledby="activity-title">
          <h2 id="activity-title" className="text-xl font-semibold">주요 기록</h2>
          {eventsTruncated && <p className="mt-2 text-sm text-muted-foreground">최근 기록만 표시됩니다.</p>}
          {activity.length === 0 ? (
            <p className="mt-3 border-y border-border py-4 text-sm text-muted-foreground">기록된 활동이 없습니다.</p>
          ) : (
            <ol className="mt-3 divide-y divide-border border-y border-border">
              {activity.map((item, index) => (
                <li key={item.id ?? `${item.date}-${index}`} className="grid gap-1 py-3 sm:grid-cols-[7rem_1fr] sm:gap-3">
                  <time dateTime={item.date} className="text-sm tabular-nums text-muted-foreground sm:pt-1">{item.date.slice(0, 10)}</time>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-base">
                    <Badge variant={item.variant}>{item.label}</Badge>
                    <span className="font-medium">{item.title}</span>
                    {item.detail && <span className="text-sm text-muted-foreground">{item.detail}</span>}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
        {planComparison?.hasConfirmedPlan && <PlanComparisonView comparison={planComparison} />}
      </main>
    </div>
  );
}
