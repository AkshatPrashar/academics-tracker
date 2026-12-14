import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeProgress, gradeQuiz } from '../src/lib/progress.js';
import { parseSyllabus } from '../src/lib/syllabus.js';

const course = {
  stages: [
    { _id: 's1', code: 'M1', title: 'One', substages: [{ _id: 'a' }, { _id: 'b' }, { _id: 'c', optional: true }], quiz: { questions: [{ correctIndex: 0, options: ['x', 'y'] }] } },
    { _id: 's2', code: 'M2', title: 'Two', substages: [{ _id: 'd' }], quiz: null },
    { _id: 's3', code: 'M3', title: 'Empty', substages: [], quiz: null },
  ],
};

test('fresh enrollment: nothing done, next is the first substage', () => {
  const p = computeProgress(course, { completed: [], quiz: [] });
  assert.equal(p.percent, 0);
  assert.equal(p.points, 0);
  assert.equal(p.stagesTotal, 2, 'empty stage is not countable');
  assert.equal(p.next.substageId, 'a');
  assert.equal(p.stages[2].countable, false);
});

test('a stage needs every required substage AND a quiz attempt to complete', () => {
  const noQuiz = computeProgress(course, { completed: [{ substageId: 'a' }, { substageId: 'b' }], quiz: [] });
  assert.equal(noQuiz.stages[0].complete, false);
  assert.equal(noQuiz.next.kind, 'quiz');
  assert.equal(noQuiz.percent, 50, '2 of 4 units: a, b, quiz1, d');

  const withQuiz = computeProgress(course, { completed: [{ substageId: 'a' }, { substageId: 'b' }], quiz: [{ stageId: 's1', attempts: 1, bestPercent: 0 }] });
  assert.equal(withQuiz.stages[0].complete, true, 'score does not matter, only the attempt');
  assert.equal(withQuiz.stagesDone, 1);
  assert.equal(withQuiz.next.substageId, 'd');
});

test('optional substages never block but still earn points', () => {
  const p = computeProgress(course, { completed: [{ substageId: 'a' }, { substageId: 'b' }, { substageId: 'c' }, { substageId: 'd' }], quiz: [{ stageId: 's1', attempts: 2, bestPercent: 100 }] });
  assert.equal(p.complete, true);
  assert.equal(p.percent, 100);
  assert.equal(p.points, 4 * 10 + 50 + 2 * 25);
});

test('completions pointing at removed substages are ignored', () => {
  const p = computeProgress(course, { completed: [{ substageId: 'ghost' }], quiz: [] });
  assert.equal(p.substagesDone, 0);
  assert.equal(p.points, 0);
});

test('gradeQuiz counts correct answers and treats null as wrong', () => {
  const quiz = { questions: [{ _id: 1, correctIndex: 1, options: ['a', 'b'] }, { _id: 2, correctIndex: 0, options: ['a', 'b'] }] };
  const g = gradeQuiz(quiz, [1, null]);
  assert.equal(g.correct, 1);
  assert.equal(g.percent, 50);
  assert.equal(g.results[1].correct, false);
});

test('parseSyllabus: codes, bullets, indentation and URLs', () => {
  const stages = parseSyllabus(`M1: Intro
- What an OS does https://example.com/os.pdf
- Processes
2. Scheduling
  Round robin
  MLFQ`);
  assert.equal(stages.length, 2);
  assert.equal(stages[0].code, 'M1');
  assert.equal(stages[0].substages.length, 2);
  assert.equal(stages[0].substages[0].title, 'What an OS does');
  assert.equal(stages[0].substages[0].resources[0].type, 'pdf');
  assert.equal(stages[1].code, '2');
  assert.equal(stages[1].substages[1].title, 'MLFQ');
});

test('parseSyllabus: a flat list becomes one stage', () => {
  const stages = parseSyllabus('Arrays\nStrings\nHashing');
  assert.equal(stages.length, 1);
  assert.equal(stages[0].substages.length, 3);
});
