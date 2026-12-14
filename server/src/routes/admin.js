import { Router } from 'express';
import { User, Course, Enrollment, Institution, publicUser } from '../models/index.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

export const adminRoutes = Router();
adminRoutes.use(requireAuth, requireRole('admin'));

adminRoutes.get('/stats', async (req, res) => {
  const inst = req.institutionId;
  const weekAgo = new Date(Date.now() - 7 * 86_400_000);
  const [roles, courses, enrollments, activeLast7, recentUsers, institution, completed] = await Promise.all([
    User.aggregate([{ $match: { institutionId: inst } }, { $group: { _id: '$role', n: { $sum: 1 } } }]),
    Course.aggregate([{ $match: { institutionId: inst } }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
    Enrollment.countDocuments({ institutionId: inst }),
    User.countDocuments({ institutionId: inst, lastActiveAt: { $gte: weekAgo } }),
    User.find({ institutionId: inst }).sort({ createdAt: -1 }).limit(8).lean(),
    Institution.findById(inst).lean(),
    Enrollment.countDocuments({ institutionId: inst, completedAt: { $ne: null } }),
  ]);
  const byRole = Object.fromEntries(roles.map((r) => [r._id, r.n]));
  const byStatus = Object.fromEntries(courses.map((c) => [c._id, c.n]));
  res.json({
    institution: institution ? { id: String(institution._id), name: institution.name, slug: institution.slug } : null,
    users: { admins: byRole.admin || 0, teachers: byRole.teacher || 0, students: byRole.student || 0, activeLast7 },
    courses: { draft: byStatus.draft || 0, published: byStatus.published || 0, archived: byStatus.archived || 0 },
    enrollments: { total: enrollments, completed },
    recentUsers: recentUsers.map(publicUser),
  });
});
