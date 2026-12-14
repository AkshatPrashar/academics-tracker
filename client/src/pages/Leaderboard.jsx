import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Trophy, Medal } from 'lucide-react';
import { useGet } from '../lib/queries.js';
import { useAuth } from '../lib/auth.jsx';
import { Avatar, Card, ErrorState, PageHeader, PageLoader, ProgressBar, Select, Table, Td, Th } from '../components/ui.jsx';
import { cn, yearLabel } from '../lib/utils.js';

export default function Leaderboard() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const courseId = params.get('course') || '';
  const isStudent = user.role === 'student';
  const courses = useGet(isStudent ? '/api/courses' : '/api/courses?scope=all');
  const board = useGet(courseId ? `/api/courses/${courseId}/leaderboard` : '/api/leaderboard');

  const options = useMemo(() => {
    const list = courses.data?.courses || [];
    return isStudent ? [...list.filter((c) => c.enrollment), ...list.filter((c) => !c.enrollment)] : list;
  }, [courses.data, isStudent]);

  if (board.isLoading || courses.isLoading) return <PageLoader />;
  if (board.error) return <ErrorState error={board.error} retry={board.refetch} />;
  const { entries, me, total } = board.data;
  const inTop = me && entries.some((e) => e.isMe);

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Leaderboard"
        subtitle={courseId ? `Top students in ${board.data.course?.title}` : 'Top students across every course, by total points.'}
        actions={
          <Select value={courseId} onChange={(e) => setParams(e.target.value ? { course: e.target.value } : {})} className="min-w-[220px]">
            <option value="">Overall</option>
            {options.map((c) => (
              <option key={c.id} value={c.id}>{c.title}{isStudent && c.enrollment ? ' · enrolled' : ''}</option>
            ))}
          </Select>
        }
      />

      {me && (
        <Card className={cn('mb-5 flex items-center gap-4 p-4', inTop ? 'border-indigo-200 bg-indigo-50/50' : '')}>
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600 text-white"><Trophy className="h-5 w-5" /></span>
          <div className="flex-1">
            <div className="text-sm text-slate-500">Your position</div>
            <div className="text-lg font-semibold text-slate-900">{me.rank ? `#${me.rank} of ${total}` : 'Not ranked yet'}</div>
          </div>
          <div className="text-right">
            <div className="text-lg font-semibold tabular-nums text-slate-900">{me.points} pts</div>
            <div className="text-xs text-slate-500">{courseId ? `${me.percent}% complete` : `${me.courses} courses · ${me.completed} finished`}</div>
          </div>
        </Card>
      )}

      <Card>
        {entries.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-slate-500">Nobody has earned points here yet.</p>
        ) : (
          <Table>
            <thead className="border-b border-slate-100 bg-slate-50/60">
              <tr>
                <Th className="w-14">#</Th>
                <Th>Student</Th>
                <Th className="hidden sm:table-cell">Year</Th>
                <Th className="w-40">{courseId ? 'Progress' : 'Courses'}</Th>
                <Th className="text-right">Points</Th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {entries.map((e) => (
                <tr key={e.studentId} className={cn(e.isMe && 'bg-indigo-50/60')}>
                  <Td>
                    <span className={cn('inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold', e.rank === 1 ? 'bg-amber-100 text-amber-800' : e.rank === 2 ? 'bg-slate-200 text-slate-700' : e.rank === 3 ? 'bg-orange-100 text-orange-800' : 'text-slate-500')}>
                      {e.rank <= 3 ? <Medal className="h-3.5 w-3.5" /> : e.rank}
                    </span>
                  </Td>
                  <Td>
                    <div className="flex items-center gap-2.5">
                      <Avatar name={e.name} size="sm" tone={e.isMe ? 'indigo' : 'slate'} />
                      <span className="font-medium text-slate-900">{e.name}{e.isMe && <span className="ml-1.5 text-xs font-normal text-indigo-600">you</span>}</span>
                    </div>
                  </Td>
                  <Td className="hidden text-slate-500 sm:table-cell">{e.year ? `${yearLabel(e.year)}${e.section ? ` · ${e.section}` : ''}` : '—'}</Td>
                  <Td>
                    {courseId ? (
                      <div className="flex items-center gap-2"><ProgressBar value={e.percent} size="sm" animate={false} className="w-20" /><span className="text-xs tabular-nums text-slate-500">{e.percent}%</span></div>
                    ) : (
                      <span className="text-slate-600">{e.courses} enrolled · {e.completed} done</span>
                    )}
                  </Td>
                  <Td className="text-right font-semibold tabular-nums text-slate-900">{e.points}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      <p className="mt-3 text-xs text-slate-500">Only the top ten are shown. Points: 10 per topic ticked, up to 50 per quiz based on your best score, 25 per module completed.</p>
    </div>
  );
}
