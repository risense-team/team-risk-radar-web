import { apiRequest, ApiError } from "./client.ts";
export const TASK_STATUS = {
  TODO: "시작 전",
  IN_PROGRESS: "진행 중",
  BLOCKED: "막힘",
  DONE: "완료",
  CANCELLED: "취소",
} as const;
export const TASK_SIZES = ["S", "M", "L", "XL"] as const;
export type TaskSize = (typeof TASK_SIZES)[number];
export interface TaskInput {
  title: string;
  size: TaskSize;
  dueDate: string | null;
  startDate?: string | null;
  sortOrder?: number | null;
}
export interface Task extends TaskInput {
  id: number;
  projectId: number;
  status: keyof typeof TASK_STATUS;
  progress: number;
  sortOrder: number;
  assignees: { memberId: number; nickname: string; assignedAt: string }[];
  updatedAt: string;
  revision?: number;
  riskScore?: number | null;
  riskLevel?: "SAFE" | "WATCH" | "CAUTION" | "DANGER" | "CRITICAL" | null;
  riskAssessmentStatus?: "ASSESSED" | "COMPLETED" | "EXCLUDED" | "INSUFFICIENT_DATA" | null;
  riskReasons?: { code: string; message: string }[] | null;
  overdue?: boolean;
  dueSoon?: boolean;
  missingCompletionEvidence?: boolean;
}
export interface Prerequisite {
  taskId: number;
  title: string;
  status: keyof typeof TASK_STATUS;
}
export interface Artifact {
  id: number;
  taskId: number;
  title: string;
  url: string;
  createdByMemberId: number;
  createdByNickname: string;
  createdAt: string;
}
export interface ArtifactInput {
  title: string;
  url: string;
}
export interface SubTask {
  id: number;
  taskId: number;
  title: string;
  completed: boolean;
  assigneeMemberId: number | null;
  assigneeNickname: string | null;
  sortOrder: number;
}
export interface SubTaskInput {
  title: string;
  assigneeMemberId: number | null;
  sortOrder?: number | null;
}
export interface TaskTemplate {
  template: string;
  name: string;
  tasks: { title: string; size: TaskSize; itemId?: string; prerequisiteItemIds?: string[] }[];
}
export interface TemplateSelection {
  itemId: string;
  startDate: string;
  dueDate: string;
  prerequisiteItemIds?: string[];
}
export interface Dependency {
  taskId: number;
  prerequisiteTaskId: number;
}
export interface AssignmentHistory {
  id: number;
  memberId: number;
  nickname: string;
  action: "ASSIGN" | "UNASSIGN";
  changedByMemberId: number;
  changedByNickname: string;
  changedAt: string;
}
const invalid = () =>
  new ApiError(502, "INVALID_RESPONSE", "작업 응답 형식을 확인할 수 없습니다.");
