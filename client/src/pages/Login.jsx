import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { CheckCircle2, BarChart3, Trophy } from 'lucide-react';
import { useAuth, homeFor } from '../lib/auth.jsx';
import { Brand } from '../components/Layout.jsx';
import { Button, Input } from '../components/ui.jsx';

const SHOW_DEMO = import.meta.env.DEV || import.meta.env.VITE_SHOW_DEMO === 'true';
const DEMO = [
  { label: 'Student', email: 'aarav.sharma@demo.edu', password: 'Student@123' },
  { label: 'Teacher', email: 'priya.raman@demo.edu', password: 'Teacher@123' },
  { label: 'Admin', email: 'admin@demo.edu', password: 'Admin@123' },
];

export default function Login() {
  const { user, login, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (loading) return null;
  if (user) return <Navigate to={user.mustChangePassword ? '/change-password' : location.state?.from?.pathname || homeFor(user.role)} replace />;

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const u = await login(email.trim(), password);
      navigate(u.mustChangePassword ? '/change-password' : location.state?.from?.pathname || homeFor(u.role), { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen">
      <div className="hidden w-1/2 flex-col justify-between bg-slate-900 p-12 text-white lg:flex">
        <Brand className="[&_span:last-child]:text-white" />
        <div className="max-w-md">
          <h2 className="text-3xl font-semibold leading-tight tracking-tight">Courses as checklists. Progress you can see.</h2>
          <p className="mt-4 text-slate-300">Teachers publish courses split into modules and topics. Students work through them, tick things off, and check themselves with quizzes.</p>
          <ul className="mt-8 space-y-3 text-sm text-slate-300">
            <li className="flex items-center gap-3"><CheckCircle2 className="h-4 w-4 text-emerald-400" /> Every topic links straight to the material</li>
            <li className="flex items-center gap-3"><BarChart3 className="h-4 w-4 text-sky-400" /> Teachers see who is stuck, and where</li>
            <li className="flex items-center gap-3"><Trophy className="h-4 w-4 text-amber-400" /> A leaderboard to keep things moving</li>
          </ul>
        </div>
        <p className="text-xs text-slate-500">Accounts are created by your institution's admin. There is no public sign-up.</p>
      </div>

      <div className="flex w-full flex-col justify-center px-6 py-12 lg:w-1/2">
        <div className="mx-auto w-full max-w-sm">
          <Brand className="mb-8 lg:hidden" />
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Sign in</h1>
          <p className="mt-1 text-sm text-slate-500">Use the email and password your admin gave you.</p>
          <form onSubmit={submit} className="mt-6 space-y-4">
            <Input label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@college.edu" />
            <Input label="Password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
            {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
            <Button type="submit" size="lg" className="w-full" loading={busy}>
              Sign in
            </Button>
          </form>
          <p className="mt-4 text-xs text-slate-500">Forgot your password? Ask your admin to reset it.</p>
          {SHOW_DEMO && (
            <div className="mt-8 rounded-lg border border-dashed border-slate-300 p-3">
              <div className="text-xs font-medium text-slate-500">Demo accounts</div>
              <div className="mt-2 flex flex-wrap gap-2">
                {DEMO.map((d) => (
                  <button
                    key={d.label}
                    type="button"
                    onClick={() => {
                      setEmail(d.email);
                      setPassword(d.password);
                    }}
                    className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200"
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
