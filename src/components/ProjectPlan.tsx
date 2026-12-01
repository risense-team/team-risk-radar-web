import { useCallback, useRef, useState } from "react";
import { Link } from "react-router";
import { ApiError } from "@/api/client";
import { plansApi, type Finding, type PlanDiagnostics } from "@/api/plans";
import { useAuth } from "@/auth/context";
import { useApiQuery } from "@/hooks/useApiQuery";
import { Btn } from "./ds";

export function PlanFindings({ findings, projectId }: { findings: Finding[]; projectId?: number }) {
  if (!findings.length) return null;
  return <ul className="space-y-2 text-sm">
    {findings.map(finding => <li key={finding.id} className="rounded-md bg-muted p-2">
      <strong>{finding.title}</strong> — {finding.message}
      {finding.recommendedAction && <p>{finding.recommendedAction}</p>}
      {projectId && [...new Set([finding.taskId, ...finding.relatedTaskIds])].filter(taskId => taskId !== null).map(taskId =>
        <Link className="mr-2 underline" key={taskId} to={`/projects/${projectId}/tasks/${taskId}`}>
          {taskId === finding.taskId ? "작업 상세" : `관련 작업 #${taskId}`}
        </Link>)}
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

function VersionChanges({ projectId, version }: { projectId: number; version: number }) {
  const load = useCallback((signal: AbortSignal) => plansApi.changes(projectId, version, signal), [projectId, version]);
  const query = useApiQuery(load);
  if (query.error) return <p role="alert">{query.error} <Btn onClick={query.retry}>다시 시도</Btn></p>;
  if (!query.data) return <p>변경 내역을 불러오는 중…</p>;
  const fields = query.data.projectFields;
  return <div className="space-y-2 text-sm">
    <p>{version === 1 ? "최초 확정" : `v${version - 1} 대비 변경`}</p>
    {fields && typeof fields === "object" && Object.keys(fields).length > 0
      ? <pre className="overflow-auto whitespace-pre-wrap">프로젝트 / 팀: {JSON.stringify(fields, null, 2)}</pre> : null}
    {query.data.tasks.map(task => <details key={task.taskId}>
      <summary>작업 #{task.taskId} · {({ ADDED: "추가", MODIFIED: "수정", REMOVED: "제외" })[task.type]} {task.changedFields.join(", ")}</summary>
      <pre className="overflow-auto whitespace-pre-wrap">변경 전: {JSON.stringify(task.before, null, 2)}{"\n"}변경 후: {JSON.stringify(task.after, null, 2)}</pre>
    </details>)}
  </div>;
}

export function ProjectPlan({ projectId, canConfirm, refreshKey }: { projectId: number; canConfirm: boolean; refreshKey: unknown }) {
  const { logout } = useAuth();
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
  return <section className="space-y-3 rounded-lg border border-border p-4" aria-label="계획 관리">
    <h2 className="font-semibold">{state?.planningStatus === "DRAFT" ? "계획 작성 중"
      : state ? `확정 계획 v${state.latestVersion}${state.planningStatus === "CHANGES_PENDING" ? " · 미확정 변경 있음" : ""}` : "계획 관리"}</h2>
    {overview.error && <p role="alert">{overview.error} <Btn onClick={overview.retry}>다시 시도</Btn></p>}
    <Btn disabled={busy} onClick={() => void run(false)}>계획 점검</Btn>
    {busy && <p role="status">계획 처리 중…</p>}
    {error && <p role="alert">{error}</p>}
    {check && <div className="space-y-2">
      <h3>점검 결과 · 오류 {check.errors.length}개 · 경고 {check.warnings.length}개</h3>
      <PlanFindings findings={check.errors} projectId={projectId} />
      <PlanFindings findings={check.warnings} projectId={projectId} />
      {canConfirm && check.canConfirm && !check.errors.length && <>
        {check.warnings.length > 0 && <label className="block">
          <input type="checkbox" checked={ack} disabled={busy} onChange={event => setAck(event.target.checked)} /> 경고를 모두 확인했습니다.
        </label>}
        {check.latestVersion > 0 && <label className="block">재확정 사유
          <textarea className="block w-full rounded border border-border p-2" value={reason} maxLength={1000} disabled={busy} onChange={event => setReason(event.target.value)} />
        </label>}
        <Btn variant="primary" disabled={busy || (check.warnings.length > 0 && !ack) || (check.latestVersion > 0 && !reason.trim())}
          onClick={() => void run(true)}>{check.latestVersion ? "계획 재확정" : "계획 확정"}</Btn>
      </>}
    </div>}
    {diagnostics && <div className="space-y-2">
      <h3 className="font-medium">확인할 내용{diagnostics.version ? ` · 확정 계획 v${diagnostics.version} 기준` : ""}</h3>
      {diagnostics.hasUnconfirmedChanges && <p className="text-sm">편집한 일정은 재확정 전까지 진단 기준에 반영되지 않습니다.</p>}
      {diagnostics.alerts.length ? <PlanFindings findings={diagnostics.alerts} projectId={projectId} /> : <p className="text-sm">현재 주의 사항이 없습니다.</p>}
    </div>}
    {versions.error && <p role="alert">{versions.error} <Btn onClick={versions.retry}>다시 시도</Btn></p>}
    {!!versions.data?.length && <details>
      <summary className="cursor-pointer">확정 버전 변경 내역</summary>
      {versions.data.map(item => <div className="mt-2" key={item.version}>
        <Btn onClick={() => setVersion(version === item.version ? undefined : item.version)}>v{item.version} · {item.confirmedByNickname} · {new Date(item.confirmedAt).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}</Btn>
        {item.reason && <p className="text-sm">{item.reason}</p>}
        {version === item.version && <VersionChanges projectId={projectId} version={item.version} />}
      </div>)}
    </details>}
  </section>;
}
