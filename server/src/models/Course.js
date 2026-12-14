import mongoose from 'mongoose';

const { Schema } = mongoose;

export const RESOURCE_TYPES = ['link', 'video', 'article', 'doc', 'pdf', 'leetcode'];
export const COURSE_STATUS = ['draft', 'published', 'archived'];
export const DIFFICULTIES = ['easy', 'medium', 'hard'];

const resourceSchema = new Schema({
  type: { type: String, enum: RESOURCE_TYPES, default: 'link' },
  title: { type: String, required: true, trim: true },
  url: { type: String, trim: true, default: '' },
  fileId: { type: Schema.Types.ObjectId, default: null },
});

const substageSchema = new Schema({
  title: { type: String, required: true, trim: true },
  description: { type: String, trim: true, default: '' },
  difficulty: { type: String, enum: [...DIFFICULTIES, null], default: null },
  optional: { type: Boolean, default: false },
  resources: { type: [resourceSchema], default: [] },
});

const questionSchema = new Schema({
  text: { type: String, required: true, trim: true },
  options: { type: [String], required: true },
  correctIndex: { type: Number, required: true, min: 0 },
  explanation: { type: String, trim: true, default: '' },
});

const quizSchema = new Schema(
  {
    title: { type: String, trim: true, default: '' },
    questions: { type: [questionSchema], default: [] },
  },
  { _id: false }
);

const stageSchema = new Schema({
  code: { type: String, trim: true, default: '' },
  title: { type: String, required: true, trim: true },
  groupLabel: { type: String, trim: true, default: '' },
  description: { type: String, trim: true, default: '' },
  substages: { type: [substageSchema], default: [] },
  quiz: { type: quizSchema, default: null },
});

const courseSchema = new Schema(
  {
    institutionId: { type: Schema.Types.ObjectId, ref: 'Institution', required: true, index: true },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: '' },
    subject: { type: String, trim: true, default: '' },
    /** 0 = all years, otherwise 1..4 */
    targetYear: { type: Number, min: 0, max: 4, default: 0 },
    status: { type: String, enum: COURSE_STATUS, default: 'draft', index: true },
    stages: { type: [stageSchema], default: [] },
    publishedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

courseSchema.index({ institutionId: 1, status: 1 });

/** A stage "has a quiz" only when at least one question exists. */
export const stageHasQuiz = (stage) => !!(stage.quiz && stage.quiz.questions && stage.quiz.questions.length > 0);

/** Summary counts for course cards. */
export function courseCounts(course) {
  let substages = 0;
  let quizzes = 0;
  for (const s of course.stages) {
    substages += s.substages.length;
    if (stageHasQuiz(s)) quizzes += 1;
  }
  return { stages: course.stages.length, substages, quizzes };
}

/** Student-facing view: quiz answers and explanations removed. */
export function courseForStudent(course) {
  const c = course.toObject ? course.toObject() : course;
  return {
    ...c,
    stages: c.stages.map((s) => ({
      ...s,
      quiz: stageHasQuiz(s) ? { title: s.quiz.title, questionCount: s.quiz.questions.length } : null,
    })),
  };
}

export const Course = mongoose.model('Course', courseSchema);
