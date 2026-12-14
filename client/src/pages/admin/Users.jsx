import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, UserPlus, Upload, KeyRound, Pencil, Ban, CheckCircle2, Copy, Download, Trash2 } from 'lucide-react';
import { useGet, useInvalidate } from '../../lib/queries.js';
import { post, patch, del } from '../../lib/api.js';
import { useAuth } from '../../lib/auth.jsx';
import { useToast } from '../../lib/toast.jsx';
import { Avatar, Badge, Button, Card, ConfirmButton, ErrorState, IconButton, Input, Modal, PageHeader, PageLoader, Select, Table, Tabs, Td, Th, Textarea } from '../../components/ui.jsx';
import { cn, timeAgo, yearLabel } from '../../lib/utils.js';

const roleTone = { admin: 'rose', teacher: 'violet', student: 'indigo' };

function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export default function AdminUsers() {
  const { user: me } = useAuth();
  const toast = useToast();
  const invalidate = useInvalidate();
  const [params, setParams] = useSearchParams();
  const [role, setRole] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const dq = useDebounced(q);
  const [modal, setModal] = useState(params.get('new') ? 'new' : params.get('import') ? 'import' : null);
  const [editing, setEditing] = useState(null);
  const [credentials, setCredentials] = useState(null);

  useEffect(() => {
    if (params.get('new') || params.get('import')) setParams({}, { replace: true });
  }, [params, setParams]);

  const path = `/api/users?${new URLSearchParams({ ...(role && { role }), ...(dq && { q: dq }), page }).toString()}`;
  const { data, isLoading, error, refetch } = useGet(path, { placeholderData: (prev) => prev });

  async function act(fn, okMsg) {
    try {
      const res = await fn();
      invalidate('/api/users', '/api/admin');
      if (okMsg) toast.success(okMsg);
      return res;
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <div>
      <PageHeader title="Users" subtitle="Create accounts for students and teachers. There is no public sign-up." actions={<><Button variant="secondary" icon={Upload} onClick={() => setModal('import')}>Import CSV</Button><Button icon={UserPlus} onClick={() => setModal('new')}>Add user</Button></>} />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input placeholder="Search name, email or roll number" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} className="pl-9" />
        </div>
        <Tabs value={role} onChange={(v) => { setRole(v); setPage(1); }} tabs={[{ value: '', label: 'All' }, { value: 'student', label: 'Students' }, { value: 'teacher', label: 'Teachers' }, { value: 'admin', label: 'Admins' }]} className="sm:w-auto" />
      </div>

      {isLoading ? (
        <PageLoader />
      ) : error ? (
        <ErrorState error={error} retry={refetch} />
      ) : (
        <Card>
          <Table>
            <thead className="border-b border-slate-100 bg-slate-50/60">
              <tr>
                <Th>User</Th>
                <Th>Role</Th>
                <Th>Year / Section</Th>
                <Th>Roll no</Th>
                <Th>Last active</Th>
                <Th className="text-right">Actions</Th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.users.map((u) => (
                <tr key={u.id} className={cn(!u.active && 'opacity-60')}>
                  <Td>
                    <div className="flex items-center gap-2.5">
                      <Avatar name={u.name} size="sm" tone={roleTone[u.role]} />
                      <div className="min-w-0">
                        <div className="truncate font-medium text-slate-900">{u.name}{u.id === me.id && <span className="ml-1.5 text-xs font-normal text-slate-400">you</span>}{!u.active && <Badge className="ml-2" tone="slate">inactive</Badge>}{u.mustChangePassword && u.active && <Badge className="ml-2" tone="amber">temp password</Badge>}</div>
                        <div className="truncate text-xs text-slate-500">{u.email}</div>
                      </div>
                    </div>
                  </Td>
                  <Td><Badge tone={roleTone[u.role]}>{u.role}</Badge></Td>
                  <Td className="text-slate-600">{u.role === 'student' ? `${u.year ? yearLabel(u.year) : '—'}${u.section ? ` · ${u.section}` : ''}` : '—'}</Td>
                  <Td className="font-mono text-xs text-slate-600">{u.rollNo || '—'}</Td>
                  <Td className="text-slate-500">{timeAgo(u.lastActiveAt)}</Td>
                  <Td>
                    <div className="flex justify-end gap-0.5">
                      <IconButton icon={Pencil} label="Edit" onClick={() => setEditing(u)} />
                      <IconButton icon={KeyRound} label="Reset password" onClick={async () => { const r = await act(() => post(`/api/users/${u.id}/reset-password`)); if (r) setCredentials({ title: 'Password reset', rows: [{ name: u.name, email: u.email, tempPassword: r.tempPassword }] }); }} />
                      {u.id !== me.id && (
                        <IconButton icon={u.active ? Ban : CheckCircle2} label={u.active ? 'Deactivate' : 'Reactivate'} onClick={() => act(() => patch(`/api/users/${u.id}`, { active: !u.active }), u.active ? 'Account deactivated' : 'Account reactivated')} />
                      )}
                      {u.id !== me.id && <ConfirmButton size="xs" label="" icon={Trash2} confirmLabel="Delete" onConfirm={() => act(() => del(`/api/users/${u.id}`), 'User deleted')} className="px-2" aria-label="Delete user" />}
                    </div>
                  </Td>
                </tr>
              ))}
              {data.users.length === 0 && <tr><td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">No users match.</td></tr>}
            </tbody>
          </Table>
          {data.pages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-100 px-4 py-2.5 text-sm text-slate-600">
              <span>{data.total} users</span>
              <div className="flex gap-1">
                <Button size="xs" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
                <span className="px-2 py-1 text-xs">Page {page} of {data.pages}</span>
                <Button size="xs" variant="secondary" disabled={page >= data.pages} onClick={() => setPage((p) => p + 1)}>Next</Button>
              </div>
            </div>
          )}
        </Card>
      )}

      <UserFormModal open={modal === 'new'} onClose={() => setModal(null)} onSaved={(r) => { setModal(null); setCredentials({ title: 'Account created', rows: [{ name: r.user.name, email: r.user.email, tempPassword: r.tempPassword }] }); }} />
      <UserFormModal open={!!editing} user={editing} onClose={() => setEditing(null)} onSaved={() => setEditing(null)} />
      <ImportModal open={modal === 'import'} onClose={() => setModal(null)} onDone={(res) => { setModal(null); if (res.created.length) setCredentials({ title: `Imported ${res.created.length} users`, rows: res.created, skipped: res.skipped }); else toast.error(`Nothing imported. ${res.skipped[0]?.error || ''}`); }} />
      <CredentialsModal data={credentials} onClose={() => setCredentials(null)} />
    </div>
  );
}

