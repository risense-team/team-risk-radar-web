import { useCallback, useState, type ReactNode } from "react";
import { projectInsightsApi } from "@/api/projectInsights";
import { useApiQuery } from "@/hooks/useApiQuery";
import { checkinStatusLabel } from "@/lib/checkinStatus";
import { Btn } from "./ds";

const number = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 2 });
const dateTime = new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Seoul" });

function InsightsSection({ title, loading, error, retry, children }: {
  title: string; loading: boolean; error: string; retry: () => void; children: ReactNode;
}) {
  return <section className="space-y-3 rounded-md border border-border p-4" aria-label={title}>
    <h2 className="font-semibold">{title}</h2>
    {loading ? <p role="status">불러오는 중…</p> : error
      ? <div role="alert">{error} <Btn onClick={retry}>다시 시도</Btn></div>
      : children}
  </section>;
}

export function MemberWorkload({ projectId }: { projectId: number }) {
  const load = useCallback((signal: AbortSignal) => projectInsightsApi.workload(projectId, signal), [projectId]);
  const query = useApiQuery(load);
  const data = query.data;
  return <InsightsSection title="팀원별 업무 배정량" {...query}>
    {data && <>
      <p className="text-sm">총 배정 기준 업무량 {number.format(data.totalWorkload)} · 미배정 {number.format(data.unassignedWorkload)} ({number.format(data.unassignedSharePercent)}%)</p>
      {!data.members.length ? <p className="text-sm text-muted-foreground">표시할 팀원이 없습니다.</p>
        : <div className="overflow-x-auto"><table className="w-full text-left text-sm">
          <thead><tr>{["팀원", "배정 작업", "업무량", "비중"].map(label => <th key={label} scope="col" className="p-2">{label}</th>)}</tr></thead>
          <tbody>{data.members.map(member => <tr key={member.memberId} className="border-t border-border">
            <th scope="row" className="p-2 font-medium">{member.nickname}</th>
            <td className="p-2">{member.assignedTaskCount}개</td>
            <td className="p-2">{number.format(member.assignedWorkload)}</td>
            <td className="p-2">{number.format(member.sharePercent)}%</td>
          </tr>)}</tbody>
        </table></div>}
    </>}
  </InsightsSection>;
}

export function RecentCheckins({ projectId }: { projectId: number }) {
  const load = useCallback((signal: AbortSignal) => projectInsightsApi.recentCheckins(projectId, signal), [projectId]);
  const query = useApiQuery(load);
  const data = query.data;
  return <InsightsSection title="최근 체크인·연속 누락" {...query}>
    {data && <>
      {!data.rounds.length && <p className="text-sm text-muted-foreground">최근 체크인 회차가 없습니다.</p>}
      {data.rounds.map(({ round, summary, members }) => <details key={round.id} className="rounded border border-border p-2 text-sm">
        <summary className="cursor-pointer">{round.scheduledDate} · 제출 {summary.submitted}/{summary.eligible} · 미제출 {summary.missed} · 대기 {summary.pending}</summary>
        <ul className="mt-2 space-y-1">{members.map(member => <li key={member.memberId}>
          {member.nickname}{member.departed && " (탈퇴)"} · {checkinStatusLabel(member.status)}
        </li>)}</ul>
      </details>)}
      <h3 className="text-sm font-medium">팀원별 연속 누락</h3>
      {data.members.length ? <ul className="space-y-1 text-sm">{data.members.map(member => <li key={member.memberId}>
        {member.nickname}{member.departed && " (탈퇴)"} · {member.consecutiveMissedCount}회
      </li>)}</ul> : <p className="text-sm text-muted-foreground">표시할 팀원이 없습니다.</p>}
    </>}
  </InsightsSection>;
}

export function TaskCheckinHistory({ projectId, taskId }: { projectId: number; taskId: number }) {
  const [cursor, setCursor] = useState<number | null>(null);
  const load = useCallback((signal: AbortSignal) => projectInsightsApi.taskCheckins(projectId, taskId, cursor, signal), [projectId, taskId, cursor]);
  const query = useApiQuery(load);
  const data = query.data;
  return <InsightsSection title="이 작업의 체크인 이력" {...query}>
    {data && <>
      {!data.items.length && <p className="text-sm text-muted-foreground">이 작업의 체크인 기록이 없습니다.</p>}
      {data.items.map(item => <details key={item.round.id} className="rounded border border-border p-2 text-sm">
        <summary className="cursor-pointer">{item.round.scheduledDate} · 제출 {item.submissions.length}건</summary>
        {item.submissions.map(({ memberId, nickname, late, submittedAt, task }) => <div key={memberId} className="mt-2 space-y-1 border-t border-border pt-2">
          <p className="font-medium">{nickname} · {dateTime.format(new Date(submittedAt))}{late && " · 지각"}</p>
          <p>제출 당시 진행률 {task.progress}% · 하위 작업 {task.completedChildren}/{task.totalChildren}</p>
          {task.issue?.content && <p className="whitespace-pre-wrap break-words">이슈 ({task.issue.open ? "미해결" : "해결"}): {task.issue.content}</p>}
          {task.requestToTeam && <p className="whitespace-pre-wrap break-words">팀 요청: {task.requestToTeam}</p>}
          {task.nextAction && <p className="whitespace-pre-wrap break-words">다음 행동: {task.nextAction}</p>}
        </div>)}
      </details>)}
      <div className="flex gap-2">
        {cursor != null && <Btn onClick={() => setCursor(null)}>최신 기록으로</Btn>}
        {data.nextBeforeRoundId != null && <Btn onClick={() => setCursor(data.nextBeforeRoundId)}>이전 기록</Btn>}
      </div>
    </>}
  </InsightsSection>;
}
