import { Router } from 'express';
import { z } from 'zod';
import { Course, Enrollment, QuizAttempt, RESOURCE_TYPES, DIFFICULTIES, courseCounts, courseForStudent, stageHasQuiz } from '../models/index.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { computeProgress, applyProgress, gradeQuiz } from '../lib/progress.js';
import { recomputeCourseEnrollments } from '../lib/enrollments.js';
import { parseSyllabus } from '../lib/syllabus.js';
import { courseAnalytics } from '../lib/analytics.js';
import { courseLeaderboard } from '../lib/leaderboard.js';
import { badRequest, forbidden, notFound } from '../lib/errors.js';

export const coursesRoutes = Router();
coursesRoutes.use(requireAuth);

/* ----------------------------- validation ----------------------------- */

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'invalid id');
const idParam = z.object({ id: objectId });

const resourceSchema = z
  .object({
    _id: objectId.optional(),
    type: z.enum(RESOURCE_TYPES).default('link'),
    title: z.string().trim().min(1, 'Resource needs a title').max(200),
    url: z.string().trim().max(2000).default(''),
    fileId: objectId.nullable().optional(),
  })
  .refine((r) => r.url || r.fileId, { message: 'A resource needs a URL or an uploaded file', path: ['url'] })
  .refine((r) => !r.url || /^https?:\/\//i.test(r.url) || r.url.startsWith('/api/files/'), { message: 'URL must start with http:// or https://', path: ['url'] });

const substageSchema = z.object({
  _id: objectId.optional(),
  title: z.string().trim().min(1, 'Substage needs a title').max(300),
  description: z.string().trim().max(4000).default(''),
  difficulty: z.enum(DIFFICULTIES).nullable().optional(),
  optional: z.boolean().default(false),
  resources: z.array(resourceSchema).max(20).default([]),
});

const questionSchema = z
  .object({
    _id: objectId.optional(),
    text: z.string().trim().min(1, 'Question needs text').max(2000),
    options: z.array(z.string().trim().min(1, 'Option cannot be empty').max(500)).min(2, 'At least two options').max(6),
    correctIndex: z.number().int().min(0),
    explanation: z.string().trim().max(2000).default(''),
  })
  .refine((q) => q.correctIndex < q.options.length, { message: 'Pick which option is correct', path: ['correctIndex'] });

const quizSchema = z
  .object({
    title: z.string().trim().max(200).default(''),
    questions: z.array(questionSchema).max(100).default([]),
  })
  .nullable();

const stageSchema = z.object({
  _id: objectId.optional(),
  code: z.string().trim().max(12).default(''),
  title: z.string().trim().min(1, 'Stage needs a title').max(300),
  groupLabel: z.string().trim().max(120).default(''),
  description: z.string().trim().max(4000).default(''),
  substages: z.array(substageSchema).max(400).default([]),
  quiz: quizSchema.optional(),
});

const structureSchema = z.object({ stages: z.array(stageSchema).max(100) });

const metaSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(150),
  description: z.string().trim().max(3000).default(''),
  subject: z.string().trim().max(60).default(''),
  targetYear: z.number().int().min(0).max(4).default(0),
});

/* ------------------------------ helpers ------------------------------ */

async function loadCourse(req) {
  const course = await Course.findOne({ _id: req.params.id, institutionId: req.institutionId });
  if (!course) throw notFound('Course not found');
  return course;
}

const ownerIdOf = (course) => String(course.ownerId && course.ownerId._id ? course.ownerId._id : course.ownerId);
const canEdit = (req, course) => req.user.role === 'admin' || ownerIdOf(course) === String(req.user._id);

function assertCanEdit(req, course) {
  if (!canEdit(req, course)) throw forbidden('Only the course owner or an admin can change this course');
}

function findStage(course, stageId) {
  const stage = course.stages.id(stageId);
  if (!stage) throw notFound('Stage not found');
  return stage;
}

function findSubstage(course, substageId) {
  for (const stage of course.stages) {
    const sub = stage.substages.id(substageId);
    if (sub) return { stage, sub };
  }
  throw notFound('Substage not found');
}

