import { Enrollment } from '../models/index.js';
import { applyProgress } from './progress.js';

/** After a course's structure changes, every enrollment's denormalised numbers must be redone. */
export async function recomputeCourseEnrollments(course) {
  const enrollments = await Enrollment.find({ courseId: course._id });
  if (!enrollments.length) return 0;
  const ops = enrollments.map((e) => {
    applyProgress(e, course);
    return {
      updateOne: {
        filter: { _id: e._id },
        update: { $set: { percent: e.percent, points: e.points, substagesDone: e.substagesDone, stagesDone: e.stagesDone, completedAt: e.completedAt } },
      },
    };
  });
  await Enrollment.bulkWrite(ops);
  return ops.length;
}
