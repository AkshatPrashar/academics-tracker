import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { connectDb, disconnectDb } from '../src/db.js';
import { Institution, User } from '../src/models/index.js';
import { hashPassword } from '../src/lib/password.js';
import { FILE_MIME } from '../src/lib/projectProgress.js';

const app = createApp();
const tokens = {};
const ids = {};
let projectId;
let milestones; // { problem, ppt, guide } -> _id
let teamA; // teacher-formed
let teamB; // student-formed
let pptFileId;
let pptEntryId;

const DAY = 86_400_000;
const STUDENTS = ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8', 's9'];

before(async () => {
  await connectDb({ uri: '', persist: false });
  const inst = await Institution.create({ name: 'Test College', slug: 'test' });
  const hash = await hashPassword('Password1');
  const mk = (name, role, extra = {}) => ({ institutionId: inst._id, name, email: `${name}@t.edu`, role, passwordHash: hash, mustChangePassword: false, ...extra });
  const users = await User.insertMany([
    mk('admin', 'admin'),
    mk('teacher', 'teacher'),
    mk('other', 'teacher'),
    ...STUDENTS.map((s) => mk(s, 'student', { year: 3, section: 'A' })),
    mk('y2', 'student', { year: 2, section: 'A' }),
    mk('secB', 'student', { year: 3, section: 'B' }),
  ]);
  for (const u of users) ids[u.name] = String(u._id);
  for (const who of Object.keys(ids)) {
    const res = await request(app).post('/api/auth/login').send({ email: `${who}@t.edu`, password: 'Password1' });
    assert.equal(res.status, 200, res.text);
    tokens[who] = res.body.token;
  }
});

after(async () => {
  await disconnectDb();
});

const as = (who) => ({ Authorization: `Bearer ${tokens[who]}` });
const boardCell = (board, teamId, milestoneId) => board.rows.find((r) => r.team.id === teamId).progress.milestones.find((m) => m.milestoneId === milestoneId);

test('teacher creates and publishes a project with 3 milestones', async () => {
  let res = await request(app).post('/api/projects').set(as('s1')).send({ title: 'Nope' });
  assert.equal(res.status, 403, 'students cannot create projects');

  res = await request(app).post('/api/projects').set(as('teacher')).send({ title: 'Mini Project', subject: 'BCS586', targetYear: 3, sections: ['a'], teamSize: 4, teamFormation: 'both' });
  assert.equal(res.status, 201, res.text);
  projectId = res.body.project._id;
  assert.deepEqual(res.body.project.sections, ['A'], 'sections are uppercased');

  res = await request(app).post(`/api/projects/${projectId}/publish`).set(as('teacher'));
  assert.equal(res.status, 400, 'cannot publish an empty timeline');

  res = await request(app)
    .put(`/api/projects/${projectId}/milestones`)
    .set(as('teacher'))
    .send({
      milestones: [
        { title: 'Review 1 PPT', kind: 'submission', dueAt: new Date(Date.now() + 7 * DAY).toISOString(), acceptedTypes: ['pptx', 'pdf'] },
        { title: 'Problem statement', kind: 'checkpoint', dueAt: new Date(Date.now() - DAY).toISOString() },
        { title: 'Guide meeting', kind: 'meeting', dueAt: new Date(Date.now() - 2 * DAY).toISOString(), acceptedTypes: ['pdf'] },
      ],
    });
  assert.equal(res.status, 200, res.text);
  const ms = res.body.project.milestones;
  assert.deepEqual(ms.map((m) => m.title), ['Guide meeting', 'Problem statement', 'Review 1 PPT'], 'sorted by due date');
  assert.deepEqual(ms[0].acceptedTypes, [], 'meetings take no files');
  milestones = { guide: ms[0]._id, problem: ms[1]._id, ppt: ms[2]._id };

  res = await request(app).put(`/api/projects/${projectId}/milestones`).set(as('teacher')).send({ milestones: [{ title: 'x', kind: 'submission', dueAt: new Date().toISOString(), acceptedTypes: [] }] });
  assert.equal(res.status, 400, 'a submission needs accepted types');

  res = await request(app).put(`/api/projects/${projectId}/milestones`).set(as('other')).send({ milestones: [] });
  assert.equal(res.status, 403, 'another teacher cannot edit it');

  res = await request(app).get(`/api/projects/${projectId}`).set(as('s1'));
  assert.equal(res.status, 404, 'drafts are invisible to students');

  res = await request(app).post(`/api/projects/${projectId}/publish`).set(as('teacher'));
  assert.equal(res.status, 200, res.text);
  assert.equal(res.body.project.status, 'published');
});

