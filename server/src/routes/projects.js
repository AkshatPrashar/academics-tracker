import { Router } from 'express';
import multer from 'multer';
import mongoose from 'mongoose';
import { Readable } from 'node:stream';
import { z } from 'zod';
import { config } from '../config.js';
import { Project, ProjectTeam, ProjectEntry, ProjectMeeting, User, MILESTONE_KINDS, ACCEPTED_TYPES, TEAM_FORMATION, REVIEW_STATUS, MEETING_MODES, MEETING_STATUS } from '../models/index.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { computeTeamProgress, meetingsForTeam, fileKindOf, FILE_MIME } from '../lib/projectProgress.js';
import { HttpError, badRequest, conflict, forbidden, notFound } from '../lib/errors.js';

export const projectsRoutes = Router();
projectsRoutes.use(requireAuth);

const manager = requireRole('teacher', 'admin');
const student = requireRole('student');

/* ----------------------------- validation ----------------------------- */

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'invalid id');
const idParam = z.object({ id: objectId });
const teamParams = z.object({ id: objectId, teamId: objectId });
const httpUrl = z.string().trim().max(2000).refine((u) => /^https?:\/\//i.test(u), 'URL must start with http:// or https://');

const metaSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(150),
  description: z.string().trim().max(3000).default(''),
  subject: z.string().trim().max(60).default(''),
  targetYear: z.number().int().min(0).max(4).default(0),
  sections: z.array(z.string().trim().toUpperCase().min(1).max(10)).max(26).default([]),
  teamSize: z.number().int().min(2).max(6).default(4),
  teamFormation: z.enum(TEAM_FORMATION).default('both'),
});

const milestoneSchema = z
  .object({
    _id: objectId.optional(),
    title: z.string().trim().min(1, 'Milestone needs a title').max(200),
    description: z.string().trim().max(3000).default(''),
    kind: z.enum(MILESTONE_KINDS).default('submission'),
    dueAt: z.coerce.date({ invalid_type_error: 'Milestone needs a due date' }),
    acceptedTypes: z.array(z.enum(ACCEPTED_TYPES)).max(4).default([]),
    required: z.boolean().default(true),
  })
  .refine((m) => m.kind !== 'submission' || m.acceptedTypes.length > 0, { message: 'A submission milestone needs at least one accepted type', path: ['acceptedTypes'] });

const teamBody = z.object({
  name: z.string().trim().min(1, 'Team needs a name').max(80),
  memberIds: z.array(objectId).max(6).optional(),
  leaderId: objectId.nullable().optional(),
});

const entryBody = z.object({
  milestoneId: objectId.nullable().optional(),
  note: z.string().trim().max(5000).default(''),
  attachments: z.array(z.object({ fileId: objectId })).max(10).default([]),
  links: z.array(z.object({ title: z.string().trim().max(200).default(''), url: httpUrl })).max(10).default([]),
});

const meetingBody = z.object({
  title: z.string().trim().min(1, 'Meeting needs a title').max(200),
  startsAt: z.coerce.date({ invalid_type_error: 'Pick a date and time' }),
  durationMins: z.number().int().min(5).max(600).default(30),
  mode: z.enum(MEETING_MODES).default('in_person'),
  location: z.string().trim().max(200).default(''),
  link: z.union([httpUrl, z.literal('')]).default(''),
  agenda: z.string().trim().max(3000).default(''),
  teamIds: z.array(objectId).max(100).default([]),
  milestoneId: objectId.nullable().default(null),
  status: z.enum(MEETING_STATUS).optional(),
  notes: z.string().trim().max(5000).optional(),
});

/* ------------------------------ helpers ------------------------------ */

const ownerIdOf = (project) => String(project.ownerId && project.ownerId._id ? project.ownerId._id : project.ownerId);
const canManage = (req, project) => req.user.role === 'admin' || (req.user.role === 'teacher' && ownerIdOf(project) === String(req.user._id));

function assertCanManage(req, project) {
  if (!canManage(req, project)) throw forbidden('Only the project owner or an admin can change this project');
}

async function loadProject(req) {
  const project = await Project.findOne({ _id: req.params.id, institutionId: req.institutionId });
  if (!project) throw notFound('Project not found');
  return project;
}

async function loadManaged(req) {
  const project = await loadProject(req);
  assertCanManage(req, project);
  return project;
}

/** A student's year and section match the project's audience. */
const audienceMatches = (project, user) =>
  (!project.targetYear || project.targetYear === user.year) && (!project.sections?.length || project.sections.includes((user.section || '').toUpperCase()));

const findMyTeam = (req, projectId) => ProjectTeam.findOne({ projectId, institutionId: req.institutionId, memberIds: req.user._id });