function UserFormModal({ open, user, onClose, onSaved }) {
  const toast = useToast();
  const invalidate = useInvalidate();
  const blank = { name: '', email: '', role: 'student', year: '', section: '', rollNo: '', password: '' };
  const [form, setForm] = useState(blank);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) setForm(user ? { name: user.name, email: user.email, role: user.role, year: user.year || '', section: user.section || '', rollNo: user.rollNo || '', password: '' } : blank);
  }, [open, user]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const isStudent = form.role === 'student';

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = { name: form.name, role: form.role, year: isStudent && form.year ? Number(form.year) : null, section: isStudent ? form.section || null : null, rollNo: form.rollNo || null };
      let res;
      if (user) res = await patch(`/api/users/${user.id}`, payload);
      else res = await post('/api/users', { ...payload, email: form.email, ...(form.password && { password: form.password }) });
      invalidate('/api/users', '/api/admin');
      toast.success(user ? 'User updated' : 'User created');
      onSaved(res);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={user ? `Edit ${user.name}` : 'Add user'} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="user-form" loading={busy}>{user ? 'Save' : 'Create account'}</Button></>}>
      <form id="user-form" onSubmit={submit} className="space-y-4">
        <Input label="Full name" required autoFocus value={form.name} onChange={set('name')} />
        <Input label="Email" type="email" required disabled={!!user} value={form.email} onChange={set('email')} hint={user ? 'Email cannot be changed.' : 'Used to sign in.'} />
        <Select label="Role" value={form.role} onChange={set('role')}>
          <option value="student">Student</option>
          <option value="teacher">Teacher</option>
          <option value="admin">Admin</option>
        </Select>
        {isStudent && (
          <div className="grid grid-cols-3 gap-3">
            <Select label="Year" value={form.year} onChange={set('year')}>
              <option value="">—</option>
              {[1, 2, 3, 4].map((y) => <option key={y} value={y}>{yearLabel(y)}</option>)}
            </Select>
            <Input label="Section" placeholder="A" maxLength={10} value={form.section} onChange={set('section')} />
            <Input label="Roll no" placeholder="CS23A01" value={form.rollNo} onChange={set('rollNo')} />
          </div>
        )}
        {!user && <Input label="Temporary password" type="text" placeholder="Leave blank to generate one" value={form.password} onChange={set('password')} hint="The user must change it at first sign-in either way." />}
      </form>
    </Modal>
  );
}