test('a student from another year or section cannot see the project', async () => {
  for (const who of ['y2', 'secB']) {
    let res = await request(app).get(`/api/projects/${projectId}`).set(as(who));
    assert.equal(res.status, 404, who);
    res = await request(app).get('/api/projects/mine').set(as(who));
    assert.equal(res.status, 200);
    assert.equal(res.body.projects.length, 0, who);
  }
  const res = await request(app).get('/api/projects/mine').set(as('s1'));
  assert.equal(res.body.projects.length, 1);
  assert.equal(res.body.projects[0].team, null, 'no team yet');
  assert.equal(res.body.projects[0].canFormTeam, true);
});

test('teams are formed both ways; a 5th member is rejected', async () => {
  // Teacher-formed team
  let res = await request(app).get(`/api/projects/${projectId}/eligible-students`).set(as('teacher'));
  assert.equal(res.status, 200, res.text);
  assert.equal(res.body.students.length, 9, 'only year 3 section A');

  res = await request(app).post(`/api/projects/${projectId}/teams`).set(as('teacher')).send({ name: 'Alpha', memberIds: [ids.s1, ids.s2, ids.s3, ids.s4, ids.s5] });
  assert.equal(res.status, 400, 'teacher cannot exceed team size');
  res = await request(app).post(`/api/projects/${projectId}/teams`).set(as('teacher')).send({ name: 'Alpha', memberIds: [ids.s1, ids.s2, ids.y2] });
  assert.equal(res.status, 400, 'ineligible students are rejected');
  res = await request(app).post(`/api/projects/${projectId}/teams`).set(as('teacher')).send({ name: 'Alpha', memberIds: [ids.s1, ids.s2, ids.s3, ids.s4], leaderId: ids.s2 });
  assert.equal(res.status, 201, res.text);
  teamA = res.body.team.id;
  assert.equal(res.body.team.size, 4);
  assert.equal(res.body.team.leaderId, ids.s2);

  // Student-formed team
  res = await request(app).post(`/api/projects/${projectId}/teams`).set(as('s5')).send({ name: 'Bravo' });
  assert.equal(res.status, 201, res.text);
  teamB = res.body.team.id;
  assert.equal(res.body.team.leaderId, ids.s5);
  for (const who of ['s6', 's7', 's8']) {
    res = await request(app).post(`/api/projects/${projectId}/teams/${teamB}/join`).set(as(who));
    assert.equal(res.status, 200, res.text);
  }
  assert.equal(res.body.team.size, 4);

  res = await request(app).post(`/api/projects/${projectId}/teams/${teamB}/join`).set(as('s9'));
  assert.equal(res.status, 409, 'the 5th member is rejected');
  assert.match(res.body.error, /full/);
});

test('a student cannot be in two teams', async () => {
  let res = await request(app).post(`/api/projects/${projectId}/teams`).set(as('s9')).send({ name: 'Charlie' });
  assert.equal(res.status, 201);
  const teamC = res.body.team.id;

  res = await request(app).post(`/api/projects/${projectId}/teams/${teamC}/join`).set(as('s1'));
  assert.equal(res.status, 409);
  assert.match(res.body.error, /already in team "Alpha"/);

  res = await request(app).post(`/api/projects/${projectId}/teams`).set(as('s1')).send({ name: 'Delta' });
  assert.equal(res.status, 409, 'nor create a second one');

  // Leaving the only membership deletes an empty team with no entries
  res = await request(app).post(`/api/projects/${projectId}/teams/${teamC}/leave`).set(as('s9'));
  assert.equal(res.status, 200);
  assert.equal(res.body.deleted, true);

  // Locked teams: students can no longer create, join or leave
  res = await request(app).put(`/api/projects/${projectId}/lock-teams`).set(as('teacher')).send({ locked: true });
  assert.equal(res.status, 200);
  res = await request(app).post(`/api/projects/${projectId}/teams`).set(as('s9')).send({ name: 'Late' });
  assert.equal(res.status, 409);
  res = await request(app).post(`/api/projects/${projectId}/teams/${teamB}/leave`).set(as('s8'));
  assert.equal(res.status, 409);
  await request(app).put(`/api/projects/${projectId}/lock-teams`).set(as('teacher')).send({ locked: false });
});