/** Loads a project a student may read: published and in their audience, or archived and they were in a team. */
async function loadForStudent(req) {
  const project = await loadProject(req);
  const team = await findMyTeam(req, project._id);
  const visible = (project.status === 'published' && audienceMatches(project, req.user)) || (project.status === 'archived' && team);
  if (!visible) throw notFound('Project not found');
  return { project, team };
}

const canStudentsForm = (project) => project.teamFormation !== 'teacher' && !project.teamsLocked && project.status === 'published';

async function usersById(ids) {
  const users = await User.find({ _id: { $in: ids } }).select('name email rollNo year section').lean();
  return new Map(users.map((u) => [String(u._id), u]));
}

const memberView = (u) => ({ id: String(u._id), name: u.name, email: u.email, rollNo: u.rollNo || null, year: u.year ?? null, section: u.section || null });

function teamView(team, users) {
  const members = team.memberIds.map((id) => users.get(String(id))).filter(Boolean).map(memberView);
  return { id: String(team._id), name: team.name, leaderId: team.leaderId ? String(team.leaderId) : null, members, size: members.length, createdAt: team.createdAt };
}

function entryView(e) {
  const author = e.authorId && e.authorId.name ? { id: String(e.authorId._id), name: e.authorId.name } : { id: String(e.authorId), name: '' };
  const reviewer = e.review?.reviewedBy && e.review.reviewedBy.name ? { id: String(e.review.reviewedBy._id), name: e.review.reviewedBy.name } : null;
  return {
    id: String(e._id),
    teamId: String(e.teamId),
    milestoneId: e.milestoneId ? String(e.milestoneId) : null,
    author,
    note: e.note,
    attachments: (e.attachments || []).map((a) => ({ ...a, fileId: String(a.fileId), url: `/api/projects/${e.projectId}/files/${a.fileId}` })),
    links: e.links || [],
    review: { status: e.review?.status || 'pending', comment: e.review?.comment || '', reviewedAt: e.review?.reviewedAt || null, reviewer },
    createdAt: e.createdAt,
  };
}

const meetingView = (m) => ({ ...m, id: String(m._id), teamIds: (m.teamIds || []).map(String), milestoneId: m.milestoneId ? String(m.milestoneId) : null });

const ownerView = (project) => (project.ownerId && project.ownerId.name ? { id: String(project.ownerId._id), name: project.ownerId.name } : { id: ownerIdOf(project) });

/** Teams, entries and meetings for a set of projects, with each team's progress. One query per collection. */
async function projectsData(projects, now = new Date()) {
  const ids = projects.map((p) => p._id);
  const [teams, entries, meetings] = await Promise.all([
    ProjectTeam.find({ projectId: { $in: ids } }).sort({ name: 1 }).lean(),
    ProjectEntry.find({ projectId: { $in: ids }, milestoneId: { $ne: null } }).select('projectId teamId milestoneId createdAt review').lean(),
    ProjectMeeting.find({ projectId: { $in: ids } }).lean(),
  ]);
  const entriesByTeam = new Map();
  for (const e of entries) {
    const k = String(e.teamId);
    if (!entriesByTeam.has(k)) entriesByTeam.set(k, []);
    entriesByTeam.get(k).push(e);
  }
  const byProject = new Map(projects.map((p) => [String(p._id), { teams: [], meetings: [] }]));
  for (const m of meetings) byProject.get(String(m.projectId))?.meetings.push(m);
  for (const t of teams) {
    const project = projects.find((p) => String(p._id) === String(t.projectId));
    const slot = byProject.get(String(t.projectId));
    const progress = computeTeamProgress(project, entriesByTeam.get(String(t._id)) || [], now, meetingsForTeam(slot.meetings, t._id));
    slot.teams.push({ team: t, progress });
  }
  return byProject;
}

function projectStats(slot, project) {
  const teams = slot?.teams || [];
  const avgPercent = teams.length ? Math.round(teams.reduce((s, t) => s + t.progress.percent, 0) / teams.length) : 0;
  const overdue = teams.reduce((s, t) => s + t.progress.overdueCount, 0);
  const awaitingReview = teams.reduce((s, t) => s + t.progress.milestones.filter((c) => c.entryId && c.review?.status === 'pending').length, 0);
  const students = teams.reduce((s, t) => s + t.team.memberIds.length, 0);
  const notScheduled = project.milestones.filter((m) => m.kind === 'meeting' && teams.some((t) => t.progress.milestones.find((c) => c.milestoneId === String(m._id))?.needsScheduling)).length;
  return { teams: teams.length, students, avgPercent, overdue, awaitingReview, notScheduled };
}