const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
function id(v: number | string) {
  if (!/^[1-9]\d*$/.test(String(v)))
    throw new ApiError(404, "TASK_NOT_FOUND", "작업을 찾을 수 없습니다.");
  return String(v);
}
function task(v: unknown): Task {
  if (
    !object(v) ||
    !Number.isSafeInteger(v.id) ||
    !Number.isSafeInteger(v.projectId) ||
    typeof v.title !== "string" ||
    !TASK_SIZES.includes(v.size as TaskSize) ||
    typeof v.status !== "string" ||
    !Object.hasOwn(TASK_STATUS, v.status) ||
    typeof v.progress !== "number" ||
    v.progress < 0 ||
    v.progress > 100 ||
    !Array.isArray(v.assignees) ||
    !v.assignees.every(
      (a) =>
        object(a) &&
        Number.isSafeInteger(a.memberId) &&
        typeof a.nickname === "string",
    ) ||
    (v.dueDate !== null && typeof v.dueDate !== "string") ||
    (v.startDate != null && typeof v.startDate !== "string") ||
    (v.revision !== undefined && (!Number.isSafeInteger(v.revision) || Number(v.revision) < 0)) ||
    (v.riskScore != null && (typeof v.riskScore !== "number" || !Number.isFinite(v.riskScore))) ||
    ["overdue", "dueSoon", "missingCompletionEvidence"].some(key => v[key] != null && typeof v[key] !== "boolean")
  )
    throw invalid();
  return v as unknown as Task;
}
function child(v: unknown): SubTask {
  if (
    !object(v) ||
    !Number.isSafeInteger(v.id) ||
    !Number.isSafeInteger(v.taskId) ||
    typeof v.title !== "string" ||
    typeof v.completed !== "boolean" ||
    (v.assigneeMemberId !== null && !Number.isSafeInteger(v.assigneeMemberId))
  )
    throw invalid();
  return v as unknown as SubTask;
}
function array<T>(v: unknown, parse: (item: unknown) => T) {
  if (!Array.isArray(v)) throw invalid();
  return v.map(parse);
}
export function createTasksApi(request = apiRequest) {
  const base = (p: number | string) => `/projects/${id(p)}/tasks`;
  const path = (p: number | string, t: number | string) => `${base(p)}/${id(t)}`;
  return {
    async list(p: number | string, signal?: AbortSignal) {
      return array(await request(base(p), { signal }), task);
    },
    async detail(p: number, t: string, signal?: AbortSignal) {
      return task(await request(path(p, t), { signal }));
    },
    async create(p: number, input: TaskInput) {
      return task(await request(base(p), { method: "POST", body: input }));
    },
    async update(p: number, t: number, input: TaskInput) {
      await request(path(p, t), { method: "PUT", body: input });
    },
    async schedule(p: number, t: number, body: { startDate: string; dueDate: string; expectedRevision: number }) {
      return task(await request(path(p, t) + "/schedule", { method: "PATCH", body }));
    },
    async dependencies(p: number | string, signal?: AbortSignal) {
      return array(await request(base(p) + "/dependencies", { signal }), v => {
        if (!object(v) || !Number.isSafeInteger(v.taskId) || !Number.isSafeInteger(v.prerequisiteTaskId)) throw invalid();
        return v as unknown as Dependency;
      });
    },
    async cancel(p: number, t: number) {
      await request(path(p, t) + "/cancel", { method: "POST" });
    },
    async assignees(p: number, t: number, memberIds: number[]) {
      await request(path(p, t) + "/assignees", {
        method: "PUT",
        body: { memberIds },
      });
    },
    async histories(p: number, t: number, signal?: AbortSignal) {
      return array(
        await request(path(p, t) + "/assignee-histories", { signal }),
        (v) => {
          if (
            !object(v) ||
            !Number.isSafeInteger(v.id) ||
            !Number.isSafeInteger(v.memberId) ||
            typeof v.nickname !== "string" ||
            !["ASSIGN", "UNASSIGN"].includes(String(v.action)) ||
            typeof v.changedAt !== "string"
          )
            throw invalid();
          return v as unknown as AssignmentHistory;
        },
      );
    },
    async templates(p: number | string, signal?: AbortSignal) {
      return array(await request(base(p) + "/templates", { signal }), (v) => {
        if (
          !object(v) ||
          typeof v.template !== "string" ||
          typeof v.name !== "string" ||
          !Array.isArray(v.tasks) ||
          !v.tasks.every(
            (t) =>
              object(t) &&
              typeof t.title === "string" &&
              (t.itemId === undefined || (typeof t.itemId === "string" && t.itemId.length > 0)) &&
              (t.prerequisiteItemIds == null || (Array.isArray(t.prerequisiteItemIds) &&
                t.prerequisiteItemIds.every(id => typeof id === "string"))) &&
              TASK_SIZES.includes(t.size as TaskSize),
          )
        )
          throw invalid();
        return v as unknown as TaskTemplate;
      });
    },
    async fromTemplate(p: number, template: string, schedule: string | null | TemplateSelection[]) {
      return array(
        await request(base(p) + "/from-template", {
          method: "POST",
          body: Array.isArray(schedule) ? { template, items: schedule } : { template, dueDate: schedule },
        }),
        task,
      );
    },
    async prerequisites(p: number | string, t: number, signal?: AbortSignal) {
      return array(
        await request(path(p, t) + "/prerequisites", { signal }),
        (v) => {
          if (
            !object(v) ||
            !Number.isSafeInteger(v.taskId) ||
            typeof v.title !== "string" ||
            typeof v.status !== "string" ||
            !Object.hasOwn(TASK_STATUS, v.status)
          )
            throw invalid();
          return v as unknown as Prerequisite;
        },
      );
    },
    async setPrerequisites(
      p: number,
      t: number,
      prerequisiteTaskIds: number[],
    ) {
      await request(path(p, t) + "/prerequisites", {
        method: "PUT",
        body: { prerequisiteTaskIds },
      });
    },
    async artifacts(p: number, t: number, signal?: AbortSignal) {
      return array(
        await request(path(p, t) + "/artifacts", { signal }),
        (v) => {
          if (
            !object(v) ||
            !Number.isSafeInteger(v.id) ||
            !Number.isSafeInteger(v.taskId) ||
            typeof v.title !== "string" ||
            typeof v.url !== "string" ||
            !Number.isSafeInteger(v.createdByMemberId) ||
            typeof v.createdByNickname !== "string" ||
            typeof v.createdAt !== "string"
          )
            throw invalid();
          return v as unknown as Artifact;
        },
      );
    },
    async addArtifact(p: number, t: number, input: ArtifactInput) {
      await request(path(p, t) + "/artifacts", {
        method: "POST",
        body: { title: input.title, url: input.url },
      });
    },
    async updateArtifact(
      p: number,
      t: number,
      artifactId: number,
      input: ArtifactInput,
    ) {
      await request(path(p, t) + `/artifacts/${id(artifactId)}`, {
        method: "PUT",
        body: { title: input.title, url: input.url },
      });
    },
    async deleteArtifact(p: number, t: number, artifactId: number) {
      await request(path(p, t) + `/artifacts/${id(artifactId)}`, {
        method: "DELETE",
      });
    },
    async children(p: number, t: number, signal?: AbortSignal) {
      return array(await request(path(p, t) + "/sub-tasks", { signal }), child);
    },
    async addChild(p: number, t: number, input: SubTaskInput) {
      return child(
        await request(path(p, t) + "/sub-tasks", {
          method: "POST",
          body: input,
        }),
      );
    },
    async updateChild(p: number, t: number, c: number, input: SubTaskInput) {
      await request(path(p, t) + `/sub-tasks/${id(c)}`, {
        method: "PUT",
        body: input,
      });
    },
    async deleteChild(p: number, t: number, c: number) {
      await request(path(p, t) + `/sub-tasks/${id(c)}`, { method: "DELETE" });
    },
    async completion(p: number, t: number, c: number, completed: boolean) {
      await request(path(p, t) + `/sub-tasks/${id(c)}/completion`, {
        method: "PATCH",
        body: { completed },
      });
    },
  };
}
export const tasksApi = createTasksApi();
