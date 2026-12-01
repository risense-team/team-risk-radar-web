import { useCallback, useState } from "react";
import { useParams } from "react-router";
import { AlertTriangle } from "lucide-react";
import { checkinOverviewApi, type MemberCheckinStatus } from "@/api/checkinOverview";
import { projectInsightsApi } from "@/api/projectInsights";
import type { ProjectResponse } from "@/api/projects";
import { CheckinSubmissionView } from "@/components/CheckinSubmissionView";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { ProjectLoader } from "@/components/ProjectLoader";
import { Btn, NavBack } from "@/components/ds";
import { useApiQuery } from "@/hooks/useApiQuery";
import { checkinStatusLabel } from "@/lib/checkinStatus";

const roundDate = new Intl.DateTimeFormat("ko-KR", { month: "numeric", day: "numeric", weekday: "short", timeZone: "UTC" });
const formatDate = (date: string) => roundDate.format(new Date(date));
const statusLooks: Record<string, { label: string; color: string; symbol: string }> = {
  ON_TIME: { label: "완료", color: "text-green-700", symbol: "●" },
  SUBMITTED: { label: "완료", color: "text-green-700", symbol: "●" },
  LATE: { label: "지각", color: "text-amber-700", symbol: "◐" },
  MISSED: { label: "누락", color: "text-red-600", symbol: "○" },
  PENDING: { label: "대기", color: "text-muted-foreground", symbol: "○" },
};

function Status({ member }: { member?: MemberCheckinStatus }) {
  if (!member) return <span className="text-muted-foreground">—</span>;
  const status = member.submission ? (member.submission.late ? "LATE" : "ON_TIME") : member.status;
  const look = statusLooks[status];
  return look ? <span className={`whitespace-nowrap text-xs font-medium ${look.color}`}>
    <span aria-hidden="true">{look.symbol} </span>{look.label}
  </span> : <span className="text-xs text-muted-foreground">{checkinStatusLabel(status)}</span>;
}

export function ProjectCheckinStatus() {
  const { projectId = "" } = useParams();
  return <ProjectLoader key={projectId} id={projectId}>{project => <Overview project={project} />}</ProjectLoader>;
}