async function teamProgress(project, teamId, now = new Date()) {
  const [entries, meetings] = await Promise.all([
    ProjectEntry.find({ teamId, milestoneId: { $ne: null } }).select('milestoneId createdAt review').lean(),
    ProjectMeeting.find({ projectId: project._id }).lean(),
  ]);
  return computeTeamProgress(project, entries, now, meetingsForTeam(meetings, teamId));
}

/** Student ids that may be on a team: active students of the institution in the project's audience. */
async function assertEligible(req, project, ids) {
  if (!ids.length) return;
  const users = await User.find({ _id: { $in: ids }, institutionId: req.institutionId, role: 'student', active: { $ne: false } }).lean();
  if (users.length !== new Set(ids).size || users.some((u) => !audienceMatches(project, u))) throw badRequest('Every member must be a student in this project\'s year and section');
}

/** Teacher assignment moves a student: take them out of every other team in the project. */
async function pullFromOtherTeams(project, keepTeamId, ids) {
  if (!ids.length) return;
  const others = await ProjectTeam.find({ projectId: project._id, _id: { $ne: keepTeamId }, memberIds: { $in: ids } });
  const moving = new Set(ids.map(String));
  for (const t of others) {
    t.memberIds = t.memberIds.filter((m) => !moving.has(String(m)));
    if (t.leaderId && moving.has(String(t.leaderId))) t.leaderId = t.memberIds[0] || null;
    await t.save();
  }
}

/* --------------------------------- files -------------------------------- */

const bucket = () => new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'project-uploads' });
const MAX_MB = Math.round(config.maxProjectUploadBytes / (1024 * 1024));

const projectUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.maxProjectUploadBytes, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (fileKindOf(file.originalname, file.mimetype)) return cb(null, true);
    cb(badRequest('Only PDF, PPTX or DOCX files can be uploaded. Share anything else as a link.'));
  },
});

/** multer, with its size error reworded for the project limit (the shared handler says 10 MB). */
function uploadOne(req, res, next) {
  projectUpload.single('file')(req, res, (err) => {
    if (err && err.code === 'LIMIT_FILE_SIZE') return next(new HttpError(413, `File too large (${MAX_MB} MB max). Share it as a Drive link instead.`));
    next(err);
  });
}

async function deleteFiles(filter) {
  const files = await bucket().find(filter).toArray();
  await Promise.all(files.map((f) => bucket().delete(f._id).catch(() => {})));
}

/* ------------------------------- listing ------------------------------- */

projectsRoutes.get('/', manager, async (req, res) => {
  const filter = req.user.role === 'admin' ? { institutionId: req.institutionId } : { institutionId: req.institutionId, ownerId: req.user._id };
  const projects = await Project.find(filter).sort({ status: 1, updatedAt: -1 }).populate('ownerId', 'name').lean();
  const data = await projectsData(projects);
  const list = projects.map((p) => ({
    id: String(p._id),
    title: p.title,
    subject: p.subject,
    status: p.status,
    targetYear: p.targetYear,
    sections: p.sections,
    teamSize: p.teamSize,
    teamFormation: p.teamFormation,
    teamsLocked: p.teamsLocked,
    milestones: p.milestones.length,
    owner: p.ownerId?.name || '',
    updatedAt: p.updatedAt,
    stats: projectStats(data.get(String(p._id)), p),
  }));
  const live = list.filter((p) => p.status === 'published');
  res.json({
    projects: list,
    totals: {
      active: live.length,
      drafts: list.filter((p) => p.status === 'draft').length,
      teams: live.reduce((s, p) => s + p.stats.teams, 0),
      students: live.reduce((s, p) => s + p.stats.students, 0),
      awaitingReview: live.reduce((s, p) => s + p.stats.awaitingReview, 0),
      overdue: live.reduce((s, p) => s + p.stats.overdue, 0),
    },
  });
});

projectsRoutes.get('/mine', student, async (req, res) => {
  const myTeams = await ProjectTeam.find({ institutionId: req.institutionId, memberIds: req.user._id }).lean();
  const teamProjectIds = myTeams.map((t) => t.projectId);
  const candidates = await Project.find({
    institutionId: req.institutionId,
    $or: [{ status: 'published', targetYear: { $in: [0, req.user.year] } }, { status: 'archived', _id: { $in: teamProjectIds } }],
  })
    .sort({ updatedAt: -1 })
    .populate('ownerId', 'name')
    .lean();
  const projects = candidates.filter((p) => p.status === 'archived' || audienceMatches(p, req.user));
  const data = await projectsData(projects);
  const users = await usersById(myTeams.flatMap((t) => t.memberIds));
  res.json({
    projects: projects.map((p) => {
      const mine = data.get(String(p._id)).teams.find((t) => t.team.memberIds.some((m) => String(m) === String(req.user._id)));
      return {
        id: String(p._id),
        title: p.title,
        subject: p.subject,
        description: p.description,
        status: p.status,
        teamSize: p.teamSize,
        owner: p.ownerId?.name || '',
        milestones: p.milestones.length,
        canFormTeam: canStudentsForm(p),
        team: mine ? teamView(mine.team, users) : null,
        progress: mine ? mine.progress : null,
      };
    }),
  });
});