function summary(course, extra = {}) {
  return {
    id: String(course._id),
    title: course.title,
    description: course.description,
    subject: course.subject,
    targetYear: course.targetYear,
    status: course.status,
    owner: course.ownerId && course.ownerId.name ? { id: String(course.ownerId._id), name: course.ownerId.name } : { id: String(course.ownerId) },
    counts: courseCounts(course),
    publishedAt: course.publishedAt,
    updatedAt: course.updatedAt,
    createdAt: course.createdAt,
    ...extra,
  };
}

async function enrollmentStats(courseIds) {
  const rows = await Enrollment.aggregate([
    { $match: { courseId: { $in: courseIds } } },
    {
      $group: {
        _id: '$courseId',
        enrolled: { $sum: 1 },
        avgPercent: { $avg: '$percent' },
        completed: { $sum: { $cond: [{ $ifNull: ['$completedAt', false] }, 1, 0] } },
        activeLast7: { $sum: { $cond: [{ $gte: ['$lastActivityAt', new Date(Date.now() - 7 * 86_400_000)] }, 1, 0] } },
      },
    },
  ]);
  return new Map(rows.map((r) => [String(r._id), { enrolled: r.enrolled, avgPercent: Math.round(r.avgPercent || 0), completed: r.completed, activeLast7: r.activeLast7 }]));
}

const EMPTY_STATS = { enrolled: 0, avgPercent: 0, completed: 0, activeLast7: 0 };

const enrollmentSummary = (e) =>
  e ? { percent: e.percent, points: e.points, stagesDone: e.stagesDone, substagesDone: e.substagesDone, lastActivityAt: e.lastActivityAt, completedAt: e.completedAt, enrolledAt: e.createdAt } : null;

/* ------------------------------- listing ------------------------------- */

coursesRoutes.get('/', validate({ query: z.object({ scope: z.enum(['mine', 'all']).default('mine') }) }), async (req, res) => {
  const inst = req.institutionId;
  let filter;
  if (req.user.role === 'student') filter = { institutionId: inst, status: 'published' };
  else if (req.user.role === 'admin') filter = { institutionId: inst };
  else filter = req.validatedQuery.scope === 'all' ? { institutionId: inst, status: 'published' } : { institutionId: inst, ownerId: req.user._id };

  const courses = await Course.find(filter).sort({ status: 1, updatedAt: -1 }).populate('ownerId', 'name').lean();
  const ids = courses.map((c) => c._id);
  const stats = await enrollmentStats(ids);
  let mine = new Map();
  if (req.user.role === 'student') {
    const enrollments = await Enrollment.find({ studentId: req.user._id, courseId: { $in: ids } }).lean();
    mine = new Map(enrollments.map((e) => [String(e.courseId), e]));
  }
  res.json({
    courses: courses.map((c) =>
      summary(c, {
        stats: stats.get(String(c._id)) || EMPTY_STATS,
        enrollment: req.user.role === 'student' ? enrollmentSummary(mine.get(String(c._id))) : undefined,
      })
    ),
  });
});

coursesRoutes.post('/', requireRole('teacher', 'admin'), validate({ body: metaSchema }), async (req, res) => {
  const course = await Course.create({ ...req.body, institutionId: req.institutionId, ownerId: req.user._id, status: 'draft' });
  res.status(201).json({ course: course.toObject() });
});

/* -------------------------------- detail -------------------------------- */

coursesRoutes.get('/:id', validate({ params: idParam }), async (req, res) => {
  const course = await Course.findOne({ _id: req.params.id, institutionId: req.institutionId }).populate('ownerId', 'name');
  if (!course) throw notFound('Course not found');

  if (canEdit(req, course)) {
    const stats = (await enrollmentStats([course._id])).get(String(course._id)) || EMPTY_STATS;
    return res.json({ course: course.toObject(), canEdit: true, stats });
  }

  const enrollment = req.user.role === 'student' ? await Enrollment.findOne({ courseId: course._id, studentId: req.user._id }).lean() : null;
  if (course.status === 'draft' || (course.status === 'archived' && !enrollment)) throw notFound('Course not found');
  const stats = (await enrollmentStats([course._id])).get(String(course._id)) || EMPTY_STATS;
  res.json({
    course: courseForStudent(course),
    canEdit: false,
    stats,
    enrollment: enrollmentSummary(enrollment),
    progress: enrollment ? computeProgress(course, enrollment) : null,
    completedIds: enrollment ? enrollment.completed.map((c) => String(c.substageId)) : [],
  });
});