test('a team uploads a PPTX and posts it to a milestone', async () => {
  let res = await request(app).post(`/api/projects/${projectId}/files`).set(as('s1')).attach('file', Buffer.from('not really an exe'), { filename: 'virus.exe', contentType: 'application/octet-stream' });
  assert.equal(res.status, 400, 'only pdf/pptx/docx');
  res = await request(app).post(`/api/projects/${projectId}/files`).set(as('s1')).attach('file', Buffer.from('%PDF-1.4'), { filename: 'fake.pdf', contentType: 'text/plain' });
  assert.equal(res.status, 400, 'extension and mimetype must both match');
  res = await request(app).post(`/api/projects/${projectId}/files`).set(as('s9')).attach('file', Buffer.from('PK'), { filename: 'a.pptx', contentType: FILE_MIME.pptx });
  assert.equal(res.status, 400, 'a student with no team cannot upload');

  res = await request(app).post(`/api/projects/${projectId}/files`).set(as('s1')).attach('file', Buffer.from('PK\u0003\u0004 fake pptx bytes'), { filename: 'Review 1.pptx', contentType: FILE_MIME.pptx });
  assert.equal(res.status, 201, res.text);
  assert.equal(res.body.kind, 'pptx');
  pptFileId = res.body.id;

  res = await request(app).post(`/api/projects/${projectId}/files`).set(as('s1')).attach('file', Buffer.from('PK docx'), { filename: 'notes.docx', contentType: FILE_MIME.docx });
  const docxId = res.body.id;
  res = await request(app).post(`/api/projects/${projectId}/entries`).set(as('s1')).send({ milestoneId: milestones.ppt, attachments: [{ fileId: docxId }] });
  assert.equal(res.status, 400, 'docx is not accepted on the PPT milestone');
  res = await request(app).post(`/api/projects/${projectId}/entries`).set(as('s1')).send({ milestoneId: milestones.ppt, links: [{ title: 'Drive', url: 'https://drive.example.com/x' }] });
  assert.equal(res.status, 400, 'links are not accepted on the PPT milestone');
  res = await request(app).post(`/api/projects/${projectId}/entries`).set(as('s1')).send({ milestoneId: milestones.guide, note: 'hi' });
  assert.equal(res.status, 400, 'students cannot post to meeting milestones');
  res = await request(app).post(`/api/projects/${projectId}/entries`).set(as('s5')).send({ milestoneId: milestones.ppt, attachments: [{ fileId: pptFileId }] });
  assert.equal(res.status, 400, "another team cannot post Alpha's file");

  res = await request(app).post(`/api/projects/${projectId}/entries`).set(as('s1')).send({ milestoneId: milestones.ppt, note: 'Our first review deck', attachments: [{ fileId: pptFileId, name: 'spoofed.pdf', kind: 'pdf' }] });
  assert.equal(res.status, 201, res.text);
  pptEntryId = res.body.entry.id;
  assert.equal(res.body.entry.attachments[0].kind, 'pptx', 'metadata comes from GridFS, not the client');
  assert.equal(res.body.entry.attachments[0].name, 'Review 1.pptx');
  assert.equal(res.body.progress.milestones.find((m) => m.milestoneId === milestones.ppt).state, 'done');

  res = await request(app).post(`/api/projects/${projectId}/entries`).set(as('s2')).send({ milestoneId: milestones.problem, note: 'We will build a hostel mess tracker.' });
  assert.equal(res.status, 201, res.text);
  assert.equal(res.body.progress.milestones.find((m) => m.milestoneId === milestones.problem).state, 'submitted_late');

  res = await request(app).post(`/api/projects/${projectId}/entries`).set(as('s3')).send({ note: 'Set up the repo and wireframes.' });
  assert.equal(res.status, 201, 'free-form progress update');
  assert.equal(res.body.entry.milestoneId, null);
});

