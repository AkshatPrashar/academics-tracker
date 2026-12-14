import mongoose from 'mongoose';

const { Schema } = mongoose;

export const MEETING_MODES = ['in_person', 'online'];
export const MEETING_STATUS = ['scheduled', 'done', 'cancelled'];

const projectMeetingSchema = new Schema(
  {
    institutionId: { type: Schema.Types.ObjectId, ref: 'Institution', required: true, index: true },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    /** empty = every team */
    teamIds: { type: [{ type: Schema.Types.ObjectId, ref: 'ProjectTeam' }], default: [] },
    milestoneId: { type: Schema.Types.ObjectId, default: null },
    title: { type: String, required: true, trim: true },
    startsAt: { type: Date, required: true },
    durationMins: { type: Number, min: 5, max: 600, default: 30 },
    mode: { type: String, enum: MEETING_MODES, default: 'in_person' },
    location: { type: String, trim: true, default: '' },
    link: { type: String, trim: true, default: '' },
    agenda: { type: String, trim: true, default: '' },
    status: { type: String, enum: MEETING_STATUS, default: 'scheduled' },
    notes: { type: String, trim: true, default: '' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

export const ProjectMeeting = mongoose.model('ProjectMeeting', projectMeetingSchema);