coursesRoutes.patch('/:id', requireRole('teacher', 'admin'), validate({ params: idParam, body: metaSchema.partial() }), async (req, res) => {
  const course = await loadCourse(req);
  assertCanEdit(req, course);
  Object.assign(course, req.body);
  await course.save();
  res.json({ course: course.toObject() });
});

coursesRoutes.put('/:id/structure', requireRole('teacher', 'admin'), validate({ params: idParam, body: structureSchema }), async (req, res) => {
  const course = await loadCourse(req);
  assertCanEdit(req, course);
  course.stages = req.body.stages.map((s) => ({ ...s, quiz: s.quiz && s.quiz.questions.length ? s.quiz : null }));
  await course.save();
  const recomputed = await recomputeCourseEnrollments(course);
  res.json({ course: course.toObject(), recomputed });
});

coursesRoutes.post(
  '/:id/import',
  requireRole('teacher', 'admin'),
  validate({ params: idParam, body: z.object({ text: z.string().min(1).max(200_000) }) }),
  async (req, res) => {
    const course = await loadCourse(req);
    assertCanEdit(req, course);
    const stages = parseSyllabus(req.body.text);
    if (!stages.length) throw badRequest('Nothing recognisable in that text');
    course.stages.push(...stages);
    await course.save();
    await recomputeCourseEnrollments(course);
    res.json({ course: course.toObject(), added: stages.length });
  }
);

coursesRoutes.post('/:id/preview-import', requireRole('teacher', 'admin'), validate({ body: z.object({ text: z.string().max(200_000) }) }), (req, res) => {
  res.json({ stages: parseSyllabus(req.body.text) });
});

for (const [action, status] of [
  ['publish', 'published'],
  ['unpublish', 'draft'],
  ['archive', 'archived'],
]) {
  coursesRoutes.post(`/:id/${action}`, requireRole('teacher', 'admin'), validate({ params: idParam }), async (req, res) => {
    const course = await loadCourse(req);
    assertCanEdit(req, course);
    if (status === 'published') {
      if (!course.stages.length) throw badRequest('Add at least one stage before publishing');
      if (!course.stages.some((s) => s.substages.length || stageHasQuiz(s))) throw badRequest('Add substages or a quiz to at least one stage before publishing');
      if (!course.publishedAt) course.publishedAt = new Date();
    }
    course.status = status;
    await course.save();
    res.json({ course: course.toObject() });
  });
}

coursesRoutes.delete('/:id', requireRole('teacher', 'admin'), validate({ params: idParam }), async (req, res) => {
  const course = await loadCourse(req);
  assertCanEdit(req, course);
  await Promise.all([Enrollment.deleteMany({ courseId: course._id }), QuizAttempt.deleteMany({ courseId: course._id }), course.deleteOne()]);
  res.json({ ok: true });
});

/* ------------------------------ enrolment ------------------------------ */

coursesRoutes.post('/:id/enroll', requireRole('student'), validate({ params: idParam }), async (req, res) => {
  const course = await loadCourse(req);
  if (course.status !== 'published') throw badRequest('This course is not open for enrolment');
  let enrollment = await Enrollment.findOne({ courseId: course._id, studentId: req.user._id });
  if (!enrollment) {
    enrollment = new Enrollment({ institutionId: req.institutionId, courseId: course._id, studentId: req.user._id });
    applyProgress(enrollment, course);
    await enrollment.save();
  }
  res.status(201).json({ enrollment: enrollmentSummary(enrollment), progress: computeProgress(course, enrollment) });
});