projectsRoutes.post('/', manager, validate({ body: metaSchema }), async (req, res) => {
  const project = await Project.create({ ...req.body, institutionId: req.institutionId, ownerId: req.user._id, status: 'draft' });
  res.status(201).json({ project: project.toObject() });
});

/* -------------------------------- detail -------------------------------- */

projectsRoutes.get('/:id', validate({ params: idParam }), async (req, res) => {
  const project = await Project.findOne({ _id: req.params.id, institutionId: req.institutionId }).populate('ownerId', 'name');
  if (!project) throw notFound('Project not found');

  if (canManage(req, project)) {
    const teams = await ProjectTeam.find({ projectId: project._id }).sort({ name: 1 }).lean();
    const [users, counts] = await Promise.all([
      usersById(teams.flatMap((t) => t.memberIds)),
      ProjectEntry.aggregate([{ $match: { projectId: project._id } }, { $group: { _id: '$teamId', n: { $sum: 1 } } }]),
    ]);
    const entryCount = new Map(counts.map((c) => [String(c._id), c.n]));
    return res.json({
      project: project.toObject(),
      owner: ownerView(project),
      canEdit: true,
      teams: teams.map((t) => ({ ...teamView(t, users), entryCount: entryCount.get(String(t._id)) || 0 })),
    });
  }
  if (req.user.role !== 'student') throw notFound('Project not found');

  const { team } = await loadForStudent(req);
  const teams = await ProjectTeam.find({ projectId: project._id }).sort({ name: 1 }).lean();
  const users = await usersById(teams.flatMap((t) => t.memberIds));
  let entries = [];
  let meetings = [];
  let progress = null;
  if (team) {
    const [rawEntries, rawMeetings] = await Promise.all([
      ProjectEntry.find({ teamId: team._id }).sort({ createdAt: 1 }).populate('authorId', 'name').populate('review.reviewedBy', 'name').lean(),
      ProjectMeeting.find({ projectId: project._id }).sort({ startsAt: 1 }).lean(),
    ]);
    meetings = meetingsForTeam(rawMeetings, team._id);
    entries = rawEntries.map(entryView);
    progress = computeTeamProgress(project, rawEntries, new Date(), meetings);
  }
  res.json({
    project: project.toObject(),
    owner: ownerView(project),
    canEdit: false,
    canFormTeam: canStudentsForm(project),
    teams: teams.map((t) => teamView(t, users)),
    myTeam: team ? teamView(team, users) : null,
    entries,
    meetings: meetings.map(meetingView),
    progress,
  });
});

projectsRoutes.put('/:id', manager, validate({ params: idParam, body: metaSchema.partial() }), async (req, res) => {
  const project = await loadManaged(req);
  if (req.body.teamSize !== undefined) {
    const biggest = await ProjectTeam.findOne({ projectId: project._id, [`memberIds.${req.body.teamSize}`]: { $exists: true } }).lean();
    if (biggest) throw badRequest(`Team "${biggest.name}" already has more than ${req.body.teamSize} members`);
  }
  Object.assign(project, req.body);
  await project.save();
  res.json({ project: project.toObject() });
});

projectsRoutes.put('/:id/milestones', manager, validate({ params: idParam, body: z.object({ milestones: z.array(milestoneSchema).max(60) }) }), async (req, res) => {
  const project = await loadManaged(req);
  // Milestone _ids are the keys entries hang off: keep the ones that exist, never invent new ones.
  const existing = new Set(project.milestones.map((m) => String(m._id)));
  project.milestones = req.body.milestones
    .map(({ _id, ...m }) => ({
      ...m,
      ...(_id && existing.has(_id) ? { _id } : {}),
      acceptedTypes: m.kind === 'meeting' ? [] : [...new Set(m.acceptedTypes)],
    }))
    .sort((a, b) => a.dueAt - b.dueAt);
  await project.save();
  res.json({ project: project.toObject() });
});

