import { useEffect, useState } from 'react';
import { CalendarPlus, CalendarClock, Pencil, CheckCircle2, Trash2, XCircle } from 'lucide-react';
import { useGet, useInvalidate } from '../../lib/queries.js';
import { post, put, del } from '../../lib/api.js';
import { useToast } from '../../lib/toast.jsx';
import { Badge, Button, Card, CardHeader, Checkbox, ConfirmButton, EmptyState, ErrorState, Input, Modal, PageLoader, Select, Textarea } from '../../components/ui.jsx';
import { MeetingDetails, fromDateTimeInput, toDateTimeInput } from './shared.jsx';

export default function MeetingsTab({ project, teams, projectKey, scheduleFor, clearSchedule }) {
  const toast = useToast();
  const invalidate = useInvalidate();
  const { data, isLoading, error, refetch } = useGet(`${projectKey}/meetings`);
  const [editing, setEditing] = useState(null); // null | {} (new) | meeting
  const [closing, setClosing] = useState(null);

  // Arriving from the board's "Schedule" button opens the form for that milestone.
  useEffect(() => {
    if (scheduleFor) {
      setEditing({ milestoneId: scheduleFor });
      clearSchedule();
    }
  }, [scheduleFor, clearSchedule]);

  if (isLoading) return <PageLoader />;
  if (error) return <ErrorState error={error} retry={refetch} />;
  const now = Date.now();
  const meetings = data.meetings;
  const upcoming = meetings.filter((m) => m.status === 'scheduled' && new Date(m.startsAt).getTime() >= now - 60 * 60_000);
  const past = meetings.filter((m) => !upcoming.includes(m)).reverse();
  const teamName = new Map(teams.map((t) => [t.id, t.name]));
  const milestoneName = new Map(project.milestones.map((m) => [m._id, m.title]));

  async function cancel(m) {
    try {
      await put(`${projectKey}/meetings/${m.id}`, { status: 'cancelled' });
      invalidate('/api/projects');
      toast.info('Meeting cancelled');
    } catch (err) {
      toast.error(err.message);
    }
  }
  async function remove(m) {
    try {
      await del(`${projectKey}/meetings/${m.id}`);
      invalidate('/api/projects');
      toast.info('Meeting deleted');
    } catch (err) {
      toast.error(err.message);
    }
  }

  const row = (m) => (
    <li key={m.id} className="px-5 py-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-slate-900">{m.title}</span>
            {m.milestoneId && milestoneName.has(m.milestoneId) && <Badge tone="violet">{milestoneName.get(m.milestoneId)}</Badge>}
            <Badge tone="slate">{m.teamIds.length ? m.teamIds.map((t) => teamName.get(t) || 'Removed team').join(', ') : 'All teams'}</Badge>
          </div>
          <MeetingDetails meeting={m} className="mt-1.5" />
        </div>
        <div className="flex flex-wrap gap-1">
          {m.status === 'scheduled' && <Button size="xs" variant="ghost" icon={CheckCircle2} onClick={() => setClosing(m)}>Mark done</Button>}
          {m.status === 'done' && <Button size="xs" variant="ghost" icon={Pencil} onClick={() => setClosing(m)}>Edit minutes</Button>}
          {m.status === 'scheduled' && <Button size="xs" variant="ghost" icon={Pencil} onClick={() => setEditing(m)}>Edit</Button>}
          {m.status === 'scheduled' && <ConfirmButton size="xs" label="Cancel" confirmLabel="Cancel meeting" icon={XCircle} onConfirm={() => cancel(m)} />}
          {m.status !== 'scheduled' && <ConfirmButton size="xs" label="Delete" confirmLabel="Delete meeting" icon={Trash2} onConfirm={() => remove(m)} />}
        </div>
      </div>
    </li>
  );

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader title="Upcoming meetings" subtitle="Teams see these on their timeline with the time, place or link, and agenda" action={<Button size="sm" icon={CalendarPlus} onClick={() => setEditing({})}>Schedule meeting</Button>} />
        {upcoming.length === 0 ? (
          <div className="p-5"><EmptyState icon={CalendarClock} title="Nothing scheduled" body="Schedule a review or guide meeting for every team or just some of them." /></div>
        ) : (
          <ul className="divide-y divide-slate-100">{upcoming.map(row)}</ul>
        )}
      </Card>
      {past.length > 0 && (
        <Card>
          <CardHeader title="Past meetings" subtitle="Mark a meeting done and record the minutes" />
          <ul className="divide-y divide-slate-100">{past.map(row)}</ul>
        </Card>
      )}

      <MeetingModal meeting={editing} onClose={() => setEditing(null)} project={project} teams={teams} projectKey={projectKey} />
      <MinutesModal meeting={closing} onClose={() => setClosing(null)} projectKey={projectKey} />
    </div>
  );
}

const blank = (project, preset = {}) => {
  const start = new Date();
  start.setDate(start.getDate() + 3);
  start.setHours(11, 0, 0, 0);
  const milestone = project.milestones.find((m) => m._id === preset.milestoneId);
  if (milestone) {
    const due = new Date(milestone.dueAt);
    if (due.getTime() > Date.now()) start.setFullYear(due.getFullYear(), due.getMonth(), due.getDate());
  }
  return { title: milestone?.title || '', startsAt: toDateTimeInput(start), durationMins: 30, mode: 'in_person', location: '', link: '', agenda: '', teamIds: [], milestoneId: preset.milestoneId || '' };
};

