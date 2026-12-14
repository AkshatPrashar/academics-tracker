import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeTeamProgress, fileKindOf, meetingsForTeam, FILE_MIME } from '../src/lib/projectProgress.js';

const D = (day) => new Date(Date.UTC(2026, 0, day, 18)); // 18:00 UTC on Jan <day>
const now = D(15);

const project = {
  milestones: [
    // deliberately out of order: progress sorts by due date
    { _id: 'report', title: 'Final report', kind: 'submission', dueAt: D(30), required: true },
    { _id: 'problem', title: 'Problem statement', kind: 'checkpoint', dueAt: D(5), required: true },
    { _id: 'ppt', title: 'Review 1 PPT', kind: 'submission', dueAt: D(10), required: true },
    { _id: 'guide', title: 'Guide meeting', kind: 'meeting', dueAt: D(12), required: true },
    { _id: 'extra', title: 'Optional demo video', kind: 'submission', dueAt: D(8), required: false },
  ],
};

const entry = (id, milestoneId, day, status = 'pending') => ({ _id: id, milestoneId, createdAt: D(day), review: { status } });
const stateOf = (p, id) => p.milestones.find((m) => m.milestoneId === id).state;

test('fresh team: past-due work is overdue, future work is upcoming', () => {
  const p = computeTeamProgress(project, [], now, []);
  assert.deepEqual(p.milestones.map((m) => m.milestoneId), ['problem', 'extra', 'ppt', 'guide', 'report'], 'sorted by due date');
  assert.equal(stateOf(p, 'problem'), 'overdue');
  assert.equal(stateOf(p, 'ppt'), 'overdue');
  assert.equal(stateOf(p, 'report'), 'upcoming');
  assert.equal(p.overdueCount, 2, 'optional milestones never count as overdue');
  assert.equal(p.percent, 0);
  assert.equal(p.nextMilestone.milestoneId, 'problem');
});

test('on time is done, late is submitted_late, and both count toward percent', () => {
  const p = computeTeamProgress(project, [entry('e1', 'problem', 4), entry('e2', 'ppt', 11)], now, []);
  assert.equal(stateOf(p, 'problem'), 'done');
  assert.equal(stateOf(p, 'ppt'), 'submitted_late');
  assert.equal(p.lateCount, 1);
  assert.equal(p.overdueCount, 0);
  // required and not not_scheduled: problem, ppt, report (guide is not_scheduled) => 2/3
  assert.equal(p.requiredCount, 3);
  assert.equal(p.percent, 67);
});

test('changes requested on the latest entry; a resubmission clears it without making it late', () => {
  let p = computeTeamProgress(project, [entry('e1', 'problem', 3, 'changes_requested')], now, []);
  assert.equal(stateOf(p, 'problem'), 'changes_requested');
  assert.equal(p.nextMilestone.milestoneId, 'problem', 'changes requested is still something to do');

  p = computeTeamProgress(project, [entry('e1', 'problem', 3, 'changes_requested'), entry('e2', 'problem', 9)], now, []);
  assert.equal(stateOf(p, 'problem'), 'done', 'lateness is judged by the first submission');
  const cell = p.milestones.find((m) => m.milestoneId === 'problem');
  assert.equal(cell.entryId, 'e2');
  assert.equal(cell.entryCount, 2);
});

test('meeting milestone: held meeting is done, cancelled is not', () => {
  const held = { milestoneId: 'guide', startsAt: D(11), status: 'scheduled', teamIds: [] };
  let p = computeTeamProgress(project, [], now, [held]);
  assert.equal(stateOf(p, 'guide'), 'done');

  p = computeTeamProgress(project, [], now, [{ ...held, status: 'cancelled' }]);
  assert.equal(stateOf(p, 'guide'), 'not_scheduled');

  p = computeTeamProgress(project, [], now, [{ ...held, startsAt: D(20) }]);
  assert.equal(stateOf(p, 'guide'), 'upcoming', 'rescheduled into the future');
});

test('past-due meeting with nothing scheduled is not_scheduled: not overdue and not in percent', () => {
  const entries = [entry('e1', 'problem', 4), entry('e2', 'ppt', 9)];
  const p = computeTeamProgress(project, entries, now, []);
  const guide = p.milestones.find((m) => m.milestoneId === 'guide');
  assert.equal(guide.state, 'not_scheduled');
  assert.equal(guide.needsScheduling, true);
  assert.equal(p.overdueCount, 0);
  assert.equal(p.notScheduledCount, 1);
  assert.equal(p.requiredCount, 3, 'guide is left out of the denominator');
  assert.equal(p.percent, 67);
  assert.notEqual(p.nextMilestone.milestoneId, 'guide', 'the team cannot act on it');

  // Before its due date an unscheduled meeting is just upcoming, but still flagged for the teacher.
  const early = computeTeamProgress(project, [], D(2), []);
  const g = early.milestones.find((m) => m.milestoneId === 'guide');
  assert.equal(g.state, 'upcoming');
  assert.equal(g.needsScheduling, true);
});

test('optional milestones never affect percent; entries for removed milestones are ignored', () => {
  const p = computeTeamProgress(project, [entry('e1', 'extra', 7), entry('x', 'ghost', 7), { _id: 'free', milestoneId: null, createdAt: D(7) }], now, []);
  assert.equal(stateOf(p, 'extra'), 'done');
  assert.equal(p.doneCount, 0);
  assert.equal(p.percent, 0);
});

test('everything done gives 100% and no next milestone', () => {
  const entries = [entry('a', 'problem', 1), entry('b', 'ppt', 2), entry('c', 'report', 3)];
  const p = computeTeamProgress(project, entries, now, [{ milestoneId: 'guide', startsAt: D(12), status: 'done', teamIds: [] }]);
  assert.equal(p.percent, 100);
  assert.equal(p.nextMilestone, null);
});

test('an empty timeline is 0%', () => {
  const p = computeTeamProgress({ milestones: [] }, [], now);
  assert.equal(p.percent, 0);
  assert.equal(p.nextMilestone, null);
});

test('fileKindOf needs both extension and mimetype', () => {
  assert.equal(fileKindOf('Review1.PPTX', FILE_MIME.pptx), 'pptx');
  assert.equal(fileKindOf('report.pdf', 'application/pdf'), 'pdf');
  assert.equal(fileKindOf('report.docx', FILE_MIME.docx), 'docx');
  assert.equal(fileKindOf('report.pdf', 'application/octet-stream'), null);
  assert.equal(fileKindOf('evil.exe', 'application/pdf'), null);
});

test('meetingsForTeam keeps all-team meetings and ones naming the team', () => {
  const ms = [{ teamIds: [] }, { teamIds: ['t1'] }, { teamIds: ['t2'] }];
  assert.equal(meetingsForTeam(ms, 't1').length, 2);
});