test("another team's student gets 404 on that file", async () => {
  let res = await request(app).get(`/api/projects/${projectId}/files/${pptFileId}`).set(as('s5'));
  assert.equal(res.status, 404);
  res = await request(app).get(`/api/projects/${projectId}/files/${pptFileId}`).set(as('other'));
  assert.equal(res.status, 404, 'a teacher who does not own the project');
  res = await request(app).get(`/api/projects/${projectId}/files/${pptFileId}`).set(as('y2'));
  assert.equal(res.status, 404);

  for (const who of ['s4', 'teacher', 'admin']) {
    res = await request(app).get(`/api/projects/${projectId}/files/${pptFileId}`).set(as(who));
    assert.equal(res.status, 200, who);
    assert.equal(res.headers['content-type'], FILE_MIME.pptx);
  }

  res = await request(app).get(`/api/projects/${projectId}`).set(as('s5'));
  assert.equal(res.status, 200);
  assert.equal(res.body.entries.length, 0, "Bravo never sees Alpha's entries");
  assert.equal(res.body.myTeam.name, 'Bravo');
});

test('the teacher reviews the submission and the board shows the right states', async () => {
  let res = await request(app).patch(`/api/projects/${projectId}/entries/${pptEntryId}/review`).set(as('s1')).send({ status: 'approved' });
  assert.equal(res.status, 403);
  res = await request(app).patch(`/api/projects/${projectId}/entries/${pptEntryId}/review`).set(as('teacher')).send({ status: 'changes_requested' });
  assert.equal(res.status, 400, 'say what needs to change');
  res = await request(app).patch(`/api/projects/${projectId}/entries/${pptEntryId}/review`).set(as('teacher')).send({ status: 'changes_requested', comment: 'Add a system architecture slide.' });
  assert.equal(res.status, 200, res.text);
  assert.equal(res.body.entry.review.reviewer.name, 'teacher');

  res = await request(app).get(`/api/projects/${projectId}/board`).set(as('teacher'));
  assert.equal(res.status, 200, res.text);
  let board = res.body;
  assert.equal(board.rows.length, 2);
  assert.equal(boardCell(board, teamA, milestones.ppt).state, 'changes_requested');
  assert.equal(boardCell(board, teamA, milestones.problem).state, 'submitted_late');
  assert.equal(boardCell(board, teamA, milestones.guide).state, 'not_scheduled');
  assert.equal(boardCell(board, teamB, milestones.problem).state, 'overdue');
  assert.equal(boardCell(board, teamB, milestones.ppt).state, 'upcoming');
  assert.equal(board.rows.find((r) => r.team.id === teamA).progress.percent, 50, 'problem (late) of problem+ppt; unscheduled meeting is left out');
  assert.equal(board.stats.awaitingReview, 1, 'the late problem statement still awaits review');

  // Scheduling and holding the meeting turns the meeting milestone done for every team
  res = await request(app).post(`/api/projects/${projectId}/meetings`).set(as('teacher')).send({ title: 'Guide meeting', startsAt: new Date(Date.now() - 2 * DAY).toISOString(), durationMins: 30, mode: 'online', link: '', milestoneId: milestones.guide });
  assert.equal(res.status, 400, 'online meetings need a link');
  res = await request(app).post(`/api/projects/${projectId}/meetings`).set(as('teacher')).send({ title: 'Guide meeting', startsAt: new Date(Date.now() - 2 * DAY).toISOString(), durationMins: 30, mode: 'in_person', location: 'Room 204', milestoneId: milestones.guide, agenda: 'Scope' });
  assert.equal(res.status, 201, res.text);
  const meetingId = res.body.meeting.id;
  res = await request(app).put(`/api/projects/${projectId}/meetings/${meetingId}`).set(as('teacher')).send({ status: 'done', notes: 'Both teams agreed on scope.' });
  assert.equal(res.status, 200, res.text);

  res = await request(app).get(`/api/projects/${projectId}/board`).set(as('teacher'));
  board = res.body;
  assert.equal(boardCell(board, teamA, milestones.guide).state, 'done');
  assert.equal(boardCell(board, teamB, milestones.guide).state, 'done');

  res = await request(app).get(`/api/projects/${projectId}`).set(as('s1'));
  assert.equal(res.body.meetings.length, 1, 'the student sees the meeting');
  assert.equal(res.body.entries.find((e) => e.id === pptEntryId).review.comment, 'Add a system architecture slide.');

  res = await request(app).get('/api/projects').set(as('teacher'));
  assert.equal(res.status, 200);
  assert.equal(res.body.totals.teams, 2);
  assert.equal(res.body.projects[0].stats.overdue, 1, "Bravo's problem statement");
  res = await request(app).get('/api/projects').set(as('other'));
  assert.equal(res.body.projects.length, 0);
});