function MeetingModal({ meeting, onClose, project, teams, projectKey }) {
  const toast = useToast();
  const invalidate = useInvalidate();
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const isEdit = !!meeting?.id;

  useEffect(() => {
    if (!meeting) return setForm(null);
    setForm(isEdit ? { ...meeting, startsAt: toDateTimeInput(meeting.startsAt), milestoneId: meeting.milestoneId || '' } : blank(project, meeting));
  }, [meeting, isEdit, project]);

  if (!form) return null;
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: k === 'durationMins' ? Number(e.target.value) : e.target.value }));
  const meetingMilestones = project.milestones.filter((m) => m.kind === 'meeting');
  const allTeams = form.teamIds.length === 0;

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const body = {
        title: form.title,
        startsAt: fromDateTimeInput(form.startsAt),
        durationMins: form.durationMins,
        mode: form.mode,
        location: form.mode === 'in_person' ? form.location : '',
        link: form.mode === 'online' ? form.link : '',
        agenda: form.agenda,
        teamIds: form.teamIds,
        milestoneId: form.milestoneId || null,
      };
      if (isEdit) await put(`${projectKey}/meetings/${meeting.id}`, body);
      else await post(`${projectKey}/meetings`, body);
      invalidate('/api/projects');
      toast.success(isEdit ? 'Meeting updated' : 'Meeting scheduled. Teams can see it on their timeline.');
      onClose();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open onClose={onClose} title={isEdit ? 'Edit meeting' : 'Schedule a meeting'} size="lg" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="meeting-form" loading={busy}>{isEdit ? 'Save' : 'Schedule'}</Button></>}>
      <form id="meeting-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Input label="Title" required wrapperClassName="sm:col-span-2" placeholder="e.g. Guide meeting" value={form.title} onChange={set('title')} />
        <Select label="Timeline milestone" value={form.milestoneId} onChange={(e) => setForm((f) => ({ ...f, milestoneId: e.target.value, title: f.title || meetingMilestones.find((m) => m._id === e.target.value)?.title || '' }))} hint="Linking a meeting milestone marks it done for those teams once the meeting has taken place.">
          <option value="">Not linked</option>
          {meetingMilestones.map((m) => <option key={m._id} value={m._id}>{m.title}</option>)}
        </Select>
        <Input label="Date and time" type="datetime-local" required value={form.startsAt} onChange={set('startsAt')} />
        <Select label="Duration" value={form.durationMins} onChange={set('durationMins')}>
          {[15, 20, 30, 45, 60, 90, 120].map((n) => <option key={n} value={n}>{n} minutes</option>)}
        </Select>
        <Select label="Where" value={form.mode} onChange={set('mode')}>
          <option value="in_person">In person</option>
          <option value="online">Online</option>
        </Select>
        {form.mode === 'in_person' ? (
          <Input label="Room" wrapperClassName="sm:col-span-2" placeholder="e.g. CSE block, Room 204" value={form.location} onChange={set('location')} />
        ) : (
          <Input label="Meeting link" wrapperClassName="sm:col-span-2" required placeholder="https://meet.google.com/…" value={form.link} onChange={set('link')} />
        )}
        <div className="space-y-2 sm:col-span-2">
          <div className="text-sm font-medium text-slate-700">Teams</div>
          <div className="flex flex-wrap gap-x-5 gap-y-2 rounded-lg bg-slate-50 p-3">
            <Checkbox label="All teams" checked={allTeams} onChange={(e) => setForm((f) => ({ ...f, teamIds: e.target.checked ? [] : teams.slice(0, 1).map((t) => t.id) }))} />
            {!allTeams &&
              teams.map((t) => (
                <Checkbox key={t.id} label={t.name} checked={form.teamIds.includes(t.id)} onChange={(e) => setForm((f) => ({ ...f, teamIds: e.target.checked ? [...f.teamIds, t.id] : f.teamIds.filter((x) => x !== t.id) }))} />
              ))}
          </div>
        </div>
        <Textarea label="Agenda" wrapperClassName="sm:col-span-2" rows={3} placeholder="What each team should bring and be ready to discuss." value={form.agenda} onChange={set('agenda')} />
      </form>
    </Modal>
  );
}

function MinutesModal({ meeting, onClose, projectKey }) {
  const toast = useToast();
  const invalidate = useInvalidate();
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => setNotes(meeting?.notes || ''), [meeting]);
  if (!meeting) return null;
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await put(`${projectKey}/meetings/${meeting.id}`, { status: 'done', notes });
      invalidate('/api/projects');
      toast.success('Meeting marked done');
      onClose();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal open onClose={onClose} title={`Minutes: ${meeting.title}`} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="minutes" variant="success" icon={CheckCircle2} loading={busy}>Mark done</Button></>}>
      <form id="minutes" onSubmit={submit}>
        <Textarea label="Notes" rows={6} placeholder="What was discussed, decisions, action items for each team." value={notes} onChange={(e) => setNotes(e.target.value)} hint="Teams see these minutes on their timeline." />
      </form>
    </Modal>
  );
}
