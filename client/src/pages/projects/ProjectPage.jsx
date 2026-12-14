import { useEffect, useState } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { Upload, StickyNote, Gauge, CalendarClock, Clock, AlertTriangle, Crown, UserPlus, LogIn, LogOut, Lock, Users } from 'lucide-react';
import { useGet, useInvalidate } from '../../lib/queries.js';
import { post } from '../../lib/api.js';
import { useAuth } from '../../lib/auth.jsx';
import { useToast } from '../../lib/toast.jsx';
import { Avatar, Badge, Button, Card, CardHeader, ConfirmButton, ErrorState, Input, PageHeader, PageLoader, ProgressBar, StatTile } from '../../components/ui.jsx';
import { formatDate, plural, yearLabel } from '../../lib/utils.js';
import { TeamTimeline, SubmitModal, dueLabel } from './shared.jsx';

export default function ProjectPage() {
  const { id } = useParams();
  const key = `/api/projects/${id}`;
  const location = useLocation();
  const { data, isLoading, error, refetch } = useGet(key);
  const [submitting, setSubmitting] = useState(undefined); // undefined = closed, null = free-form update, milestone = that milestone

  useEffect(() => {
    if (!data || !location.hash) return;
    document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [data, location.hash]);

  if (isLoading) return <PageLoader />;
  if (error) return <ErrorState error={error} retry={refetch} />;
  const { project, owner, myTeam, entries, meetings, progress } = data;
  const open = project.status === 'published';
  const canPost = open && !!myTeam;
  const next = progress?.nextMilestone;

  return (
    <div>
      <PageHeader
        back={{ to: '/projects', label: 'Projects' }}
        eyebrow={`${project.subject || 'Project'} · ${owner.name || ''} · teams of ${project.teamSize}`}
        title={project.title}
        subtitle={project.description}
        actions={
          <>
            {project.status === 'archived' && <Badge tone="slate">archived · read only</Badge>}
            {canPost && <Button variant="secondary" icon={StickyNote} onClick={() => setSubmitting(null)}>Post progress update</Button>}
          </>
        }
      />

      {myTeam && (
        <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile label="Team progress" value={`${progress.percent}%`} icon={Gauge} tone="indigo" sub={`${progress.doneCount}/${progress.requiredCount} required milestones`} />
          <StatTile label="Next up" value={next ? formatDate(next.dueAt) : '–'} icon={CalendarClock} tone="emerald" sub={next ? `${next.title} · ${dueLabel(next.dueAt)}` : 'nothing left to do'} />
          <StatTile label="Submitted late" value={progress.lateCount} icon={Clock} tone="amber" sub="after the due date" />
          <StatTile label="Overdue" value={progress.overdueCount} icon={AlertTriangle} tone="rose" sub={progress.overdueCount ? 'submit these as soon as you can' : 'all caught up'} />
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <section className="min-w-0">
          <h2 className="mb-3 text-sm font-semibold text-slate-900">Timeline</h2>
          {!myTeam && (
            <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">Join a team to post work on these milestones. Here is what is coming up.</div>
          )}
          <TeamTimeline
            milestones={project.milestones}
            entries={entries}
            meetings={meetings}
            progress={progress}
            milestoneExtra={(m, cell, current) =>
              canPost && m.kind !== 'meeting' ? (
                <div className="mt-3 flex justify-end">
                  <Button size="sm" variant={current && cell.state !== 'changes_requested' ? 'secondary' : 'primary'} icon={Upload} onClick={() => setSubmitting(m)}>
                    {current ? (cell.state === 'changes_requested' ? 'Resubmit' : 'Submit a new version') : m.kind === 'submission' ? 'Submit' : 'Post update'}
                  </Button>
                </div>
              ) : null
            }
          />
        </section>

        <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          {myTeam ? <MyTeamCard data={data} projectKey={key} /> : <FindTeamCard data={data} projectKey={key} />}
          <Card className="p-5 text-xs text-slate-600">
            <div className="mb-2 text-sm font-semibold text-slate-900">About this project</div>
            <ul className="space-y-1.5">
              <li>{yearLabel(project.targetYear)}{project.sections.length ? ` · section ${project.sections.join(', ')}` : ''}</li>
              <li>{plural(project.milestones.length, 'milestone')} on the timeline, {plural(project.milestones.filter((m) => m.required).length, 'required one', 'required ones')}</li>
              <li>Work posted any time on the due date counts as on time. Your first submission sets whether it was late; resubmitting after feedback never makes it late.</li>
              <li>Files up to 25 MB (PDF, PPTX, DOCX). Share anything bigger as a Drive or GitHub link.</li>
              <li>Projects do not affect leaderboard points.</li>
            </ul>
          </Card>
        </aside>
      </div>

      <SubmitModal open={submitting !== undefined} onClose={() => setSubmitting(undefined)} projectId={project._id} milestone={submitting || null} />
    </div>
  );
}

function MyTeamCard({ data, projectKey }) {
  const { user } = useAuth();
  const toast = useToast();
  const invalidate = useInvalidate();
  const { project, myTeam, progress, canFormTeam } = data;
  async function leave() {
    try {
      await post(`${projectKey}/teams/${myTeam.id}/leave`);
      invalidate('/api/projects');
      toast.info(`You left ${myTeam.name}`);
    } catch (err) {
      toast.error(err.message);
    }
  }
  return (
    <Card>
      <CardHeader title={myTeam.name} subtitle={`Your team · ${myTeam.size}/${project.teamSize} members`} action={project.teamsLocked ? <Badge tone="slate"><Lock className="h-3 w-3" />locked</Badge> : null} />
      <ul className="divide-y divide-slate-100">
        {myTeam.members.map((m) => (
          <li key={m.id} className="flex items-center gap-2.5 px-5 py-2.5">
            <Avatar name={m.name} size="sm" tone={m.id === user.id ? 'violet' : 'indigo'} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 truncate text-sm text-slate-800">{m.name}{m.id === user.id && <span className="text-xs text-slate-400">(you)</span>}{myTeam.leaderId === m.id && <Crown className="h-3.5 w-3.5 text-amber-500" aria-label="Team leader" />}</div>
              <div className="truncate text-xs text-slate-500">{m.rollNo || m.email}</div>
            </div>
          </li>
        ))}
      </ul>
      <div className="space-y-2 border-t border-slate-100 p-4">
        <div className="flex items-center justify-between text-xs text-slate-500"><span>Team progress</span><span className="tabular-nums">{progress.percent}%</span></div>
        <ProgressBar value={progress.percent} tone="emerald" />
        {canFormTeam && <div className="flex justify-end pt-1"><ConfirmButton size="xs" icon={LogOut} label="Leave team" confirmLabel={`Really leave ${myTeam.name}?`} onConfirm={leave} /></div>}
      </div>
    </Card>
  );
}

function FindTeamCard({ data, projectKey }) {
  const toast = useToast();
  const invalidate = useInvalidate();
  const { project, teams, canFormTeam } = data;
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(null);

  async function act(kind, fn, ok) {
    setBusy(kind);
    try {
      await fn();
      invalidate('/api/projects');
      toast.success(ok);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(null);
    }
  }

  if (!canFormTeam) {
    return (
      <Card className="p-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900"><Users className="h-4 w-4 text-indigo-600" /> No team yet</div>
        <p className="mt-2 text-sm text-slate-600">{project.teamsLocked ? 'Teams are locked for this project. Ask your teacher to place you in a team.' : 'Your teacher forms the teams for this project and will place you in one.'}</p>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader title="Join a team" subtitle={`Teams of up to ${project.teamSize}`} />
      <ul className="divide-y divide-slate-100">
        {teams.map((t) => {
          const full = t.size >= project.teamSize;
          return (
            <li key={t.id} className="px-5 py-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-slate-900">{t.name}</div>
                  <div className="text-xs text-slate-500">{t.size}/{project.teamSize} members</div>
                </div>
                {full ? <Badge tone="slate">Full</Badge> : <Button size="xs" variant="secondary" icon={LogIn} loading={busy === t.id} disabled={!!busy} onClick={() => act(t.id, () => post(`${projectKey}/teams/${t.id}/join`), `You joined ${t.name}`)}>Join</Button>}
              </div>
              {t.members.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {t.members.map((m) => <span key={m.id} className="inline-flex items-center gap-1.5 rounded-full bg-slate-50 py-0.5 pl-0.5 pr-2 text-xs text-slate-600 ring-1 ring-inset ring-slate-200"><Avatar name={m.name} size="sm" className="h-5 w-5 text-[9px]" />{m.name.split(' ')[0]}</span>)}
                </div>
              )}
            </li>
          );
        })}
        {teams.length === 0 && <li className="px-5 py-4 text-sm text-slate-500">No teams yet. Start one below.</li>}
      </ul>
      <form
        className="space-y-2 border-t border-slate-100 p-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) act('create', () => post(`${projectKey}/teams`, { name: name.trim() }), `Created ${name.trim()}. Invite classmates to join it.`).then(() => setName(''));
        }}
      >
        <Input label="Or start a new team" placeholder="Team name" value={name} onChange={(e) => setName(e.target.value)} />
        <Button type="submit" size="sm" icon={UserPlus} className="w-full" loading={busy === 'create'} disabled={!name.trim() || !!busy}>Create team</Button>
      </form>
    </Card>
  );
}
