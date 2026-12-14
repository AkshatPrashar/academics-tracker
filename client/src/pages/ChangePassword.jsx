import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { KeyRound } from 'lucide-react';
import { api, tokenStore } from '../lib/api.js';
import { useAuth, homeFor } from '../lib/auth.jsx';
import { Brand } from '../components/Layout.jsx';
import { Button, Input, Card } from '../components/ui.jsx';
import { useToast } from '../lib/toast.jsx';

export default function ChangePassword() {
  const { user, setUser, logout } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    if (next !== confirm) return setError('The two new passwords do not match');
    setError('');
    setBusy(true);
    try {
      const d = await api('/api/auth/change-password', { method: 'POST', body: { currentPassword: current, newPassword: next } });
      tokenStore.set(d.token);
      setUser(d.user);
      toast.success('Password updated');
      navigate(homeFor(d.user.role), { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4">
      <Brand className="mb-6" />
      <Card className="w-full max-w-md p-6">
        <div className="mb-4 flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200">
            <KeyRound className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-lg font-semibold text-slate-900">Set a new password</h1>
            <p className="text-sm text-slate-500">{user.mustChangePassword ? 'You signed in with a temporary password. Choose your own before continuing.' : 'Choose a new password for your account.'}</p>
          </div>
        </div>
        <form onSubmit={submit} className="space-y-4">
          <Input label="Current password" type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
          <Input label="New password" type="password" autoComplete="new-password" required minLength={8} value={next} onChange={(e) => setNext(e.target.value)} hint="At least 8 characters." />
          <Input label="Confirm new password" type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
          <div className="flex items-center justify-between gap-2">
            <Button variant="ghost" onClick={() => { logout(); navigate('/login'); }}>Sign out</Button>
            <Button type="submit" loading={busy}>Save password</Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
