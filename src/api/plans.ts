import { apiRequest } from "./client.ts";

export interface Finding {
  id: string;
  code?: string;
  taskId: number | null;
  taskTitle?: string | null;
  relatedTaskIds: number[];
  title: string;
  message: string;
  recommendedAction: string | null;
}

export interface PlanDiagnostics {
  version: number | null;
  hasUnconfirmedChanges: boolean;
  diagnosedAt: string;
  alerts: Finding[];
}

interface PlanState {
  planningStatus: "DRAFT" | "CONFIRMED" | "CHANGES_PENDING";
  latestVersion: number;
  changes?: PlanChanges | null;
}

interface PlanCheck {
  draftHash: string;
  latestVersion: number;
  canConfirm: boolean;
  errors: Finding[];
  warnings: Finding[];
}

interface PlanVersion {
  version: number;
  confirmedByNickname: string;
  confirmedAt: string;
  reason: string | null;
}

interface PlanTaskSnapshot {
  title: string;
  startDate: string | null;
  dueDate: string | null;
}

export interface PlanChanges {
  projectFields: string[];
  tasks: { taskId: number; type: "ADDED" | "MODIFIED" | "REMOVED"; changedFields: string[]; before: PlanTaskSnapshot | null; after: PlanTaskSnapshot | null }[];
}

const base = (projectId: number) => `/projects/${projectId}/plan`;

export function createPlansApi(request = apiRequest) {
  return {
    state: (projectId: number, signal?: AbortSignal) => request(base(projectId), { signal }) as Promise<PlanState>,
    check: (projectId: number, signal?: AbortSignal) => request(base(projectId) + "/check", { signal }) as Promise<PlanCheck>,
    diagnostics: (projectId: number, signal?: AbortSignal) => request(base(projectId) + "/diagnostics", { signal }) as Promise<PlanDiagnostics>,
    versions: (projectId: number, signal?: AbortSignal) => request(base(projectId) + "s", { signal }) as Promise<PlanVersion[]>,
    changes: (projectId: number, version: number, signal?: AbortSignal) =>
      request(base(projectId) + `s/${version}/changes`, { signal }) as Promise<PlanChanges>,
    confirm: (projectId: number, check: PlanCheck, reason: string) =>
      request(base(projectId) + "/confirm", {
        method: "POST",
        body: {
          expectedLatestVersion: check.latestVersion,
          expectedDraftHash: check.draftHash,
          reason: reason.trim() || null,
          acknowledgedWarningIds: check.warnings.map(warning => warning.id),
        },
      }),
  };
}

export const plansApi = createPlansApi();
