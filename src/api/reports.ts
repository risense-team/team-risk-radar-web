import { apiRequest, ApiError } from './client.ts';
import { ROLE_LABELS } from './projects.ts';

type CheckinCounts = { eligible: number; submitted: number; late: number; missed: number };
export interface PlanComparison {
  hasConfirmedPlan: boolean;
  hasUnconfirmedChanges: boolean;
  initialPlan: { version: number } | null;
  finalPlan: { version: number } | null;
  tasks: {
    taskId: number; title: string; status?: string;
    initialDueDate: string | null; finalDueDate: string | null; currentDueDate: string | null;
    actualCompletedAt: string | null;
    completionDeltaDaysFromInitial: number | null;
    completionDeltaDaysFromFinal: number | null;
  }[];
}
export interface ProjectReport {
  project: { id: number; title: string; className: string | null; startDate: string; deadline: string; closedAt: string | null };
  tasks: { totalTasks: number; completedTasks: number; overdueTasks: number };
  checkins: CheckinCounts;
  members: {
    memberId: number; nickname: string; role: keyof typeof ROLE_LABELS;
    checkins: CheckinCounts; completedTasks: number; overdueTasks: number;
  }[];
  events: {
    id: string; type: string; occurredAt: string; taskTitle?: string | null;
    nickname?: string | null; actorNickname?: string | null; content?: string | null;
  }[];
  eventsTruncated?: boolean;
  planComparison?: PlanComparison;
}

const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const count = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) >= 0;
const checkins = (value: unknown) => object(value) &&
  ['eligible', 'submitted', 'late', 'missed'].every(key => count(value[key]));

export function createReportsApi(request = apiRequest) {
  return {
    async detail(projectId: string, signal?: AbortSignal) {
      if (!/^[1-9]\d*$/.test(projectId)) throw new ApiError(404, 'PROJECT_NOT_FOUND', '프로젝트를 찾을 수 없습니다.');
      const value = await request(`/projects/${projectId}/report`, { signal });
      if (!object(value) || !object(value.project) || String(value.project.id) !== projectId ||
          typeof value.project.title !== 'string' || typeof value.project.startDate !== 'string' ||
          typeof value.project.deadline !== 'string' ||
          !object(value.tasks) || !['totalTasks', 'completedTasks', 'overdueTasks'].every(key => count((value.tasks as Record<string, unknown>)[key])) ||
          !checkins(value.checkins) || !Array.isArray(value.members) || !value.members.every(member =>
            object(member) && count(member.memberId) && typeof member.nickname === 'string' &&
            typeof member.role === 'string' && Object.hasOwn(ROLE_LABELS, member.role) &&
            checkins(member.checkins) && count(member.completedTasks) && count(member.overdueTasks)) ||
          !Array.isArray(value.events) || !value.events.every(event =>
            object(event) && typeof event.id === 'string' && typeof event.type === 'string' && typeof event.occurredAt === 'string')) {
        throw new ApiError(502, 'INVALID_RESPONSE', '최종 리포트 응답 형식을 확인할 수 없습니다.');
      }
      return value as unknown as ProjectReport;
    },
  };
}
export const reportsApi = createReportsApi();
