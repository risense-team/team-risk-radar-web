import { useCallback, useId, useRef, useState } from "react";
import { Link } from "react-router";
import { ApiError } from "@/api/client";
import { plansApi, type Finding, type PlanChanges, type PlanDiagnostics } from "@/api/plans";
import { useAuth } from "@/auth/context";
import { useApiQuery } from "@/hooks/useApiQuery";
import { Badge, Btn } from "./ds";

export function PlanFindings({ findings, projectId, compact = false }: { findings: Finding[]; projectId?: number; compact?: boolean }) {
  if (!findings.length) return null;
  return <ul className="space-y-2 text-sm">
    {findings.map(finding => <li key={finding.id} className="rounded-md bg-muted p-2">
      <strong>{finding.taskTitle || finding.title}</strong>
      {finding.taskTitle && <span> · {finding.title}</span>}
      {compact ? <details className="mt-1 text-muted-foreground">
        <summary className="cursor-pointer text-xs">이유 보기</summary>
        <p className="mt-1">{finding.message}</p>
        {finding.recommendedAction && <p>{finding.recommendedAction}</p>}
      </details> : (!finding.taskTitle || finding.code !== "UNASSIGNED") && <>
        <p>{finding.message}</p>
        {finding.recommendedAction && <p>{finding.recommendedAction}</p>}
      </>}
      {projectId && (finding.taskId != null || finding.relatedTaskIds.length > 0) && <div className="mt-1 flex flex-wrap gap-x-3">
        {[...new Set([finding.taskId, ...finding.relatedTaskIds])].filter(taskId => taskId !== null).map(taskId =>
        <Link className="underline" key={taskId} to={`/projects/${projectId}/tasks/${taskId}`}>
          {taskId === finding.taskId ? "작업 상세" : `관련 작업 #${taskId}`}
        </Link>)}
      </div>}
    </li>)}
  </ul>;
}

export function CheckinPlan({ plan, taskId }: { plan?: PlanDiagnostics | null; taskId?: number }) {
  if (!plan) return null;
  const findings = plan.alerts.filter(finding => taskId === undefined
    ? finding.taskId == null
    : finding.taskId === taskId || finding.relatedTaskIds.includes(taskId));
  return <>
    {taskId === undefined && <p className="text-sm text-muted-foreground">
      {plan.version ? `확정 계획 v${plan.version} 기준` : "확정 계획 없음"}
      {plan.hasUnconfirmedChanges && " · 미확정 변경 있음"}
    </p>}
    <PlanFindings findings={findings} />
  </>;
}

const changeLabels: Record<string, string> = {
  title: "이름", deadline: "제출 마감일", approvedMembers: "팀원 구성",
  startDate: "시작일", dueDate: "마감일", size: "작업 크기", sortOrder: "순서",
  cancelled: "취소 상태", assigneeMemberIds: "담당자", prerequisiteIds: "선행 작업",
};

function ChangeSummary({ changes }: { changes: PlanChanges }) {
  return <ul className="space-y-2 text-sm">
    {!!changes.projectFields.length && <li>프로젝트 · {changes.projectFields.map(field => changeLabels[field] ?? field).join(", ")} 변경</li>}
    {changes.tasks.map(({ taskId, type, before, after, changedFields }) => {
      const title = after?.title || before?.title || `작업 #${taskId}`;
      const dates = (["startDate", "dueDate"] as const).filter(field => before?.[field] !== after?.[field]);
      const otherFields = changedFields.filter(field => field !== "startDate" && field !== "dueDate");
      return <li key={taskId} className="border-b border-border pb-2 last:border-0 last:pb-0">
        <strong>{title}</strong>
        {type !== "MODIFIED" ? <span> · {type === "ADDED" ? "추가" : "제외"}</span> : <>
          {dates.map(field => <p key={field} className="text-muted-foreground">
            {changeLabels[field]}: {before?.[field] ?? "미정"} → {after?.[field] ?? "미정"}
          </p>)}
          {!!otherFields.length && <p className="text-muted-foreground">{otherFields.map(field => changeLabels[field] ?? field).join(", ")} 변경</p>}
        </>}
      </li>;
    })}
  </ul>;
}

