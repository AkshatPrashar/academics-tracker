import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, ChevronDown, ChevronRight, HelpCircle, Pencil, BarChart3, Star, Layers, ArrowRight, Circle, Lock } from 'lucide-react';
import { useGet, useInvalidate } from '../../lib/queries.js';
import { post, put, del } from '../../lib/api.js';
import { useAuth } from '../../lib/auth.jsx';
import { useToast } from '../../lib/toast.jsx';
import { Badge, Button, Card, ConfirmButton, ErrorState, PageHeader, PageLoader, ProgressBar, statusTone } from '../../components/ui.jsx';
import { ResourceList } from '../../components/Resources.jsx';
import { cn, courseTone, yearLabel, plural } from '../../lib/utils.js';

const diffTone = { easy: 'emerald', medium: 'amber', hard: 'rose' };

export default function CoursePage() {
  const { id } = useParams();
  const key = `/api/courses/${id}`;
  const { user } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const invalidate = useInvalidate();
  const { data, isLoading, error, refetch } = useGet(key);

  const enrolled = !!data?.enrollment;
  const isStudent = user.role === 'student';
  const canTick = isStudent && enrolled;
  const completed = useMemo(() => new Set(data?.completedIds || []), [data]);

  const toggle = useMutation({
    mutationFn: ({ substageId, done }) => put(`${key}/substages/${substageId}`, { done }),
    onMutate: async ({ substageId, done }) => {
      await qc.cancelQueries({ queryKey: [key] });
      const prev = qc.getQueryData([key]);
      qc.setQueryData([key], (d) => ({ ...d, completedIds: done ? [...d.completedIds, substageId] : d.completedIds.filter((x) => x !== substageId) }));
      return { prev };
    },
    onError: (err, _v, ctx) => {
      qc.setQueryData([key], ctx.prev);
      toast.error(err.message);
    },
    onSuccess: (res) => {
      qc.setQueryData([key], (d) => ({ ...d, progress: res.progress, enrollment: res.enrollment, completedIds: res.completedIds }));
      invalidate('/api/me', '/api/leaderboard');
      qc.invalidateQueries({ queryKey: ['/api/courses'] });
    },
  });

  const enroll = useMutation({
    mutationFn: () => post(`${key}/enroll`),
    onSuccess: () => {
      toast.success('You are enrolled. Start ticking things off.');
      invalidate(key, '/api/courses', '/api/me', '/api/leaderboard');
    },
    onError: (e) => toast.error(e.message),
  });

  const unenroll = useMutation({
    mutationFn: () => del(`${key}/enroll`),
    onSuccess: () => {
      toast.info('You left the course. Your progress was removed.');
      invalidate(key, '/api/courses', '/api/me', '/api/leaderboard');
    },
    onError: (e) => toast.error(e.message),
  });

  if (isLoading) return <PageLoader />;
  if (error) return <ErrorState error={error} retry={refetch} />;
  const { course, progress, canEdit, stats } = data;
  const tone = courseTone(course.title);
  const stageProgress = new Map((progress?.stages || []).map((s) => [s.stageId, s]));

  return (
    <div>
      {canEdit && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-violet-200 bg-violet-50 px-4 py-2.5 text-sm text-violet-900">
          <span>You are viewing this course as a student would see it.</span>
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" icon={Pencil} to={`/teach/courses/${course._id}/edit`}>Edit</Button>
            <Button size="sm" variant="secondary" icon={BarChart3} to={`/teach/courses/${course._id}/analytics`}>Analytics</Button>
          </div>
        </div>
      )}
      <PageHeader
        back={{ to: isStudent ? '/courses' : '/teach', label: isStudent ? 'All courses' : 'My courses' }}
        eyebrow={`${course.subject || 'Course'} · ${yearLabel(course.targetYear)} · ${course.ownerId?.name || ''}`}
        title={course.title}
        subtitle={course.description}
        actions={course.status !== 'published' ? <Badge tone={statusTone[course.status]}>{course.status}</Badge> : null}
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <div className="space-y-3">
          {course.stages.length === 0 && <Card className="p-8 text-center text-sm text-slate-500">This course has no modules yet.</Card>}
          {course.stages.map((stage, i) => (
            <StageCard
              key={stage._id}
              index={i}
              stage={stage}
              sp={stageProgress.get(stage._id)}
              completed={completed}
              canTick={canTick}
              busy={toggle.isPending}
              onToggle={(substageId, done) => toggle.mutate({ substageId, done })}
              courseId={course._id}
              isNext={progress?.next?.stageId === stage._id}
              nextSubstageId={progress?.next?.substageId}
              tone={tone}
            />
          ))}
          {isStudent && enrolled && (
            <div className="flex justify-end pt-2">
              <ConfirmButton label="Leave this course" confirmLabel="Really leave? Progress is deleted" onConfirm={() => unenroll.mutate()} />
            </div>
          )}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          <Card className="p-5">
            {enrolled ? (
              <>
                <div className="flex items-center gap-4">
                  <Ring percent={progress.percent} tone={tone} />
                  <div>
                    <div className="text-2xl font-semibold tabular-nums text-slate-900">{progress.percent}%</div>
                    <div className="text-xs text-slate-500">{progress.complete ? 'Course complete' : 'complete'}</div>
                  </div>
                </div>
                <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
                  <Stat label="Points" value={progress.points} />
                  <Stat label="Modules" value={`${progress.stagesDone}/${progress.stagesTotal}`} />
                  <Stat label="Topics" value={`${progress.substagesDone}/${progress.substagesTotal}`} />
                </dl>
                {progress.next && (
                  <div className="mt-4 rounded-lg bg-slate-50 p-3">
                    <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Next up</div>
                    <div className="mt-1 text-sm font-medium text-slate-900">{progress.next.stageCode} · {progress.next.kind === 'quiz' ? `Quiz: ${progress.next.title}` : progress.next.title}</div>
                    <Button size="sm" className="mt-2 w-full" icon={ArrowRight} to={progress.next.kind === 'quiz' ? `/courses/${course._id}/quiz/${progress.next.stageId}` : `#stage-${progress.next.stageId}`} onClick={progress.next.kind === 'quiz' ? undefined : () => document.getElementById(`stage-${progress.next.stageId}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
                      {progress.next.kind === 'quiz' ? 'Take the quiz' : 'Jump to it'}
                    </Button>
                  </div>
                )}
                {progress.complete && <p className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-center text-sm font-medium text-emerald-800">You finished every module. Nice work.</p>}
              </>
            ) : isStudent ? (
              <>
                <div className="text-sm font-semibold text-slate-900">Ready to start?</div>
                <p className="mt-1 text-sm text-slate-500">Enrol to tick off topics, take the quizzes and appear on the leaderboard.</p>
                <Button className="mt-4 w-full" loading={enroll.isPending} onClick={() => enroll.mutate()} disabled={course.status !== 'published'}>
                  {course.status === 'published' ? 'Enrol in this course' : 'Not open for enrolment'}
                </Button>
              </>
            ) : (
              <div className="text-sm text-slate-500">Teachers cannot enrol. Use a student account to test the checklist.</div>
            )}
          </Card>
          <Card className="p-5 text-sm">
            <div className="flex items-center gap-2 font-semibold text-slate-900"><Layers className="h-4 w-4 text-slate-400" /> About this course</div>
            <dl className="mt-3 space-y-1.5 text-slate-600">
              <div className="flex justify-between"><dt>Modules</dt><dd className="font-medium text-slate-900">{course.stages.length}</dd></div>
              <div className="flex justify-between"><dt>Topics</dt><dd className="font-medium text-slate-900">{course.stages.reduce((n, s) => n + s.substages.length, 0)}</dd></div>
              <div className="flex justify-between"><dt>Quizzes</dt><dd className="font-medium text-slate-900">{course.stages.filter((s) => s.quiz).length}</dd></div>
              <div className="flex justify-between"><dt>Enrolled</dt><dd className="font-medium text-slate-900">{stats.enrolled}</dd></div>
            </dl>
            <Link to={`/leaderboard?course=${course._id}`} className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline">Course leaderboard <ArrowRight className="h-3 w-3" /></Link>
          </Card>
        </aside>
      </div>
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div className="rounded-lg bg-slate-50 px-2 py-2">
      <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="text-sm font-semibold tabular-nums text-slate-900">{value}</dd>
    </div>
  );
}

function Ring({ percent, tone }) {
  const r = 26;
  const c = 2 * Math.PI * r;
  const colors = { indigo: '#4f46e5', sky: '#0284c7', emerald: '#059669', amber: '#d97706', rose: '#e11d48', violet: '#7c3aed', teal: '#0d9488', orange: '#ea580c' };
  return (
    <svg width="64" height="64" viewBox="0 0 64 64" className="shrink-0">
      <circle cx="32" cy="32" r={r} fill="none" stroke="#e2e8f0" strokeWidth="6" />
      <circle cx="32" cy="32" r={r} fill="none" stroke={colors[tone] || colors.indigo} strokeWidth="6" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - percent / 100)} transform="rotate(-90 32 32)" style={{ transition: 'stroke-dashoffset 500ms ease' }} />
    </svg>
  );
}

function StageCard({ index, stage, sp, completed, canTick, busy, onToggle, courseId, isNext, nextSubstageId, tone }) {
  const [open, setOpen] = useState(() => isNext || !sp || sp.status !== 'done');
  useEffect(() => {
    if (isNext) setOpen(true);
  }, [isNext]);
  const status = sp?.status || 'todo';
  const done = sp?.done ?? 0;
  const total = stage.substages.length;
  const quiz = stage.quiz;

  return (
    <Card id={`stage-${stage._id}`} className={cn('overflow-hidden scroll-mt-6', isNext && 'ring-2 ring-indigo-200')}>
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-slate-50">
        <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-semibold', status === 'done' ? 'bg-emerald-100 text-emerald-700' : status === 'active' ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-100 text-slate-500')}>
          {status === 'done' ? <Check className="h-4 w-4" /> : stage.code || index + 1}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-slate-900">{stage.title}</span>
            {stage.groupLabel && <span className="text-xs text-slate-400">{stage.groupLabel}</span>}
            {isNext && <Badge tone="indigo">up next</Badge>}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">
            {total > 0 ? `${done}/${total} topics` : 'No topics'}
            {quiz && <> · quiz {sp?.quizAttempted ? `best ${sp.bestPercent}%` : 'not attempted'}</>}
          </div>
        </div>
        {total > 0 && <div className="hidden w-28 sm:block"><ProgressBar value={total ? (done / total) * 100 : 0} tone={status === 'done' ? 'emerald' : tone} size="sm" animate={false} /></div>}
        {open ? <ChevronDown className="h-4 w-4 text-slate-400" /> : <ChevronRight className="h-4 w-4 text-slate-400" />}
      </button>

      {open && (
        <div className="border-t border-slate-100">
          {stage.description && <p className="px-4 pt-3 text-sm text-slate-600">{stage.description}</p>}
          <ul className="divide-y divide-slate-100">
            {stage.substages.map((s) => {
              const isDone = completed.has(s._id);
              const isNextSub = s._id === nextSubstageId;
              return (
                <li key={s._id} className={cn('flex gap-3 px-4 py-3', isNextSub && 'bg-indigo-50/40')}>
                  <button
                    type="button"
                    disabled={!canTick || busy}
                    onClick={() => onToggle(s._id, !isDone)}
                    aria-pressed={isDone}
                    title={canTick ? (isDone ? 'Mark as not done' : 'Mark as done') : 'Enrol to tick topics'}
                    className={cn('mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors', isDone ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-slate-300 bg-white text-transparent hover:border-indigo-400', !canTick && 'cursor-not-allowed opacity-60')}
                  >
                    {isDone ? <Check className="h-3 w-3" strokeWidth={3} /> : !canTick ? <Lock className="h-2.5 w-2.5 text-slate-300" /> : <Circle className="h-3 w-3" />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={cn('text-sm', isDone ? 'text-slate-500 line-through decoration-slate-300' : 'text-slate-900')}>{s.title}</span>
                      {s.difficulty && <Badge tone={diffTone[s.difficulty]}>{s.difficulty}</Badge>}
                      {s.optional && <Badge>optional</Badge>}
                    </div>
                    {s.description && <p className="mt-1 whitespace-pre-line text-sm text-slate-500">{s.description}</p>}
                    <ResourceList resources={s.resources} className="mt-2" />
                  </div>
                </li>
              );
            })}
          </ul>
          {quiz && (
            <div className={cn('flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3', sp?.quizAttempted ? 'bg-slate-50' : 'bg-amber-50/60')}>
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-amber-600 ring-1 ring-inset ring-amber-200"><HelpCircle className="h-4 w-4" /></span>
                <div>
                  <div className="text-sm font-medium text-slate-900">{quiz.title || 'Module quiz'}</div>
                  <div className="text-xs text-slate-500">
                    {plural(quiz.questionCount, 'question')}
                    {sp?.quizAttempted ? <> · best <b className="text-slate-700">{sp.bestPercent}%</b> over {plural(sp.attempts, 'attempt')}</> : ' · required to complete this module'}
                  </div>
                </div>
              </div>
              <Button size="sm" variant={sp?.quizAttempted ? 'secondary' : 'primary'} to={`/courses/${courseId}/quiz/${stage._id}`} icon={sp?.quizAttempted ? undefined : Star}>
                {sp?.quizAttempted ? 'Retake quiz' : 'Take quiz'}
              </Button>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
