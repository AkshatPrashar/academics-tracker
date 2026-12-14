import { useNavigate } from 'react-router-dom';
import { CalendarPlus, LayoutGrid, CalendarX } from 'lucide-react';
import { Badge, Button, Card, EmptyState, ErrorState, PageLoader, ProgressBar, Table, Td, Th } from '../../components/ui.jsx';
import { cn, formatDate } from '../../lib/utils.js';
import { STATE_META, KindIcon } from './shared.jsx';

/** Teams × milestones. Each cell is that team's state for the milestone; click to open the team's timeline there. */
export default function BoardTab({ project, board, onSchedule }) {
  const navigate = useNavigate();
  if (board.isLoading) return <PageLoader />;
  if (board.error) return <ErrorState error={board.error} retry={board.refetch} />;
  const { rows, project: p } = board.data;
  const milestones = [...p.milestones].sort((a, b) => new Date(a.dueAt) - new Date(b.dueAt));

  if (!milestones.length) return <EmptyState icon={LayoutGrid} title="No milestones yet" body="Build the timeline first. The board shows every team against every milestone." />;
  if (!rows.length) return <EmptyState icon={LayoutGrid} title="No teams yet" body="Once teams exist, each one gets a row here with its state on every milestone." />;

  // A meeting milestone with nothing scheduled for some team needs the teacher's attention.
  const unscheduled = milestones.filter((m) => m.kind === 'meeting' && rows.some((r) => r.progress.milestones.find((c) => c.milestoneId === m._id)?.needsScheduling));

  return (
    <div className="space-y-4">
      {unscheduled.length > 0 && (
        <Card className="flex flex-wrap items-center justify-between gap-3 border-amber-200 bg-amber-50 px-5 py-3">
          <div className="flex items-start gap-2 text-sm text-amber-900">
            <CalendarX className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              {unscheduled.length === 1 ? <>The meeting milestone <b>{unscheduled[0].title}</b> has not been scheduled</> : <>{unscheduled.length} meeting milestones have not been scheduled</>} for every team. Teams are not marked late for it, and it doesn't count toward progress until it's held.
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {unscheduled.map((m) => (
              <Button key={m._id} size="sm" variant="secondary" icon={CalendarPlus} onClick={() => onSchedule(m._id)}>Schedule {unscheduled.length > 1 ? m.title : ''}</Button>
            ))}
          </div>
        </Card>
      )}

      <Card>
        <Table>
          <thead className="border-b border-slate-100 bg-slate-50/60">
            <tr>
              <Th className="sticky left-0 z-10 bg-slate-50">Team</Th>
              {milestones.map((m) => {
                const needs = unscheduled.some((u) => u._id === m._id);
                return (
                  <Th key={m._id} className="min-w-36 normal-case tracking-normal">
                    <div className="flex items-center gap-1.5 text-slate-700"><KindIcon kind={m.kind} className="h-3.5 w-3.5 text-slate-400" /><span className="truncate">{m.title}</span></div>
                    <div className="font-normal text-slate-500">
                      {formatDate(m.dueAt)}
                      {!m.required && ' · optional'}
                    </div>
                    {needs && (
                      <button type="button" onClick={() => onSchedule(m._id)} className="mt-1 inline-flex items-center gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-inset ring-amber-200 hover:bg-amber-100">
                        <CalendarPlus className="h-3 w-3" /> Needs scheduling
                      </button>
                    )}
                  </Th>
                );
              })}
              <Th className="w-40">Progress</Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map(({ team, progress }) => {
              const cells = new Map(progress.milestones.map((c) => [c.milestoneId, c]));
              return (
                <tr key={team.id} className="hover:bg-slate-50/60">
                  <Td className="sticky left-0 z-10 bg-white">
                    <button type="button" onClick={() => navigate(`/teach/projects/${project._id}/teams/${team.id}`)} className="text-left">
                      <div className="font-medium text-slate-900 hover:text-indigo-700">{team.name}</div>
                      <div className="text-xs text-slate-500">{team.size}/{p.teamSize} members{progress.lateCount ? ` · ${progress.lateCount} late` : ''}</div>
                    </button>
                  </Td>
                  {milestones.map((m) => {
                    const c = cells.get(m._id) || { state: 'upcoming' };
                    const meta = STATE_META[c.state];
                    const pending = c.entryId && c.review?.status === 'pending';
                    return (
                      <Td key={m._id}>
                        <button
                          type="button"
                          onClick={() => navigate(`/teach/projects/${project._id}/teams/${team.id}#m-${m._id}`)}
                          title={`${team.name} · ${m.title}: ${meta.label}${pending ? ' (awaiting review)' : ''}`}
                          className={cn('rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500', c.state === 'upcoming' && !m.required && 'opacity-70')}
                        >
                          <Badge tone={meta.tone} dot={pending} className="cursor-pointer hover:brightness-95">{meta.label}</Badge>
                        </button>
                        {c.entryCount > 1 && <div className="mt-0.5 text-[11px] text-slate-400">{c.entryCount} versions</div>}
                      </Td>
                    );
                  })}
                  <Td>
                    <div className="flex items-center gap-2">
                      <ProgressBar value={progress.percent} size="sm" tone={progress.overdueCount ? 'amber' : 'emerald'} animate={false} />
                      <span className="w-9 text-right text-xs tabular-nums text-slate-500">{progress.percent}%</span>
                    </div>
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      </Card>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-1 text-xs text-slate-500">
        {Object.entries(STATE_META).map(([k, m]) => <span key={k} className="inline-flex items-center gap-1.5"><Badge tone={m.tone}>{m.label}</Badge></span>)}
        <span className="inline-flex items-center gap-1.5"><Badge tone="slate" dot>dot</Badge> awaiting your review</span>
      </div>
    </div>
  );
}
