/**
 * Demo project for the seed: one published team project for 2nd-year students, owned by the
 * first teacher, with a lived-in timeline:
 *
 *   Team Nimbus   (4)  Aarav's team: problem statement late, Review 1 PPT has "changes requested"
 *   Team Quasar   (4)  on time everywhere; their PPT is awaiting review
 *   Team Orbit    (3)  one seat free to join; Review 1 PPT is overdue
 *   one year-2 student has no team, to demo joining
 *
 * Dates are relative to "now" so the demo always looks current. Uses no randomness, so the
 * rest of the seed stays byte-for-byte the same.
 */
import mongoose from 'mongoose';
import { Readable } from 'node:stream';
import { Project, ProjectTeam, ProjectEntry, ProjectMeeting } from '../src/models/index.js';

const DAY = 86_400_000;
const at = (days, hour = 23, minute = 59) => {
  const d = new Date(Date.now() + days * DAY);
  d.setHours(hour, minute, 0, 0);
  return d;
};

/** A small but valid one-page PDF, so the in-app viewer has something real to show. */
function demoPdf(title, lines) {
  const esc = (s) => s.replace(/[\\()]/g, (c) => `\\${c}`);
  const text = ['BT', '/F1 20 Tf', '72 730 Td', `(${esc(title)}) Tj`, '/F1 12 Tf', '0 -34 Td', ...lines.flatMap((l) => [`(${esc(l)}) Tj`, '0 -18 Td']), 'ET'].join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${Buffer.byteLength(text)} >>\nstream\n${text}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let out = '%PDF-1.4\n';
  const offsets = [];
  objects.forEach((o, i) => {
    offsets.push(Buffer.byteLength(out));
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out);
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out);
}

