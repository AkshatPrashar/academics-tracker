import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Users, Activity, Percent, CheckCircle2, Pencil, Eye, AlertTriangle, MapPin, ChevronDown, ChevronRight, HelpCircle } from 'lucide-react';
import { useGet } from '../../lib/queries.js';
import { Avatar, Badge, Button, Card, CardHeader, EmptyState, ErrorState, PageHeader, PageLoader, ProgressBar, Select, StatTile, Table, Td, Th } from '../../components/ui.jsx';
import { cn, timeAgo, yearLabel } from '../../lib/utils.js';

/* Single-hue magnitude bar: thin, rounded data end, value as text in ink, never in the series colour. */
function Bar({ value, label, sub, tone = 'bg-indigo-500', track = null, trackLabel }) {
  return (
    <div className="group flex items-center gap-3 py-1.5" title={trackLabel ? `${label}: ${value}% completed, ${track}% started` : `${label}: ${value}%`}>
      <div className="w-40 shrink-0 truncate text-xs text-slate-700 sm:w-56">{label}</div>
      <div className="relative h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100">
        {track !== null && <div className="absolute inset-y-0 left-0 rounded-full bg-indigo-200" style={{ width: `${track}%` }} />}
        <div className={cn('absolute inset-y-0 left-0 rounded-full', tone)} style={{ width: `${value}%` }} />
      </div>
      <div className="w-12 shrink-0 text-right text-xs tabular-nums text-slate-700">{value}%</div>
      {sub !== undefined && <div className="hidden w-28 shrink-0 text-right text-xs text-slate-500 sm:block">{sub}</div>}
    </div>
  );
}

