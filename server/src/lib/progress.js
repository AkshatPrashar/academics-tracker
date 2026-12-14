/**
 * The progress engine. Pure functions, no database, so they are easy to test.
 *
 * Rules (the load-bearing ideas):
 *  - A substage is ticked by the student. Ticking is manual, reversible, any order.
 *  - A stage is complete when every required substage is ticked AND, if the stage has a
 *    quiz, that quiz has been attempted at least once. Score does not matter.
 *  - Optional substages never block completion, but ticking them still earns points.
 *  - A stage with no substages and no quiz is "empty": it neither counts nor blocks.
 *  - Course percent counts units, where a unit is one required substage or one stage quiz.
 *    100% therefore means every countable stage is complete.
 *  - Points: 10 per substage ticked, up to 50 per quiz (best percent / 2), 25 per stage completed.
 */

export const POINTS = { substage: 10, quizMax: 50, stage: 25 };

const hasQuiz = (stage) => !!(stage.quiz && stage.quiz.questions && stage.quiz.questions.length > 0);

export function computeProgress(course, enrollment) {
  const completed = new Set((enrollment?.completed || []).map((c) => String(c.substageId)));
  const quizByStage = new Map((enrollment?.quiz || []).map((q) => [String(q.stageId), q]));

  let unitsTotal = 0;
  let unitsDone = 0;
  let points = 0;
  let substagesDone = 0;
  let substagesTotal = 0;
  let stagesDone = 0;
  let stagesTotal = 0;
  let next = null;

  const stages = course.stages.map((stage) => {
    const stageId = String(stage._id);
    const substages = stage.substages || [];
    const required = substages.filter((s) => !s.optional);
    const done = substages.filter((s) => completed.has(String(s._id)));
    const requiredDone = required.filter((s) => completed.has(String(s._id)));
    const quiz = hasQuiz(stage);
    const q = quizByStage.get(stageId);
    const quizAttempted = quiz && !!q && q.attempts > 0;
    const countable = required.length > 0 || quiz;
    const complete = countable && requiredDone.length === required.length && (!quiz || quizAttempted);

    substagesTotal += required.length;
    substagesDone += requiredDone.length;
    unitsTotal += required.length + (quiz ? 1 : 0);
    unitsDone += requiredDone.length + (quizAttempted ? 1 : 0);
    if (countable) stagesTotal += 1;
    if (complete) stagesDone += 1;

    const quizPoints = quiz && q ? Math.floor((q.bestPercent || 0) / 2) : 0;
    points += done.length * POINTS.substage + Math.min(quizPoints, POINTS.quizMax) + (complete ? POINTS.stage : 0);

    if (!next && countable && !complete) {
      const pending = substages.find((s) => !completed.has(String(s._id)) && !s.optional);
      if (pending) {
        next = { stageId, stageCode: stage.code, stageTitle: stage.title, substageId: String(pending._id), title: pending.title, kind: 'substage' };
      } else if (quiz && !quizAttempted) {
        next = { stageId, stageCode: stage.code, stageTitle: stage.title, title: stage.quiz.title || `${stage.title} quiz`, kind: 'quiz' };
      }
    }

    const started = done.length > 0 || quizAttempted;
    return {
      stageId,
      code: stage.code,
      title: stage.title,
      total: substages.length,
      done: done.length,
      requiredTotal: required.length,
      requiredDone: requiredDone.length,
      hasQuiz: quiz,
      quizAttempted,
      attempts: q?.attempts || 0,
      bestPercent: q?.bestPercent || 0,
      countable,
      complete,
      status: complete ? 'done' : started ? 'active' : 'todo',
    };
  });

  const percent = unitsTotal ? Math.round((unitsDone / unitsTotal) * 100) : 0;
  return {
    percent,
    points,
    substagesDone,
    substagesTotal,
    stagesDone,
    stagesTotal,
    unitsDone,
    unitsTotal,
    complete: unitsTotal > 0 && unitsDone === unitsTotal,
    next,
    stages,
  };
}

/** Write the denormalised fields onto an enrollment document. Returns the computed progress. */
export function applyProgress(enrollment, course) {
  const p = computeProgress(course, enrollment);
  enrollment.percent = p.percent;
  enrollment.points = p.points;
  enrollment.substagesDone = p.substagesDone;
  enrollment.stagesDone = p.stagesDone;
  if (p.complete && !enrollment.completedAt) enrollment.completedAt = new Date();
  if (!p.complete) enrollment.completedAt = null;
  return p;
}

/** Grade a quiz. `answers[i]` is the chosen option index or null. */
export function gradeQuiz(quiz, answers) {
  const questions = quiz.questions || [];
  let correct = 0;
  const results = questions.map((qn, i) => {
    const chosen = Number.isInteger(answers[i]) ? answers[i] : null;
    const ok = chosen === qn.correctIndex;
    if (ok) correct += 1;
    return { questionId: String(qn._id), chosen, correctIndex: qn.correctIndex, correct: ok, explanation: qn.explanation || '' };
  });
  const total = questions.length;
  const percent = total ? Math.round((correct / total) * 100) : 0;
  return { correct, total, percent, results };
}