export async function seedDemoProject({ inst, teacher, students }) {
  const bucket = new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'project-uploads' });
  const year2 = students.filter((s) => s.year === 2);
  const [aarav, ananya, rohan, sneha, karthik, meera, aditya, pooja, vikram, divya, siddharth, loner] = year2;

  const project = await Project.create({
    institutionId: inst,
    ownerId: teacher._id,
    title: 'Mini Project – Sem 4',
    subject: 'BCS456',
    description: 'Build a small but complete software product in a team of four: pick a real problem on campus, design it, build it, and present it at two reviews.',
    targetYear: 2,
    sections: [],
    teamSize: 4,
    teamFormation: 'both',
    teamsLocked: false,
    status: 'published',
    publishedAt: at(-30, 10, 0),
    createdAt: at(-32, 10, 0),
    milestones: [
      { title: 'Problem statement', kind: 'checkpoint', dueAt: at(-21), acceptedTypes: ['pdf', 'docx', 'link'], required: true, description: 'One page: the problem, who has it, and what your team will build. Write it in the note or attach a PDF.' },
      { title: 'Review 1 PPT', kind: 'submission', dueAt: at(-6), acceptedTypes: ['pptx', 'pdf', 'link'], required: true, description: '8–10 slides: problem, literature survey, proposed design, tech stack and a work plan. Attach the .pptx or a PDF export.' },
      { title: 'Guide meeting', kind: 'meeting', dueAt: at(-2), acceptedTypes: [], required: true, description: 'A 20-minute meeting with your guide to agree on scope before the build phase.' },
      { title: 'Final project report', kind: 'submission', dueAt: at(24), acceptedTypes: ['pdf', 'docx', 'link'], required: true, description: 'The full report in the department template (PDF or DOCX). Link your GitHub repository as well.' },
    ],
  });
  const [problem, ppt, guide] = project.milestones;

  const mkTeam = (name, members, createdBy, createdDaysAgo) => ({
    institutionId: inst,
    projectId: project._id,
    name,
    memberIds: members.map((m) => m._id),
    leaderId: members[0]._id,
    createdBy,
    createdAt: at(-createdDaysAgo, 15, 0),
  });
  const [nimbus, quasar, orbit] = await ProjectTeam.insertMany([
    mkTeam('Team Nimbus', [aarav, ananya, rohan, sneha], aarav._id, 28),
    mkTeam('Team Quasar', [karthik, meera, aditya, pooja], teacher._id, 27),
    mkTeam('Team Orbit', [vikram, divya, siddharth], vikram._id, 25),
  ]);

  async function pdf(team, uploader, name, title, lines) {
    const buf = demoPdf(title, lines);
    const stream = bucket.openUploadStream(name, {
      contentType: 'application/pdf',
      metadata: { institutionId: inst, projectId: project._id, teamId: team._id, uploadedBy: uploader._id, size: buf.length, kind: 'pdf' },
    });
    await new Promise((resolve, reject) => Readable.from(buf).pipe(stream).on('finish', resolve).on('error', reject));
    return { fileId: stream.id, name, size: buf.length, contentType: 'application/pdf', kind: 'pdf' };
  }

  const entry = (team, author, milestone, daysAgo, hour, fields, review) => ({
    institutionId: inst,
    projectId: project._id,
    teamId: team._id,
    authorId: author._id,
    milestoneId: milestone ? milestone._id : null,
    note: '',
    attachments: [],
    links: [],
    ...fields,
    review: review ? { ...review, reviewedBy: review.status === 'pending' ? null : teacher._id } : { status: 'pending' },
    createdAt: at(-daysAgo, hour, 10),
    updatedAt: at(-daysAgo, hour, 10),
  });

  const entries = [
    // Team Nimbus (Aarav): late problem statement, PPT needs changes, and a progress update.
    entry(nimbus, aarav, problem, 19, 18, {
      note: 'Hostel mess feedback is collected on paper and never acted on. We will build MessMate: students rate each meal from their phone, and the mess committee sees trends and complaints on a dashboard.',
      attachments: [await pdf(nimbus, aarav, 'Nimbus - Problem statement.pdf', 'MessMate: problem statement', ['Team Nimbus', 'Problem: mess feedback is on paper and never acted on.', 'Users: hostel students and the mess committee.', 'Plan: a rating app plus a weekly trends dashboard.'])],
    }, { status: 'approved', comment: 'Good, focused problem. Talk to the mess committee before Review 1.', reviewedAt: at(-17, 11, 0) }),
    entry(nimbus, rohan, ppt, 7, 21, {
      note: 'Review 1 deck. Exported to PDF; the .pptx is in our Drive folder.',
      attachments: [await pdf(nimbus, rohan, 'Nimbus - Review 1.pdf', 'MessMate: Review 1', ['1. Problem and users', '2. Survey of 3 existing feedback apps', '3. Architecture: React Native app + Express API', '4. Work plan for 8 weeks'])],
      links: [{ title: 'Slides on Drive', url: 'https://drive.google.com/drive/folders/messmate-review-1' }],
    }, { status: 'changes_requested', comment: 'Add a system architecture diagram and a realistic timeline: 8 weeks for 12 features is too optimistic.', reviewedAt: at(-5, 10, 30) }),
    entry(nimbus, sneha, null, 3, 19, { note: 'Set up the GitHub repo, the CI pipeline and the first wireframes. Next: architecture diagram for the revised Review 1 deck.', links: [{ title: 'GitHub', url: 'https://github.com/example/messmate' }] }),

    // Team Quasar: on time everywhere, PPT waiting for review.
    entry(quasar, karthik, problem, 23, 20, {
      note: 'Lab equipment booking is done on a shared spreadsheet that keeps getting overwritten. We will build LabSlot, a booking system with clash detection and reminders.',
    }, { status: 'approved', comment: 'Clear and useful. Approved.', reviewedAt: at(-20, 9, 0) }),
    entry(quasar, meera, ppt, 6, 17, {
      note: 'Review 1 slides attached (PDF export).',
      attachments: [await pdf(quasar, meera, 'Quasar - Review 1.pdf', 'LabSlot: Review 1', ['Problem: lab bookings clash on a shared sheet', 'Design: calendar view, clash rules, email reminders', 'Stack: Next.js, PostgreSQL', 'Milestones up to the final demo'])],
    }),

    // Team Orbit: problem statement on time, PPT overdue.
    entry(orbit, vikram, problem, 22, 16, {
      note: 'Students miss club events because announcements are scattered across WhatsApp groups. ClubHub puts every club\'s events in one feed with RSVPs.',
    }),
  ];
  await ProjectEntry.insertMany(entries);

  await ProjectMeeting.insertMany([
    {
      institutionId: inst,
      projectId: project._id,
      teamIds: [],
      milestoneId: guide._id,
      title: 'Guide meeting',
      startsAt: at(-2, 11, 0),
      durationMins: 60,
      mode: 'in_person',
      location: 'CSE block, Room 204',
      agenda: 'Each team: 10 minutes on scope, risks and the build plan.',
      status: 'done',
      notes: 'Nimbus: cut scope to ratings + dashboard. Quasar: add a waitlist. Orbit: Review 1 deck still pending, submit this week.',
      createdBy: teacher._id,
    },
    {
      institutionId: inst,
      projectId: project._id,
      teamIds: [nimbus._id],
      milestoneId: null,
      title: 'Review 1 follow-up with Team Nimbus',
      startsAt: at(3, 14, 30),
      durationMins: 30,
      mode: 'online',
      link: 'https://meet.google.com/abc-defg-hij',
      agenda: 'Walk through the revised architecture diagram and timeline.',
      status: 'scheduled',
      createdBy: teacher._id,
    },
  ]);

  return { project, teams: 3, entries: entries.length, unteamed: loner };
}