test('milestone _ids survive a timeline edit', async () => {
  let res = await request(app).get(`/api/projects/${projectId}`).set(as('teacher'));
  assert.equal(res.body.canEdit, true);
  const edited = res.body.project.milestones.map((m) => (m._id === milestones.ppt ? { ...m, title: 'Review 1 presentation', dueAt: new Date(Date.now() + 9 * DAY).toISOString() } : m));
  edited.push({ title: 'Final report', kind: 'submission', dueAt: new Date(Date.now() + 30 * DAY).toISOString(), acceptedTypes: ['pdf', 'docx'] });
  res = await request(app).put(`/api/projects/${projectId}/milestones`).set(as('teacher')).send({ milestones: edited });
  assert.equal(res.status, 200, res.text);
  const after = res.body.project.milestones;
  assert.equal(after.length, 4);
  for (const id of Object.values(milestones)) assert.ok(after.some((m) => m._id === id), `kept ${id}`);
  assert.equal(after.find((m) => m._id === milestones.ppt).title, 'Review 1 presentation');

  res = await request(app).get(`/api/projects/${projectId}/board`).set(as('teacher'));
  assert.equal(boardCell(res.body, teamA, milestones.ppt).state, 'changes_requested', 'the submission still hangs off the same milestone');
});

test('teams with entries cannot be deleted; empty ones can', async () => {
  let res = await request(app).delete(`/api/projects/${projectId}/teams/${teamA}`).set(as('teacher'));
  assert.equal(res.status, 409);
  assert.match(res.body.error, /can't be deleted/);

  // Teacher moves s8 from Bravo into a new team, then deletes that team (no entries)
  res = await request(app).post(`/api/projects/${projectId}/teams`).set(as('teacher')).send({ name: 'Echo', memberIds: [ids.s8] });
  assert.equal(res.status, 201);
  const echo = res.body.team.id;
  res = await request(app).get(`/api/projects/${projectId}`).set(as('teacher'));
  assert.equal(res.body.teams.find((t) => t.id === teamB).size, 3, 'teacher assignment moves the student');

  res = await request(app).delete(`/api/projects/${projectId}/teams/${echo}`).set(as('teacher'));
  assert.equal(res.status, 200, res.text);
});

test('published projects cannot be deleted; drafts can', async () => {
  let res = await request(app).delete(`/api/projects/${projectId}`).set(as('teacher'));
  assert.equal(res.status, 400);
  res = await request(app).post('/api/projects').set(as('teacher')).send({ title: 'Scratch' });
  res = await request(app).delete(`/api/projects/${res.body.project._id}`).set(as('teacher'));
  assert.equal(res.status, 200);
});

test('project uploads are capped at 25 MB with a clear message', async () => {
  const big = Buffer.alloc(25 * 1024 * 1024 + 1, 1);
  const res = await request(app).post(`/api/projects/${projectId}/files`).set(as('s1')).attach('file', big, { filename: 'huge.pdf', contentType: 'application/pdf' });
  assert.equal(res.status, 413);
  assert.match(res.body.error, /25 MB/);
});