for (const [action, status] of [
  ['publish', 'published'],
  ['archive', 'archived'],
]) {
  projectsRoutes.post(`/:id/${action}`, manager, validate({ params: idParam }), async (req, res) => {
    const project = await loadManaged(req);
    if (status === 'published') {
      if (!project.milestones.length) throw badRequest('Add at least one milestone before publishing');
      if (!project.publishedAt) project.publishedAt = new Date();
    }
    project.status = status;
    await project.save();
    res.json({ project: project.toObject() });
  });
}

projectsRoutes.delete('/:id', manager, validate({ params: idParam }), async (req, res) => {
  const project = await loadManaged(req);
  if (project.status !== 'draft') throw badRequest('Only draft projects can be deleted. Archive it instead.');
  await Promise.all([
    ProjectTeam.deleteMany({ projectId: project._id }),
    ProjectEntry.deleteMany({ projectId: project._id }),
    ProjectMeeting.deleteMany({ projectId: project._id }),
    deleteFiles({ 'metadata.projectId': project._id }),
  ]);
  await project.deleteOne();
  res.json({ ok: true });
});

projectsRoutes.put('/:id/lock-teams', manager, validate({ params: idParam, body: z.object({ locked: z.boolean() }) }), async (req, res) => {
  const project = await loadManaged(req);
  project.teamsLocked = req.body.locked;
  await project.save();
  res.json({ project: project.toObject() });
});

/* -------------------------------- board -------------------------------- */

projectsRoutes.get('/:id/board', manager, validate({ params: idParam }), async (req, res) => {
  const project = await loadManaged(req);
  const data = (await projectsData([project.toObject()])).get(String(project._id));
  const users = await usersById(data.teams.flatMap((t) => t.team.memberIds));
  res.json({
    project: { id: String(project._id), title: project.title, status: project.status, teamSize: project.teamSize, milestones: project.milestones },
    rows: data.teams.map(({ team, progress }) => ({ team: teamView(team, users), progress })),
    stats: projectStats(data, project),
  });
});

/* -------------------------------- teams -------------------------------- */

projectsRoutes.get('/:id/eligible-students', manager, validate({ params: idParam }), async (req, res) => {
  const project = await loadManaged(req);
  const filter = { institutionId: req.institutionId, role: 'student', active: { $ne: false } };
  if (project.targetYear) filter.year = project.targetYear;
  if (project.sections.length) filter.section = { $in: project.sections };
  const [students, teams] = await Promise.all([User.find(filter).sort({ section: 1, name: 1 }).lean(), ProjectTeam.find({ projectId: project._id }).lean()]);
  const teamOf = new Map();
  for (const t of teams) for (const m of t.memberIds) teamOf.set(String(m), { id: String(t._id), name: t.name });
  res.json({ students: students.map((s) => ({ ...memberView(s), team: teamOf.get(String(s._id)) || null })) });
});

projectsRoutes.post('/:id/teams', validate({ params: idParam, body: teamBody }), async (req, res) => {
  const project = await loadProject(req);

  if (canManage(req, project)) {
    const memberIds = [...new Set(req.body.memberIds || [])];
    if (memberIds.length > project.teamSize) throw badRequest(`A team can have at most ${project.teamSize} members`);
    await assertEligible(req, project, memberIds);
    if (req.body.leaderId && !memberIds.includes(req.body.leaderId)) throw badRequest('The leader must be a member of the team');
    const team = new ProjectTeam({ institutionId: req.institutionId, projectId: project._id, name: req.body.name, memberIds, leaderId: req.body.leaderId || memberIds[0] || null, createdBy: req.user._id });
    await pullFromOtherTeams(project, team._id, memberIds);
    await team.save();
    return res.status(201).json({ team: teamView(team, await usersById(team.memberIds)) });
  }
  if (req.user.role !== 'student') throw forbidden('Only the project owner or an admin can change this project');

  const { team: existing } = await loadForStudent(req);
  if (project.teamFormation === 'teacher') throw forbidden('Your teacher forms the teams for this project');
  if (project.teamsLocked) throw conflict('Teams are locked for this project');
  if (project.status !== 'published') throw badRequest('This project is closed');
  if (existing) throw conflict(`You are already in team "${existing.name}". Leave it first.`);
  const team = await ProjectTeam.create({ institutionId: req.institutionId, projectId: project._id, name: req.body.name, memberIds: [req.user._id], leaderId: req.user._id, createdBy: req.user._id });
  res.status(201).json({ team: teamView(team, await usersById(team.memberIds)) });
});

