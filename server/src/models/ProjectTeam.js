import mongoose from 'mongoose';

const { Schema } = mongoose;

const projectTeamSchema = new Schema(
  {
    institutionId: { type: Schema.Types.ObjectId, ref: 'Institution', required: true, index: true },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
    name: { type: String, required: true, trim: true },
    /** Never more than project.teamSize; a student is in at most one team per project (enforced in routes). */
    memberIds: { type: [{ type: Schema.Types.ObjectId, ref: 'User' }], default: [] },
    leaderId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

projectTeamSchema.index({ projectId: 1 });
projectTeamSchema.index({ projectId: 1, memberIds: 1 });

export const ProjectTeam = mongoose.model('ProjectTeam', projectTeamSchema);
