import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, ArrowUp, ArrowDown, Eye, BarChart3, Upload, ClipboardPaste, Save, HelpCircle, Link as LinkIcon, FileText, ChevronDown, ChevronRight, Globe } from 'lucide-react';
import { useGet, useInvalidate } from '../../lib/queries.js';
import { patch, post, put, del } from '../../lib/api.js';
import { useToast } from '../../lib/toast.jsx';
import { Badge, Button, Card, CardHeader, Checkbox, ConfirmButton, ErrorState, IconButton, Input, Modal, PageHeader, PageLoader, Select, Textarea, statusTone } from '../../components/ui.jsx';
import { RESOURCE_META } from '../../components/Resources.jsx';
import { cn, yearLabel, plural } from '../../lib/utils.js';

const newKey = () => Math.random().toString(36).slice(2, 10);
const withKeys = (stages) =>
  stages.map((s) => ({
    ...s,
    _key: s._id || newKey(),
    code: s.code || '',
    groupLabel: s.groupLabel || '',
    description: s.description || '',
    substages: (s.substages || []).map((ss) => ({ ...ss, _key: ss._id || newKey(), description: ss.description || '', difficulty: ss.difficulty || '', optional: !!ss.optional, resources: (ss.resources || []).map((r) => ({ ...r, _key: r._id || newKey() })) })),
    quiz: s.quiz && s.quiz.questions?.length ? { title: s.quiz.title || '', questions: s.quiz.questions.map((q) => ({ ...q, _key: q._id || newKey(), explanation: q.explanation || '' })) } : null,
  }));

const serialize = (stages) =>
  stages.map(({ _key, quiz, substages, ...s }) => ({
    ...s,
    substages: substages.map(({ _key: _k, resources, ...ss }) => ({ ...ss, difficulty: ss.difficulty || null, resources: resources.map(({ _key: _r, ...r }) => ({ ...r, fileId: r.fileId || null })) })),
    quiz: quiz && quiz.questions.length ? { title: quiz.title, questions: quiz.questions.map(({ _key: _q, ...q }) => q) } : null,
  }));

const pickMeta = (c) => ({ title: c.title, subject: c.subject || '', targetYear: c.targetYear || 0, description: c.description || '' });
const move = (arr, i, dir) => {
  const j = i + dir;
  if (j < 0 || j >= arr.length) return;
  [arr[i], arr[j]] = [arr[j], arr[i]];
};

