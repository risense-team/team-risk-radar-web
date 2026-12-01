import type { Task } from "@/api/tasks";
import { RiskScore } from "./ds";

const statusLabels = {
  ASSESSED: "산정 완료",
  COMPLETED: "완료",
  EXCLUDED: "산정 제외",
  INSUFFICIENT_DATA: "정보 부족",
};

export function TaskRisk({ task }: { task: Task }) {
  const status = task.riskAssessmentStatus && statusLabels[task.riskAssessmentStatus];
  return <div className="space-y-1">
    <RiskScore score={task.riskScore ?? null} level={task.riskLevel} emptyLabel="미산정" />
    {status && <p className="text-xs text-muted-foreground">{status}</p>}
    {!!task.riskReasons?.length && <ul className="space-y-1 text-xs text-muted-foreground">
      {task.riskReasons.map(reason => <li key={reason.code}>{reason.message}</li>)}
    </ul>}
  </div>;
}
