import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { connectDb, disconnectDb } from '../src/db.js';
import { Institution, User } from '../src/models/index.js';
import { hashPassword } from '../src/lib/password.js';

const app = createApp();
const tokens = {};
let courseId;
let stageId;
let substageIds;

before(async () => {
  await connectDb({ uri: '', persist: false });
  const inst = await Institution.create({ name: 'Test College', slug: 'test' });
  const hash = await hashPassword('Password1');
  const mk = (name, role, extra = {}) => ({ institutionId: inst._id, name, email: `${name}@t.edu`, role, passwordHash: hash, mustChangePassword: false, ...extra });
  await User.insertMany([mk('admin', 'admin'), mk('teacher', 'teacher'), mk('other', 'teacher'), mk('stu1', 'student', { year: 3, section: 'A' }), mk('stu2', 'student', { year: 3, section: 'B' })]);
  for (const who of ['admin', 'teacher', 'other', 'stu1', 'stu2']) {
    const res = await request(app).post('/api/auth/login').send({ email: `${who}@t.edu`, password: 'Password1' });
    assert.equal(res.status, 200, res.text);
    tokens[who] = res.body.token;
  }
});

after(async () => {
  await disconnectDb();
});

const as = (who) => ({ Authorization: `Bearer ${tokens[who]}` });

test('login rejects a wrong password', async () => {
  const res = await request(app).post('/api/auth/login').send({ email: 'stu1@t.edu', password: 'nope' });
  assert.equal(res.status, 401);
});

test('teacher creates, structures and publishes a course', async () => {
  let res = await request(app).post('/api/courses').set(as('teacher')).send({ title: 'OS', subject: 'BCS303', targetYear: 3 });
  assert.equal(res.status, 201, res.text);
  courseId = res.body.course._id;

  res = await request(app).post(`/api/courses/${courseId}/publish`).set(as('teacher'));
  assert.equal(res.status, 400, 'cannot publish an empty course');

  res = await request(app)
    .put(`/api/courses/${courseId}/structure`)
    .set(as('teacher'))
    .send({
      stages: [
        {
          code: 'M1',
          title: 'Intro',
          substages: [{ title: 'A', resources: [{ type: 'link', title: 'x', url: 'https://example.com' }] }, { title: 'B' }],
          quiz: { title: 'Q', questions: [{ text: '1+1?', options: ['2', '3'], correctIndex: 0 }, { text: '2+2?', options: ['4', '5'], correctIndex: 0 }] },
        },
        { code: 'M2', title: 'Next', substages: [{ title: 'C' }] },
      ],
    });
  assert.equal(res.status, 200, res.text);
  stageId = res.body.course.stages[0]._id;
  substageIds = res.body.course.stages.flatMap((s) => s.substages.map((x) => x._id));
  assert.equal(substageIds.length, 3);

  res = await request(app).put(`/api/courses/${courseId}/structure`).set(as('other')).send({ stages: [] });
  assert.equal(res.status, 403, 'another teacher cannot edit it');

  res = await request(app).get(`/api/courses/${courseId}`).set(as('stu1'));
  assert.equal(res.status, 404, 'drafts are invisible to students');

  res = await request(app).post(`/api/courses/${courseId}/publish`).set(as('teacher'));
  assert.equal(res.status, 200, res.text);
});

