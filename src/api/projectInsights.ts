import { apiRequest, ApiError } from "./client.ts";
import type { CheckinRound, CheckinSnapshot } from "./checkins.ts";
import type { CheckinCounts, MemberCheckinStatus } from "./checkinOverview.ts";

interface Workload {
  totalWorkload: number;
  unassignedWorkload: number;
  unassignedSharePercent: number;
  members: { memberId: number; nickname: string; assignedTaskCount: number; assignedWorkload: number; sharePercent: number }[];
}

interface RecentCheckins {
  rounds: {
    round: CheckinRound;
    summary: CheckinCounts;
    members: MemberCheckinStatus[];
  }[];
  members: { memberId: number; nickname: string; departed: boolean; consecutiveMissedCount: number }[];
}

interface TaskCheckinPage {
  items: {
    round: CheckinRound;
    submissions: { memberId: number; nickname: string; late: boolean; submittedAt: string; task: CheckinSnapshot }[];
  }[];
  nextBeforeRoundId: number | null;
}

function id(value: number) {
  if (!Number.isSafeInteger(value) || value < 1) throw new ApiError(400, "INVALID_REQUEST", "올바른 프로젝트·작업 번호가 필요합니다.");
  return value;
}

async function read<Result>(path: string, lists: string[], signal?: AbortSignal): Promise<Result> {
  const value = await apiRequest(path, { signal });
  if (!value || typeof value !== "object" || !lists.every(key => Array.isArray((value as Record<string, unknown>)[key]))) {
    throw new ApiError(502, "INVALID_RESPONSE", "조회 응답 형식을 확인할 수 없습니다.");
  }
  return value as Result;
}

export const projectInsightsApi = {
  workload: (projectId: number, signal?: AbortSignal) =>
    read<Workload>(`/projects/${id(projectId)}/workload`, ["members"], signal),
  recentCheckins: (projectId: number, signal?: AbortSignal) =>
    read<RecentCheckins>(`/projects/${id(projectId)}/checkins/recent`, ["rounds", "members"], signal),
  taskCheckins: (projectId: number, taskId: number, beforeRoundId: number | null, signal?: AbortSignal) =>
    read<TaskCheckinPage>(`/projects/${id(projectId)}/tasks/${id(taskId)}/checkins${beforeRoundId == null ? "" : `?beforeRoundId=${id(beforeRoundId)}`}`, ["items"], signal),
};
