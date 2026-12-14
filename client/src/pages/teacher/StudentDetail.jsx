import { useParams } from 'react-router-dom';
import { Check, Minus, Star, Layers, Clock, Percent } from 'lucide-react';
import { useGet } from '../../lib/queries.js';
import { Avatar, Badge, Card, CardHeader, ErrorState, PageHeader, PageLoader, ProgressBar, StatTile, Table, Td, Th } from '../../components/ui.jsx';
import { cn, formatDateTime, timeAgo, yearLabel } from '../../lib/utils.js';

export default function StudentDetail() {
  const { id, studentId } = useParams();
  const { data, isLoading, error, refetch } = useGet(`/api/courses/${id}/students/${studentId}`);
  const course = useGet(`/api/courses/${id}`);
  if (isLoading || course.isLoading) return <PageLoader />;
  if (error) return <ErrorState error={error} retry={refetch} />;
  const { student, enrollment, progress, completed, attempts } = data;
  const completedAt = new Map(completed.map((c) => [c.substageId, c.at]));
  const stages = course.data?.course.stages || [];
  const sp = new Map(progress.stages.map((s) => [s.stageId, s]));

  return (
    <div>
      <PageHeader
        back={{ to: `/teach/courses/${id}/analytics`, label: `${data.course.title} analytics` }}
        title={
          <span className="inline-flex items-center gap-3"><Avatar name={student.name} /> {student.name}</span>
        }
        subtitle={`${student.email}${student.year ? ` · ${yearLabel(student.year)}` : ''}${student.section ? ` · Section ${student.section}` : ''}${student.rollNo ? ` · ${student.rollNo}` : ''}`}
      />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Progress" value={`${progress.percent}%`} icon={Percent} tone="indigo" sub={progress.complete ? 'Completed' : `${progress.substagesDone}/${progress.substagesTotal} topics`} />
        <StatTile label="Points" value={progress.points} icon={Star} tone="amber" />
        <StatTile label="Modules done" value={`${progress.stagesDone}/${progress.stagesTotal}`} icon={Layers} tone="emerald" />
        <StatTile label="Last active" value={timeAgo(enrollment.lastActivityAt)} icon={Clock} tone="sky" sub={`enrolled ${timeAgo(enrollment.enrolledAt)}`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-3">
          {stages.map((stage) => {
            const s = sp.get(stage._id);
            return (
              <Card key={stage._id}>
                <div className="flex items-center gap-3 px-4 py-3">
                  <span className={cn('flex h-7 w-7 items-center justify-center rounded-md text-xs font-semibold', s?.status === 'done' ? 'bg-emerald-100 text-emerald-700' : s?.status === 'active' ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-100 text-slate-500')}>{s?.status === 'done' ? <Check className="h-3.5 w-3.5" /> : stage.code}</span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-slate-900">{stage.title}</div>
                    <div className="text-xs text-slate-500">{s?.done ?? 0}/{stage.substages.length} topics{s?.hasQuiz && <> · quiz {s.quizAttempted ? `best ${s.bestPercent}% (${s.attempts} attempts)` : 'not attempted'}</>}</div>
                  </div>
                  <div className="w-24"><ProgressBar value={stage.substages.length ? ((s?.done ?? 0) / stage.substages.length) * 100 : 0} size="sm" animate={false} tone={s?.status === 'done' ? 'emerald' : 'indigo'} /></div>
                </div>
                <ul className="divide-y divide-slate-100 border-t border-slate-100">
                  {stage.substages.map((ss) => {
                    const at = completedAt.get(ss._id);
                    return (
                      <li key={ss._id} className="flex items-center gap-3 px-4 py-2 text-sm">
                        {at ? <Check className="h-4 w-4 text-emerald-500" /> : <Minus className="h-4 w-4 text-slate-300" />}
                        <span className={cn('flex-1', at ? 'text-slate-700' : 'text-slate-500')}>{ss.title}{ss.optional && <Badge className="ml-2">optional</Badge>}</span>
                        <span className="text-xs text-slate-400">{at ? formatDateTime(at) : ''}</span>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            );
          })}
        </div>
        <Card className="self-start">
          <CardHeader title="Quiz attempts" subtitle={`${attempts.length} total`} />
          {attempts.length === 0 ? (
            <p className="px-5 py-6 text-sm text-slate-500">No attempts yet.</p>
          ) : (
            <Table>
              <tbody className="divide-y divide-slate-100">
                {attempts.map((a) => (
                  <tr key={a.id}>
                    <Td><div className="font-medium text-slate-800">{a.stage?.code}</div><div className="text-xs text-slate-500">{timeAgo(a.at)}</div></Td>
                    <Td className="text-right"><span className={cn('font-semibold tabular-nums', a.percent >= 70 ? 'text-emerald-700' : a.percent >= 40 ? 'text-amber-700' : 'text-rose-700')}>{a.percent}%</span><div className="text-xs text-slate-500">{a.correct}/{a.total}</div></Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      </div>
    </div>
  );
}
