import { forwardRef, useEffect, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, X, AlertTriangle, ArrowLeft, Inbox } from 'lucide-react';
import { cn, initials, toneClasses, toneBar } from '../lib/utils.js';

/* ------------------------------- Buttons ------------------------------- */

const buttonVariants = {
  primary: 'bg-indigo-600 text-white hover:bg-indigo-700 focus-visible:ring-indigo-500 shadow-sm',
  secondary: 'bg-white text-slate-700 ring-1 ring-inset ring-slate-300 hover:bg-slate-50 focus-visible:ring-indigo-500 shadow-sm',
  ghost: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-indigo-500',
  danger: 'bg-rose-600 text-white hover:bg-rose-700 focus-visible:ring-rose-500 shadow-sm',
  dangerGhost: 'text-rose-600 hover:bg-rose-50 focus-visible:ring-rose-500',
  success: 'bg-emerald-600 text-white hover:bg-emerald-700 focus-visible:ring-emerald-500 shadow-sm',
};
const buttonSizes = { xs: 'h-7 px-2 text-xs gap-1', sm: 'h-8 px-3 text-sm gap-1.5', md: 'h-9 px-3.5 text-sm gap-2', lg: 'h-11 px-5 text-base gap-2' };

export const Button = forwardRef(function Button({ variant = 'primary', size = 'md', loading, icon: Icon, className, children, as, to, ...props }, ref) {
  const classes = cn(
    'inline-flex items-center justify-center rounded-lg font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 whitespace-nowrap',
    buttonVariants[variant],
    buttonSizes[size],
    className
  );
  const content = (
    <>
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : Icon ? <Icon className={size === 'xs' ? 'h-3.5 w-3.5' : 'h-4 w-4'} /> : null}
      {children}
    </>
  );
  if (to) {
    return (
      <Link to={to} className={classes} ref={ref} {...props}>
        {content}
      </Link>
    );
  }
  return (
    <button ref={ref} type="button" className={classes} disabled={loading || props.disabled} {...props}>
      {content}
    </button>
  );
});

export function IconButton({ icon: Icon, label, className, size = 'md', ...props }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn('inline-flex items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-40', size === 'sm' ? 'h-7 w-7' : 'h-8 w-8', className)}
      {...props}
    >
      <Icon className={size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
    </button>
  );
}

/** Two-step destructive control: first click arms it, second within 4 s confirms. */
export function ConfirmButton({ label, confirmLabel = 'Confirm', onConfirm, variant = 'dangerGhost', size = 'sm', icon, className, ...props }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <Button
      variant={armed ? 'danger' : variant}
      size={size}
      icon={armed ? undefined : icon}
      className={className}
      onClick={(e) => {
        e.stopPropagation();
        if (armed) {
          setArmed(false);
          onConfirm();
        } else setArmed(true);
      }}
      {...props}
    >
      {armed ? confirmLabel : label}
    </Button>
  );
}

/* -------------------------------- Inputs -------------------------------- */

const fieldBase =
  'block w-full rounded-lg border-0 bg-white px-3 text-sm text-slate-900 shadow-sm ring-1 ring-inset ring-slate-300 placeholder:text-slate-400 focus:ring-2 focus:ring-inset focus:ring-indigo-600 disabled:bg-slate-50 disabled:text-slate-500';

export function Field({ label, hint, error, children, htmlFor, className }) {
  return (
    <div className={cn('space-y-1.5', className)}>
      {label && (
        <label htmlFor={htmlFor} className="block text-sm font-medium text-slate-700">
          {label}
        </label>
      )}
      {children}
      {error ? <p className="text-xs text-rose-600">{error}</p> : hint ? <p className="text-xs text-slate-500">{hint}</p> : null}
    </div>
  );
}

export const Input = forwardRef(function Input({ label, hint, error, className, wrapperClassName, ...props }, ref) {
  const id = useId();
  return (
    <Field label={label} hint={hint} error={error} htmlFor={id} className={wrapperClassName}>
      <input ref={ref} id={id} className={cn(fieldBase, 'h-9', error && 'ring-rose-400 focus:ring-rose-500', className)} {...props} />
    </Field>
  );
});