test('student enrols, ticks substages, attempts the quiz, and completes stage 1', async () => {
  let res = await request(app).get(`/api/courses/${courseId}`).set(as('stu1'));
  assert.equal(res.status, 200);
  assert.equal(res.body.course.stages[0].quiz.questionCount, 2);
  assert.equal(res.body.course.stages[0].quiz.questions, undefined, 'answers never reach students');

  res = await request(app).put(`/api/courses/${courseId}/substages/${substageIds[0]}`).set(as('stu1')).send({ done: true });
  assert.equal(res.status, 400, 'must enrol first');

  res = await request(app).post(`/api/courses/${courseId}/enroll`).set(as('stu1'));
  assert.equal(res.status, 201);

  for (const id of substageIds.slice(0, 2)) {
    res = await request(app).put(`/api/courses/${courseId}/substages/${id}`).set(as('stu1')).send({ done: true });
    assert.equal(res.status, 200, res.text);
  }
  assert.equal(res.body.progress.stages[0].complete, false, 'quiz not attempted yet');
  assert.equal(res.body.progress.next.kind, 'quiz');

  res = await request(app).post(`/api/courses/${courseId}/quiz/${stageId}/attempts`).set(as('stu1')).send({ answers: [0, 1] });
  assert.equal(res.status, 201, res.text);
  assert.equal(res.body.attempt.percent, 50);
  assert.equal(res.body.progress.stages[0].complete, true, 'any attempt completes the stage');
  assert.equal(res.body.progress.percent, 75);

  res = await request(app).get(`/api/courses/${courseId}/quiz/${stageId}`).set(as('stu1'));
  assert.equal(res.body.attempts.length, 1);
  assert.equal(res.body.best.bestPercent, 50);

  res = await request(app).get('/api/me/dashboard').set(as('stu1'));
  assert.equal(res.status, 200);
  assert.equal(res.body.stats.rank, 1);
});

test('leaderboard ranks and analytics are teacher-only', async () => {
  await request(app).post(`/api/courses/${courseId}/enroll`).set(as('stu2'));
  let res = await request(app).get(`/api/courses/${courseId}/leaderboard`).set(as('stu2'));
  assert.equal(res.status, 200);
  assert.equal(res.body.entries[0].name, 'stu1');
  assert.equal(res.body.me.rank, 2);

  res = await request(app).get(`/api/courses/${courseId}/analytics`).set(as('stu1'));
  assert.equal(res.status, 403);

  res = await request(app).get(`/api/courses/${courseId}/analytics`).set(as('teacher'));
  assert.equal(res.status, 200, res.text);
  assert.equal(res.body.analytics.enrolled, 2);
  assert.equal(res.body.analytics.stages[0].completedCount, 1);
  assert.equal(res.body.analytics.hotspots[0].count >= 1, true);

  res = await request(app).get(`/api/courses/${courseId}/analytics?section=B`).set(as('teacher'));
  assert.equal(res.body.analytics.enrolled, 1);
});

test('editing the structure recomputes enrolled students', async () => {
  const cur = await request(app).get(`/api/courses/${courseId}`).set(as('teacher'));
  assert.equal(cur.status, 200, cur.text);
  assert.equal(cur.body.canEdit, true);
  assert.equal(cur.body.course.stages[0].quiz.questions.length, 2, 'owner sees full quiz');
  const stages = cur.body.course.stages;
  stages[1].substages.push({ title: 'D' }, { title: 'E' });
  const res = await request(app).put(`/api/courses/${courseId}/structure`).set(as('teacher')).send({ stages });
  assert.equal(res.status, 200, res.text);
  assert.equal(res.body.recomputed, 2);
  const mine = await request(app).get(`/api/courses/${courseId}`).set(as('stu1'));
  assert.equal(mine.body.progress.percent, 50, '3 of 6 units now');
});

test('admin creates users singly and via CSV; students cannot', async () => {
  let res = await request(app).post('/api/users').set(as('stu1')).send({ name: 'x', email: 'x@t.edu' });
  assert.equal(res.status, 403);

  res = await request(app).post('/api/users').set(as('admin')).send({ name: 'New Student', email: 'new@t.edu', role: 'student', year: 2, section: 'a' });
  assert.equal(res.status, 201, res.text);
  assert.equal(typeof res.body.tempPassword, 'string');
  assert.equal(res.body.user.section, 'A');

  res = await request(app).post('/api/users/import').set(as('admin')).send({ csv: 'name,email,year,section\nCsv One,csv1@t.edu,3,A\nBad Row,not-an-email,3,A\nDup,new@t.edu,2,B' });
  assert.equal(res.status, 201, res.text);
  assert.equal(res.body.created.length, 1);
  assert.equal(res.body.skipped.length, 2);

  res = await request(app).post('/api/auth/login').send({ email: 'csv1@t.edu', password: res.body.created[0].tempPassword });
  assert.equal(res.status, 200);
  assert.equal(res.body.user.mustChangePassword, true);
});