function ImportModal({ open, onClose, onDone }) {
  const toast = useToast();
  const invalidate = useInvalidate();
  const [csv, setCsv] = useState('');
  const [defaultRole, setDefaultRole] = useState('student');
  const [busy, setBusy] = useState(false);
  const rows = useMemo(() => csv.split(/\r?\n/).filter((l) => l.trim()).length - 1, [csv]);
  async function submit() {
    setBusy(true);
    try {
      const res = await post('/api/users/import', { csv, defaultRole });
      invalidate('/api/users', '/api/admin');
      setCsv('');
      onDone(res);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal open={open} onClose={onClose} title="Import users from CSV" size="lg" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={rows < 1} onClick={submit}>Import {rows > 0 ? `${rows} rows` : ''}</Button></>}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg bg-white px-3 text-sm font-medium text-slate-700 shadow-sm ring-1 ring-inset ring-slate-300 hover:bg-slate-50">
            <Upload className="h-4 w-4" /> Choose .csv file
            <input type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) f.text().then(setCsv); e.target.value = ''; }} />
          </label>
          <Select label="Role for rows without one" value={defaultRole} onChange={(e) => setDefaultRole(e.target.value)} wrapperClassName="w-56">
            <option value="student">Student</option>
            <option value="teacher">Teacher</option>
          </Select>
        </div>
        <Textarea rows={10} className="font-mono text-xs" placeholder={'name,email,role,year,section,rollNo\nAarav Sharma,aarav@college.edu,student,3,A,CS23A01'} value={csv} onChange={(e) => setCsv(e.target.value)} />
        <p className="text-xs text-slate-500">Header row required. Columns: name, email (required), role, year, section, rollNo, password. Duplicate emails are skipped and reported.</p>
      </div>
    </Modal>
  );
}

function CredentialsModal({ data, onClose }) {
  const toast = useToast();
  if (!data) return null;
  const text = data.rows.map((r) => `${r.name}\t${r.email}\t${r.tempPassword}`).join('\n');
  const csv = 'name,email,temporary_password\n' + data.rows.map((r) => `"${r.name}",${r.email},${r.tempPassword}`).join('\n');
  return (
    <Modal
      open
      onClose={onClose}
      title={data.title}
      size={data.rows.length > 1 ? 'lg' : 'md'}
      footer={
        <>
          <Button variant="secondary" icon={Copy} onClick={() => navigator.clipboard.writeText(text).then(() => toast.success('Copied'))}>Copy</Button>
          {data.rows.length > 1 && <Button variant="secondary" icon={Download} onClick={() => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'credentials.csv'; a.click(); }}>Download CSV</Button>}
          <Button onClick={onClose}>Done</Button>
        </>
      }
    >
      <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Temporary passwords are shown once. Share them with the users now; they will be asked to change them at first sign-in.</p>
      <Table>
        <thead><tr><Th>Name</Th><Th>Email</Th><Th>Temporary password</Th></tr></thead>
        <tbody className="divide-y divide-slate-100">
          {data.rows.map((r) => (
            <tr key={r.email}><Td>{r.name}</Td><Td className="text-slate-600">{r.email}</Td><Td><code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-sm">{r.tempPassword}</code></Td></tr>
          ))}
        </tbody>
      </Table>
      {data.skipped?.length > 0 && (
        <div className="mt-4">
          <div className="text-sm font-medium text-rose-700">Skipped {data.skipped.length} rows</div>
          <ul className="mt-1 space-y-0.5 text-xs text-slate-600">{data.skipped.map((s, i) => <li key={i}>Row {s.row}{s.email ? ` (${s.email})` : ''}: {s.error}</li>)}</ul>
        </div>
      )}
    </Modal>
  );
}
