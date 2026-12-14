import { Link } from 'react-router-dom';
import { FolderKanban, Users, CalendarClock, AlertTriangle, ArrowRight, UserPlus } from 'lucide-react';
import { useGet } from '../../lib/queries.js';
import { Avatar, Badge, Button, Card, EmptyState, ErrorState, PageHeader, PageLoader, ProgressBar, StatTile } from '../../components/ui.jsx';
import { courseTone, formatDate, plural } from '../../lib/utils.js';
import { KindIcon, dueLabel } from './shared.jsx';

export default function MyProjects() {
  const { data, isLoading, error, refetch } = useGet('/api/projects/mine');
  if (isLoading) return <PageLoader />;
  if (error) return <ErrorState error={error} retry={refetch} />;
  const projects = data.projects;
  const withTeam = projects.filter((p) => p.team);
  const overdue = withTeam.reduce((n, p) => n + p.progress.overdueCount, 0);
  const nextUp = withTeam
    .map((p) => p.progress.nextMilestone && { ...p.progress.nextMilestone, project: p.title })
    .filter((m) => m && m.state !== 'overdue')
    .sort((a, b) => new Date(a.dueAt) - new Date(b.dueAt))[0];

  return (
    <div>
      <PageHeader title="Projects" subtitle="Team projects from your teachers. Post your work on each milestone of the timeline." />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Projects" value={projects.length} icon={FolderKanban} tone="indigo" sub={`${projects.filter((p) => p.status === 'published').length} open`} />
        <StatTile label="Teams" value={`${withTeam.length}/${projects.length}`} icon={Users} tone="sky" sub="projects where you have a team" />
        <StatTile label="Next due" value={nextUp ? formatDate(nextUp.dueAt) : '–'} icon={CalendarClock} tone="emerald" sub={nextUp ? `${nextUp.title} · ${nextUp.project}` : 'nothing coming up'} />
        <StatTile label="Overdue" value={overdue} icon={AlertTriangle} tone="rose" sub="milestones past due" />
      </div>

      {projects.length === 0 ? (
        <EmptyState icon={FolderKanban} title="No projects yet" body="When a teacher publishes a project for your year and section, it will show up here." />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {projects.map((p) => {
            const tone = courseTone(p.title);
            const next = p.progress?.nextMilestone;
            return (
              <Card key={p.id} className="flex flex-col p-4 transition-shadow hover:shadow-md">
                <div className="mb-3 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link to={`/projects/${p.id}`} className="block truncate font-semibold text-slate-900 hover:text-indigo-700">{p.title}</Link>
                    <div className="text-xs text-slate-500">{p.subject && <span className="mr-1.5">{p.subject} ·</span>}{p.owner} · teams of {p.teamSize}</div>
                  </div>
                  <div className="flex shrink-0 gap-1.5">
                    {p.status === 'archived' && <Badge tone="slate">archived</Badge>}
                    {p.progress?.overdueCount > 0 && <Badge tone="rose">Overdue</Badge>}
                    {p.progress && <Badge tone={tone}>{p.progress.percent}%</Badge>}
                  </div>
                </div>

                {p.team ? (
                  <>
                    <ProgressBar value={p.progress.percent} tone={tone} />
                    <div className="mt-2 flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="truncate">{p.team.name} · {p.progress.doneCount}/{p.progress.requiredCount} milestones</span>
                      <span className="flex -space-x-1.5">
                        {p.team.members.map((m) => <Avatar key={m.id} name={m.name} size="sm" className="ring-2 ring-white" />)}
                      </span>
                    </div>
                    {next ? (
                      <div className="mt-3 flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2">
                        <div className="min-w-0 text-xs">
                          <div className={next.state === 'overdue' ? 'text-rose-600' : 'text-slate-500'}>Next · {formatDate(next.dueAt)} · {dueLabel(next.dueAt)}</div>
                          <div className="flex items-center gap-1.5 truncate font-medium text-slate-800"><KindIcon kind={next.kind} className="h-3.5 w-3.5 text-slate-400" />{next.title}</div>
                        </div>
                        <Button size="xs" to={`/projects/${p.id}#m-${next.milestoneId}`} icon={ArrowRight}>Open</Button>
                      </div>
                    ) : (
                      <div className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">Every milestone is in. Nice work.</div>
                    )}
                  </>
                ) : (
                  <div className="mt-auto flex items-center justify-between gap-2 rounded-lg bg-amber-50 px-3 py-2">
                    <div className="text-xs text-amber-900">
                      <div className="font-medium">No team yet</div>
                      <div>{p.canFormTeam ? 'Create a team or join one.' : 'Your teacher will place you in a team.'} {plural(p.milestones, 'milestone')} on the timeline.</div>
                    </div>
                    <Button size="xs" variant="secondary" to={`/projects/${p.id}`} icon={p.canFormTeam ? UserPlus : ArrowRight}>{p.canFormTeam ? 'Find a team' : 'View'}</Button>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