coursesRoutes.delete('/:id/enroll', requireRole('student'), validate({ params: idParam }), async (req, res) => {
  await Promise.all([
    Enrollment.deleteOne({ courseId: req.params.id, studentId: req.user._id }),
    QuizAttempt.deleteMany({ courseId: req.params.id, studentId: req.user._id }),
  ]);
  res.json({ ok: true });
});

async function loadEnrollment(req, course) {
  const enrollment = await Enrollment.findOne({ courseId: course._id, studentId: req.user._id });
  if (!enrollment) throw badRequest('Enrol in the course first');
  return enrollment;
}

coursesRoutes.put(
  '/:id/substages/:substageId',
  requireRole('student'),
  validate({ params: z.object({ id: objectId, substageId: objectId }), body: z.object({ done: z.boolean() }) }),
  async (req, res) => {
    const course = await loadCourse(req);
    if (course.status === 'draft') throw notFound('Course not found');
    findSubstage(course, req.params.substageId);
    const enrollment = await loadEnrollment(req, course);
    const idx = enrollment.completed.findIndex((c) => String(c.substageId) === req.params.substageId);
    if (req.body.done && idx === -1) enrollment.completed.push({ substageId: req.params.substageId, at: new Date() });
    if (!req.body.done && idx !== -1) enrollment.completed.splice(idx, 1);
    enrollment.lastActivityAt = new Date();
    const progress = applyProgress(enrollment, course);
    await enrollment.save();
    res.json({ progress, enrollment: enrollmentSummary(enrollment), completedIds: enrollment.completed.map((c) => String(c.substageId)) });
  }
);

/* -------------------------------- quizzes -------------------------------- */

const quizParams = z.object({ id: objectId, stageId: objectId });

coursesRoutes.get('/:id/quiz/:stageId', validate({ params: quizParams }), async (req, res) => {
  const course = await loadCourse(req);
  const stage = findStage(course, req.params.stageId);
  if (!stageHasQuiz(stage)) throw notFound('This stage has no quiz');
  const isStudent = req.user.role === 'student';
  if (isStudent && course.status === 'draft') throw notFound('Course not found');
  const enrollment = isStudent ? await Enrollment.findOne({ courseId: course._id, studentId: req.user._id }).lean() : null;
  if (isStudent && !enrollment) throw badRequest('Enrol in the course first');
  const attempts = isStudent
    ? await QuizAttempt.find({ courseId: course._id, stageId: stage._id, studentId: req.user._id }).sort({ createdAt: -1 }).limit(20).lean()
    : [];
  const state = enrollment?.quiz?.find((q) => String(q.stageId) === String(stage._id));
  res.json({
    course: { id: String(course._id), title: course.title },
    stage: { id: String(stage._id), code: stage.code, title: stage.title },
    quiz: {
      title: stage.quiz.title || `${stage.title} quiz`,
      questions: stage.quiz.questions.map((q) => ({ id: String(q._id), text: q.text, options: q.options })),
    },
    attempts: attempts.map((a) => ({ id: String(a._id), correct: a.correct, total: a.total, percent: a.percent, at: a.createdAt })),
    best: state ? { bestPercent: state.bestPercent, attempts: state.attempts, lastAt: state.lastAt } : null,
  });
});

