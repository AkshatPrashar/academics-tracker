import { useState } from 'react';
import { api, tokenStore } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useToast } from '../lib/toast.jsx';
import { Avatar, Badge, Button, Card, CardHeader, Input, PageHeader } from '../components/ui.jsx';
import { yearLabel, formatDate } from '../lib/utils.js';

export default function Profile() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const d = await api('/api/auth/change-password', { method: 'POST', body: { currentPassword: current, newPassword: next } });
      tokenStore.set(d.token);
      setUser(d.user);
      setCurrent('');
      setNext('');
      toast.success('Password updated');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-2xl">
      <PageHeader title="Your profile" />
      <Card className="mb-6 flex items-center gap-4 p-5">
        <Avatar name={user.name} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="text-lg font-semibold text-slate-900">{user.name}</div>
          <div className="text-sm text-slate-500">{user.email}</div>
          <div className="mt-2 flex flex-wrap gap-2">
            <Badge tone="indigo">{user.role}</Badge>
            {user.role === 'student' && <Badge>{yearLabel(user.year)}{user.section ? ` · Section ${user.section}` : ''}</Badge>}
            {user.rollNo && <Badge>{user.rollNo}</Badge>}
          </div>
        </div>
        <div className="hidden text-right text-xs text-slate-500 sm:block">Member since<br />{formatDate(user.createdAt)}</div>
      </Card>
      <Card>
        <CardHeader title="Change password" subtitle="Pick something you don't use anywhere else." />
        <form onSubmit={submit} className="space-y-4 p-5">
          <Input label="Current password" type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
          <Input label="New password" type="password" autoComplete="new-password" required minLength={8} value={next} onChange={(e) => setNext(e.target.value)} hint="At least 8 characters." />
          <div className="flex justify-end">
            <Button type="submit" loading={busy}>Update password</Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
