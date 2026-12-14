import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, Save, CalendarDays } from 'lucide-react';
import { put } from '../../lib/api.js';
import { useInvalidate } from '../../lib/queries.js';
import { useToast } from '../../lib/toast.jsx';
import { Badge, Button, Card, CardHeader, Checkbox, ConfirmButton, Input, Select, Textarea } from '../../components/ui.jsx';
import { cn, formatDate } from '../../lib/utils.js';
import { KIND_META, KindIcon, fromDateInput, toDateInput, dueLabel } from './shared.jsx';

const newKey = () => Math.random().toString(36).slice(2, 10);
const TYPES = [
  ['pdf', 'PDF'],
  ['pptx', 'PPTX'],
  ['docx', 'DOCX'],
  ['link', 'Link (Drive, GitHub…)'],
];

const withKeys = (milestones) => milestones.map((m) => ({ ...m, _key: m._id || newKey(), description: m.description || '', due: toDateInput(m.dueAt), acceptedTypes: m.acceptedTypes || [], required: m.required !== false }));
const serialize = (list) => list.map(({ _key, due, dueAt: _d, ...m }) => ({ ...m, dueAt: fromDateInput(due), acceptedTypes: m.kind === 'meeting' ? [] : m.acceptedTypes }));
const byDate = (a, b) => (a.due || '9999').localeCompare(b.due || '9999');

const DEFAULT_TYPES = { submission: ['pdf', 'pptx', 'docx', 'link'], checkpoint: [], meeting: [] };