coursesRoutes.post(
  '/:id/quiz/:stageId/attempts',
  requireRole('student'),
  validate({ params: quizParams, body: z.object({ answers: z.array(z.number().int().min(0).max(5).nullable()).max(100) }) }),
  async (req, res) => {
    const course = await loadCourse(req);
    if (course.status === 'draft') throw notFound('Course not found');
    const stage = findStage(course, req.params.stageId);
    if (!stageHasQuiz(stage)) throw notFound('This stage has no quiz');
    if (req.body.answers.length !== stage.quiz.questions.length) throw badRequest('Answer every question (leave it blank if unsure)');
    const enrollment = await loadEnrollment(req, course);

    const graded = gradeQuiz(stage.quiz, req.body.answers);
    const attempt = await QuizAttempt.create({
      institutionId: req.institutionId,
      courseId: course._id,
      stageId: stage._id,
      studentId: req.user._id,
      answers: req.body.answers.map((a) => (a === null ? -1 : a)),
      correct: graded.correct,
      total: graded.total,
      percent: graded.percent,
    });

    let state = enrollment.quiz.find((q) => String(q.stageId) === String(stage._id));
    if (!state) {
      enrollment.quiz.push({ stageId: stage._id, attempts: 0, bestPercent: 0, lastPercent: 0 });
      state = enrollment.quiz[enrollment.quiz.length - 1];
    }
    state.attempts += 1;
    state.lastPercent = graded.percent;
    state.bestPercent = Math.max(state.bestPercent, graded.percent);
    state.lastAt = new Date();
    enrollment.lastActivityAt = new Date();
    const progress = applyProgress(enrollment, course);
    await enrollment.save();

    res.status(201).json({
      attempt: { id: String(attempt._id), ...graded, at: attempt.createdAt },
      best: { bestPercent: state.bestPercent, attempts: state.attempts, lastAt: state.lastAt },
      progress,
    });
  }
);

/* ----------------------------- leaderboard ----------------------------- */

coursesRoutes.get('/:id/leaderboard', validate({ params: idParam }), async (req, res) => {
  const course = await loadCourse(req);
  if (req.user.role === 'student' && course.status === 'draft') throw notFound('Course not found');
  const board = await courseLeaderboard(course._id, req.user.role === 'student' ? req.user._id : null);
  res.json({ course: { id: String(course._id), title: course.title }, ...board });
});

/* ------------------------------ analytics ------------------------------ */

const cohortQuery = z.object({ year: z.coerce.number().int().min(1).max(4).optional(), section: z.string().trim().max(10).optional() });

async function cohort(course, { year, section } = {}) {
  const enrollments = await Enrollment.find({ courseId: course._id }).populate('studentId', 'name email year section').lean();
  return enrollments.filter((e) => e.studentId && (!year || e.studentId.year === year) && (!section || (e.studentId.section || '').toUpperCase() === section.toUpperCase()));
}

coursesRoutes.get('/:id/analytics', requireRole('teacher', 'admin'), validate({ params: idParam, query: cohortQuery }), async (req, res) => {
  const course = await loadCourse(req);
  assertCanEdit(req, course);
  const enrollments = await cohort(course, req.validatedQuery);
  const sections = [...new Set(enrollments.map((e) => e.studentId.section).filter(Boolean))].sort();
  const years = [...new Set(enrollments.map((e) => e.studentId.year).filter(Boolean))].sort();
  res.json({ course: summary(course), filters: { years, sections, applied: req.validatedQuery }, analytics: courseAnalytics(course, enrollments) });
});

coursesRoutes.get('/:id/students/:studentId', requireRole('teacher', 'admin'), validate({ params: z.object({ id: objectId, studentId: objectId }) }), async (req, res) => {
  const course = await loadCourse(req);
  assertCanEdit(req, course);
  const enrollment = await Enrollment.findOne({ courseId: course._id, studentId: req.params.studentId }).populate('studentId', 'name email year section rollNo').lean();
  if (!enrollment) throw notFound('That student is not enrolled in this course');
  const attempts = await QuizAttempt.find({ courseId: course._id, studentId: req.params.studentId }).sort({ createdAt: -1 }).limit(50).lean();
  const stageName = new Map(course.stages.map((s) => [String(s._id), { code: s.code, title: s.title }]));
  res.json({
    course: summary(course),
    student: { id: String(enrollment.studentId._id), ...enrollment.studentId, _id: undefined },
    enrollment: enrollmentSummary(enrollment),
    progress: computeProgress(course, enrollment),
    completed: enrollment.completed.map((c) => ({ substageId: String(c.substageId), at: c.at })),
    attempts: attempts.map((a) => ({ id: String(a._id), stage: stageName.get(String(a.stageId)) || null, correct: a.correct, total: a.total, percent: a.percent, at: a.createdAt })),
  });
});
