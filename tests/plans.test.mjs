import test from "node:test";
import assert from "node:assert/strict";
import { createPlansApi } from "../src/api/plans.ts";

test("plan reads use separate draft, diagnostics and confirmed history endpoints", async () => {
  const calls = [];
  const signal = new AbortController().signal;
  const api = createPlansApi(async (path, options) => {
    calls.push(path);
    assert.equal(options.signal, signal);
  });
  await api.state(2, signal);
  await api.diagnostics(2, signal);
  await api.versions(2, signal);
  await api.changes(2, 3, signal);
  assert.deepEqual(calls, [
    "/projects/2/plan", "/projects/2/plan/diagnostics",
    "/projects/2/plans", "/projects/2/plans/3/changes",
  ]);
});

test("confirm forwards the latest check version, hash and acknowledged warning IDs", async () => {
  const check = { draftHash: "a".repeat(64), latestVersion: 2, warnings: [{ id: "warning-1" }] };
  const api = createPlansApi(async (path, options) => {
    if (path === "/projects/2/plan/check") return check;
    assert.equal(path, "/projects/2/plan/confirm");
    assert.deepEqual(options, {
      method: "POST",
      body: {
        expectedLatestVersion: 2, expectedDraftHash: check.draftHash,
        reason: "일정 조정", acknowledgedWarningIds: ["warning-1"],
      },
    });
  });
  await api.confirm(2, await api.check(2), " 일정 조정 ");
});
