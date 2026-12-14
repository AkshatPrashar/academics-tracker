import { Button } from '../components/ui.jsx';
import { useAuth, homeFor } from '../lib/auth.jsx';

export default function NotFound() {
  const { user } = useAuth();
  return (
    <div className="flex h-64 flex-col items-center justify-center text-center">
      <div className="text-5xl font-semibold text-slate-200">404</div>
      <p className="mt-2 text-sm text-slate-500">That page does not exist.</p>
      <Button variant="secondary" className="mt-4" to={homeFor(user?.role)}>Go home</Button>
    </div>
  );
}
