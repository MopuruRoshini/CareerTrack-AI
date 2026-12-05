import { ApplicationStatus, Priority } from '../../types';

const STATUS_STYLES: Record<ApplicationStatus, string> = {
  WISHLIST: 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30',
  PREPARING: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border-indigo-500/30',
  APPLIED: 'bg-blue-500/15 text-blue-600 dark:text-blue-300 border-blue-500/30',
  ASSESSMENT: 'bg-purple-500/15 text-purple-600 dark:text-purple-300 border-purple-500/30',
  SHORTLISTED: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/30',
  INTERVIEW: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  OFFER: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  REJECTED: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
  WITHDRAWN: 'bg-zinc-500/15 text-zinc-600 dark:text-zinc-400 border-zinc-500/30',
};

const PRIORITY_STYLES: Record<Priority, string> = {
  LOW: 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30',
  MEDIUM: 'bg-blue-500/15 text-blue-600 dark:text-blue-300 border-blue-500/30',
  HIGH: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  URGENT: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
};

export function StatusBadge({
  status,
  customLabel,
}: {
  status: ApplicationStatus;
  customLabel?: string | null;
}) {
  const label = customLabel || status.charAt(0) + status.slice(1).toLowerCase();
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${
        STATUS_STYLES[status] || STATUS_STYLES.WISHLIST
      }`}
    >
      {label}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: Priority }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${
        PRIORITY_STYLES[priority] || PRIORITY_STYLES.MEDIUM
      }`}
    >
      {priority}
    </span>
  );
}
