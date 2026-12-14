import { Router } from 'express';
import { Course, Enrollment, QuizAttempt } from '../models/index.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { computeProgress } from '../lib/progress.js';
import { globalLeaderboard } from '../lib/leaderboard.js';

export const meRoutes = Router();
meRoutes.use(requireAuth);

meRoutes.get('/dashboard', requireRole('student'), async (req, res) => {
  const enrollments = await Enrollment.find({ studentId: req.user._id }).sort({ lastActivityAt: -1 }).lean();
  const courses = await Course.find({ _id: { $in: enrollments.map((e) => e.courseId) } }).populate('ownerId', 'name').lean();
  const byId = new Map(courses.map((c) => [String(c._id), c]));
  const weekAgo = Date.now() - 7 * 86_400_000;

  let ticksThisWeek = 0;
  const items = enrollments
    .map((e) => {
      const course = byId.get(String(e.courseId));
      if (!course) return null;
      ticksThisWeek += e.completed.filter((c) => new Date(c.at).getTime() >= weekAgo).length;
      const p = computeProgress(course, e);
      return {
        course: { id: String(course._id), title: course.title, subject: course.subject, status: course.status, owner: course.ownerId?.name || '', targetYear: course.targetYear },
        percent: p.percent,
        points: p.points,
        stagesDone: p.stagesDone,
        stagesTotal: p.stagesTotal,
        substagesDone: p.substagesDone,
        substagesTotal: p.substagesTotal,
        complete: p.complete,
        next: p.next,
        lastActivityAt: e.lastActivityAt,
        completedAt: e.completedAt,
      };
    })
    .filter(Boolean);

  const [board, recent] = await Promise.all([
    globalLeaderboard(req.institutionId, req.user._id),
    QuizAttempt.find({ studentId: req.user._id }).sort({ createdAt: -1 }).limit(6).lean(),
  ]);
  const recentAttempts = recent.map((a) => {
    const course = byId.get(String(a.courseId));
    const stage = course?.stages.find((s) => String(s._id) === String(a.stageId));
    return { id: String(a._id), courseId: String(a.courseId), courseTitle: course?.title || '', stageId: String(a.stageId), stageCode: stage?.code || '', stageTitle: stage?.title || '', correct: a.correct, total: a.total, percent: a.percent, at: a.createdAt };
  });

  res.json({
    enrollments: items,
    stats: {
      points: board.me?.points || 0,
      rank: board.me?.rank ?? null,
      totalStudents: board.total,
      coursesEnrolled: items.length,
      coursesCompleted: items.filter((i) => i.complete).length,
      ticksThisWeek,
    },
    recentAttempts,
  });
});