export default function CourseEditor() {
  const { id } = useParams();
  const key = `/api/courses/${id}`;
  const navigate = useNavigate();
  const toast = useToast();
  const qc = useQueryClient();
  const invalidate = useInvalidate();
  const { data, isLoading, error, refetch } = useGet(key);
  const [meta, setMeta] = useState(null);
  const [stages, setStages] = useState(null);
  const [selected, setSelected] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(true);
  const loadedFor = useRef(null);

  useEffect(() => {
    if (data?.course && loadedFor.current !== data.course._id) {
      loadedFor.current = data.course._id;
      setMeta(pickMeta(data.course));
      setStages(withKeys(data.course.stages));
      setDetailsOpen(data.course.stages.length === 0);
    }
  }, [data]);

  useEffect(() => {
    if (!dirty) return;
    const h = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  const edit = (fn) => {
    setStages((s) => {
      const next = structuredClone(s);
      fn(next);
      return next;
    });
    setDirty(true);
  };
  const editMeta = (k, v) => {
    setMeta((m) => ({ ...m, [k]: v }));
    setDirty(true);
  };

  async function save() {
    if (!meta.title.trim()) return toast.error('The course needs a title');
    setSaving(true);
    try {
      const metaChanged = JSON.stringify(meta) !== JSON.stringify(pickMeta(data.course));
      if (metaChanged) await patch(key, meta);
      const res = await put(`${key}/structure`, { stages: serialize(stages) });
      qc.setQueryData([key], (d) => ({ ...d, course: res.course }));
      setStages(withKeys(res.course.stages));
      setDirty(false);
      invalidate('/api/teacher', '/api/courses');
      toast.success(res.recomputed ? `Saved. Progress recomputed for ${plural(res.recomputed, 'student')}.` : 'Saved');
      return true;
    } catch (err) {
      toast.error(err.message);
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function setStatus(action) {
    if (dirty && !(await save())) return;
    try {
      const res = await post(`${key}/${action}`);
      qc.setQueryData([key], (d) => ({ ...d, course: res.course }));
      invalidate('/api/teacher', '/api/courses');
      toast.success(action === 'publish' ? 'Published. Students can now enrol.' : action === 'unpublish' ? 'Moved back to draft.' : 'Archived.');
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function remove() {
    try {
      await del(key);
      invalidate('/api/teacher', '/api/courses');
      toast.info('Course deleted');
      navigate('/teach');
    } catch (err) {
      toast.error(err.message);
    }
  }

  if (isLoading || !stages) return <PageLoader />;
  if (error) return <ErrorState error={error} retry={refetch} />;
  if (!data.canEdit) return <ErrorState error={{ message: 'Only the course owner or an admin can edit this course.' }} />;
  const course = data.course;
  const stage = stages[selected];

  return (
    <div className="pb-24">
      <PageHeader
        back={{ to: '/teach', label: 'My courses' }}
        title={meta.title || 'Untitled course'}
        subtitle={<span className="inline-flex flex-wrap items-center gap-2"><Badge tone={statusTone[course.status]}>{course.status}</Badge><span>{data.stats.enrolled} enrolled · {stages.length} modules</span></span>}
        actions={
          <>
            <Button variant="secondary" size="sm" icon={Eye} to={`/courses/${id}`}>Preview</Button>
            <Button variant="secondary" size="sm" icon={BarChart3} to={`/teach/courses/${id}/analytics`}>Analytics</Button>
            {course.status === 'published' ? (
              <Button variant="secondary" size="sm" onClick={() => setStatus('unpublish')}>Unpublish</Button>
            ) : (
              <Button variant="success" size="sm" icon={Globe} onClick={() => setStatus('publish')}>Publish</Button>
            )}
          </>
        }
      />

      <Card className="mb-5">
        <button type="button" onClick={() => setDetailsOpen((o) => !o)} className="flex w-full items-center justify-between px-5 py-3 text-left">
          <span className="text-sm font-semibold text-slate-900">Course details</span>
          {detailsOpen ? <ChevronDown className="h-4 w-4 text-slate-400" /> : <ChevronRight className="h-4 w-4 text-slate-400" />}
        </button>
        {detailsOpen && (
          <div className="grid gap-4 border-t border-slate-100 p-5 sm:grid-cols-2">
            <Input label="Title" value={meta.title} onChange={(e) => editMeta('title', e.target.value)} />
            <div className="grid grid-cols-2 gap-4">
              <Input label="Subject code" value={meta.subject} onChange={(e) => editMeta('subject', e.target.value)} placeholder="BCS303" />
              <Select label="Target year" value={meta.targetYear} onChange={(e) => editMeta('targetYear', Number(e.target.value))}>
                <option value={0}>All years</option>
                {[1, 2, 3, 4].map((y) => <option key={y} value={y}>{yearLabel(y)}</option>)}
              </Select>
            </div>
            <Textarea label="Description" wrapperClassName="sm:col-span-2" value={meta.description} onChange={(e) => editMeta('description', e.target.value)} />
          </div>
        )}
      </Card>

      <div className="grid gap-5 lg:grid-cols-[280px_1fr]">
        <div className="space-y-3">
          <Card>
            <CardHeader title="Modules" subtitle="In the order students see them" />
            <ul className="divide-y divide-slate-100">
              {stages.map((s, i) => (
                <li key={s._key} className={cn('group flex items-center gap-2 px-3 py-2', i === selected ? 'bg-indigo-50' : 'hover:bg-slate-50')}>
                  <button type="button" onClick={() => setSelected(i)} className="min-w-0 flex-1 text-left">
                    <div className="truncate text-sm font-medium text-slate-900"><span className="mr-1.5 font-mono text-xs text-slate-400">{s.code || i + 1}</span>{s.title || 'Untitled module'}</div>
                    <div className="text-xs text-slate-500">{s.substages.length} topics{s.quiz ? ` · quiz (${s.quiz.questions.length})` : ''}</div>
                  </button>
                  <div className="flex shrink-0 opacity-0 group-hover:opacity-100">
                    <IconButton size="sm" icon={ArrowUp} label="Move up" disabled={i === 0} onClick={() => { edit((st) => move(st, i, -1)); setSelected(i - 1); }} />
                    <IconButton size="sm" icon={ArrowDown} label="Move down" disabled={i === stages.length - 1} onClick={() => { edit((st) => move(st, i, 1)); setSelected(i + 1); }} />
                  </div>
                </li>
              ))}
              {stages.length === 0 && <li className="px-4 py-6 text-center text-sm text-slate-500">No modules yet.</li>}
            </ul>
            <div className="flex gap-2 border-t border-slate-100 p-3">
              <Button size="sm" variant="secondary" icon={Plus} className="flex-1" onClick={() => { edit((st) => st.push({ _key: newKey(), code: `M${st.length + 1}`, title: '', groupLabel: '', description: '', substages: [], quiz: null })); setSelected(stages.length); }}>Add module</Button>
              <Button size="sm" variant="secondary" icon={ClipboardPaste} onClick={() => setImportOpen(true)}>Import</Button>
            </div>
          </Card>
          <div className="px-1 text-xs text-slate-500">Tip: paste a syllabus with <b>Import</b>. Lines like <code className="rounded bg-slate-100 px-1">M1: Title</code> become modules and indented or bulleted lines become topics.</div>
          <div className="pt-2"><ConfirmButton label="Delete course" confirmLabel="Delete course and all progress" onConfirm={remove} icon={Trash2} /></div>
        </div>

        <div>
          {stage ? (
            <StageEditor key={stage._key} stage={stage} index={selected} total={stages.length} onChange={(fn) => edit((st) => fn(st[selected]))} onDelete={() => { edit((st) => st.splice(selected, 1)); setSelected(Math.max(0, selected - 1)); }} />
          ) : (
            <Card className="p-10 text-center text-sm text-slate-500">Add a module to start building the course.</Card>
          )}
        </div>
      </div>

      {dirty && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:pl-[calc(15rem+2rem)]">
            <span className="text-sm text-slate-600">You have unsaved changes.</span>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => { setMeta(pickMeta(course)); setStages(withKeys(course.stages)); setDirty(false); }}>Discard</Button>
              <Button icon={Save} loading={saving} onClick={save}>Save changes</Button>
            </div>
          </div>
        </div>
      )}

      <ImportModal open={importOpen} onClose={() => setImportOpen(false)} courseKey={key} onImport={(newStages) => { edit((st) => st.push(...withKeys(newStages))); setSelected(stages.length); setImportOpen(false); }} />
    </div>
  );
}

function StageEditor({ stage, index, onChange, onDelete }) {
  const set = (k, v) => onChange((s) => (s[k] = v));
  const toast = useToast();
  const [uploading, setUploading] = useState(null);

  async function uploadPdf(file, ssi) {
    if (!file) return;
    setUploading(ssi);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await post('/api/files', fd);
      onChange((s) => s.substages[ssi].resources.push({ _key: newKey(), type: 'pdf', title: res.name.replace(/\.pdf$/i, ''), url: res.url, fileId: res.id }));
      toast.success('PDF uploaded');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setUploading(null);
    }
  }

  return (
    <div className="space-y-4">
      <Card className="p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Module {index + 1}</h2>
          <ConfirmButton label="Delete module" confirmLabel="Delete module and its topics" onConfirm={onDelete} icon={Trash2} size="xs" />
        </div>
        <div className="grid gap-4 sm:grid-cols-[6rem_1fr]">
          <Input label="Code" value={stage.code} onChange={(e) => set('code', e.target.value)} placeholder="M1" className="font-mono" />
          <Input label="Title" value={stage.title} onChange={(e) => set('title', e.target.value)} placeholder="e.g. Process Synchronisation" />
          <Input label="Group label" wrapperClassName="sm:col-span-2" value={stage.groupLabel} onChange={(e) => set('groupLabel', e.target.value)} placeholder="Optional, e.g. Part 1 · Foundations" />
          <Textarea label="Description" wrapperClassName="sm:col-span-2" rows={2} value={stage.description} onChange={(e) => set('description', e.target.value)} placeholder="What this module covers, in a sentence or two." />
        </div>
      </Card>

      <Card>
        <CardHeader title="Topics" subtitle="Each topic is one thing to learn, with links or PDFs to learn it from" action={<Button size="sm" variant="secondary" icon={Plus} onClick={() => onChange((s) => s.substages.push({ _key: newKey(), title: '', description: '', difficulty: '', optional: false, resources: [] }))}>Add topic</Button>} />
        {stage.substages.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-slate-500">No topics yet. Add one, or import a pasted list.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {stage.substages.map((ss, i) => (
              <SubstageRow key={ss._key} ss={ss} index={i} total={stage.substages.length} uploading={uploading === i} onUpload={(file) => uploadPdf(file, i)} onChange={(fn) => onChange((s) => fn(s.substages[i]))} onMove={(dir) => onChange((s) => move(s.substages, i, dir))} onDelete={() => onChange((s) => s.substages.splice(i, 1))} />
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <CardHeader
          title="Module quiz"
          subtitle="Optional. Students must attempt it to complete the module; any score counts."
          action={
            <Checkbox label="This module has a quiz" checked={!!stage.quiz} onChange={(e) => set('quiz', e.target.checked ? { title: `${stage.title || 'Module'} self-check`, questions: [{ _key: newKey(), text: '', options: ['', ''], correctIndex: 0, explanation: '' }] } : null)} />
          }
        />
        {stage.quiz && (
          <div className="space-y-4 p-5">
            <Input label="Quiz title" value={stage.quiz.title} onChange={(e) => onChange((s) => (s.quiz.title = e.target.value))} />
            {stage.quiz.questions.map((q, qi) => (
              <QuestionEditor key={q._key} q={q} index={qi} onChange={(fn) => onChange((s) => fn(s.quiz.questions[qi]))} onDelete={() => onChange((s) => s.quiz.questions.splice(qi, 1))} />
            ))}
            <Button size="sm" variant="secondary" icon={Plus} onClick={() => onChange((s) => s.quiz.questions.push({ _key: newKey(), text: '', options: ['', ''], correctIndex: 0, explanation: '' }))}>Add question</Button>
          </div>
        )}
      </Card>
    </div>
  );
}

function SubstageRow({ ss, index, total, onChange, onMove, onDelete, onUpload, uploading }) {
  const [open, setOpen] = useState(!ss.title);
  const fileRef = useRef(null);
  return (
    <li className="px-4 py-3">
      <div className="flex items-start gap-2">
        <span className="mt-2 w-6 shrink-0 text-right font-mono text-xs text-slate-400">{index + 1}</span>
        <div className="min-w-0 flex-1 space-y-3">
          <div className="flex gap-2">
            <Input wrapperClassName="flex-1" placeholder="Topic title" value={ss.title} onChange={(e) => onChange((s) => (s.title = e.target.value))} />
            <Select className="w-28" value={ss.difficulty} onChange={(e) => onChange((s) => (s.difficulty = e.target.value))}>
              <option value="">No level</option>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </Select>
          </div>
          {open && (
            <>
              <Textarea rows={2} placeholder="Notes for the student (optional)" value={ss.description} onChange={(e) => onChange((s) => (s.description = e.target.value))} />
              <div className="space-y-2">
                {ss.resources.map((r, ri) => (
                  <div key={r._key} className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                    <Select className="w-28" value={r.type} onChange={(e) => onChange((s) => (s.resources[ri].type = e.target.value))}>
                      {Object.entries(RESOURCE_META).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}
                    </Select>
                    <Input wrapperClassName="w-full sm:w-48" placeholder="Label" value={r.title} onChange={(e) => onChange((s) => (s.resources[ri].title = e.target.value))} />
                    {r.fileId ? (
                      <span className="inline-flex h-9 flex-1 items-center gap-1.5 truncate rounded-lg bg-amber-50 px-3 text-xs text-amber-800 ring-1 ring-inset ring-amber-200"><FileText className="h-3.5 w-3.5" /> uploaded PDF</span>
                    ) : (
                      <Input wrapperClassName="flex-1" placeholder="https://…" value={r.url} onChange={(e) => onChange((s) => (s.resources[ri].url = e.target.value))} />
                    )}
                    <IconButton icon={Trash2} label="Remove resource" onClick={() => onChange((s) => s.resources.splice(ri, 1))} />
                  </div>
                ))}
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="xs" variant="secondary" icon={LinkIcon} onClick={() => onChange((s) => s.resources.push({ _key: newKey(), type: 'link', title: '', url: '' }))}>Add link</Button>
                  <Button size="xs" variant="secondary" icon={Upload} loading={uploading} onClick={() => fileRef.current?.click()}>Upload PDF</Button>
                  <input ref={fileRef} type="file" accept="application/pdf,.pdf" className="hidden" onChange={(e) => { onUpload(e.target.files?.[0]); e.target.value = ''; }} />
                  <Checkbox label="Optional topic" className="ml-auto" checked={ss.optional} onChange={(e) => onChange((s) => (s.optional = e.target.checked))} />
                </div>
              </div>
            </>
          )}
          {!open && (ss.resources.length > 0 || ss.description) && (
            <div className="text-xs text-slate-500">{ss.resources.length ? plural(ss.resources.length, 'resource') : ''}{ss.description ? ' · has notes' : ''}{ss.optional ? ' · optional' : ''}</div>
          )}
        </div>
        <div className="flex shrink-0 flex-col sm:flex-row">
          <IconButton size="sm" icon={open ? ChevronDown : ChevronRight} label={open ? 'Collapse' : 'Expand'} onClick={() => setOpen((o) => !o)} />
          <IconButton size="sm" icon={ArrowUp} label="Move up" disabled={index === 0} onClick={() => onMove(-1)} />
          <IconButton size="sm" icon={ArrowDown} label="Move down" disabled={index === total - 1} onClick={() => onMove(1)} />
          <IconButton size="sm" icon={Trash2} label="Delete topic" onClick={onDelete} className="hover:text-rose-600" />
        </div>
      </div>
    </li>
  );
}

function QuestionEditor({ q, index, onChange, onDelete }) {
  return (
    <div className="rounded-lg border border-slate-200 p-4">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Question {index + 1}</span>
        <IconButton size="sm" icon={Trash2} label="Delete question" onClick={onDelete} className="hover:text-rose-600" />
      </div>
      <Textarea rows={2} placeholder="Question text" value={q.text} onChange={(e) => onChange((x) => (x.text = e.target.value))} />
      <div className="mt-3 space-y-2">
        {q.options.map((opt, oi) => (
          <div key={oi} className="flex items-center gap-2">
            <input type="radio" name={`correct-${q._key}`} checked={q.correctIndex === oi} onChange={() => onChange((x) => (x.correctIndex = oi))} title="Mark as the correct answer" className="h-4 w-4 text-emerald-600 focus:ring-emerald-500" />
            <Input wrapperClassName="flex-1" placeholder={`Option ${oi + 1}`} value={opt} onChange={(e) => onChange((x) => (x.options[oi] = e.target.value))} className={cn(q.correctIndex === oi && 'ring-emerald-400')} />
            <IconButton size="sm" icon={Trash2} label="Remove option" disabled={q.options.length <= 2} onClick={() => onChange((x) => { x.options.splice(oi, 1); if (x.correctIndex >= x.options.length) x.correctIndex = 0; })} />
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button size="xs" variant="secondary" icon={Plus} disabled={q.options.length >= 6} onClick={() => onChange((x) => x.options.push(''))}>Add option</Button>
        <span className="text-xs text-slate-500">Select the radio next to the correct option.</span>
      </div>
      <Input wrapperClassName="mt-3" placeholder="Explanation shown after answering (optional)" value={q.explanation} onChange={(e) => onChange((x) => (x.explanation = e.target.value))} />
    </div>
  );
}

function ImportModal({ open, onClose, courseKey, onImport }) {
  const [text, setText] = useState('');
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  useEffect(() => {
    if (!open) return;
    if (!text.trim()) return setPreview(null);
    const t = setTimeout(() => {
      post(`${courseKey}/preview-import`, { text }).then((d) => setPreview(d.stages)).catch(() => setPreview(null));
    }, 300);
    return () => clearTimeout(t);
  }, [text, open, courseKey]);
  const counts = useMemo(() => (preview ? { stages: preview.length, subs: preview.reduce((n, s) => n + s.substages.length, 0) } : null), [preview]);
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Import from pasted text"
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={busy} disabled={!preview?.length} onClick={() => { setBusy(true); onImport(preview); setText(''); setPreview(null); setBusy(false); toast.success(`Added ${plural(preview.length, 'module')}. Save when you are done.`); }}>
            Add {counts ? `${counts.stages} modules, ${counts.subs} topics` : ''}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <Textarea rows={14} className="font-mono text-xs" placeholder={'M1: Introduction\n- What an OS does https://example.com/ch1.pdf\n- Processes and threads\nM2: Scheduling\n  Round robin\n  MLFQ'} value={text} onChange={(e) => setText(e.target.value)} />
          <p className="mt-2 text-xs text-slate-500">Un-indented lines start a module. Indented or bulleted lines are topics. A URL on a line becomes a resource. A flat list with no indentation becomes one module.</p>
        </div>
        <div className="max-h-80 overflow-y-auto rounded-lg bg-slate-50 p-3 text-sm">
          {!preview?.length ? (
            <p className="text-slate-400">Preview appears here.</p>
          ) : (
            preview.map((s, i) => (
              <div key={i} className="mb-3">
                <div className="font-medium text-slate-900"><span className="mr-1.5 font-mono text-xs text-slate-400">{s.code || i + 1}</span>{s.title}</div>
                <ul className="ml-4 mt-1 list-disc text-xs text-slate-600">
                  {s.substages.map((ss, j) => <li key={j}>{ss.title}{ss.resources?.length ? <span className="text-indigo-600"> · link</span> : null}</li>)}
                </ul>
              </div>
            ))
          )}
        </div>
      </div>
    </Modal>
  );
}
