import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, FolderKanban, Users, Inbox, AlertTriangle, Settings2, LayoutGrid, Lock } from 'lucide-react';
import { useGet, useInvalidate } from '../../lib/queries.js';
import { post } from '../../lib/api.js';
import { useAuth } from '../../lib/auth.jsx';
import { useToast } from '../../lib/toast.jsx';
import { Badge, Button, Card, EmptyState, ErrorState, Input, Modal, PageHeader, PageLoader, ProgressBar, Select, StatTile, Table, Td, Th, Textarea } from '../../components/ui.jsx';
import { timeAgo, yearLabel } from '../../lib/utils.js';
import { FORMATION_LABEL } from './shared.jsx';

export const sectionsLabel = (sections = []) => (sections.length ? `Section ${sections.join(', ')}` : 'All sections');

export default function TeacherProjects() {
  const { user } = useAuth();
  const { data, isLoading, error, refetch } = useGet('/api/projects');
  const [creating, setCreating] = useState(false);
  if (isLoading) return <PageLoader />;
  if (error) return <ErrorState error={error} retry={refetch} />;
  const { projects, totals } = data;
  const groups = [
    ['published', 'Published'],
    ['draft', 'Drafts'],
    ['archived', 'Archived'],
  ].map(([status, label]) => [label, projects.filter((p) => p.status === status)]).filter(([, list]) => list.length);

  return (
    <div>
      <PageHeader title={user.role === 'admin' ? 'All projects' : 'My projects'} subtitle="Team projects with a timeline you set. Follow every team's submissions, reviews and meetings in one place." actions={<Button icon={Plus} onClick={() => setCreating(true)}>New project</Button>} />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Active projects" value={totals.active} icon={FolderKanban} tone="indigo" sub={`${totals.drafts} in draft`} />
        <StatTile label="Teams" value={totals.teams} icon={Users} tone="sky" sub={`${totals.students} students in teams`} />
        <StatTile label="Awaiting review" value={totals.awaitingReview} icon={Inbox} tone="amber" sub="current submissions" />
        <StatTile label="Overdue milestones" value={totals.overdue} icon={AlertTriangle} tone="rose" sub="across all teams" />
      </div>

      {projects.length === 0 ? (
        <EmptyState icon={FolderKanban} title="No projects yet" body="Create a project, lay out its timeline of milestones, form teams, and publish it to your students." action={<Button icon={Plus} onClick={() => setCreating(true)}>New project</Button>} />
      ) : (
        groups.map(([label, list]) => (
          <section key={label} className="mb-6">
            <h2 className="mb-2 text-sm font-semibold text-slate-900">{label} <span className="font-normal text-slate-400">{list.length}</span></h2>
            <Card>
              <Table>
                <thead className="border-b border-slate-100 bg-slate-50/60">
                  <tr>
                    <Th>Project</Th>
                    <Th>Teams</Th>
                    <Th className="w-44">Avg progress</Th>
                    <Th>To review</Th>
                    <Th>Overdue</Th>
                    <Th className="text-right">Actions</Th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {list.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/60">
                      <Td>
                        <Link to={`/teach/projects/${p.id}`} className="font-medium text-slate-900 hover:text-indigo-700">{p.title}</Link>
                        <div className="text-xs text-slate-500">{p.subject && `${p.subject} · `}{yearLabel(p.targetYear)} · {sectionsLabel(p.sections)}{user.role === 'admin' && ` · ${p.owner}`} · edited {timeAgo(p.updatedAt)}</div>
                      </Td>
                      <Td className="whitespace-nowrap text-slate-600">
                        <span className="tabular-nums">{p.stats.teams}</span> × {p.teamSize}
                        {p.teamsLocked && <Lock className="ml-1.5 inline h-3.5 w-3.5 text-slate-400" aria-label="Teams locked" />}
                        <div className="text-xs text-slate-500">{p.milestones} milestones</div>
                      </Td>
                      <Td>
                        <div className="flex items-center gap-2"><ProgressBar value={p.stats.avgPercent} size="sm" animate={false} /><span className="w-9 text-right text-xs tabular-nums text-slate-500">{p.stats.avgPercent}%</span></div>
                      </Td>
                      <Td>{p.stats.awaitingReview ? <Badge tone="amber">{p.stats.awaitingReview}</Badge> : <span className="text-slate-400">–</span>}</Td>
                      <Td>{p.stats.overdue ? <Badge tone="rose">{p.stats.overdue}</Badge> : <span className="text-slate-400">–</span>}</Td>
                      <Td>
                        <div className="flex justify-end gap-1">
                          <Button size="xs" variant="ghost" icon={LayoutGrid} to={`/teach/projects/${p.id}?tab=board`}>Board</Button>
                          <Button size="xs" variant="ghost" icon={Settings2} to={`/teach/projects/${p.id}`}>Manage</Button>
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
      <NewProjectModal open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}

export const parseSections = (s) => [...new Set(s.split(/[\s,]+/).map((x) => x.trim().toUpperCase()).filter(Boolean))];

/** Shared by "New project" and "Edit details". */
export function ProjectFields({ form, set }) {
  return (
    <>
      <Input label="Title" required autoFocus placeholder="e.g. Mini Project – Sem 5" value={form.title} onChange={set('title')} />
      <div className="grid grid-cols-2 gap-4">
        <Input label="Subject code" placeholder="e.g. BCS586" value={form.subject} onChange={set('subject')} />
        <Select label="Target year" value={form.targetYear} onChange={set('targetYear')}>
          <option value={0}>All years</option>
          {[1, 2, 3, 4].map((y) => <option key={y} value={y}>{yearLabel(y)}</option>)}
        </Select>
        <Input label="Sections" placeholder="e.g. A, B (blank = all)" value={form.sectionsText} onChange={set('sectionsText')} />
        <Select label="Team size" value={form.teamSize} onChange={set('teamSize')}>
          {[2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n} students</option>)}
        </Select>
      </div>
      <Select label="How teams are formed" value={form.teamFormation} onChange={set('teamFormation')}>
        {Object.entries(FORMATION_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </Select>
      <Textarea label="Description" placeholder="What the project is about and what you expect from each team." value={form.description} onChange={set('description')} />
    </>
  );
}

export const formSetter = (setForm) => (k) => (e) => setForm((f) => ({ ...f, [k]: ['targetYear', 'teamSize'].includes(k) ? Number(e.target.value) : e.target.value }));
export const formPayload = ({ sectionsText, ...f }) => ({ ...f, sections: parseSections(sectionsText) });

function NewProjectModal({ open, onClose }) {
  const navigate = useNavigate();
  const toast = useToast();
  const invalidate = useInvalidate();
  const [form, setForm] = useState({ title: '', subject: '', targetYear: 0, sectionsText: '', teamSize: 4, teamFormation: 'both', description: '' });
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const d = await post('/api/projects', formPayload(form));
      invalidate('/api/projects');
      toast.success('Project created. Now build its timeline.');
      navigate(`/teach/projects/${d.project._id}`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal open={open} onClose={onClose} title="New project" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="new-project" loading={busy}>Create and build timeline</Button></>}>
      <form id="new-project" onSubmit={submit} className="space-y-4">
        <ProjectFields form={form} set={formSetter(setForm)} />
        <p className="text-xs text-slate-500">The project starts as a draft. Students only see it once you publish.</p>
      </form>
    </Modal>
  );
}
