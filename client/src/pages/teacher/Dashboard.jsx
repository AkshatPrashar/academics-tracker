import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, Users, BookOpen, Activity, CheckCircle2, Pencil, BarChart3, Eye } from 'lucide-react';
import { useGet, useInvalidate } from '../../lib/queries.js';
import { post } from '../../lib/api.js';
import { useAuth } from '../../lib/auth.jsx';
import { useToast } from '../../lib/toast.jsx';
import { Badge, Button, Card, EmptyState, ErrorState, Input, Modal, PageHeader, PageLoader, ProgressBar, Select, StatTile, Table, Td, Th, Textarea, statusTone } from '../../components/ui.jsx';
import { timeAgo, yearLabel } from '../../lib/utils.js';

export default function TeacherDashboard() {
  const { user } = useAuth();
  const { data, isLoading, error, refetch } = useGet('/api/teacher/dashboard');
  const [creating, setCreating] = useState(false);
  if (isLoading) return <PageLoader />;
  if (error) return <ErrorState error={error} retry={refetch} />;
  const { courses, totals } = data;
  const groups = [
    ['published', 'Published'],
    ['draft', 'Drafts'],
    ['archived', 'Archived'],
  ].map(([status, label]) => [label, courses.filter((c) => c.status === status)]).filter(([, list]) => list.length);

  return (
    <div>
      <PageHeader title={user.role === 'admin' ? 'All courses' : 'My courses'} subtitle="Design courses as modules and topics, publish them, and watch how your students get on." actions={<Button icon={Plus} onClick={() => setCreating(true)}>New course</Button>} />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Students enrolled" value={totals.students} icon={Users} tone="indigo" sub={`${totals.enrolled} enrolments`} />
        <StatTile label="Published" value={totals.published} icon={BookOpen} tone="emerald" sub={`${totals.drafts} in draft`} />
        <StatTile label="Active this week" value={totals.activeLast7} icon={Activity} tone="sky" sub="enrolments with activity" />
        <StatTile label="Completions" value={totals.completed} icon={CheckCircle2} tone="amber" sub="courses finished" />
      </div>

      {courses.length === 0 ? (
        <EmptyState icon={BookOpen} title="No courses yet" body="Create your first course, split it into modules and topics, add links or PDFs, and publish." action={<Button icon={Plus} onClick={() => setCreating(true)}>New course</Button>} />
      ) : (
        groups.map(([label, list]) => (
          <section key={label} className="mb-6">
            <h2 className="mb-2 text-sm font-semibold text-slate-900">{label} <span className="font-normal text-slate-400">{list.length}</span></h2>
            <Card>
              <Table>
                <thead className="border-b border-slate-100 bg-slate-50/60">
                  <tr>
                    <Th>Course</Th>
                    <Th>Content</Th>
                    <Th>Enrolled</Th>
                    <Th className="w-44">Avg progress</Th>
                    <Th>Active 7d</Th>
                    <Th className="text-right">Actions</Th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {list.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/60">
                      <Td>
                        <Link to={`/teach/courses/${c.id}/edit`} className="font-medium text-slate-900 hover:text-indigo-700">{c.title}</Link>
                        <div className="text-xs text-slate-500">{c.subject && `${c.subject} · `}{yearLabel(c.targetYear)}{user.role === 'admin' && ` · ${c.owner}`} · edited {timeAgo(c.updatedAt)}</div>
                      </Td>
                      <Td className="text-slate-600 whitespace-nowrap">{c.counts.stages} mod · {c.counts.substages} topics · {c.counts.quizzes} quiz</Td>
                      <Td className="tabular-nums">{c.stats.enrolled}</Td>
                      <Td>
                        <div className="flex items-center gap-2"><ProgressBar value={c.stats.avgPercent} size="sm" animate={false} /><span className="w-9 text-right text-xs tabular-nums text-slate-500">{c.stats.avgPercent}%</span></div>
                      </Td>
                      <Td className="tabular-nums">{c.stats.activeLast7}</Td>
                      <Td>
                        <div className="flex justify-end gap-1">
                          <Button size="xs" variant="ghost" icon={Pencil} to={`/teach/courses/${c.id}/edit`}>Edit</Button>
                          <Button size="xs" variant="ghost" icon={BarChart3} to={`/teach/courses/${c.id}/analytics`}>Analytics</Button>
                          <Button size="xs" variant="ghost" icon={Eye} to={`/courses/${c.id}`}>Preview</Button>
                        </div>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </Card>
          </section>
        ))
      )}
      <NewCourseModal open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}

function NewCourseModal({ open, onClose }) {
  const navigate = useNavigate();
  const toast = useToast();
  const invalidate = useInvalidate();
  const [form, setForm] = useState({ title: '', subject: '', targetYear: 0, description: '' });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: k === 'targetYear' ? Number(e.target.value) : e.target.value }));
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const d = await post('/api/courses', form);
      invalidate('/api/teacher', '/api/courses');
      toast.success('Course created. Now add modules.');
      navigate(`/teach/courses/${d.course._id}/edit`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal open={open} onClose={onClose} title="New course" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="new-course" loading={busy}>Create and open editor</Button></>}>
      <form id="new-course" onSubmit={submit} className="space-y-4">
        <Input label="Title" required autoFocus placeholder="e.g. Operating Systems" value={form.title} onChange={set('title')} />
        <div className="grid grid-cols-2 gap-4">
          <Input label="Subject code" placeholder="e.g. BCS303" value={form.subject} onChange={set('subject')} />
          <Select label="Target year" value={form.targetYear} onChange={set('targetYear')}>
            <option value={0}>All years</option>
            {[1, 2, 3, 4].map((y) => <option key={y} value={y}>{yearLabel(y)}</option>)}
          </Select>
        </div>
        <Textarea label="Description" placeholder="What the course covers and who it is for." value={form.description} onChange={set('description')} />
        <p className="text-xs text-slate-500">The course starts as a draft. Students only see it once you publish.</p>
      </form>
    </Modal>
  );
}