projectsRoutes.get('/:id/teams/:teamId', manager, validate({ params: teamParams }), async (req, res) => {
  const project = await loadManaged(req);
  const team = await ProjectTeam.findOne({ _id: req.params.teamId, projectId: project._id }).lean();
  if (!team) throw notFound('Team not found');
  const [rawEntries, rawMeetings, users] = await Promise.all([
    ProjectEntry.find({ teamId: team._id }).sort({ createdAt: 1 }).populate('authorId', 'name').populate('review.reviewedBy', 'name').lean(),
    ProjectMeeting.find({ projectId: project._id }).sort({ startsAt: 1 }).lean(),
    usersById(team.memberIds),
  ]);
  const meetings = meetingsForTeam(rawMeetings, team._id);
  res.json({
    project: { id: String(project._id), title: project.title, status: project.status, teamSize: project.teamSize, milestones: project.milestones },
    team: teamView(team, users),
    entries: rawEntries.map(entryView),
    meetings: meetings.map(meetingView),
    progress: computeTeamProgress(project, rawEntries, new Date(), meetings),
  });
});

projectsRoutes.put('/:id/teams/:teamId', manager, validate({ params: teamParams, body: teamBody.partial() }), async (req, res) => {
  const project = await loadManaged(req);
  const team = await ProjectTeam.findOne({ _id: req.params.teamId, projectId: project._id });
  if (!team) throw notFound('Team not found');
  if (req.body.name !== undefined) team.name = req.body.name;
  if (req.body.memberIds !== undefined) {
    const memberIds = [...new Set(req.body.memberIds)];
    if (memberIds.length > project.teamSize) throw badRequest(`A team can have at most ${project.teamSize} members`);
    await assertEligible(req, project, memberIds);
    await pullFromOtherTeams(project, team._id, memberIds);
    team.memberIds = memberIds;
  }
  const members = team.memberIds.map(String);
  if (req.body.leaderId !== undefined) {
    if (req.body.leaderId && !members.includes(req.body.leaderId)) throw badRequest('The leader must be a member of the team');
    team.leaderId = req.body.leaderId;
  }
  if (team.leaderId && !members.includes(String(team.leaderId))) team.leaderId = team.memberIds[0] || null;
  await team.save();
  res.json({ team: teamView(team, await usersById(team.memberIds)) });
});

projectsRoutes.delete('/:id/teams/:teamId', manager, validate({ params: teamParams }), async (req, res) => {
  const project = await loadManaged(req);
  const team = await ProjectTeam.findOne({ _id: req.params.teamId, projectId: project._id });
  if (!team) throw notFound('Team not found');
  const posted = await ProjectEntry.countDocuments({ teamId: team._id });
  if (posted) throw conflict(`"${team.name}" has posted ${posted} ${posted === 1 ? 'entry' : 'entries'}, so it can't be deleted. Move or remove its members instead.`);
  await Promise.all([
    team.deleteOne(),
    ProjectMeeting.updateMany({ projectId: project._id }, { $pull: { teamIds: team._id } }),
    deleteFiles({ 'metadata.projectId': project._id, 'metadata.teamId': team._id }),
  ]);
  res.json({ ok: true });
});

projectsRoutes.post('/:id/teams/:teamId/join', student, validate({ params: teamParams }), async (req, res) => {
  const { project, team: existing } = await loadForStudent(req);
  if (project.teamFormation === 'teacher') throw forbidden('Your teacher forms the teams for this project');
  if (project.teamsLocked) throw conflict('Teams are locked for this project');
  if (project.status !== 'published') throw badRequest('This project is closed');
  if (existing) throw conflict(String(existing._id) === req.params.teamId ? 'You are already in this team' : `You are already in team "${existing.name}". Leave it first.`);
  // Atomic: only adds me if the last seat is still free.
  const team = await ProjectTeam.findOneAndUpdate(
    { _id: req.params.teamId, projectId: project._id, institutionId: req.institutionId, [`memberIds.${project.teamSize - 1}`]: { $exists: false } },
    { $addToSet: { memberIds: req.user._id } },
    { new: true }
  );
  if (!team) {
    const exists = await ProjectTeam.exists({ _id: req.params.teamId, projectId: project._id });
    if (!exists) throw notFound('Team not found');
    throw conflict(`This team is full (${project.teamSize} members)`);
  }
  if (!team.leaderId) {
    team.leaderId = req.user._id;
    await team.save();
  }
  res.json({ team: teamView(team, await usersById(team.memberIds)) });
});

projectsRoutes.post('/:id/teams/:teamId/leave', student, validate({ params: teamParams }), async (req, res) => {
  const { project, team } = await loadForStudent(req);
  if (!team || String(team._id) !== req.params.teamId) throw badRequest('You are not in this team');
  if (project.teamsLocked) throw conflict('Teams are locked. Ask your teacher to move you.');
  if (project.status !== 'published') throw badRequest('This project is closed');
  team.memberIds = team.memberIds.filter((m) => String(m) !== String(req.user._id));
  if (String(team.leaderId) === String(req.user._id)) team.leaderId = team.memberIds[0] || null;
  if (!team.memberIds.length && !(await ProjectEntry.exists({ teamId: team._id }))) {
    await team.deleteOne();
    return res.json({ ok: true, deleted: true });
  }
  await team.save();
  res.json({ ok: true, deleted: false });
});

