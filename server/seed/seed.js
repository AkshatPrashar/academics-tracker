/**
 * Wipe the database and load demo data: one institution, an admin, two teachers, 36
 * students, five VTU-style courses and a simulated cohort with realistic progress.
 *
 *   npm run seed            (refuses in production unless --force)
 */
import { connectDb, disconnectDb, dropAll } from '../src/db.js';
import { config, isProd } from '../src/config.js';
import { Institution, User, Course, Enrollment, QuizAttempt } from '../src/models/index.js';
import { hashPassword } from '../src/lib/password.js';
import { applyProgress, gradeQuiz } from '../src/lib/progress.js';
import { COURSES } from './data/courses.js';
import { STUDENT_NAMES, TEACHERS, ADMIN, PASSWORDS } from './data/people.js';
import { seedDemoProject } from './demoProject.js';

if (isProd && !process.argv.includes('--force')) {
  console.error('Refusing to wipe a production database. Pass --force if you really mean it.');
  process.exit(1);
}

/* Deterministic randomness so every seed run produces the same demo. */
let seedState = 20260917;
function rand() {
  seedState |= 0;
  seedState = (seedState + 0x6d2b79f5) | 0;
  let t = Math.imul(seedState ^ (seedState >>> 15), 1 | seedState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const between = (a, b) => a + rand() * (b - a);
const chance = (p) => rand() < p;
const daysAgo = (d) => new Date(Date.now() - d * 86_400_000);
const emailFor = (name) => name.toLowerCase().replace(/[^a-z ]/g, '').replace(/ +/g, '.') + '@demo.edu';

await connectDb();
console.log('[seed] wiping database');
await dropAll();

const institution = await Institution.create({ name: 'Demo Institute of Technology', slug: 'demo' });
const inst = institution._id;

const [adminHash, teacherHash, studentHash] = await Promise.all([hashPassword(PASSWORDS.admin), hashPassword(PASSWORDS.teacher), hashPassword(PASSWORDS.student)]);

const admin = await User.create({ institutionId: inst, name: ADMIN.name, email: ADMIN.email, role: 'admin', passwordHash: adminHash, mustChangePassword: false, lastActiveAt: daysAgo(0.1) });
const teachers = await User.insertMany(
  TEACHERS.map((t, i) => ({ institutionId: inst, name: t.name, email: t.email, role: 'teacher', passwordHash: teacherHash, mustChangePassword: false, lastActiveAt: daysAgo(i * 1.5 + 0.3) }))
);

const students = await User.insertMany(
  STUDENT_NAMES.map((name, i) => {
    const year = 2 + Math.floor(i / 12); // 12 students in each of years 2, 3, 4
    const section = i % 2 === 0 ? 'A' : 'B';
    return {
      institutionId: inst,
      name,
      email: emailFor(name),
      role: 'student',
      year,
      section,
      rollNo: `CS${26 - year}${section}${String((i % 12) + 1).padStart(2, '0')}`,
      passwordHash: studentHash,
      mustChangePassword: false,
    };
  })
);

/* Authors write the correct option first; rotate options so the answer is not always "A". */
function shuffleQuiz(stages) {
  return stages.map((stage) => {
    if (!stage.quiz) return stage;
    const questions = stage.quiz.questions.map((qn) => {
      const shift = Math.floor(rand() * qn.options.length);
      const options = qn.options.map((_, i) => qn.options[(i - shift + qn.options.length) % qn.options.length]);
      return { ...qn, options, correctIndex: (qn.correctIndex + shift) % qn.options.length };
    });
    return { ...stage, quiz: { ...stage.quiz, questions } };
  });
}

const courses = [];
for (const def of COURSES) {
  const { owner, stages, ...rest } = def;
  const course = await Course.create({
    ...rest,
    stages: shuffleQuiz(stages),
    institutionId: inst,
    ownerId: teachers[owner]._id,
    publishedAt: def.status === 'published' ? daysAgo(45) : null,
  });
  courses.push(course);
}

/* ---------------------------------------------------------------------------- */
/* Simulated cohort: who enrols where, and how far they have got.                */
/* ---------------------------------------------------------------------------- */

const byTitle = Object.fromEntries(courses.map((c) => [c.title, c]));
const enrollmentDocs = [];
const attemptDocs = [];

function simulate(student, course, diligence) {
  const enrolledDaysAgo = Math.floor(between(20, 44));
  const inactive = chance(0.18); // some students have gone quiet
  const lastActiveDaysAgo = inactive ? Math.floor(between(15, 40)) : Math.floor(between(0, 7) * (1.2 - diligence));
  const enrollment = new Enrollment({ institutionId: inst, courseId: course._id, studentId: student._id, createdAt: daysAgo(enrolledDaysAgo) });

  const fraction = Math.min(1, Math.max(0, diligence * between(0.35, 1.15)));
  const required = course.stages.flatMap((s) => s.substages.filter((x) => !x.optional).map((x) => ({ stage: s, sub: x })));
  const target = Math.floor(required.length * fraction);
  const span = Math.max(1, enrolledDaysAgo - lastActiveDaysAgo);

  let ticked = 0;
  for (let i = 0; i < required.length && ticked < target; i++) {
    if (chance(0.08)) continue; // the odd gap: something skipped for now
    const at = daysAgo(enrolledDaysAgo - (i / required.length) * span);
    enrollment.completed.push({ substageId: required[i].sub._id, at });
    ticked += 1;
  }
  // Optional problems get done by the diligent
  for (const s of course.stages) for (const x of s.substages) if (x.optional && chance(diligence * 0.5)) enrollment.completed.push({ substageId: x._id, at: daysAgo(lastActiveDaysAgo + 1) });

  const done = new Set(enrollment.completed.map((c) => String(c.substageId)));
  for (const stage of course.stages) {
    if (!stage.quiz || !stage.quiz.questions.length) continue;
    const req = stage.substages.filter((x) => !x.optional);
    const finished = req.every((x) => done.has(String(x._id)));
    const started = req.some((x) => done.has(String(x._id)));
    const willAttempt = finished ? chance(0.85) : started ? chance(0.2) : false;
    if (!willAttempt) continue;
    const attempts = 1 + (chance(0.35) ? 1 : 0) + (chance(0.15) ? 1 : 0);
    const state = { stageId: stage._id, attempts: 0, bestPercent: 0, lastPercent: 0, lastAt: null };
    for (let a = 0; a < attempts; a++) {
      const skill = Math.min(0.98, diligence * 0.7 + 0.15 + a * 0.12);
      const answers = stage.quiz.questions.map((qn) => (chance(skill) ? qn.correctIndex : Math.floor(rand() * qn.options.length)));
      const g = gradeQuiz(stage.quiz, answers);
      const at = daysAgo(lastActiveDaysAgo + (attempts - a - 1) * 1.5 + between(0, 1));
      attemptDocs.push({ institutionId: inst, courseId: course._id, stageId: stage._id, studentId: student._id, answers, correct: g.correct, total: g.total, percent: g.percent, createdAt: at });
      state.attempts += 1;
      state.lastPercent = g.percent;
      state.bestPercent = Math.max(state.bestPercent, g.percent);
      state.lastAt = at;
    }
    enrollment.quiz.push(state);
  }

  enrollment.lastActivityAt = daysAgo(lastActiveDaysAgo);
  applyProgress(enrollment, course);
  if (enrollment.completedAt) enrollment.completedAt = enrollment.lastActivityAt;
  enrollmentDocs.push(enrollment);
}

for (const student of students) {
  const diligence = between(0.15, 1);
  const picks = new Set();
  if (student.year === 2) {
    picks.add('Data Structures & Algorithms Practice');
    if (chance(0.3)) picks.add('Database Management Systems');
  } else if (student.year === 3) {
    if (chance(0.9)) picks.add('Operating Systems');
    if (chance(0.8)) picks.add('Database Management Systems');
    if (chance(0.7)) picks.add('Computer Networks');
    if (chance(0.5)) picks.add('Data Structures & Algorithms Practice');
  } else {
    if (chance(0.7)) picks.add('Data Structures & Algorithms Practice');
    if (chance(0.5)) picks.add('Computer Networks');
    if (chance(0.3)) picks.add('Operating Systems');
  }
  if (!picks.size) picks.add('Data Structures & Algorithms Practice');
  for (const title of picks) simulate(student, byTitle[title], diligence);
}

await Enrollment.insertMany(enrollmentDocs);
await QuizAttempt.insertMany(attemptDocs);

/* Team projects: one published demo project (see demoProject.js). Runs after everything above. */
const demo = await seedDemoProject({ inst, teacher: teachers[0], students });
console.log(`[seed] project "${demo.project.title}": ${demo.teams} teams, ${demo.entries} entries; ${demo.unteamed.email} has no team (try joining Team Orbit)`);

console.log(`[seed] ${students.length} students, ${teachers.length} teachers, ${courses.length} courses, ${enrollmentDocs.length} enrolments, ${attemptDocs.length} quiz attempts`);
console.log('');
console.log('Sign in with:');
console.log(`  admin     ${ADMIN.email}   ${PASSWORDS.admin}`);
for (const t of TEACHERS) console.log(`  teacher   ${t.email}   ${PASSWORDS.teacher}`);
console.log(`  student   ${emailFor(STUDENT_NAMES[0])}   ${PASSWORDS.student}   (any student: firstname.lastname@demo.edu)`);
console.log(`  database  ${config.mongoUri || 'embedded (server/.data/mongo)'}`);
await disconnectDb();