export const Textarea = forwardRef(function Textarea({ label, hint, error, className, wrapperClassName, rows = 3, ...props }, ref) {
  const id = useId();
  return (
    <Field label={label} hint={hint} error={error} htmlFor={id} className={wrapperClassName}>
      <textarea ref={ref} id={id} rows={rows} className={cn(fieldBase, 'py-2', error && 'ring-rose-400', className)} {...props} />
    </Field>
  );
});

export function Select({ label, hint, error, className, wrapperClassName, children, ...props }) {
  const id = useId();
  return (
    <Field label={label} hint={hint} error={error} htmlFor={id} className={wrapperClassName}>
      <select id={id} className={cn(fieldBase, 'h-9 pr-8', className)} {...props}>
        {children}
      </select>
    </Field>
  );
}

export function Checkbox({ label, className, ...props }) {
  return (
    <label className={cn('inline-flex cursor-pointer items-center gap-2 text-sm text-slate-700', className)}>
      <input type="checkbox" className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500" {...props} />
      {label}
    </label>
  );
}

/* --------------------------------- Cards --------------------------------- */

export function Card({ className, children, as: Tag = 'div', ...props }) {
  return (
    <Tag className={cn('rounded-xl border border-slate-200 bg-white shadow-sm', className)} {...props}>
      {children}
    </Tag>
  );
}

export function CardHeader({ title, subtitle, action, className }) {
  return (
    <div className={cn('flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-4', className)}>
      <div>
        <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions, back, eyebrow }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        {back && (
          <Link to={back.to} className="mb-2 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900">
            <ArrowLeft className="h-3.5 w-3.5" /> {back.label}
          </Link>
        )}
        {eyebrow && <div className="mb-1 text-xs font-medium uppercase tracking-wide text-indigo-600">{eyebrow}</div>}
        <h1 className="truncate text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/* --------------------------------- Bits --------------------------------- */

export function Badge({ tone = 'slate', children, className, dot }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset', toneClasses[tone], className)}>
      {dot && <span className={cn('h-1.5 w-1.5 rounded-full', toneBar[tone])} />}
      {children}
    </span>
  );
}

export const statusTone = { draft: 'amber', published: 'emerald', archived: 'slate', done: 'emerald', active: 'indigo', todo: 'slate' };

export function ProgressBar({ value = 0, tone = 'indigo', className, size = 'md', animate = true }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className={cn('w-full overflow-hidden rounded-full bg-slate-100', size === 'sm' ? 'h-1.5' : 'h-2', className)} role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100}>
      <div className={cn('h-full rounded-full transition-[width] duration-500', toneBar[tone], animate && 'animate-progress')} style={{ width: `${v}%` }} />
    </div>
  );
}

export function StatTile({ label, value, sub, icon: Icon, tone = 'indigo', className }) {
  return (
    <Card className={cn('flex items-start gap-3 p-4', className)}>
      {Icon && (
        <div className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset', toneClasses[tone])}>
          <Icon className="h-4 w-4" />
        </div>
      )}
      <div className="min-w-0">
        <div className="text-xs font-medium text-slate-500">{label}</div>
        <div className="mt-0.5 text-xl font-semibold tabular-nums tracking-tight text-slate-900">{value}</div>
        {sub && <div className="mt-0.5 truncate text-xs text-slate-500">{sub}</div>}
      </div>
    </Card>
  );
}

export function Avatar({ name, size = 'md', className, tone = 'indigo' }) {
  return (
    <span className={cn('inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold ring-1 ring-inset', toneClasses[tone], size === 'sm' ? 'h-7 w-7 text-[11px]' : size === 'lg' ? 'h-12 w-12 text-base' : 'h-9 w-9 text-xs', className)}>
      {initials(name)}
    </span>
  );
}

