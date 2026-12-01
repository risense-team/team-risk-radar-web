import test from 'node:test';
import assert from 'node:assert/strict';
import { createReportsApi } from '../src/api/reports.ts';

test('loads the requested project report and preserves zero eligible check-ins', async () => {
  const checkins = { eligible: 0, submitted: 0, late: 0, missed: 0 };
  const report = {
    project: { id: 2, title: '보고서', className: null, startDate: '2026-11-25', deadline: '2026-11-30', closedAt: null },
    tasks: { totalTasks: 2, completedTasks: 1, overdueTasks: 0 },
    checkins,
    members: [{ memberId: 3, nickname: '팀원', role: 'MEMBER', checkins, completedTasks: 1, overdueTasks: 0 }],
    events: [],
  };
  const api = createReportsApi(async (path) => {
    assert.equal(path, '/projects/2/report');
    return report;
  });
  assert.deepEqual(await api.detail('2'), report);
  await assert.rejects(api.detail('bad-id'), { status: 404 });
  await assert.rejects(createReportsApi(async () => ({ ...report, events: null })).detail('2'), { status: 502 });
});
