import mongoose from 'mongoose';

export const ROLES = ['admin', 'teacher', 'student'];

const userSchema = new mongoose.Schema(
  {
    institutionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Institution', required: true, index: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ROLES, required: true },
    year: { type: Number, min: 1, max: 4 },
    section: { type: String, trim: true, uppercase: true },
    rollNo: { type: String, trim: true },
    mustChangePassword: { type: Boolean, default: true },
    active: { type: Boolean, default: true },
    lastActiveAt: { type: Date },
  },
  { timestamps: true }
);

userSchema.index({ institutionId: 1, email: 1 }, { unique: true });
userSchema.index({ institutionId: 1, role: 1, year: 1, section: 1 });

/** Shape sent to clients. Never includes the password hash. */
export function publicUser(u) {
  if (!u) return null;
  return {
    id: String(u._id),
    name: u.name,
    email: u.email,
    role: u.role,
    year: u.year ?? null,
    section: u.section ?? null,
    rollNo: u.rollNo ?? null,
    mustChangePassword: !!u.mustChangePassword,
    active: u.active !== false,
    lastActiveAt: u.lastActiveAt ?? null,
    createdAt: u.createdAt,
  };
}

export const User = mongoose.model('User', userSchema);
