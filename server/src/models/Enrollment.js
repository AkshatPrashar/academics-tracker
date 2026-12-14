import mongoose from 'mongoose';

const { Schema } = mongoose;

const completionSchema = new Schema(
  {
    substageId: { type: Schema.Types.ObjectId, required: true },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const quizStateSchema = new Schema(
  {
    stageId: { type: Schema.Types.ObjectId, required: true },
    attempts: { type: Number, default: 0 },
    bestPercent: { type: Number, default: 0 },
    lastPercent: { type: Number, default: 0 },
    lastAt: { type: Date },
  },
  { _id: false }
);

const enrollmentSchema = new Schema(
  {
    institutionId: { type: Schema.Types.ObjectId, ref: 'Institution', required: true, index: true },
    courseId: { type: Schema.Types.ObjectId, ref: 'Course', required: true },
    studentId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    completed: { type: [completionSchema], default: [] },
    quiz: { type: [quizStateSchema], default: [] },
    // Denormalised by lib/progress.js after every change so lists and leaderboards stay cheap.
    percent: { type: Number, default: 0 },
    points: { type: Number, default: 0 },
    substagesDone: { type: Number, default: 0 },
    stagesDone: { type: Number, default: 0 },
    lastActivityAt: { type: Date, default: Date.now },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

enrollmentSchema.index({ courseId: 1, studentId: 1 }, { unique: true });
enrollmentSchema.index({ studentId: 1 });
enrollmentSchema.index({ courseId: 1, points: -1 });

export const Enrollment = mongoose.model('Enrollment', enrollmentSchema);
