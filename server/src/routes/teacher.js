import { Router } from 'express';
import { Course, Enrollment } from '../models/index.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { courseCounts } from '../models/index.js';

export const teacherRoutes = Router();
teacherRoutes.use(requireAuth, requireRole('teacher', 'admin'));

teacherRoutes.get('/dashboard', async (req, res) => {
  const filter = req.user.role === 'admin' ? { institutionId: req.institutionId } : { institutionId: req.institutionId, ownerId: req.user._id };
  const courses = await Course.find(filter).sort({ status: 1, updatedAt: -1 }).populate('ownerId', 'name').lean();
  const ids = courses.map((c) => c._id);
  const weekAgo = new Date(Date.now() - 7 * 86_400_000);
  const stats = await Enrollment.aggregate([
    { $match: { courseId: { $in: ids } } },
    {
      $group: {
        _id: '$courseId',
        enrolled: { $sum: 1 },
        avgPercent: { $avg: '$percent' },
        completed: { $sum: { $cond: [{ $ifNull: ['$completedAt', false] }, 1, 0] } },
        activeLast7: { $sum: { $cond: [{ $gte: ['$lastActivityAt', weekAgo] }, 1, 0] } },
      },
    },
  ]);
  const byId = new Map(stats.map((s) => [String(s._id), s]));
  const list = courses.map((c) => {
    const s = byId.get(String(c._id));
    return {
      id: String(c._id),
      title: c.title,
      subject: c.subject,
      status: c.status,
      targetYear: c.targetYear,
      owner: c.ownerId?.name || '',
      counts: courseCounts(c),
      updatedAt: c.updatedAt,
      stats: { enrolled: s?.enrolled || 0, avgPercent: Math.round(s?.avgPercent || 0), completed: s?.completed || 0, activeLast7: s?.activeLast7 || 0 },
    };
  });
  const totals = list.reduce(
    (t, c) => ({ enrolled: t.enrolled + c.stats.enrolled, activeLast7: t.activeLast7 + c.stats.activeLast7, completed: t.completed + c.stats.completed }),
    { enrolled: 0, activeLast7: 0, completed: 0 }
  );
  const distinctStudents = await Enrollment.distinct('studentId', { courseId: { $in: ids } });
  res.json({ courses: list, totals: { ...totals, students: distinctStudents.length, published: list.filter((c) => c.status === 'published').length, drafts: list.filter((c) => c.status === 'draft').length } });
});
