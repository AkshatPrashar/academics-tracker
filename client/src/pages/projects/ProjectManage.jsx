import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Globe, Archive, Trash2, Pencil, Users, Gauge, Inbox, AlertTriangle } from 'lucide-react';
import { useGet, useInvalidate } from '../../lib/queries.js';
import { post, put, del } from '../../lib/api.js';
import { useToast } from '../../lib/toast.jsx';
import { Badge, Button, ConfirmButton, ErrorState, Modal, PageHeader, PageLoader, StatTile, Tabs, statusTone } from '../../components/ui.jsx';
import { yearLabel } from '../../lib/utils.js';
import { FORMATION_LABEL } from './shared.jsx';
import { ProjectFields, formPayload, formSetter, sectionsLabel } from './TeacherProjects.jsx';
import TimelineTab from './TimelineTab.jsx';
import TeamsTab from './TeamsTab.jsx';
import BoardTab from './BoardTab.jsx';
import MeetingsTab from './MeetingsTab.jsx';

const TABS = ['timeline', 'teams', 'board', 'meetings'];

export default function ProjectManage() {
  const { id } = useParams();
  const key = `/api/projects/${id}`;
  const navigate = useNavigate();
  const toast = useToast();
  const invalidate = useInvalidate();
  const [params, setParams] = useSearchParams();
  const tab = TABS.includes(params.get('tab')) ? params.get('tab') : 'timeline';
  const setTab = (t, extra = {}) => setParams({ tab: t, ...extra }, { replace: true });
  const { data, isLoading, error, refetch } = useGet(key);
  const board = useGet(`${key}/board`, { enabled: !!data?.canEdit });
  const [editing, setEditing] = useState(false);

  if (isLoading) return <PageLoader />;
  if (error) return <ErrorState error={error} retry={refetch} />;
  if (!data.canEdit) return <ErrorState error={{ message: 'Only the project owner or an admin can manage this project.' }} />;
  const { project, teams } = data;
  const stats = board.data?.stats;

  async function setStatus(action) {
    try {
      await post(`${key}/${action}`);
      invalidate('/api/projects');
      toast.success(action === 'publish' ? 'Published. Students in this year and section can now see it.' : 'Archived. Teams can still read it, but nobody can post.');
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function remove() {
    try {
      await del(key);
      invalidate('/api/projects');
      toast.info('Project deleted');
      navigate('/teach/projects');
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <div className="pb-24">
      <PageHeader
        back={{ to: '/teach/projects', label: 'Projects' }}
        eyebrow={`${project.subject || 'Project'} · ${yearLabel(project.targetYear)} · ${sectionsLabel(project.sections)}`}
        title={project.title}
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-2">
            <Badge tone={statusTone[project.status]}>{project.status}</Badge>
            <span>Teams of {project.teamSize} · {FORMATION_LABEL[project.teamFormation]}{project.teamsLocked ? ' · teams locked' : ''}</span>
          </span>
        }
        actions={
          <>
            <Button variant="secondary" size="sm" icon={Pencil} onClick={() => setEditing(true)}>Edit details</Button>
            {project.status === 'draft' && <Button variant="success" size="sm" icon={Globe} onClick={() => setStatus('publish')}>Publish</Button>}
            {project.status === 'published' && <Button variant="secondary" size="sm" icon={Archive} onClick={() => setStatus('archive')}>Archive</Button>}
            {project.status === 'archived' && <Button variant="secondary" size="sm" icon={Globe} onClick={() => setStatus('publish')}>Re-publish</Button>}
            {project.status === 'draft' && <ConfirmButton label="Delete" confirmLabel="Delete project" icon={Trash2} onConfirm={remove} />}
          </>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Teams" value={teams.length} icon={Users} tone="indigo" sub={`${teams.reduce((n, t) => n + t.size, 0)} students placed`} />
        <StatTile label="Average progress" value={stats ? `${stats.avgPercent}%` : '–'} icon={Gauge} tone="emerald" sub={`${project.milestones.length} milestones`} />
        <StatTile label="Awaiting review" value={stats?.awaitingReview ?? '–'} icon={Inbox} tone="amber" sub="current submissions" />
        <StatTile label="Overdue" value={stats?.overdue ?? '–'} icon={AlertTriangle} tone="rose" sub="required milestones, all teams" />
      </div>

      <Tabs
        className="mb-5"
        value={tab}
        onChange={(t) => setTab(t)}
        tabs={[
          { value: 'timeline', label: 'Timeline', count: project.milestones.length },
          { value: 'teams', label: 'Teams', count: teams.length },
          { value: 'board', label: 'Progress board' },
          { value: 'meetings', label: 'Meetings' },
        ]}
      />

      {tab === 'timeline' && <TimelineTab project={project} projectKey={key} />}
      {tab === 'teams' && <TeamsTab project={project} teams={teams} projectKey={key} />}
      {tab === 'board' && <BoardTab project={project} board={board} onSchedule={(milestoneId) => setTab('meetings', { schedule: milestoneId })} />}
      {tab === 'meetings' && <MeetingsTab project={project} teams={teams} projectKey={key} scheduleFor={params.get('schedule')} clearSchedule={() => setTab('meetings')} />}

      <EditDetailsModal open={editing} onClose={() => setEditing(false)} project={project} projectKey={key} />
    </div>
  );
}

function EditDetailsModal({ open, onClose, project, projectKey }) {
  const toast = useToast();
  const invalidate = useInvalidate();
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) setForm({ title: project.title, subject: project.subject || '', targetYear: project.targetYear, sectionsText: project.sections.join(', '), teamSize: project.teamSize, teamFormation: project.teamFormation, description: project.description || '' });
  }, [open, project]);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await put(projectKey, formPayload(form));
      invalidate('/api/projects');
      toast.success('Details saved');
      onClose();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  }
  if (!form) return null;
  return (
    <Modal open={open} onClose={onClose} title="Project details" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="edit-project" loading={busy}>Save</Button></>}>
      <form id="edit-project" onSubmit={submit} className="space-y-4">
        <ProjectFields form={form} set={formSetter(setForm)} />
      </form>
    </Modal>
  );
}
