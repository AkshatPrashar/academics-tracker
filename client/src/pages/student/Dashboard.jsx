import { Link } from 'react-router-dom';
import { Trophy, Flame, BookOpen, Star, ArrowRight, ClipboardCheck, CheckCircle2 } from 'lucide-react';
import { useGet } from '../../lib/queries.js';
import { useAuth } from '../../lib/auth.jsx';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorState, PageHeader, PageLoader, ProgressBar, StatTile } from '../../components/ui.jsx';
import { courseTone, timeAgo, plural } from '../../lib/utils.js';

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

export default function StudentDashboard() {
  const { user } = useAuth();
  const { data, isLoading, error, refetch } = useGet('/api/me/dashboard');
  if (isLoading) return <PageLoader />;
  if (error) return <ErrorState error={error} retry={refetch} />;
  const { enrollments, stats, recentAttempts } = data;
  const active = enrollments.filter((e) => !e.complete);
  const done = enrollments.filter((e) => e.complete);

  return (
    <div>
      <PageHeader title={`${greeting()}, ${user.name.split(' ')[0]}`} subtitle={active.length ? `You have ${plural(active.length, 'course')} in progress.` : 'Pick a course from the catalog to get started.'} actions={<Button variant="secondary" to="/courses" icon={BookOpen}>Browse courses</Button>} />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Points" value={stats.points} icon={Star} tone="amber" sub="10 per topic, up to 50 per quiz" />
        <StatTile label="Rank" value={stats.rank ? `#${stats.rank}` : '–'} icon={Trophy} tone="indigo" sub={stats.totalStudents ? `of ${stats.totalStudents} students` : 'enrol to be ranked'} />
        <StatTile label="Courses" value={`${stats.coursesCompleted}/${stats.coursesEnrolled}`} icon={CheckCircle2} tone="emerald" sub="completed / enrolled" />
        <StatTile label="This week" value={stats.ticksThisWeek} icon={Flame} tone="rose" sub="topics ticked off" />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <section>
            <h2 className="mb-3 text-sm font-semibold text-slate-900">Continue learning</h2>
            {active.length === 0 ? (
              <EmptyState icon={BookOpen} title="Nothing in progress" body="Enrol in a course and it will show up here with your next topic ready to go." action={<Button to="/courses">Open the catalog</Button>} />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {active.map((e) => {
                  const tone = courseTone(e.course.title);
                  return (
                    <Card key={e.course.id} className="flex flex-col p-4 transition-shadow hover:shadow-md">
                      <div className="mb-3 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <Link to={`/courses/${e.course.id}`} className="block truncate font-semibold text-slate-900 hover:text-indigo-700">{e.course.title}</Link>
                          <div className="text-xs text-slate-500">{e.course.subject && <span className="mr-1.5">{e.course.subject} ·</span>}{e.course.owner}</div>
                        </div>
                        <Badge tone={tone}>{e.percent}%</Badge>
                      </div>
                      <ProgressBar value={e.percent} tone={tone} />
                      <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                        <span>{e.stagesDone}/{e.stagesTotal} modules · {e.substagesDone}/{e.substagesTotal} topics</span>
                        <span>{timeAgo(e.lastActivityAt)}</span>
                      </div>
                      {e.next && (
                        <div className="mt-3 flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2">
                          <div className="min-w-0 text-xs">
                            <div className="text-slate-500">Next up · {e.next.stageCode}</div>
                            <div className="truncate font-medium text-slate-800">{e.next.kind === 'quiz' ? `Quiz: ${e.next.title}` : e.next.title}</div>
                          </div>
                          <Button size="xs" to={e.next.kind === 'quiz' ? `/courses/${e.course.id}/quiz/${e.next.stageId}` : `/courses/${e.course.id}#stage-${e.next.stageId}`} icon={ArrowRight}>Go</Button>
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>
            )}
          </section>

          {done.length > 0 && (
            <section>
              <h2 className="mb-3 text-sm font-semibold text-slate-900">Completed</h2>
              <Card className="divide-y divide-slate-100">
                {done.map((e) => (
                  <Link key={e.course.id} to={`/courses/${e.course.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50">
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                    <span className="flex-1 truncate text-sm font-medium text-slate-800">{e.course.title}</span>
                    <span className="text-xs text-slate-500">{e.points} pts · finished {timeAgo(e.completedAt)}</span>
                  </Link>
                ))}
              </Card>
            </section>
          )}
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Recent quizzes" />
            {recentAttempts.length === 0 ? (
              <p className="px-5 py-6 text-center text-sm text-slate-500">No quiz attempts yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {recentAttempts.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 px-5 py-3">
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-semibold ${a.percent >= 70 ? 'bg-emerald-50 text-emerald-700' : a.percent >= 40 ? 'bg-amber-50 text-amber-800' : 'bg-rose-50 text-rose-700'}`}>{a.percent}%</span>
                    <div className="min-w-0 flex-1">
                      <Link to={`/courses/${a.courseId}/quiz/${a.stageId}`} className="block truncate text-sm font-medium text-slate-800 hover:text-indigo-700">{a.stageCode} · {a.stageTitle}</Link>
                      <div className="truncate text-xs text-slate-500">{a.courseTitle} · {a.correct}/{a.total} · {timeAgo(a.at)}</div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card className="p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900"><ClipboardCheck className="h-4 w-4 text-indigo-600" /> How progress works</div>
            <ul className="mt-3 space-y-2 text-xs text-slate-600">
              <li>Tick a topic once you have gone through its material.</li>
              <li>A module counts as complete when every topic is ticked and its quiz has been attempted. The score does not matter.</li>
              <li>Quizzes are self-checks. Retake them as often as you like; your best score counts for points.</li>
            </ul>
            <Link to="/leaderboard" className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline">See the leaderboard <ArrowRight className="h-3 w-3" /></Link>
          </Card>
        </div>
      </div>
    </div>
  );
}
