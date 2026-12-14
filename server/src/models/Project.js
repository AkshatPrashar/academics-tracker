import mongoose from 'mongoose';
import { COURSE_STATUS } from './Course.js';

const { Schema } = mongoose;

export const MILESTONE_KINDS = ['submission', 'meeting', 'checkpoint'];
export const ACCEPTED_TYPES = ['pdf', 'pptx', 'docx', 'link'];
export const TEAM_FORMATION = ['teacher', 'students', 'both'];

const milestoneSchema = new Schema({
  title: { type: String, required: true, trim: true },
  description: { type: String, trim: true, default: '' },
  kind: { type: String, enum: MILESTONE_KINDS, default: 'submission' },
  dueAt: { type: Date, required: true },
  acceptedTypes: { type: [{ type: String, enum: ACCEPTED_TYPES }], default: [] },
  required: { type: Boolean, default: true },
});

const projectSchema = new Schema(
  {
    institutionId: { type: Schema.Types.ObjectId, ref: 'Institution', required: true, index: true },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: '' },
    subject: { type: String, trim: true, default: '' },
    /** 0 = all years, otherwise 1..4 (same meaning as on courses) */
    targetYear: { type: Number, min: 0, max: 4, default: 0 },
    /** Section letters; empty means every section. */
    sections: { type: [{ type: String, trim: true, uppercase: true }], default: [] },
    teamSize: { type: Number, min: 2, max: 6, default: 4 },
    teamFormation: { type: String, enum: TEAM_FORMATION, default: 'both' },
    teamsLocked: { type: Boolean, default: false },
    status: { type: String, enum: COURSE_STATUS, default: 'draft', index: true },
    milestones: { type: [milestoneSchema], default: [] },
    publishedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

projectSchema.index({ institutionId: 1, status: 1 });

export const Project = mongoose.model('Project', projectSchema);
