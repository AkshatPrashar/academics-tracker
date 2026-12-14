/**
 * Project progress rules. Pure functions, no database, so they are easy to test
 * (same spirit as lib/progress.js).
 *
 * Milestone states for one team:
 *  - submission / checkpoint
 *      changes_requested  the team's latest entry was reviewed "changes requested"
 *      submitted_late     the team's FIRST entry came after dueAt (a resubmission never makes it late)
 *      done               an entry exists (pending or approved review)
 *      overdue            past due with nothing posted
 *      upcoming           not due yet, nothing posted
 *  - meeting
 *      done               a linked meeting (not cancelled) has started
 *      upcoming           a linked meeting is scheduled in the future, or the due date has not passed
 *      not_scheduled      past due and no linked meeting was held. That is on the teacher, not
 *                         the team, so it is never "overdue" and is left out of percent.
 *
 * percent = required milestones done or submitted_late ÷ required milestones (minus not_scheduled ones).
 * Projects award no leaderboard points.
 */

export const MILESTONE_STATES = ['done', 'submitted_late', 'changes_requested', 'overdue', 'upcoming', 'not_scheduled'];

const FILE_EXT = { pdf: '.pdf', pptx: '.pptx', docx: '.docx' };
export const FILE_MIME = {
  pdf: 'application/pdf',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

/** 'pdf' | 'pptx' | 'docx' when BOTH the extension and the mimetype agree, otherwise null. */
export function fileKindOf(name = '', mimetype = '') {
  const lower = String(name).toLowerCase();
  for (const [kind, ext] of Object.entries(FILE_EXT)) {
    if (lower.endsWith(ext) && mimetype === FILE_MIME[kind]) return kind;
  }
  return null;
}

const time = (d) => new Date(d).getTime();
const byDue = (a, b) => time(a.dueAt) - time(b.dueAt);

/**
 * @param project   { milestones: [{ _id, title, kind, dueAt, required }] }
 * @param entries   this team's entries ({ _id, milestoneId, createdAt, review })
 * @param now       Date
 * @param meetings  meetings that apply to this team (teamIds empty or including it)
 */
export function computeTeamProgress(project, entries = [], now = new Date(), meetings = []) {
  const nowMs = time(now);
  const byMilestone = new Map();
  for (const e of entries) {
    if (!e.milestoneId) continue;
    const k = String(e.milestoneId);
    if (!byMilestone.has(k)) byMilestone.set(k, []);
    byMilestone.get(k).push(e);
  }
  for (const list of byMilestone.values()) list.sort((a, b) => time(a.createdAt) - time(b.createdAt));

  let requiredCount = 0;
  let doneCount = 0;
  let lateCount = 0;
  let overdueCount = 0;
  let notScheduledCount = 0;
  let nextMilestone = null;

  const milestones = [...(project.milestones || [])].sort(byDue).map((m) => {
    const id = String(m._id);
    const due = time(m.dueAt);
    const required = m.required !== false;
    const cell = { milestoneId: id, title: m.title, kind: m.kind, dueAt: m.dueAt, required, state: 'upcoming', entryId: null, entryCount: 0, submittedAt: null, review: null, meeting: null, needsScheduling: false };

    if (m.kind === 'meeting') {
      const linked = meetings.filter((mt) => String(mt.milestoneId || '') === id && mt.status !== 'cancelled').sort((a, b) => time(a.startsAt) - time(b.startsAt));
      const held = linked.filter((mt) => time(mt.startsAt) <= nowMs);
      const ahead = linked.find((mt) => time(mt.startsAt) > nowMs);
      cell.meeting = held.length ? held[held.length - 1] : ahead || null;
      if (held.length) cell.state = 'done';
      else if (ahead) cell.state = 'upcoming';
      else if (due < nowMs) cell.state = 'not_scheduled';
      else cell.state = 'upcoming';
      cell.needsScheduling = !linked.length;
    } else {
      const list = byMilestone.get(id) || [];
      cell.entryCount = list.length;
      if (list.length) {
        const first = list[0];
        const latest = list[list.length - 1];
        cell.entryId = String(latest._id);
        cell.submittedAt = latest.createdAt;
        cell.review = latest.review || null;
        if (latest.review?.status === 'changes_requested') cell.state = 'changes_requested';
        else if (time(first.createdAt) > due) cell.state = 'submitted_late';
        else cell.state = 'done';
      } else {
        cell.state = due < nowMs ? 'overdue' : 'upcoming';
      }
    }

    if (cell.state === 'submitted_late') lateCount += 1;
    if (cell.state === 'not_scheduled') notScheduledCount += 1;
    if (required && cell.state !== 'not_scheduled') {
      requiredCount += 1;
      if (cell.state === 'done' || cell.state === 'submitted_late') doneCount += 1;
      if (cell.state === 'overdue') overdueCount += 1;
    }
    const actionable = ['upcoming', 'changes_requested'].includes(cell.state) || (cell.state === 'overdue' && required);
    if (!nextMilestone && actionable) {
      nextMilestone = { milestoneId: id, title: m.title, kind: m.kind, dueAt: m.dueAt, state: cell.state };
    }
    return cell;
  });

  return {
    percent: requiredCount ? Math.round((doneCount / requiredCount) * 100) : 0,
    doneCount,
    requiredCount,
    lateCount,
    overdueCount,
    notScheduledCount,
    nextMilestone,
    milestones,
  };
}

/** Meetings that apply to a team: addressed to every team, or to this one. */
export const meetingsForTeam = (meetings, teamId) => meetings.filter((m) => !m.teamIds?.length || m.teamIds.some((t) => String(t) === String(teamId)));
