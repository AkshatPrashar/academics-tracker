import { computeProgress } from './progress.js';

const DAY = 86_400_000;
const pct = (n, d) => (d ? Math.round((n / d) * 100) : 0);

/**
 * Cohort analytics for one course. `enrollments` must have `studentId` populated with
 * name, email, year, section. Everything is computed in memory: a college cohort is small.
 */
export function courseAnalytics(course, enrollments, { now = new Date(), inactiveAfterDays = 14 } = {}) {
  const rows = enrollments.map((e) => {
    const p = computeProgress(course, e);
    const s = e.studentId || {};
    const inactiveDays = e.lastActivityAt ? Math.floor((now - new Date(e.lastActivityAt)) / DAY) : null;
    const attempted = p.stages.filter((st) => st.hasQuiz && st.quizAttempted);
    const quizAvg = attempted.length ? Math.round(attempted.reduce((a, st) => a + st.bestPercent, 0) / attempted.length) : null;
    return {
      studentId: String(s._id || e.studentId),
      name: s.name || 'Unknown',
      email: s.email || '',
      year: s.year ?? null,
      section: s.section ?? null,
      percent: p.percent,
      points: p.points,
      stagesDone: p.stagesDone,
      stagesTotal: p.stagesTotal,
      substagesDone: p.substagesDone,
      substagesTotal: p.substagesTotal,
      quizAvg,
      currentStage: p.complete ? null : p.next ? { code: p.next.stageCode, title: p.next.stageTitle, kind: p.next.kind, itemTitle: p.next.title } : null,
      lastActivityAt: e.lastActivityAt || null,
      inactiveDays,
      complete: p.complete,
      enrolledAt: e.createdAt || null,
      _progress: p,
      _completed: new Set((e.completed || []).map((c) => String(c.substageId))),
    };
  });

  const n = rows.length;
  const avgPercent = n ? Math.round(rows.reduce((a, r) => a + r.percent, 0) / n) : 0;
  const distribution = [0, 0, 0, 0, 0];
  for (const r of rows) distribution[Math.min(4, Math.floor(r.percent / 20))] += 1;

  const stages = course.stages.map((stage, si) => {
    const per = rows.map((r) => r._progress.stages[si]);
    const completedCount = per.filter((s) => s.complete).length;
    const startedCount = per.filter((s) => s.status !== 'todo').length;
    let quiz = null;
    if (per.length && per[0].hasQuiz) {
      const attempted = per.filter((s) => s.quizAttempted);
      quiz = {
        attemptedCount: attempted.length,
        attemptedPct: pct(attempted.length, n),
        avgBest: attempted.length ? Math.round(attempted.reduce((a, s) => a + s.bestPercent, 0) / attempted.length) : null,
        avgAttempts: attempted.length ? Math.round((attempted.reduce((a, s) => a + s.attempts, 0) / attempted.length) * 10) / 10 : null,
        lowScorers: attempted.filter((s) => s.bestPercent < 50).length,
      };
    } else if (stage.quiz && stage.quiz.questions?.length) {
      quiz = { attemptedCount: 0, attemptedPct: 0, avgBest: null, avgAttempts: null, lowScorers: 0 };
    }
    const substages = stage.substages.map((ss) => {
      const id = String(ss._id);
      const done = rows.filter((r) => r._completed.has(id)).length;
      return { substageId: id, title: ss.title, optional: !!ss.optional, completedCount: done, completedPct: pct(done, n) };
    });
    return {
      stageId: String(stage._id),
      code: stage.code,
      title: stage.title,
      completedCount,
      completedPct: pct(completedCount, n),
      startedCount,
      startedPct: pct(startedCount, n),
      quiz,
      substages,
    };
  });

  // Where students are right now: group by each student's next item.
  const at = new Map();
  for (const r of rows) {
    const nx = r._progress.next;
    if (!nx) continue;
    const key = nx.kind === 'quiz' ? `quiz:${nx.stageId}` : `substage:${nx.substageId}`;
    const cur = at.get(key) || { key, kind: nx.kind, stageId: nx.stageId, stageCode: nx.stageCode, stageTitle: nx.stageTitle, title: nx.title, count: 0 };
    cur.count += 1;
    at.set(key, cur);
  }
  const hotspots = [...at.values()].sort((a, b) => b.count - a.count).slice(0, 6);

  // Falling behind: bottom quartile (when that is meaningfully below the average) or inactive.
  const sortedPct = rows.map((r) => r.percent).sort((a, b) => a - b);
  const q1 = n >= 4 ? sortedPct[Math.floor(n * 0.25)] : null;
  const behind = rows
    .filter((r) => !r.complete)
    .map((r) => {
      const reasons = [];
      if (r.inactiveDays !== null && r.inactiveDays >= inactiveAfterDays) reasons.push(`inactive ${r.inactiveDays} days`);
      if (q1 !== null && r.percent <= q1 && r.percent < avgPercent) reasons.push('bottom quartile');
      return reasons.length ? { ...strip(r), reasons } : null;
    })
    .filter(Boolean)
    .sort((a, b) => (b.inactiveDays ?? 0) - (a.inactiveDays ?? 0) || a.percent - b.percent);

  return {
    enrolled: n,
    activeLast7: rows.filter((r) => r.inactiveDays !== null && r.inactiveDays <= 7).length,
    avgPercent,
    completedCount: rows.filter((r) => r.complete).length,
    distribution: distribution.map((count, i) => ({ label: i === 4 ? '80–100%' : `${i * 20}–${i * 20 + 19}%`, count })),
    stages,
    hotspots,
    behind,
    students: rows.map(strip).sort((a, b) => b.percent - a.percent || b.points - a.points),
  };
}

function strip(r) {
  // eslint-disable-next-line no-unused-vars
  const { _progress, _completed, ...rest } = r;
  return rest;
}
