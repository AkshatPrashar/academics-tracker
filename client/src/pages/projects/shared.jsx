import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2, Clock, AlertTriangle, CalendarX, Hourglass, FileUp, Users, ListChecks, FileText, Presentation, FileType, Download, Link as LinkIcon, ExternalLink,
  MapPin, Video, Upload, Plus, Trash2, StickyNote, MessageSquare, History, CalendarClock,
} from 'lucide-react';
import { fetchBlob, post } from '../../lib/api.js';
import { useToast } from '../../lib/toast.jsx';
import { useInvalidate } from '../../lib/queries.js';
import { Badge, Button, IconButton, Input, Modal, Spinner, Textarea, Timeline, TimelineItem, TimelineMarker } from '../../components/ui.jsx';
import { cn, formatDate, formatDateTime, timeAgo } from '../../lib/utils.js';

/* ------------------------------- vocabulary ------------------------------- */

export const STATE_META = {
  done: { label: 'Done', tone: 'emerald', icon: CheckCircle2 },
  submitted_late: { label: 'Submitted late', tone: 'amber', icon: Clock },
  changes_requested: { label: 'Changes requested', tone: 'amber', icon: AlertTriangle },
  overdue: { label: 'Overdue', tone: 'rose', icon: AlertTriangle },
  upcoming: { label: 'Upcoming', tone: 'slate', icon: Hourglass },
  not_scheduled: { label: 'Not scheduled', tone: 'slate', icon: CalendarX },
};

export const KIND_META = {
  submission: { label: 'Submission', icon: FileUp, tone: 'indigo' },
  meeting: { label: 'Meeting', icon: Users, tone: 'violet' },
  checkpoint: { label: 'Checkpoint', icon: ListChecks, tone: 'sky' },
};

export const REVIEW_META = {
  pending: { label: 'Awaiting review', tone: 'slate' },
  approved: { label: 'Approved', tone: 'emerald' },
  changes_requested: { label: 'Changes requested', tone: 'amber' },
};

export const FORMATION_LABEL = { teacher: 'Teacher forms teams', students: 'Students form teams', both: 'Teacher or students form teams' };

const FILE_META = {
  pdf: { label: 'PDF', icon: FileText, tone: 'text-amber-800 bg-amber-50 ring-amber-200 hover:bg-amber-100' },
  pptx: { label: 'PPTX', icon: Presentation, tone: 'text-orange-800 bg-orange-50 ring-orange-200 hover:bg-orange-100' },
  docx: { label: 'DOCX', icon: FileType, tone: 'text-sky-700 bg-sky-50 ring-sky-200 hover:bg-sky-100' },
};

export const ACCEPT_ATTR = { pdf: 'application/pdf,.pdf', pptx: '.pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation', docx: '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document' };

export function StateBadge({ state, className }) {
  const m = STATE_META[state] || STATE_META.upcoming;
  return <Badge tone={m.tone} className={className}>{m.label}</Badge>;
}

export function KindIcon({ kind, className }) {
  const Icon = (KIND_META[kind] || KIND_META.submission).icon;
  return <Icon className={cn('h-4 w-4', className)} />;
}

/* --------------------------------- dates --------------------------------- */

const pad = (n) => String(n).padStart(2, '0');

/** Date -> "YYYY-MM-DD" in local time, for <input type="date">. */
export function toDateInput(d) {
  if (!d) return '';
  const x = new Date(d);
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
}

/** "YYYY-MM-DD" -> ISO at the end of that local day: work due "on 2 Feb" is on time all day. */
export function fromDateInput(s) {
  if (!s) return null;
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 23, 59, 0).toISOString();
}

export function toDateTimeInput(d) {
  if (!d) return '';
  const x = new Date(d);
  return `${toDateInput(x)}T${pad(x.getHours())}:${pad(x.getMinutes())}`;
}

export const fromDateTimeInput = (s) => (s ? new Date(s).toISOString() : null);

const DAY = 86_400_000;

/** "due in 3 days", "due today", "4 days ago". */
export function dueLabel(dueAt) {
  const days = Math.round((new Date(toDateInput(dueAt)) - new Date(toDateInput(new Date()))) / DAY);
  if (days === 0) return 'due today';
  if (days === 1) return 'due tomorrow';
  if (days > 1) return `due in ${days} days`;
  if (days === -1) return 'was due yesterday';
  return `was due ${-days} days ago`;
}

