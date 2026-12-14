import { Users, GraduationCap, BookOpen, Activity, UserPlus, Upload, ArrowRight, CheckCircle2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useGet } from '../../lib/queries.js';
import { Avatar, Badge, Button, Card, CardHeader, ErrorState, PageHeader, PageLoader, StatTile } from '../../components/ui.jsx';
import { timeAgo, yearLabel } from '../../lib/utils.js';

const roleTone = { admin: 'rose', teacher: 'violet', student: 'indigo' };

export default function AdminDashboard() {
  const { data, isLoading, error, refetch } = useGet('/api/admin/stats');
  if (isLoading) return <PageLoader />;
  if (error) return <ErrorState error={error} retry={refetch} />;
  const { institution, users, courses, enrollments, recentUsers } = data;
  return (
    <div>
      <PageHeader title={institution?.name || 'Overview'} subtitle="Accounts, courses and activity across the institution." actions={<><Button variant="secondary" icon={Upload} to="/admin/users?import=1">Import CSV</Button><Button icon={UserPlus} to="/admin/users?new=1">Add user</Button></>} />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Students" value={users.students} icon={GraduationCap} tone="indigo" sub={`${users.activeLast7} users active this week`} />
        <StatTile label="Teachers" value={users.teachers} icon={Users} tone="violet" sub={`${users.admins} admin${users.admins === 1 ? '' : 's'}`} />
        <StatTile label="Courses" value={courses.published} icon={BookOpen} tone="emerald" sub={`${courses.draft} draft · ${courses.archived} archived`} />
        <StatTile label="Enrolments" value={enrollments.total} icon={Activity} tone="amber" sub={`${enrollments.completed} completed`} />
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <Card>
          <CardHeader title="Recently added users" action={<Link to="/admin/users" className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline">All users <ArrowRight className="h-3 w-3" /></Link>} />
          <ul className="divide-y divide-slate-100">
            {recentUsers.map((u) => (
              <li key={u.id} className="flex items-center gap-3 px-5 py-3">
                <Avatar name={u.name} size="sm" tone={roleTone[u.role]} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-slate-900">{u.name}</div>
                  <div className="truncate text-xs text-slate-500">{u.email}{u.role === 'student' && u.year ? ` · ${yearLabel(u.year)}${u.section ? ` ${u.section}` : ''}` : ''}</div>
                </div>
                <Badge tone={roleTone[u.role]}>{u.role}</Badge>
                <span className="hidden w-20 text-right text-xs text-slate-400 sm:block">{timeAgo(u.createdAt)}</span>
              </li>
            ))}
          </ul>
        </Card>
        <div className="space-y-4">
          <Card className="p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> How access works</div>
            <ul className="mt-3 space-y-2 text-xs text-slate-600">
              <li>There is no public sign-up. Every account is created here.</li>
              <li>New users get a temporary password and must change it at first sign-in.</li>
              <li>Deactivating an account blocks sign-in without deleting progress. Deleting a student removes their progress too.</li>
              <li>Deleting a teacher hands their courses to you.</li>
            </ul>
          </Card>
          <Card className="p-5">
            <div className="text-sm font-semibold text-slate-900">CSV format</div>
            <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-900 p-3 text-[11px] leading-relaxed text-slate-100">name,email,role,year,section,rollNo{'\n'}Aarav Sharma,aarav@college.edu,student,3,A,CS23A01{'\n'}Priya Raman,priya@college.edu,teacher,,,</pre>
            <p className="mt-2 text-xs text-slate-500">Only name and email are required. Add a password column to set passwords yourself.</p>
          </Card>
        </div>
      </div>
    </div>
  );
}