export function Tabs({ tabs, value, onChange, className }) {
  return (
    <div className={cn('flex gap-1 rounded-lg bg-slate-100 p-1', className)} role="tablist">
      {tabs.map((t) => (
        <button
          key={t.value}
          role="tab"
          aria-selected={value === t.value}
          onClick={() => onChange(t.value)}
          className={cn('flex-1 rounded-md px-3 py-1.5 text-sm font-medium transition-colors', value === t.value ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900')}
        >
          {t.label}
          {t.count !== undefined && <span className="ml-1.5 text-xs text-slate-400">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Spinner({ className }) {
  return <Loader2 className={cn('h-5 w-5 animate-spin text-slate-400', className)} />;
}

export function PageLoader({ label = 'Loading' }) {
  return (
    <div className="flex h-64 flex-col items-center justify-center gap-2 text-sm text-slate-500">
      <Spinner />
      {label}
    </div>
  );
}

export function ErrorState({ error, retry }) {
  return (
    <Card className="flex flex-col items-center gap-3 p-8 text-center">
      <AlertTriangle className="h-6 w-6 text-rose-500" />
      <div className="text-sm font-medium text-slate-900">{error?.message || 'Something went wrong'}</div>
      {retry && (
        <Button variant="secondary" size="sm" onClick={retry}>
          Try again
        </Button>
      )}
    </Card>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, body, action, className }) {
  return (
    <div className={cn('flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 px-6 py-12 text-center', className)}>
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-400">
        <Icon className="h-5 w-5" />
      </div>
      <div className="text-sm font-medium text-slate-900">{title}</div>
      {body && <p className="mt-1 max-w-sm text-sm text-slate-500">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Modal({ open, onClose, title, children, footer, size = 'md' }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/40 p-0 backdrop-blur-[2px] sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div role="dialog" aria-modal="true" className={cn('flex max-h-[92vh] w-full flex-col rounded-t-2xl bg-white shadow-xl animate-fade-up sm:rounded-2xl', size === 'lg' ? 'sm:max-w-3xl' : size === 'xl' ? 'sm:max-w-5xl' : 'sm:max-w-lg')}>
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          <IconButton icon={X} label="Close" onClick={onClose} />
        </div>
        <div className="scroll-thin flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export function Skeleton({ className }) {
  return <div className={cn('animate-pulse rounded-md bg-slate-200/70', className)} />;
}

export function Table({ children, className }) {
  return (
    <div className={cn('overflow-x-auto', className)}>
      <table className="w-full min-w-[560px] text-sm">{children}</table>
    </div>
  );
}
export const Th = ({ children, className, ...p }) => (
  <th className={cn('px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-slate-500', className)} {...p}>
    {children}
  </th>
);
export const Td = ({ children, className, ...p }) => (
  <td className={cn('px-4 py-3 align-middle text-slate-700', className)} {...p}>
    {children}
  </td>
);

/* -------------------------------- Timeline -------------------------------- */

/** Vertical timeline: a rail with one dot per item. Used by project timelines. */
export function Timeline({ children, className }) {
  return <ol className={cn('relative', className)}>{children}</ol>;
}

export function TimelineItem({ icon: Icon, tone = 'slate', last, className, children, id }) {
  return (
    <li id={id} className={cn('relative flex gap-4 pb-6 last:pb-0', className)}>
      {!last && <span aria-hidden className="absolute left-4 top-9 bottom-1 w-px -translate-x-1/2 bg-slate-200" />}
      <span className={cn('relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ring-1 ring-inset', toneClasses[tone])}>
        {Icon ? <Icon className="h-4 w-4" /> : <span className={cn('h-2 w-2 rounded-full', toneBar[tone])} />}
      </span>
      <div className="min-w-0 flex-1">{children}</div>
    </li>
  );
}

/** A labelled marker on the rail, e.g. "Today". */
export function TimelineMarker({ label, tone = 'indigo', last }) {
  return (
    <li className="relative flex items-center gap-4 pb-6 last:pb-0" aria-label={label}>
      {!last && <span aria-hidden className="absolute left-4 top-6 bottom-1 w-px -translate-x-1/2 bg-slate-200" />}
      <span className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center">
        <span className={cn('h-3 w-3 rounded-full ring-4 ring-white', toneBar[tone])} />
      </span>
      <div className="flex flex-1 items-center gap-2">
        <span className={cn('text-xs font-semibold uppercase tracking-wide', tone === 'indigo' ? 'text-indigo-600' : 'text-slate-500')}>{label}</span>
        <span className="h-px flex-1 bg-indigo-200" />
      </div>
    </li>
  );
}
