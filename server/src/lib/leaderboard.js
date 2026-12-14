import { Enrollment, User } from '../models/index.js';

const rankOf = (points, all) => 1 + all.filter((e) => e.points > points).length;

export async function courseLeaderboard(courseId, meId) {
  const all = await Enrollment.find({ courseId })
    .sort({ points: -1, percent: -1, lastActivityAt: 1 })
    .populate('studentId', 'name year section')
    .lean();
  const entries = all.slice(0, 10).map((e) => ({
    rank: rankOf(e.points, all),
    studentId: String(e.studentId?._id),
    name: e.studentId?.name || 'Unknown',
    year: e.studentId?.year ?? null,
    section: e.studentId?.section ?? null,
    points: e.points,
    percent: e.percent,
    stagesDone: e.stagesDone,
    isMe: meId ? String(e.studentId?._id) === String(meId) : false,
  }));
  let me = null;
  if (meId) {
    const mine = all.find((e) => String(e.studentId?._id) === String(meId));
    if (mine) me = { rank: rankOf(mine.points, all), points: mine.points, percent: mine.percent, stagesDone: mine.stagesDone };
  }
  return { entries, me, total: all.length };
}

export async function globalLeaderboard(institutionId, meId) {
  const all = await Enrollment.aggregate([
    { $match: { institutionId } },
    {
      $group: {
        _id: '$studentId',
        points: { $sum: '$points' },
        courses: { $sum: 1 },
        completed: { $sum: { $cond: [{ $ifNull: ['$completedAt', false] }, 1, 0] } },
        stagesDone: { $sum: '$stagesDone' },
      },
    },
    { $sort: { points: -1, completed: -1, stagesDone: -1 } },
  ]);
  const top = all.slice(0, 10);
  const users = await User.find({ _id: { $in: top.map((t) => t._id) } }, 'name year section').lean();
  const byId = new Map(users.map((u) => [String(u._id), u]));
  const entries = top.map((t) => {
    const u = byId.get(String(t._id)) || {};
    return {
      rank: rankOf(t.points, all),
      studentId: String(t._id),
      name: u.name || 'Unknown',
      year: u.year ?? null,
      section: u.section ?? null,
      points: t.points,
      courses: t.courses,
      completed: t.completed,
      stagesDone: t.stagesDone,
      isMe: meId ? String(t._id) === String(meId) : false,
    };
  });
  let me = null;
  if (meId) {
    const mine = all.find((t) => String(t._id) === String(meId));
    me = mine
      ? { rank: rankOf(mine.points, all), points: mine.points, courses: mine.courses, completed: mine.completed, stagesDone: mine.stagesDone }
      : { rank: null, points: 0, courses: 0, completed: 0, stagesDone: 0 };
  }
  return { entries, me, total: all.length };
}
