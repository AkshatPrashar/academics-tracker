import { useEffect, useState } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { CheckCircle2, MessageSquareWarning, Gauge, Clock, AlertTriangle, Crown, ListChecks, Undo2 } from 'lucide-react';
import { useGet, useInvalidate } from '../../lib/queries.js';
import { patch } from '../../lib/api.js';
import { useToast } from '../../lib/toast.jsx';
import { Avatar, Button, Card, CardHeader, ErrorState, PageHeader, PageLoader, ProgressBar, StatTile, Textarea } from '../../components/ui.jsx';
import { formatDate, plural } from '../../lib/utils.js';
import { TeamTimeline, StateBadge, KindIcon } from './shared.jsx';

export default function TeamDetail() {
  const { id, teamId } = useParams();
  const location = useLocation();
  const { data, isLoading, error, refetch } = useGet(`/api/projects/${id}/teams/${teamId}`);

  // Board cells link here with #m-<milestoneId>: scroll to that milestone once loaded.
  useEffect(() => {
    if (!data || !location.hash) return;
    const el = document.getElementById(location.hash.slice(1));
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.querySelector('div')?.classList.add('ring-2', 'ring-indigo-300', 'rounded-xl');
    }
  }, [data, location.hash]);

  if (isLoading) return <PageLoader />;
  if (error) return <ErrorState error={error} retry={refetch} />;
  const { project, team, entries, meetings, progress } = data;
  const upcoming = progress.milestones.filter((c) => ['upcoming', 'overdue', 'changes_requested'].includes(c.state)).slice(0, 4);

  return (
    <div>
      <PageHeader
        back={{ to: `/teach/projects/${id}?tab=board`, label: project.title }}
        eyebrow={`${project.title} · team`}
        title={team.name}
        subtitle={`${team.size}/${project.teamSize} members · ${plural(entries.length, 'entry', 'entries')} posted`}
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Progress" value={`${progress.percent}%`} icon={Gauge} tone="indigo" sub={`${progress.doneCount}/${progress.requiredCount} required milestones`} />
        <StatTile label="Submitted late" value={progress.lateCount} icon={Clock} tone="amber" sub="first submission after the due date" />
        <StatTile label="Overdue" value={progress.overdueCount} icon={AlertTriangle} tone="rose" sub="past due, nothing posted" />
        <StatTile label="Awaiting review" value={progress.milestones.filter((c) => c.entryId && c.review?.status === 'pending').length} icon={ListChecks} tone="sky" sub="current submissions" />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <section>
          <h2 className="mb-3 text-sm font-semibold text-slate-900">Timeline</h2>
          <TeamTimeline
            milestones={project.milestones}
            entries={entries}
            meetings={meetings}
            progress={progress}
            milestoneExtra={(m, cell, current) => (current ? <ReviewBox key={current.id} projectId={id} entry={current} /> : null)}
          />
        </section>

        <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          <Card>
            <CardHeader title="Members" />
            <ul className="divide-y divide-slate-100">
              {team.members.map((m) => (
                <li key={m.id} className="flex items-center gap-2.5 px-5 py-2.5">
                  <Avatar name={m.name} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 truncate text-sm text-slate-800">{m.name}{team.leaderId === m.id && <Crown className="h-3.5 w-3.5 text-amber-500" aria-label="Team leader" />}</div>
                    <div className="truncate text-xs text-slate-500">{m.rollNo || m.email}</div>
                  </div>
                </li>
              ))}
              {team.members.length === 0 && <li className="px-5 py-4 text-sm text-slate-500">No members.</li>}
            </ul>
          </Card>
          <Card className="p-5">
            <div className="mb-2 flex items-center justify-between text-sm font-semibold text-slate-900">Progress <span className="text-xs font-normal tabular-nums text-slate-500">{progress.percent}%</span></div>
            <ProgressBar value={progress.percent} tone="emerald" />
            {upcoming.length > 0 && (
              <ul className="mt-4 space-y-2">
                {upcoming.map((c) => (
                  <li key={c.milestoneId} className="flex items-start gap-2 text-xs">
                    <KindIcon kind={c.kind} className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <div className="min-w-0 flex-1">
                      <a href={`#m-${c.milestoneId}`} className="block truncate font-medium text-slate-700 hover:text-indigo-700">{c.title}</a>
                      <div className="mt-0.5 flex items-center gap-1.5 text-slate-400">{formatDate(c.dueAt)} <StateBadge state={c.state} /></div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </aside>
      </div>
    </div>
  );
}

function ReviewBox({ projectId, entry }) {
  const toast = useToast();
  const invalidate = useInvalidate();
  const [comment, setComment] = useState(entry.review.comment || '');
  const [busy, setBusy] = useState(null);
  const status = entry.review.status;

  async function review(next) {
    if (next === 'changes_requested' && !comment.trim()) return toast.error('Say what needs to change');
    setBusy(next);
    try {
      await patch(`/api/projects/${projectId}/entries/${entry.id}/review`, { status: next, comment });
      invalidate('/api/projects');
      toast.success(next === 'approved' ? 'Approved' : next === 'pending' ? 'Review cleared' : 'Changes requested. The team will see your comment.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mt-3 space-y-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
      <Textarea rows={2} placeholder="Feedback for the team (required when asking for changes)" value={comment} onChange={(e) => setComment(e.target.value)} />
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="success" icon={CheckCircle2} loading={busy === 'approved'} disabled={!!busy} onClick={() => review('approved')}>{status === 'approved' ? 'Update approval' : 'Approve'}</Button>
        <Button size="sm" variant="secondary" icon={MessageSquareWarning} loading={busy === 'changes_requested'} disabled={!!busy} onClick={() => review('changes_requested')}>Request changes</Button>
        {status !== 'pending' && <Button size="sm" variant="ghost" icon={Undo2} loading={busy === 'pending'} disabled={!!busy} onClick={() => review('pending')}>Clear review</Button>}
      </div>
    </div>
  );
}