/* ------------------------------- entries ------------------------------- */

projectsRoutes.post('/:id/entries', student, validate({ params: idParam, body: entryBody }), async (req, res) => {
  const { project, team } = await loadForStudent(req);
  if (project.status !== 'published') throw badRequest('This project is closed');
  if (!team) throw badRequest('Join a team first');

  const { milestoneId, note, links } = req.body;
  const milestone = milestoneId ? project.milestones.id(milestoneId) : null;
  if (milestoneId && !milestone) throw notFound('Milestone not found');
  if (milestone?.kind === 'meeting') throw badRequest('Meetings are scheduled by your teacher. Post a progress update instead.');

  const fileIds = [...new Set(req.body.attachments.map((a) => a.fileId))].map((id) => new mongoose.Types.ObjectId(id));
  const files = fileIds.length
    ? await bucket().find({ _id: { $in: fileIds }, 'metadata.institutionId': req.institutionId, 'metadata.projectId': project._id, 'metadata.teamId': team._id }).toArray()
    : [];
  if (files.length !== fileIds.length) throw badRequest('Upload the files for this project from your team first');
  const attachments = files.map((f) => ({ fileId: f._id, name: f.filename, size: f.length, contentType: f.contentType, kind: f.metadata.kind }));

  if (milestone) {
    const accepted = milestone.acceptedTypes || [];
    const restrict = milestone.kind === 'submission' || accepted.length > 0;
    if (restrict) {
      const bad = attachments.find((a) => !accepted.includes(a.kind));
      if (bad) throw badRequest(`"${milestone.title}" accepts ${accepted.join(', ').toUpperCase()}, not ${bad.kind.toUpperCase()}`);
      if (links.length && !accepted.includes('link')) throw badRequest(`"${milestone.title}" does not accept links. Attach a file.`);
    }
    if (milestone.kind === 'submission' && !attachments.length && !links.length) throw badRequest('Attach a file or add a link to submit');
  }
  if (!note && !attachments.length && !links.length) throw badRequest('Write a note or attach something');

  const entry = await ProjectEntry.create({ institutionId: req.institutionId, projectId: project._id, teamId: team._id, authorId: req.user._id, milestoneId: milestone ? milestone._id : null, note, attachments, links });
  await entry.populate('authorId', 'name');
  res.status(201).json({ entry: entryView(entry.toObject()), progress: await teamProgress(project, team._id) });
});

projectsRoutes.patch(
  '/:id/entries/:entryId/review',
  manager,
  validate({ params: z.object({ id: objectId, entryId: objectId }), body: z.object({ status: z.enum(REVIEW_STATUS), comment: z.string().trim().max(3000).default('') }) }),
  async (req, res) => {
    const project = await loadManaged(req);
    const entry = await ProjectEntry.findOne({ _id: req.params.entryId, projectId: project._id, institutionId: req.institutionId });
    if (!entry) throw notFound('Entry not found');
    if (req.body.status === 'changes_requested' && !req.body.comment) throw badRequest('Say what needs to change');
    entry.review = { status: req.body.status, comment: req.body.comment, reviewedBy: req.body.status === 'pending' ? null : req.user._id, reviewedAt: req.body.status === 'pending' ? null : new Date() };
    await entry.save();
    await entry.populate([{ path: 'authorId', select: 'name' }, { path: 'review.reviewedBy', select: 'name' }]);
    res.json({ entry: entryView(entry.toObject()) });
  }
);

/* ------------------------------- meetings ------------------------------- */

async function checkMeetingRefs(project, body) {
  if (body.milestoneId) {
    const m = project.milestones.id(body.milestoneId);
    if (!m) throw badRequest('That milestone is not on this timeline');
  }
  if (body.teamIds?.length) {
    const n = await ProjectTeam.countDocuments({ _id: { $in: body.teamIds }, projectId: project._id });
    if (n !== new Set(body.teamIds).size) throw badRequest('Pick teams from this project');
  }
  if (body.mode === 'online' && body.link === '') throw badRequest('Add the meeting link');
}

projectsRoutes.post('/:id/meetings', manager, validate({ params: idParam, body: meetingBody }), async (req, res) => {
  const project = await loadManaged(req);
  await checkMeetingRefs(project, req.body);
  const meeting = await ProjectMeeting.create({ ...req.body, status: req.body.status || 'scheduled', notes: req.body.notes || '', institutionId: req.institutionId, projectId: project._id, createdBy: req.user._id });
  res.status(201).json({ meeting: meetingView(meeting.toObject()) });
});