export const formatSize = (b = 0) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

/* --------------------------------- files --------------------------------- */

async function downloadFile(file, toast) {
  try {
    const blob = await fetchBlob(file.url);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (e) {
    toast.error(e.message);
  }
}

/** In-app PDF viewer: fetch as a blob with the auth header, show in an iframe (same pattern as Resources.jsx). */
export function FileViewer({ file, onClose }) {
  const [blobUrl, setBlobUrl] = useState(null);
  const [error, setError] = useState('');
  const toast = useToast();
  useEffect(() => {
    if (!file) return;
    let url;
    setBlobUrl(null);
    setError('');
    fetchBlob(file.url)
      .then((blob) => {
        url = URL.createObjectURL(blob);
        setBlobUrl(url);
      })
      .catch((e) => setError(e.message));
    return () => url && URL.revokeObjectURL(url);
  }, [file]);
  if (!file) return null;
  return (
    <Modal
      open
      onClose={onClose}
      title={file.name}
      size="xl"
      footer={
        <>
          <Button variant="secondary" size="sm" icon={Download} onClick={() => downloadFile(file, toast)}>Download</Button>
          <Button size="sm" onClick={onClose}>Done</Button>
        </>
      }
    >
      {error ? (
        <p className="py-10 text-center text-sm text-rose-600">{error}</p>
      ) : !blobUrl ? (
        <div className="flex h-64 items-center justify-center"><Spinner /></div>
      ) : (
        <iframe src={blobUrl} title={file.name} className="h-[70vh] w-full rounded-lg border border-slate-200" />
      )}
    </Modal>
  );
}

/** A file chip. PDFs open in the viewer; PPTX/DOCX cannot render in an iframe, so they download. */
export function FileChip({ file, onOpen }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const meta = FILE_META[file.kind] || FILE_META.pdf;
  const Icon = meta.icon;
  const cls = cn('inline-flex max-w-full items-center gap-1.5 rounded-md px-2 py-1 text-xs ring-1 ring-inset transition-colors', meta.tone);
  if (file.kind === 'pdf') {
    return (
      <button type="button" className={cls} onClick={() => onOpen(file)} title={`Open ${file.name}`}>
        <Icon className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">{file.name}</span>
        <span className="shrink-0 opacity-60">{formatSize(file.size)}</span>
      </button>
    );
  }
  return (
    <span className={cn(cls, 'pr-1')}>
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span className="truncate">{file.name}</span>
      <span className="shrink-0 opacity-60">{formatSize(file.size)}</span>
      <button
        type="button"
        title={`Download ${file.name}`}
        aria-label={`Download ${file.name}`}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          await downloadFile(file, toast);
          setBusy(false);
        }}
        className="ml-0.5 inline-flex h-5 w-5 items-center justify-center rounded hover:bg-white/70"
      >
        {busy ? <Spinner className="h-3 w-3" /> : <Download className="h-3.5 w-3.5" />}
      </button>
    </span>
  );
}

export function AttachmentList({ attachments = [], links = [], className }) {
  const [open, setOpen] = useState(null);
  if (!attachments.length && !links.length) return null;
  return (
    <>
      <div className={cn('flex flex-wrap gap-1.5', className)}>
        {attachments.map((a) => <FileChip key={a.fileId} file={a} onOpen={setOpen} />)}
        {links.map((l, i) => (
          <a key={i} href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full items-center gap-1.5 rounded-md bg-slate-50 px-2 py-1 text-xs text-slate-600 ring-1 ring-inset ring-slate-200 hover:bg-slate-100" title={l.url}>
            <LinkIcon className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{l.title || l.url}</span>
            <ExternalLink className="h-3 w-3 shrink-0 opacity-60" />
          </a>
        ))}
      </div>
      {open && <FileViewer file={open} onClose={() => setOpen(null)} />}
    </>
  );
}

/* -------------------------------- entries -------------------------------- */

export function EntryBody({ entry, muted }) {
  return (
    <div className={cn('space-y-2', muted && 'opacity-80')}>
      <div className="text-xs text-slate-500">
        <span className="font-medium text-slate-700">{entry.author.name || 'A team member'}</span> posted {timeAgo(entry.createdAt)} · {formatDateTime(entry.createdAt)}
      </div>
      {entry.note && <p className="whitespace-pre-line text-sm text-slate-700">{entry.note}</p>}
      <AttachmentList attachments={entry.attachments} links={entry.links} />
    </div>
  );
}

