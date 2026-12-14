import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Layers, ListChecks, HelpCircle, Users, BookOpen } from 'lucide-react';
import { useGet } from '../../lib/queries.js';
import { useAuth } from '../../lib/auth.jsx';
import { Badge, Card, EmptyState, ErrorState, Input, PageHeader, PageLoader, ProgressBar, Tabs } from '../../components/ui.jsx';
import { courseTone, yearLabel, cn } from '../../lib/utils.js';

export default function Catalog() {
  const { user } = useAuth();
  const isStudent = user.role === 'student';
  const { data, isLoading, error, refetch } = useGet(isStudent ? '/api/courses' : '/api/courses?scope=all');
  const [q, setQ] = useState('');
  const [scope, setScope] = useState(isStudent && user.year ? 'year' : 'all');

  const courses = useMemo(() => {
    let list = data?.courses || [];
    if (scope === 'year' && user.year) list = list.filter((c) => !c.targetYear || c.targetYear === user.year);
    if (scope === 'enrolled') list = list.filter((c) => c.enrollment);
    if (q.trim()) {
      const s = q.toLowerCase();
      list = list.filter((c) => [c.title, c.subject, c.description, c.owner?.name].some((v) => v && v.toLowerCase().includes(s)));
    }
    return list;
  }, [data, q, scope, user.year]);

  if (isLoading) return <PageLoader />;
  if (error) return <ErrorState error={error} retry={refetch} />;
  const all = data.courses;

  return (
    <div>
      <PageHeader title="Courses" subtitle={isStudent ? 'Every published course is open to you. Enrol in whatever you want to learn.' : 'All published courses in the institution.'} />
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input placeholder="Search by title, subject or teacher" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" />
        </div>
        {isStudent && (
          <Tabs
            className="sm:w-auto"
            value={scope}
            onChange={setScope}
            tabs={[
              ...(user.year ? [{ value: 'year', label: yearLabel(user.year), count: all.filter((c) => !c.targetYear || c.targetYear === user.year).length }] : []),
              { value: 'all', label: 'All years', count: all.length },
              { value: 'enrolled', label: 'Enrolled', count: all.filter((c) => c.enrollment).length },
            ]}
          />
        )}
      </div>

      {courses.length === 0 ? (
        <EmptyState icon={BookOpen} title="No courses match" body={all.length ? 'Try a different search or switch to all years.' : 'No courses have been published yet.'} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {courses.map((c) => (
            <CourseCard key={c.id} course={c} />
          ))}
        </div>
      )}
    </div>
  );
}

function CourseCard({ course: c }) {
  const tone = courseTone(c.title);
  return (
    <Link to={`/courses/${c.id}`} className="group block">
      <Card className="flex h-full flex-col p-5 transition-all group-hover:-translate-y-0.5 group-hover:shadow-md">
        <div className="mb-3 flex items-center justify-between gap-2">
          <Badge tone={tone}>{c.subject || 'Course'}</Badge>
          <span className="text-xs text-slate-500">{yearLabel(c.targetYear)}</span>
        </div>
        <h3 className="text-base font-semibold text-slate-900 group-hover:text-indigo-700">{c.title}</h3>
        <p className="mt-1 line-clamp-2 flex-1 text-sm text-slate-500">{c.description || 'No description yet.'}</p>
        <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1"><Layers className="h-3.5 w-3.5" /> {c.counts.stages} modules</span>
          <span className="inline-flex items-center gap-1"><ListChecks className="h-3.5 w-3.5" /> {c.counts.substages} topics</span>
          <span className="inline-flex items-center gap-1"><HelpCircle className="h-3.5 w-3.5" /> {c.counts.quizzes} quizzes</span>
          <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5" /> {c.stats.enrolled}</span>
        </div>
        <div className="mt-4 border-t border-slate-100 pt-3">
          {c.enrollment ? (
            <>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700">{c.enrollment.completedAt ? 'Completed' : 'In progress'}</span>
                <span className={cn('font-semibold', c.enrollment.completedAt ? 'text-emerald-600' : 'text-slate-700')}>{c.enrollment.percent}%</span>
              </div>
              <ProgressBar value={c.enrollment.percent} tone={c.enrollment.completedAt ? 'emerald' : tone} size="sm" animate={false} />
            </>
          ) : (
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500">by {c.owner?.name}</span>
              <span className="font-medium text-indigo-600">View course →</span>
            </div>
          )}
        </div>
      </Card>
    </Link>
  );
}