projectsRoutes.get('/:id/meetings', manager, validate({ params: idParam }), async (req, res) => {
  const project = await loadManaged(req);
  const meetings = await ProjectMeeting.find({ projectId: project._id }).sort({ startsAt: 1 }).lean();
  res.json({ meetings: meetings.map(meetingView) });
});

const meetingParams = z.object({ id: objectId, meetingId: objectId });

projectsRoutes.put('/:id/meetings/:meetingId', manager, validate({ params: meetingParams, body: meetingBody.partial() }), async (req, res) => {
  const project = await loadManaged(req);
  const meeting = await ProjectMeeting.findOne({ _id: req.params.meetingId, projectId: project._id });
  if (!meeting) throw notFound('Meeting not found');
  await checkMeetingRefs(project, { mode: req.body.mode ?? meeting.mode, link: req.body.link ?? meeting.link, ...req.body });
  Object.assign(meeting, req.body);
  await meeting.save();
  res.json({ meeting: meetingView(meeting.toObject()) });
});

projectsRoutes.delete('/:id/meetings/:meetingId', manager, validate({ params: meetingParams }), async (req, res) => {
  const project = await loadManaged(req);
  const r = await ProjectMeeting.deleteOne({ _id: req.params.meetingId, projectId: project._id });
  if (!r.deletedCount) throw notFound('Meeting not found');
  res.json({ ok: true });
});

/* -------------------------------- files -------------------------------- */

projectsRoutes.post('/:id/files', validate({ params: idParam }), uploadOne, async (req, res) => {
  const project = await loadProject(req);
  let teamId = null;
  if (canManage(req, project)) {
    if (req.body?.teamId) {
      if (!/^[0-9a-fA-F]{24}$/.test(req.body.teamId) || !(await ProjectTeam.exists({ _id: req.body.teamId, projectId: project._id }))) throw badRequest('Team not found');
      teamId = new mongoose.Types.ObjectId(req.body.teamId);
    }
  } else if (req.user.role === 'student') {
    const { project: p, team } = await loadForStudent(req);
    if (p.status !== 'published') throw badRequest('This project is closed');
    if (!team) throw badRequest('Join a team first');
    teamId = team._id;
  } else {
    throw notFound('Project not found');
  }
  if (!req.file) throw badRequest('Attach a PDF, PPTX or DOCX as the "file" field');
  const kind = fileKindOf(req.file.originalname, req.file.mimetype);
  const name = req.file.originalname.replace(/[^\w.\- ()]/g, '_').slice(0, 150) || `document.${kind}`;
  const stream = bucket().openUploadStream(name, {
    contentType: FILE_MIME[kind],
    metadata: { institutionId: req.institutionId, projectId: project._id, teamId, uploadedBy: req.user._id, size: req.file.size, kind },
  });
  await new Promise((resolve, reject) => {
    Readable.from(req.file.buffer).pipe(stream).on('finish', resolve).on('error', reject);
  });
  res.status(201).json({ id: String(stream.id), fileId: String(stream.id), name, size: req.file.size, kind, contentType: FILE_MIME[kind], url: `/api/projects/${project._id}/files/${stream.id}` });
});

projectsRoutes.get('/:id/files/:fileId', validate({ params: z.object({ id: objectId, fileId: objectId }) }), async (req, res) => {
  const project = await Project.findOne({ _id: req.params.id, institutionId: req.institutionId }).lean();
  if (!project) throw notFound('File not found');
  const [file] = await bucket().find({ _id: new mongoose.Types.ObjectId(req.params.fileId) }).toArray();
  if (!file || String(file.metadata?.institutionId) !== String(req.institutionId) || String(file.metadata?.projectId) !== String(project._id)) throw notFound('File not found');

  let allowed = canManage(req, project);
  if (!allowed && req.user.role === 'student' && file.metadata.teamId) {
    allowed = !!(await ProjectTeam.exists({ _id: file.metadata.teamId, projectId: project._id, memberIds: req.user._id }));
  }
  if (!allowed) throw notFound('File not found');

  res.setHeader('Content-Type', file.contentType || 'application/octet-stream');
  res.setHeader('Content-Length', file.length);
  res.setHeader('Content-Disposition', `${file.metadata.kind === 'pdf' ? 'inline' : 'attachment'}; filename="${encodeURIComponent(file.filename)}"`);
  res.setHeader('Cache-Control', 'private, max-age=3600');
  bucket().openDownloadStream(file._id).on('error', () => res.destroy()).pipe(res);
});
