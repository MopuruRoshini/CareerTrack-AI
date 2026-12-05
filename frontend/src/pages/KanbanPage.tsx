import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { Calendar, Clock, ExternalLink, GripVertical, Plus } from 'lucide-react';
import { api, getApiErrorMessage } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { Application, ApplicationStatus } from '../types';
import { PriorityBadge } from '../components/ui/Badge';
import { Skeleton } from '../components/ui/Skeleton';

const COLUMNS: Array<{ id: ApplicationStatus; title: string; accent: string }> = [
  { id: 'WISHLIST', title: 'Wishlist', accent: 'border-t-slate-400' },
  { id: 'PREPARING', title: 'Preparing', accent: 'border-t-indigo-500' },
  { id: 'APPLIED', title: 'Applied', accent: 'border-t-blue-500' },
  { id: 'ASSESSMENT', title: 'Assessment', accent: 'border-t-purple-500' },
  { id: 'SHORTLISTED', title: 'Shortlisted', accent: 'border-t-cyan-500' },
  { id: 'INTERVIEW', title: 'Interview', accent: 'border-t-amber-500' },
  { id: 'OFFER', title: 'Offer', accent: 'border-t-emerald-500' },
  { id: 'REJECTED', title: 'Rejected', accent: 'border-t-rose-500' },
];

function KanbanCard({
  app,
  isOverlay = false,
}: {
  app: Application;
  isOverlay?: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: app.id,
    data: { app },
  });

  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
    : undefined;

  return (
    <div
      ref={isOverlay ? undefined : setNodeRef}
      style={style}
      className={`rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-obsidian-950/90 p-3.5 shadow-sm hover:border-purple-500/40 transition select-none ${
        isDragging ? 'opacity-40' : ''
      } ${isOverlay ? 'shadow-2xl ring-2 ring-purple-500/50 rotate-1' : ''}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-purple-500 dark:text-cyan-400 truncate">
            {app.companyName}
          </p>
          <Link
            to={`/applications/${app.id}`}
            className="text-sm font-semibold text-slate-900 dark:text-white hover:text-purple-400 transition line-clamp-2 mt-0.5 block"
          >
            {app.jobTitle}
          </Link>
        </div>
        <button
          type="button"
          {...listeners}
          {...attributes}
          className="p-1 text-slate-400 hover:text-slate-200 cursor-grab active:cursor-grabbing shrink-0"
          aria-label={`Drag ${app.companyName}`}
        >
          <GripVertical className="w-4 h-4" />
        </button>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <PriorityBadge priority={app.priority} />
        <Link
          to={`/applications/${app.id}`}
          className="text-[11px] text-slate-400 hover:text-cyan-400 inline-flex items-center gap-1"
        >
          Details <ExternalLink className="w-3 h-3" />
        </Link>
      </div>

      <div className="mt-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
        {app.applicationDate ? (
          <span className="inline-flex items-center gap-1">
            <Calendar className="w-3 h-3" />
            {new Date(app.applicationDate).toLocaleDateString()}
          </span>
        ) : (
          <span>Not applied</span>
        )}
        {app.deadline && (
          <span className="inline-flex items-center gap-1 text-amber-500">
            <Clock className="w-3 h-3" />
            {new Date(app.deadline).toLocaleDateString()}
          </span>
        )}
      </div>
    </div>
  );
}

function KanbanColumn({
  column,
  items,
}: {
  column: { id: ApplicationStatus; title: string; accent: string };
  items: Application[];
}) {
  const { setNodeRef, isOver } = useDroppable({ id: column.id });

  return (
    <div
      ref={setNodeRef}
      className={`flex flex-col w-72 shrink-0 rounded-2xl border border-slate-200 dark:border-slate-800/80 border-t-4 ${column.accent} bg-slate-100/70 dark:bg-obsidian-900/70 transition-colors ${
        isOver ? 'ring-2 ring-purple-500/50 bg-purple-500/5' : ''
      }`}
    >
      <div className="px-4 py-3 flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800/80">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{column.title}</h2>
        <span className="rounded-full bg-slate-200 dark:bg-obsidian-800 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
          {items.length}
        </span>
      </div>
      <div className="p-3 space-y-3 min-h-[420px] flex-1 overflow-y-auto">
        {items.map((app) => (
          <KanbanCard key={app.id} app={app} />
        ))}
        {items.length === 0 && (
          <div className="h-24 rounded-xl border border-dashed border-slate-300 dark:border-slate-800 flex items-center justify-center text-xs text-slate-400">
            Drop card here
          </div>
        )}
      </div>
    </div>
  );
}

export function KanbanPage() {
  const { showToast } = useToast();
  const [apps, setApps] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeApp, setActiveApp] = useState<Application | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    })
  );

  const loadApps = useCallback(async () => {
    try {
      const { data } = await api.get('/applications', { params: { limit: 100 } });
      setApps(data.items || []);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to load Kanban board'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadApps();
  }, [loadApps]);

  const handleDragStart = (event: DragStartEvent) => {
    const found = apps.find((a) => a.id === event.active.id);
    setActiveApp(found || null);
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    setActiveApp(null);
    const { active, over } = event;
    if (!over) return;

    const appId = String(active.id);
    const nextStatus = String(over.id) as ApplicationStatus;
    const current = apps.find((a) => a.id === appId);
    if (!current || current.status === nextStatus) return;

    const previousApps = apps;
    setApps((prev) => prev.map((a) => (a.id === appId ? { ...a, status: nextStatus } : a)));

    try {
      await api.patch(`/applications/${appId}/status`, { status: nextStatus });
      showToast(`Moved ${current.companyName} to ${nextStatus}.`, 'success');
    } catch (err) {
      setApps(previousApps);
      showToast(getApiErrorMessage(err, 'Failed to update status'), 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Kanban Board</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Drag and drop applications across pipeline stages. Changes persist automatically.
          </p>
        </div>
        <Link to="/applications/new" className="btn-primary">
          <Plus className="w-4 h-4" /> Add Application
        </Link>
      </div>

      {loading ? (
        <div className="flex gap-4 overflow-x-auto pb-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="w-72 h-[480px] shrink-0" />
          ))}
        </div>
      ) : (
        <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
          <div className="flex gap-4 overflow-x-auto pb-6">
            {COLUMNS.map((col) => (
              <KanbanColumn
                key={col.id}
                column={col}
                items={apps.filter((a) => a.status === col.id)}
              />
            ))}
          </div>
          <DragOverlay>{activeApp ? <KanbanCard app={activeApp} isOverlay /> : null}</DragOverlay>
        </DndContext>
      )}
    </div>
  );
}