function Overview({ project }: { project: ProjectResponse }) {
  const [selectedId, setSelectedId] = useState<number>();
  const load = useCallback(async (signal: AbortSignal) => {
    const [recent, summary] = await Promise.all([
      projectInsightsApi.recentCheckins(project.id, signal),
      checkinOverviewApi.summary(project.id, signal),
    ]);
    return { recent, summary };
  }, [project.id]);
  const query = useApiQuery(load, true);
  const rounds = query.data?.recent.rounds ?? [];
  const selected = rounds.find(entry => entry.round.id === selectedId) ?? rounds[0];
  const streaks = new Map(query.data?.recent.members.map(member => [member.memberId, member.consecutiveMissedCount]));
  const historyMembers = [...new Map(rounds.flatMap(entry => entry.members.map(member => [member.memberId, member.nickname] as const)))];
  const totals = query.data?.summary;
  return (
    <div className="min-h-screen bg-white">
      <header className="sticky top-0 z-20 flex h-12 items-center border-b border-border bg-white">
        <div className="mx-auto flex w-full max-w-4xl items-center gap-3 px-6">
          <NavBack fallback={`/projects/${project.id}/tasks`} />
          <span aria-hidden="true" className="h-4 w-px bg-border" />
          <h1 className="text-sm font-semibold">팀 체크인 현황</h1>
        </div>
      </header>
      <main className="mx-auto max-w-4xl space-y-5 px-6 pb-16 pt-5">
        {query.error ? <div role="alert" className="flex flex-wrap items-center gap-3 text-sm">
          {query.error}<Btn size="sm" onClick={query.retry}>다시 시도</Btn>
        </div> : query.loading && !query.data ? <LoadingSkeleton label="팀 체크인 현황" /> : <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1" role="group" aria-label="체크인 회차">
              {rounds.map(({ round }, index) => <Btn key={round.id} size="sm"
                variant={selected?.round.id === round.id ? "primary" : "secondary"}
                aria-pressed={selected?.round.id === round.id} onClick={() => setSelectedId(round.id)}>
                {index === 0 ? "최근 체크인" : "이전 체크인"} {formatDate(round.scheduledDate)}
              </Btn>)}
            </div>
            <Btn size="sm" variant="ghost" disabled={query.loading} onClick={query.retry}>새로고침</Btn>
          </div>
          {!selected ? <p className="rounded-md border border-border p-5 text-sm text-muted-foreground">아직 체크인 회차가 없습니다.</p> : <>
            <dl className="grid grid-cols-3 gap-3">
              {[
                { label: "완료", count: selected.summary.onTime, color: "text-green-700" },
                { label: "지각", count: selected.summary.late, color: "text-amber-700" },
                { label: "누락", count: selected.summary.missed, color: "text-red-600" },
              ].map(({ label, count, color }) => <div key={label} className="flex flex-col-reverse gap-1 rounded-md border border-border p-4">
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className={`text-2xl font-semibold tabular-nums ${color}`}>{count}</dd>
              </div>)}
            </dl>
            <section className="space-y-2" aria-labelledby="checkin-members">
              <h2 id="checkin-members" className="text-sm font-medium text-muted-foreground">팀원별 현황</h2>
              {!!selected.summary.pending && <p className="text-xs text-muted-foreground">제출 대기 {selected.summary.pending}명</p>}
              {selected.members.length ? <ul className="divide-y divide-border rounded-md border border-border">
                {selected.members.map(member => {
                  const missed = streaks.get(member.memberId) ?? 0;
                  return <li key={member.memberId} className="space-y-3 px-4 py-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold">{member.nickname.slice(0, 1)}</span>
                      <span className="text-sm font-medium">{member.nickname}</span>
                      <Status member={member} />
                      {member.departed && <span className="text-xs text-muted-foreground">현재 미참여</span>}
                      {selected === rounds[0] && missed > 0 && <span className="inline-flex items-center gap-1 text-xs text-red-600">
                        <AlertTriangle aria-hidden="true" className="size-3.5" />{missed}회 연속 누락
                      </span>}
                      <span className="ml-auto text-xs text-muted-foreground">대상 작업 {member.targetCount}개</span>
                    </div>
                    {member.submission && <CheckinSubmissionView submission={member.submission} />}
                  </li>;
                })}
              </ul> : <p className="text-sm text-muted-foreground">이 회차의 제출 대상자가 없습니다.</p>}
            </section>
            {!!historyMembers.length && <section className="space-y-2" aria-labelledby="checkin-history">
              <h2 id="checkin-history" className="text-sm font-medium text-muted-foreground">최근 {rounds.length}회차 기록</h2>
              <div className="overflow-x-auto rounded-md border border-border">
                <table className="w-full whitespace-nowrap text-left text-sm">
                  <thead className="bg-muted text-muted-foreground"><tr>
                    <th scope="col" className="px-4 py-2.5 font-medium">팀원</th>
                    {rounds.map(({ round }) => <th scope="col" key={round.id} className="px-4 py-2.5 font-medium">{formatDate(round.scheduledDate)}</th>)}
                  </tr></thead>
                  <tbody>{historyMembers.map(([memberId, nickname]) => <tr key={memberId} className="border-t border-border">
                    <th scope="row" className="px-4 py-3 font-medium">{nickname}</th>
                    {rounds.map(({ round, members }) => <td key={round.id} className="px-4 py-3"><Status member={members.find(member => member.memberId === memberId)} /></td>)}
                  </tr>)}</tbody>
                </table>
              </div>
            </section>}
          </>}
          {totals && <details className="text-sm text-muted-foreground">
            <summary className="cursor-pointer">누적 체크인 통계</summary>
            <p className="mt-2">제출 {totals.submitted}/{totals.eligible}건 · 정시 {totals.onTime} · 지각 {totals.late} · 누락 {totals.missed} · 대기 {totals.pending}</p>
          </details>}
        </>}
      </main>
    </div>
  );
}