export default function TimelineTab({ project, projectKey }) {
  const toast = useToast();
  const qc = useQueryClient();
  const invalidate = useInvalidate();
  const [list, setList] = useState(() => withKeys(project.milestones));
  const [selected, setSelected] = useState(() => list[0]?._key || null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const loadedAt = useRef(project.updatedAt);

  useEffect(() => {
    if (loadedAt.current === project.updatedAt || dirty) return;
    loadedAt.current = project.updatedAt;
    setList(withKeys(project.milestones));
  }, [project, dirty]);

  useEffect(() => {
    if (!dirty) return;
    const h = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  const sorted = [...list].sort(byDate);
  const current = list.find((m) => m._key === selected) || null;
  const edit = (key, fn) => {
    setList((l) => l.map((m) => (m._key === key ? (() => { const x = structuredClone(m); fn(x); return x; })() : m)));
    setDirty(true);
  };

  function add() {
    const last = sorted[sorted.length - 1];
    const base = last?.due ? new Date(`${last.due}T12:00`) : new Date();
    base.setDate(base.getDate() + 14);
    const m = { _key: newKey(), title: '', description: '', kind: 'submission', due: toDateInput(base), acceptedTypes: DEFAULT_TYPES.submission, required: true };
    setList((l) => [...l, m]);
    setSelected(m._key);
    setDirty(true);
  }

  function remove(key) {
    setList((l) => l.filter((m) => m._key !== key));
    const idx = sorted.findIndex((m) => m._key === key);
    const next = sorted[idx + 1] || sorted[idx - 1];
    setSelected(next?._key || null);
    setDirty(true);
  }

  async function save() {
    const bad = list.find((m) => !m.title.trim() || !m.due);
    if (bad) {
      setSelected(bad._key);
      return toast.error('Every milestone needs a title and a due date');
    }
    const noTypes = list.find((m) => m.kind === 'submission' && !m.acceptedTypes.length);
    if (noTypes) {
      setSelected(noTypes._key);
      return toast.error(`"${noTypes.title}" needs at least one accepted file type`);
    }
    setSaving(true);
    try {
      const res = await put(`${projectKey}/milestones`, { milestones: serialize(list) });
      const keyOfSelected = list.findIndex((m) => m._key === selected);
      const fresh = withKeys(res.project.milestones);
      loadedAt.current = res.project.updatedAt;
      qc.setQueryData([projectKey], (d) => ({ ...d, project: res.project }));
      setList(fresh);
      // keep the same milestone selected: existing ones keep their _id, new ones are matched by title + date
      const prev = list[keyOfSelected];
      setSelected((prev?._id && fresh.find((m) => m._id === prev._id)?._key) || fresh.find((m) => prev && m.title === prev.title.trim() && m.due === prev.due)?._key || fresh[0]?._key || null);
      setDirty(false);
      invalidate('/api/projects');
      toast.success('Timeline saved');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="grid gap-5 lg:grid-cols-[300px_1fr]">
        <div className="space-y-3">
          <Card>
            <CardHeader title="Milestones" subtitle="In date order, as teams see them" />
            <ul className="divide-y divide-slate-100">
              {sorted.map((m, i) => (
                <li key={m._key}>
                  <button type="button" onClick={() => setSelected(m._key)} className={cn('flex w-full items-start gap-2.5 px-3 py-2.5 text-left', m._key === selected ? 'bg-indigo-50' : 'hover:bg-slate-50')}>
                    <span className="mt-0.5 w-5 shrink-0 text-right font-mono text-xs text-slate-400">{i + 1}</span>
                    <KindIcon kind={m.kind} className="mt-0.5 shrink-0 text-slate-400" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-slate-900">{m.title || 'Untitled milestone'}</span>
                      <span className="block text-xs text-slate-500">{m.due ? formatDate(`${m.due}T12:00`) : 'No date'} · {KIND_META[m.kind].label}{!m.required ? ' · optional' : ''}</span>
                    </span>
                  </button>
                </li>
              ))}
              {list.length === 0 && <li className="px-4 py-6 text-center text-sm text-slate-500">No milestones yet.</li>}
            </ul>
            <div className="border-t border-slate-100 p-3">
              <Button size="sm" variant="secondary" icon={Plus} className="w-full" onClick={add}>Add milestone</Button>
            </div>
          </Card>
          <div className="px-1 text-xs text-slate-500">Milestones sort themselves by due date. Work posted any time on the due date counts as on time.</div>
        </div>

        <div>
          {current ? (
            <MilestoneEditor key={current._key} m={current} index={sorted.findIndex((x) => x._key === current._key)} onChange={(fn) => edit(current._key, fn)} onDelete={() => remove(current._key)} />
          ) : (
            <Card className="p-10 text-center text-sm text-slate-500">Add a milestone to start building the timeline: a problem statement, a review PPT, a guide meeting, the final report.</Card>
          )}
        </div>
      </div>

      {dirty && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:pl-[calc(15rem+2rem)]">
            <span className="text-sm text-slate-600">You have unsaved timeline changes.</span>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => { setList(withKeys(project.milestones)); setDirty(false); }}>Discard</Button>
              <Button icon={Save} loading={saving} onClick={save}>Save timeline</Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function MilestoneEditor({ m, index, onChange, onDelete }) {
  const set = (k, v) => onChange((x) => (x[k] = v));
  const toggleType = (t, on) => onChange((x) => (x.acceptedTypes = on ? [...new Set([...x.acceptedTypes, t])] : x.acceptedTypes.filter((y) => y !== t)));
  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          Milestone {index + 1}
          {m._id ? null : <Badge tone="indigo">new</Badge>}
        </h2>
        <ConfirmButton label="Delete milestone" confirmLabel="Delete it" onConfirm={onDelete} icon={Trash2} size="xs" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Title" wrapperClassName="sm:col-span-2" value={m.title} onChange={(e) => set('title', e.target.value)} placeholder="e.g. Review 1 PPT" />
        <Select label="Kind" value={m.kind} onChange={(e) => onChange((x) => { x.kind = e.target.value; x.acceptedTypes = DEFAULT_TYPES[e.target.value]; })}>
          <option value="submission">Submission: files or a link</option>
          <option value="checkpoint">Checkpoint: a written progress update</option>
          <option value="meeting">Meeting: a review or guide meeting</option>
        </Select>
        <Input label="Due date" type="date" value={m.due} onChange={(e) => set('due', e.target.value)} hint={m.due ? dueLabel(fromDateInput(m.due)) : 'Pick a date'} />
        <Textarea label="Instructions" wrapperClassName="sm:col-span-2" rows={3} value={m.description} onChange={(e) => set('description', e.target.value)} placeholder="What teams should hand in, the format, what you will look for." />
      </div>

      {m.kind !== 'meeting' ? (
        <div className="mt-5 rounded-lg bg-slate-50 p-4">
          <div className="text-sm font-medium text-slate-700">Accepted {m.kind === 'checkpoint' ? 'attachments (optional)' : 'file types'}</div>
          <p className="mb-3 text-xs text-slate-500">{m.kind === 'checkpoint' ? 'Leave all unticked to accept any file or link alongside the written update.' : 'Teams can only attach what you tick here.'}</p>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {TYPES.map(([t, label]) => <Checkbox key={t} label={label} checked={m.acceptedTypes.includes(t)} onChange={(e) => toggleType(t, e.target.checked)} />)}
          </div>
        </div>
      ) : (
        <div className="mt-5 flex items-start gap-2 rounded-lg bg-violet-50 p-4 text-xs text-violet-900">
          <CalendarDays className="h-4 w-4 shrink-0" />
          Schedule the actual meeting (date, time, room or link) from the Meetings tab and link it to this milestone. Until then teams see it as not scheduled.
        </div>
      )}

      <div className="mt-4">
        <Checkbox label="Required: counts toward each team's progress" checked={m.required} onChange={(e) => set('required', e.target.checked)} />
      </div>
    </Card>
  );
}
