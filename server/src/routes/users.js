import { Router } from 'express';
import { z } from 'zod';
import { User, ROLES, publicUser, Enrollment, QuizAttempt, Course } from '../models/index.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { hashPassword, generateTempPassword } from '../lib/password.js';
import { parseUsersCsv } from '../lib/users-csv.js';
import { badRequest, notFound } from '../lib/errors.js';

export const usersRoutes = Router();
usersRoutes.use(requireAuth, requireRole('admin'));

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const userBody = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().toLowerCase().email(),
  role: z.enum(ROLES).default('student'),
  year: z.coerce.number().int().min(1).max(4).optional().nullable(),
  section: z.string().trim().max(10).optional().nullable(),
  rollNo: z.string().trim().max(40).optional().nullable(),
  password: z.string().min(6).max(100).optional(),
});

usersRoutes.get(
  '/',
  validate({
    query: z.object({
      role: z.enum(ROLES).optional(),
      q: z.string().trim().max(100).optional(),
      year: z.coerce.number().int().min(1).max(4).optional(),
      section: z.string().trim().max(10).optional(),
      active: z.enum(['true', 'false']).optional(),
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(200).default(100),
    }),
  }),
  async (req, res) => {
    const { role, q, year, section, active, page, limit } = req.validatedQuery;
    const filter = { institutionId: req.institutionId };
    if (role) filter.role = role;
    if (year) filter.year = year;
    if (section) filter.section = section.toUpperCase();
    if (active) filter.active = active === 'true';
    if (q) {
      const re = new RegExp(escapeRegex(q), 'i');
      filter.$or = [{ name: re }, { email: re }, { rollNo: re }];
    }
    const [users, total] = await Promise.all([
      User.find(filter).sort({ role: 1, year: 1, section: 1, name: 1 }).skip((page - 1) * limit).limit(limit).lean(),
      User.countDocuments(filter),
    ]);
    res.json({ users: users.map(publicUser), total, page, pages: Math.max(1, Math.ceil(total / limit)) });
  }
);

async function createUser(institutionId, data) {
  const tempPassword = data.password || generateTempPassword();
  const user = await User.create({
    institutionId,
    name: data.name,
    email: data.email,
    role: data.role || 'student',
    year: data.role === 'student' || !data.role ? data.year ?? undefined : undefined,
    section: data.role === 'student' || !data.role ? data.section || undefined : undefined,
    rollNo: data.rollNo || undefined,
    passwordHash: await hashPassword(tempPassword),
    mustChangePassword: true,
  });
  return { user, tempPassword };
}

usersRoutes.post('/', validate({ body: userBody }), async (req, res) => {
  const { user, tempPassword } = await createUser(req.institutionId, req.body);
  res.status(201).json({ user: publicUser(user), tempPassword });
});

usersRoutes.post(
  '/import',
  validate({ body: z.object({ csv: z.string().min(1).max(2_000_000), defaultRole: z.enum(ROLES).default('student') }) }),
  async (req, res) => {
    let rows;
    try {
      rows = parseUsersCsv(req.body.csv);
    } catch (err) {
      throw badRequest(`Could not read CSV: ${err.message}`);
    }
    if (!rows.length) throw badRequest('The CSV has no data rows');
    const created = [];
    const skipped = [];
    for (const row of rows) {
      const parsed = userBody.safeParse({ ...row, role: row.role || req.body.defaultRole });
      if (!parsed.success) {
        skipped.push({ row: row.row, email: row.email, error: parsed.error.issues[0]?.message || 'Invalid row' });
        continue;
      }
      try {
        const { user, tempPassword } = await createUser(req.institutionId, parsed.data);
        created.push({ id: String(user._id), name: user.name, email: user.email, role: user.role, tempPassword });
      } catch (err) {
        skipped.push({ row: row.row, email: row.email, error: err.code === 11000 ? 'Email already exists' : err.message });
      }
    }
    res.status(201).json({ created, skipped });
  }
);

usersRoutes.patch(
  '/:id',
  validate({
    body: z.object({
      name: z.string().trim().min(1).max(120).optional(),
      role: z.enum(ROLES).optional(),
      year: z.coerce.number().int().min(1).max(4).nullable().optional(),
      section: z.string().trim().max(10).nullable().optional(),
      rollNo: z.string().trim().max(40).nullable().optional(),
      active: z.boolean().optional(),
    }),
  }),
  async (req, res) => {
    const user = await User.findOne({ _id: req.params.id, institutionId: req.institutionId });
    if (!user) throw notFound('User not found');
    const self = String(user._id) === String(req.user._id);
    if (self && (req.body.active === false || (req.body.role && req.body.role !== 'admin'))) throw badRequest('You cannot deactivate or demote your own account');
    for (const [k, v] of Object.entries(req.body)) user[k] = v === null ? undefined : v;
    await user.save();
    res.json({ user: publicUser(user) });
  }
);

usersRoutes.post('/:id/reset-password', async (req, res) => {
  const user = await User.findOne({ _id: req.params.id, institutionId: req.institutionId });
  if (!user) throw notFound('User not found');
  const tempPassword = generateTempPassword();
  user.passwordHash = await hashPassword(tempPassword);
  user.mustChangePassword = true;
  await user.save();
  res.json({ user: publicUser(user), tempPassword });
});

usersRoutes.delete('/:id', async (req, res) => {
  const user = await User.findOne({ _id: req.params.id, institutionId: req.institutionId });
  if (!user) throw notFound('User not found');
  if (String(user._id) === String(req.user._id)) throw badRequest('You cannot delete your own account');
  if (user.role === 'student') {
    await Promise.all([Enrollment.deleteMany({ studentId: user._id }), QuizAttempt.deleteMany({ studentId: user._id })]);
  } else {
    // Courses survive their author: ownership passes to the admin doing the removal.
    await Course.updateMany({ ownerId: user._id }, { ownerId: req.user._id });
  }
  await user.deleteOne();
  res.json({ ok: true });
});