export default function CourseAnalytics() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const year = params.get('year') || '';
  const section = params.get('section') || '';
  const qs = new URLSearchParams({ ...(year && { year }), ...(section && { section }) }).toString();
  const { data, isLoading, error, refetch } = useGet(`/api/courses/${id}/analytics${qs ? `?${qs}` : ''}`, { placeholderData: (p) => p });
  const [openStage, setOpenStage] = useState(null);

  if (isLoading) return <PageLoader />;
  if (error) return <ErrorState error={error} retry={refetch} />;
  const { course, filters, analytics: a } = data;
  const setFilter = (k, v) => {
    const next = { ...(year && { year }), ...(section && { section }) };
    if (v) next[k] = v;
    else delete next[k];
    setParams(next);
  };
  const maxBucket = Math.max(1, ...a.distribution.map((d) => d.count));

  return (
    <div>
      <PageHeader
        back={{ to: '/teach', label: 'My courses' }}
        eyebrow={`${course.subject || 'Course'} · ${yearLabel(course.targetYear)}`}
        title={course.title}
        subtitle="How the cohort is getting on, module by module."
        actions={
          <>
            <Select value={year} onChange={(e) => setFilter('year', e.target.value)} className="w-36"><option value="">All years</option>{filters.years.map((y) => <option key={y} value={y}>{yearLabel(y)}</option>)}</Select>
            <Select value={section} onChange={(e) => setFilter('section', e.target.value)} className="w-32"><option value="">All sections</option>{filters.sections.map((s) => <option key={s} value={s}>Section {s}</option>)}</Select>
            <Button variant="secondary" size="sm" icon={Pencil} to={`/teach/courses/${id}/edit`}>Edit</Button>
            <Button variant="secondary" size="sm" icon={Eye} to={`/courses/${id}`}>Preview</Button>
          </>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Enrolled" value={a.enrolled} icon={Users} tone="indigo" />
        <StatTile label="Active last 7 days" value={a.activeLast7} icon={Activity} tone="sky" sub={a.enrolled ? `${Math.round((a.activeLast7 / a.enrolled) * 100)}% of cohort` : ''} />
        <StatTile label="Average progress" value={`${a.avgPercent}%`} icon={Percent} tone="amber" />
        <StatTile label="Completed" value={a.completedCount} icon={CheckCircle2} tone="emerald" sub={a.enrolled ? `${Math.round((a.completedCount / a.enrolled) * 100)}% of cohort` : ''} />
      </div>

      {a.enrolled === 0 ? (
        <EmptyState icon={Users} title="No students enrolled" body={course.status === 'published' ? 'Once students enrol, their progress shows up here.' : 'Publish the course so students can enrol.'} />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <div className="space-y-6">
            <Card>
              <CardHeader title="Module funnel" subtitle="Share of the cohort that has started and completed each module" action={<div className="flex items-center gap-3 text-xs text-slate-500"><span className="inline-flex items-center gap-1"><span className="h-2 w-3 rounded-sm bg-indigo-500" /> completed</span><span className="inline-flex items-center gap-1"><span className="h-2 w-3 rounded-sm bg-indigo-200" /> started</span></div>} />
              <div className="p-5">
                {a.stages.map((s) => (
                  <div key={s.stageId}>
                    <button type="button" onClick={() => setOpenStage(openStage === s.stageId ? null : s.stageId)} className="flex w-full items-center text-left">
                      <span className="mr-1 text-slate-400">{openStage === s.stageId ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}</span>
                      <div className="flex-1">
                        <Bar label={`${s.code} ${s.title}`} value={s.completedPct} track={s.startedPct} trackLabel sub={`${s.completedCount}/${a.enrolled} done`} />
                      </div>
                    </button>
                    {openStage === s.stageId && (
                      <div className="mb-3 ml-5 rounded-lg bg-slate-50 px-4 py-2">
                        {s.substages.map((ss) => <Bar key={ss.substageId} label={ss.title + (ss.optional ? ' (optional)' : '')} value={ss.completedPct} tone="bg-sky-500" sub={`${ss.completedCount} ticked`} />)}
                        {s.quiz && (
                          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-200 pt-2 text-xs text-slate-600">
                            <span className="inline-flex items-center gap-1 font-medium text-slate-800"><HelpCircle className="h-3.5 w-3.5 text-amber-600" /> Quiz</span>
                            <span>{s.quiz.attemptedCount} attempted ({s.quiz.attemptedPct}%)</span>
                            <span>avg best {s.quiz.avgBest ?? '—'}%</span>
                            <span>avg {s.quiz.avgAttempts ?? '—'} attempts</span>
                            {s.quiz.lowScorers > 0 && <span className="text-rose-700">{s.quiz.lowScorers} below 50%</span>}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </Card>

            <Card>
              <CardHeader title="Students" subtitle="Sorted by progress. Click a name for the full checklist." />
              <Table>
                <thead className="border-b border-slate-100 bg-slate-50/60">
                  <tr><Th>Student</Th><Th className="w-44">Progress</Th><Th>Current module</Th><Th>Quiz avg</Th><Th>Last active</Th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {a.students.map((s) => (
                    <tr key={s.studentId} className="hover:bg-slate-50/60">
                      <Td>
                        <Link to={`/teach/courses/${id}/students/${s.studentId}`} className="flex items-center gap-2.5">
                          <Avatar name={s.name} size="sm" tone="slate" />
                          <div className="min-w-0"><div className="truncate font-medium text-slate-900 hover:text-indigo-700">{s.name}</div><div className="text-xs text-slate-500">{s.year ? yearLabel(s.year) : ''}{s.section ? ` · ${s.section}` : ''}</div></div>
                        </Link>
                      </Td>
                      <Td><div className="flex items-center gap-2"><ProgressBar value={s.percent} size="sm" animate={false} tone={s.complete ? 'emerald' : 'indigo'} /><span className="w-9 text-right text-xs tabular-nums">{s.percent}%</span></div></Td>
                      <Td className="text-slate-600">{s.complete ? <Badge tone="emerald">complete</Badge> : s.currentStage ? <span title={s.currentStage.itemTitle}><b className="font-mono text-xs text-slate-500">{s.currentStage.code}</b> {s.currentStage.kind === 'quiz' ? 'quiz' : s.currentStage.itemTitle}</span> : '—'}</Td>
                      <Td className="tabular-nums text-slate-600">{s.quizAvg === null ? '—' : `${s.quizAvg}%`}</Td>
                      <Td className={cn('text-slate-500', s.inactiveDays >= 14 && 'text-rose-600')}>{timeAgo(s.lastActivityAt)}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </Card>
          </div>

          <div className="space-y-6">
            <Card>
              <CardHeader title="Progress distribution" subtitle="Students by percent complete" />
              <div className="space-y-2 p-5">
                {a.distribution.map((d) => (
                  <div key={d.label} className="flex items-center gap-3" title={`${d.label}: ${d.count} students`}>
                    <span className="w-16 text-xs text-slate-600">{d.label}</span>
                    <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-indigo-500" style={{ width: `${(d.count / maxBucket) * 100}%` }} /></div>
                    <span className="w-6 text-right text-xs tabular-nums text-slate-700">{d.count}</span>
                  </div>
                ))}
              </div>
            </Card>

            <Card>
              <CardHeader title="Where students are right now" subtitle="The next item for the most students" />
              {a.hotspots.length === 0 ? (
                <p className="px-5 py-6 text-sm text-slate-500">Everyone has finished.</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {a.hotspots.map((h) => (
                    <li key={h.key} className="flex items-center gap-3 px-5 py-2.5">
                      <MapPin className="h-4 w-4 shrink-0 text-indigo-500" />
                      <div className="min-w-0 flex-1"><div className="truncate text-sm text-slate-800">{h.kind === 'quiz' ? `Quiz: ${h.title}` : h.title}</div><div className="text-xs text-slate-500">{h.stageCode} · {h.stageTitle}</div></div>
                      <span className="text-sm font-semibold tabular-nums text-slate-900">{h.count}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card>
              <CardHeader title="Falling behind" subtitle="Inactive two weeks or more, or in the bottom quarter" />
              {a.behind.length === 0 ? (
                <p className="px-5 py-6 text-sm text-slate-500">Nobody is flagged right now.</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {a.behind.map((s) => (
                    <li key={s.studentId} className="px-5 py-2.5">
                      <Link to={`/teach/courses/${id}/students/${s.studentId}`} className="flex items-center gap-2">
                        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
                        <span className="flex-1 truncate text-sm font-medium text-slate-800 hover:text-indigo-700">{s.name}</span>
                        <span className="text-xs tabular-nums text-slate-500">{s.percent}%</span>
                      </Link>
                      <div className="ml-6 text-xs text-slate-500">{s.reasons.join(' · ')}</div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