function VersionChanges({ projectId, version }: { projectId: number; version: number }) {
  const load = useCallback((signal: AbortSignal) => plansApi.changes(projectId, version, signal), [projectId, version]);
  const query = useApiQuery(load);
  if (query.error) return <p role="alert">{query.error} <Btn onClick={query.retry}>다시 시도</Btn></p>;
  if (!query.data) return <p>변경 내역을 불러오는 중…</p>;
  return <div className="space-y-2 text-sm">
    <p>{version === 1 ? "최초 확정" : `v${version - 1} 대비 변경`}</p>
    <ChangeSummary changes={query.data} />
  </div>;
}

export function ProjectPlan({ projectId, canConfirm, refreshKey }: { projectId: number; canConfirm: boolean; refreshKey: unknown }) {
  const { logout } = useAuth();
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [refresh, setRefresh] = useState(0);
  const load = useCallback(async (signal: AbortSignal) => {
    const [state, diagnostics] = await Promise.all([plansApi.state(projectId, signal), plansApi.diagnostics(projectId, signal)]);
    return { state, diagnostics };
  }, [projectId]);
  const loadOverview = useCallback((signal: AbortSignal) => {
    void [refreshKey, refresh];
    return load(signal);
  }, [load, refreshKey, refresh]);
  const overview = useApiQuery(loadOverview);
  const [checked, setChecked] = useState<{ result: Awaited<ReturnType<typeof plansApi.check>>; key: unknown }>();
  const [ack, setAck] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [version, setVersion] = useState<number>();
  const inFlight = useRef(false);
  const check = checked && checked.key === refreshKey ? checked.result : undefined;
  const loadVersions = useCallback((signal: AbortSignal) => {
    void refresh;
    return plansApi.versions(projectId, signal);
  }, [projectId, refresh]);
  const versions = useApiQuery(loadVersions, false, !!overview.data?.state.latestVersion);

  async function inspect() {
    setChecked(undefined);
    setAck(false);
    setChecked({ result: await plansApi.check(projectId), key: refreshKey });
  }

  async function run(confirm: boolean) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      if (!confirm) await inspect();
      else if (check?.canConfirm && !check.errors.length && canConfirm &&
          (!check.warnings.length || ack) && (!check.latestVersion || reason.trim()) && reason.trim().length <= 1000) {
        await plansApi.confirm(projectId, check, reason);
        setChecked(undefined);
        setReason("");
        setAck(false);
        setRefresh(value => value + 1);
      }
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) logout();
      else {
        setError(failure instanceof Error ? failure.message : "계획을 처리하지 못했습니다.");
        if (confirm && failure instanceof ApiError && failure.status === 409) {
          setRefresh(value => value + 1);
          try { await inspect(); }
          catch (retryFailure) {
            if (retryFailure instanceof ApiError && retryFailure.status === 401) logout();
            else setError("계획이 변경되었거나 확정할 수 없습니다. 다시 점검해주세요.");
          }
        }
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  const state = overview.data?.state;
  const diagnostics = overview.data?.diagnostics;
  const showCheck = !!check && (state?.planningStatus !== "CONFIRMED" || check.errors.length > 0);
  return <>
    <Btn size="sm" aria-haspopup="dialog" onClick={() => {
      dialog.current?.showModal();
      void run(false);
    }}>
      일정 점검
    </Btn>
    <dialog ref={dialog} aria-labelledby={titleId}
      onClick={event => {
        if (event.target !== event.currentTarget) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX >= bounds.right ||
            event.clientY < bounds.top || event.clientY >= bounds.bottom) event.currentTarget.close();
      }}
      className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-md overflow-y-auto border-l border-border bg-background text-foreground shadow-xl backdrop:bg-black/30">
    <div className="space-y-4 p-5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id={titleId} className="font-semibold">일정 점검</h2>
      <Btn size="sm" variant="ghost" autoFocus onClick={() => dialog.current?.close()}>닫기</Btn>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="outline">{state?.planningStatus === "DRAFT" ? "계획 작성 중"
          : state ? `확정 계획 v${state.latestVersion}` : "계획 관리"}</Badge>
        {state?.planningStatus === "CHANGES_PENDING" && <Badge variant="caution">미확정 변경 있음</Badge>}
      </div>
    </div>
    {overview.error && <p role="alert">{overview.error} <Btn onClick={overview.retry}>다시 시도</Btn></p>}
    {busy && <p role="status">계획 처리 중…</p>}
    {error && <p role="alert">{error}</p>}
    {state?.planningStatus === "CHANGES_PENDING" && state.changes && <section className="space-y-2 rounded-md bg-muted p-3">
      <h3 className="text-sm font-semibold">이번에 바뀐 내용</h3>
      <ChangeSummary changes={state.changes} />
    </section>}
    {showCheck && <div className="space-y-3">
      {!!check.errors.length && <>
        <h3 className="text-sm font-medium">수정 필요 {check.errors.length}개</h3>
        <PlanFindings findings={check.errors} projectId={projectId} />
      </>}
      {canConfirm && check.canConfirm && !check.errors.length && <>
        {check.latestVersion > 0 && <label className="block">재확정 사유
          <textarea className="mt-1 block w-full rounded border border-border p-2" rows={2} value={reason} maxLength={1000} disabled={busy} onChange={event => setReason(event.target.value)} />
        </label>}
      </>}
      {!!check.warnings.length && <details className="space-y-2">
        <summary className="cursor-pointer text-sm">경고 {check.warnings.length}개 보기</summary>
        <PlanFindings findings={check.warnings} projectId={projectId} />
      </details>}
      {canConfirm && check.canConfirm && !check.errors.length && <>
        {!!check.warnings.length && <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={ack} disabled={busy} onChange={event => setAck(event.target.checked)} /> 경고를 모두 확인했습니다.
        </label>}
        <Btn variant="primary" disabled={busy || (check.warnings.length > 0 && !ack) || (check.latestVersion > 0 && !reason.trim())}
          onClick={() => void run(true)}>{check.latestVersion ? "계획 재확정" : "계획 확정"}</Btn>
      </>}
    </div>}
    {diagnostics && !!diagnostics.version && (diagnostics.alerts.length > 0 || diagnostics.hasUnconfirmedChanges) && <div className="space-y-2 border-t border-border pt-3">
      <h3 className="font-medium">확인할 내용{diagnostics.version ? ` · 확정 계획 v${diagnostics.version} 기준` : ""}</h3>
      {diagnostics.hasUnconfirmedChanges && <p className="text-xs text-muted-foreground">재확정 전까지 기존 일정을 기준으로 봐요.</p>}
      <PlanFindings findings={diagnostics.alerts} projectId={projectId} compact />
    </div>}
    {versions.error && <p role="alert">{versions.error} <Btn onClick={versions.retry}>다시 시도</Btn></p>}
    {!!versions.data?.length && <details>
      <summary className="cursor-pointer">확정 버전 변경 내역</summary>
      {versions.data.map(item => <div className="mt-2" key={item.version}>
        <Btn aria-expanded={version === item.version} onClick={() => setVersion(version === item.version ? undefined : item.version)}>v{item.version} · {item.confirmedByNickname} · {new Date(item.confirmedAt).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}</Btn>
        {version === item.version && <div className="mt-2 space-y-2">
          {item.reason && <p className="text-sm">{item.reason}</p>}
          <VersionChanges projectId={projectId} version={item.version} />
        </div>}
      </div>)}
    </details>}
    </div>
    </dialog>
  </>;
}
