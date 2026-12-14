import mongoose from 'mongoose';

const { Schema } = mongoose;

export const FILE_KINDS = ['pdf', 'pptx', 'docx'];
export const REVIEW_STATUS = ['pending', 'approved', 'changes_requested'];

const attachmentSchema = new Schema(
  {
    fileId: { type: Schema.Types.ObjectId, required: true },
    name: { type: String, required: true, trim: true },
    size: { type: Number, default: 0 },
    contentType: { type: String, default: '' },
    kind: { type: String, enum: FILE_KINDS, required: true },
  },
  { _id: false }
);

const linkSchema = new Schema(
  {
    title: { type: String, trim: true, default: '' },
    url: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const reviewSchema = new Schema(
  {
    status: { type: String, enum: REVIEW_STATUS, default: 'pending' },
    comment: { type: String, trim: true, default: '' },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
  },
  { _id: false }
);

/** One row on a team's timeline. The latest entry for (teamId, milestoneId) is the current submission. */
const projectEntrySchema = new Schema(
  {
    institutionId: { type: Schema.Types.ObjectId, ref: 'Institution', required: true, index: true },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
    teamId: { type: Schema.Types.ObjectId, ref: 'ProjectTeam', required: true },
    authorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    /** null = free-form progress update */
    milestoneId: { type: Schema.Types.ObjectId, default: null },
    note: { type: String, trim: true, default: '' },
    attachments: { type: [attachmentSchema], default: [] },
    links: { type: [linkSchema], default: [] },
    review: { type: reviewSchema, default: () => ({}) },
  },
  { timestamps: true }
);

projectEntrySchema.index({ projectId: 1, teamId: 1, createdAt: -1 });
projectEntrySchema.index({ teamId: 1, milestoneId: 1, createdAt: -1 });

export const ProjectEntry = mongoose.model('ProjectEntry', projectEntrySchema);