export function ReviewNote({ review }) {
  if (!review || review.status === 'pending') return null;
  const m = REVIEW_META[review.status];
  return (
    <div className={cn('rounded-lg px-3 py-2 text-sm', review.status === 'approved' ? 'bg-emerald-50 text-emerald-900' : 'bg-amber-50 text-amber-900')}>
      <div className="flex items-center gap-1.5 text-xs font-medium">
        <MessageSquare className="h-3.5 w-3.5" /> {m.label}
        {review.reviewer && <span className="font-normal opacity-75">by {review.reviewer.name} · {timeAgo(review.reviewedAt)}</span>}
      </div>
      {review.comment && <p className="mt-1 whitespace-pre-line">{review.comment}</p>}
    </div>
  );
}

/** Older submissions for the same milestone, collapsed. */
export function EarlierVersions({ entries }) {
  const [open, setOpen] = useState(false);
  if (!entries.length) return null;
  return (
    <div>
      <button type="button" onClick={() => setOpen((o) => !o)} className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900">
        <History className="h-3.5 w-3.5" /> {open ? 'Hide' : 'Show'} {entries.length} earlier version{entries.length === 1 ? '' : 's'}
      </button>
      {open && (
        <div className="mt-2 space-y-3 border-l-2 border-slate-100 pl-3">
          {[...entries].reverse().map((e) => (
            <div key={e.id} className="space-y-2">
              <EntryBody entry={e} muted />
              <ReviewNote review={e.review} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* -------------------------------- meetings -------------------------------- */

export function MeetingDetails({ meeting, className }) {
  const end = new Date(new Date(meeting.startsAt).getTime() + (meeting.durationMins || 30) * 60_000);
  return (
    <div className={cn('space-y-1.5 text-sm text-slate-600', className)}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="inline-flex items-center gap-1.5"><CalendarClock className="h-3.5 w-3.5 text-slate-400" />{formatDateTime(meeting.startsAt)}–{end.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}</span>
        {meeting.mode === 'online' ? (
          meeting.link ? (
            <a href={meeting.link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-indigo-600 hover:underline"><Video className="h-3.5 w-3.5" />Join online</a>
          ) : (
            <span className="inline-flex items-center gap-1.5"><Video className="h-3.5 w-3.5 text-slate-400" />Online</span>
          )
        ) : (
          <span className="inline-flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 text-slate-400" />{meeting.location || 'Room to be announced'}</span>
        )}
        {meeting.status !== 'scheduled' && <Badge tone={meeting.status === 'done' ? 'emerald' : 'rose'}>{meeting.status === 'done' ? 'Held' : 'Cancelled'}</Badge>}
      </div>
      {meeting.agenda && <p className="whitespace-pre-line text-xs text-slate-500"><span className="font-medium text-slate-600">Agenda: </span>{meeting.agenda}</p>}
      {meeting.notes && <p className="whitespace-pre-line rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600"><span className="font-medium text-slate-700">Minutes: </span>{meeting.notes}</p>}
    </div>
  );
}

/* ------------------------------ the timeline ------------------------------ */

/**
 * One stream for a team: the teacher's milestones (with the team's entries hanging off them),
 * free-form progress updates and meetings, in date order, with today marked.
 *  - milestoneExtra(milestone, cell, current) renders per-milestone actions (submit / review)
 */
export function TeamTimeline({ milestones, entries, meetings, progress, milestoneExtra, now = new Date() }) {
  const cells = new Map((progress?.milestones || []).map((c) => [c.milestoneId, c]));
  const byMilestone = new Map();
  for (const e of entries) {
    if (!e.milestoneId) continue;
    if (!byMilestone.has(e.milestoneId)) byMilestone.set(e.milestoneId, []);
    byMilestone.get(e.milestoneId).push(e);
  }
  const milestoneIds = new Set(milestones.map((m) => m._id));
  const items = [
    ...milestones.map((m) => ({ type: 'milestone', at: new Date(m.dueAt), m })),
    ...entries.filter((e) => !e.milestoneId || !milestoneIds.has(e.milestoneId)).map((e) => ({ type: 'update', at: new Date(e.createdAt), e })),
    // Meetings tied to a meeting milestone show inside it; the rest stand alone.
    ...meetings.filter((mt) => !mt.milestoneId || !milestoneIds.has(mt.milestoneId)).map((mt) => ({ type: 'meeting', at: new Date(mt.startsAt), mt })),
  ].sort((a, b) => a.at - b.at);
  const todayIdx = items.findIndex((i) => i.at > now);
  const rows = [...items];
  rows.splice(todayIdx === -1 ? rows.length : todayIdx, 0, { type: 'today' });

  return (
    <Timeline>
      {rows.map((row, i) => {
        const last = i === rows.length - 1;
        if (row.type === 'today') return <TimelineMarker key="today" label={`Today · ${formatDate(now)}`} last={last} />;
        if (row.type === 'update') {
          return (
            <TimelineItem key={row.e.id} icon={StickyNote} tone="slate" last={last}>
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm animate-fade-up">
                <div className="mb-2 text-sm font-semibold text-slate-900">Progress update</div>
                <EntryBody entry={row.e} />
              </div>
            </TimelineItem>
          );
        }
        if (row.type === 'meeting') {
          return (
            <TimelineItem key={row.mt.id} icon={Users} tone="violet" last={last}>
              <div className="rounded-xl border border-violet-200 bg-violet-50/40 p-4 animate-fade-up">
                <div className="mb-1.5 text-sm font-semibold text-slate-900">{row.mt.title}</div>
                <MeetingDetails meeting={row.mt} />
              </div>
            </TimelineItem>
          );
        }
        const { m } = row;
        const cell = cells.get(m._id) || { state: progress ? 'upcoming' : null };
        const list = byMilestone.get(m._id) || [];
        const current = list[list.length - 1] || null;
        const linkedMeetings = meetings.filter((mt) => mt.milestoneId === m._id);
        const state = STATE_META[cell.state] || { tone: 'slate' };
        return (
          <TimelineItem key={m._id} id={`m-${m._id}`} icon={KIND_META[m.kind]?.icon} tone={!cell.state || cell.state === 'upcoming' || cell.state === 'not_scheduled' ? KIND_META[m.kind]?.tone || 'slate' : state.tone} last={last}>
            <div className={cn('rounded-xl border bg-white p-4 shadow-sm animate-fade-up', cell.state === 'overdue' ? 'border-rose-200' : 'border-slate-200')}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-slate-900">{m.title}</h3>
                    {!m.required && <Badge tone="slate">Optional</Badge>}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500">
                    {KIND_META[m.kind]?.label} · {formatDate(m.dueAt)} · {dueLabel(m.dueAt)}
                    {m.kind === 'submission' && m.acceptedTypes?.length > 0 && <> · accepts {m.acceptedTypes.map((t) => t.toUpperCase()).join(', ')}</>}
                  </div>
                </div>
                {cell.state && <StateBadge state={cell.state} />}
              </div>
              {m.description && <p className="mt-2 whitespace-pre-line text-sm text-slate-600">{m.description}</p>}

              {m.kind === 'meeting' ? (
                linkedMeetings.length ? (
                  <div className="mt-3 space-y-3">
                    {linkedMeetings.map((mt) => (
                      <div key={mt.id} className="rounded-lg bg-violet-50/60 px-3 py-2">
                        <div className="mb-1 text-xs font-medium text-violet-800">{mt.title}</div>
                        <MeetingDetails meeting={mt} />
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-3 text-xs text-slate-500">Your teacher has not scheduled this meeting yet.</p>
                )
              ) : current ? (
                <div className="mt-3 space-y-3 border-t border-slate-100 pt-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Current submission</span>
                    <Badge tone={REVIEW_META[current.review.status].tone}>{REVIEW_META[current.review.status].label}</Badge>
                  </div>
                  <EntryBody entry={current} />
                  <ReviewNote review={current.review} />
                  <EarlierVersions entries={list.slice(0, -1)} />
                </div>
              ) : null}

              {milestoneExtra && <div className="empty:hidden">{milestoneExtra(m, cell, current)}</div>}
            </div>
          </TimelineItem>
        );
      })}
    </Timeline>
  );
}

/* ------------------------------ submit modal ------------------------------ */

const ALL_FILE_TYPES = ['pdf', 'pptx', 'docx'];

/**
 * Upload a file / add a link / write a note, then post one entry.
 * milestone = null posts a free-form progress update.
 */
export function SubmitModal({ open, onClose, projectId, milestone }) {
  const toast = useToast();
  const invalidate = useInvalidate();
  const fileRef = useRef(null);
  const [files, setFiles] = useState([]);
  const [links, setLinks] = useState([]);
  const [note, setNote] = useState('');
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFiles([]);
    setLinks([]);
    setNote('');
  }, [open, milestone]);

  const restrict = milestone && (milestone.kind === 'submission' || milestone.acceptedTypes?.length);
  const fileTypes = restrict ? ALL_FILE_TYPES.filter((t) => milestone.acceptedTypes.includes(t)) : ALL_FILE_TYPES;
  const linksOk = !restrict || milestone.acceptedTypes.includes('link');
  const isSubmission = milestone?.kind === 'submission';

  async function upload(file) {
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await post(`/api/projects/${projectId}/files`, fd);
      setFiles((f) => [...f, res]);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setUploading(false);
    }
  }

  async function submit(e) {
    e.preventDefault();
    const cleanLinks = links.filter((l) => l.url.trim());
    if (isSubmission && !files.length && !cleanLinks.length) return toast.error('Attach a file or add a link');
    if (!note.trim() && !files.length && !cleanLinks.length) return toast.error('Write a note or attach something');
    setBusy(true);
    try {
      await post(`/api/projects/${projectId}/entries`, { milestoneId: milestone?._id || null, note, attachments: files.map((f) => ({ fileId: f.id })), links: cleanLinks });
      invalidate('/api/projects');
      toast.success(milestone ? `Posted to "${milestone.title}"` : 'Progress update posted');
      onClose();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  const title = milestone ? (isSubmission ? `Submit: ${milestone.title}` : `Update: ${milestone.title}`) : 'Post progress update';
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="project-submit" loading={busy} disabled={uploading}>{milestone ? 'Submit' : 'Post update'}</Button>
        </>
      }
    >
      <form id="project-submit" onSubmit={submit} className="space-y-4">
        {fileTypes.length > 0 && (
          <div className="space-y-2">
            <div className="text-sm font-medium text-slate-700">Files</div>
            {files.map((f) => (
              <div key={f.id} className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm">
                <FileText className="h-4 w-4 text-slate-400" />
                <span className="min-w-0 flex-1 truncate text-slate-700">{f.name}</span>
                <span className="text-xs text-slate-500">{formatSize(f.size)}</span>
                <IconButton size="sm" icon={Trash2} label="Remove file" onClick={() => setFiles((x) => x.filter((y) => y.id !== f.id))} />
              </div>
            ))}
            <Button size="sm" variant="secondary" icon={Upload} loading={uploading} onClick={() => fileRef.current?.click()}>Upload {fileTypes.map((t) => t.toUpperCase()).join(' / ')}</Button>
            <input ref={fileRef} type="file" className="hidden" accept={fileTypes.map((t) => ACCEPT_ATTR[t]).join(',')} onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ''; }} />
            <p className="text-xs text-slate-500">Up to 25 MB per file. Bigger than that? Share a Drive or GitHub link instead.</p>
          </div>
        )}
        {linksOk && (
          <div className="space-y-2">
            <div className="text-sm font-medium text-slate-700">Links</div>
            {links.map((l, i) => (
              <div key={i} className="flex gap-2">
                <Input wrapperClassName="w-36" placeholder="Label" value={l.title} onChange={(e) => setLinks((x) => x.map((y, j) => (j === i ? { ...y, title: e.target.value } : y)))} />
                <Input wrapperClassName="flex-1" placeholder="https://drive.google.com/…" value={l.url} onChange={(e) => setLinks((x) => x.map((y, j) => (j === i ? { ...y, url: e.target.value } : y)))} />
                <IconButton icon={Trash2} label="Remove link" onClick={() => setLinks((x) => x.filter((_, j) => j !== i))} />
              </div>
            ))}
            <Button size="xs" variant="secondary" icon={Plus} onClick={() => setLinks((x) => [...x, { title: '', url: '' }])}>Add link</Button>
          </div>
        )}
        <Textarea label="Note" rows={4} placeholder={milestone ? 'What this submission contains, what changed since last time…' : 'What the team did, what is next, anything blocking you.'} value={note} onChange={(e) => setNote(e.target.value)} />
      </form>
    </Modal>
  );
}

