import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  CheckSquare,
  Square,
  Bell,
  Calendar as CalendarIcon,
} from 'lucide-react';
import { api, getApiErrorMessage } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { CalendarEvent, CareerTask, EventType, Priority, Reminder } from '../types';
import { Modal } from '../components/ui/Modal';

interface CalendarBundle {
  events: CalendarEvent[];
  interviews: Array<{
    id: string;
    companyName: string;
    position: string;
    round: string;
    interviewDate: string;
    interviewTime?: string;
  }>;
  assessments: Array<{
    id: string;
    title: string;
    dueDate: string;
    application?: { companyName: string };
  }>;
  deadlines: Array<{
    id: string;
    companyName: string;
    jobTitle: string;
    deadline: string;
  }>;
}

interface UnifiedCalendarItem {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  type: string;
  color: string;
  editableEvent?: CalendarEvent;
}

export function CalendarPage() {
  const { showToast } = useToast();
  const [cursor, setCursor] = useState(() => new Date());
  const [bundle, setBundle] = useState<CalendarBundle>({
    events: [],
    interviews: [],
    assessments: [],
    deadlines: [],
  });
  const [tasks, setTasks] = useState<CareerTask[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);

  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [eventForm, setEventForm] = useState({
    title: '',
    description: '',
    eventType: 'TASK' as EventType,
    startDate: new Date().toISOString().slice(0, 16),
    location: '',
  });

  const [taskTitle, setTaskTitle] = useState('');
  const [taskDue, setTaskDue] = useState('');
  const [taskPriority, setTaskPriority] = useState<Priority>('MEDIUM');

  const [remTitle, setRemTitle] = useState('');
  const [remAt, setRemAt] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const [evRes, taskRes, remRes] = await Promise.all([
        api.get('/calendar/events'),
        api.get('/calendar/tasks'),
        api.get('/calendar/reminders'),
      ]);
      setBundle(evRes.data);
      setTasks(taskRes.data.tasks || []);
      setReminders(remRes.data.reminders || []);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to load calendar'), 'error');
    }
  }, [showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const unifiedItems = useMemo<UnifiedCalendarItem[]>(() => {
    const items: UnifiedCalendarItem[] = [];
    for (const ev of bundle.events) {
      items.push({
        id: `ev-${ev.id}`,
        date: ev.startDate.slice(0, 10),
        title: ev.title,
        type: ev.eventType,
        color: 'bg-purple-500/20 text-purple-300 border-purple-500/30',
        editableEvent: ev,
      });
    }
    for (const iv of bundle.interviews) {
      items.push({
        id: `iv-${iv.id}`,
        date: iv.interviewDate.slice(0, 10),
        title: `Interview: ${iv.companyName} (${iv.round})`,
        type: 'INTERVIEW',
        color: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30',
      });
    }
    for (const as of bundle.assessments) {
      items.push({
        id: `as-${as.id}`,
        date: as.dueDate.slice(0, 10),
        title: `Assessment: ${as.title}`,
        type: 'ASSESSMENT',
        color: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
      });
    }
    for (const dl of bundle.deadlines) {
      if (dl.deadline) {
        items.push({
          id: `dl-${dl.id}`,
          date: dl.deadline.slice(0, 10),
          title: `Deadline: ${dl.companyName}`,
          type: 'DEADLINE',
          color: 'bg-rose-500/20 text-rose-300 border-rose-500/30',
        });
      }
    }
    return items;
  }, [bundle]);

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstDayOffset = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const openCreateEvent = (day?: number) => {
    const dateStr = day
      ? `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}T09:00`
      : new Date().toISOString().slice(0, 16);
    setEditingEvent(null);
    setEventForm({
      title: '',
      description: '',
      eventType: 'TASK',
      startDate: dateStr,
      location: '',
    });
    setEventModalOpen(true);
  };

  const openEditEvent = (ev: CalendarEvent) => {
    setEditingEvent(ev);
    setEventForm({
      title: ev.title,
      description: ev.description || '',
      eventType: ev.eventType,
      startDate: ev.startDate.slice(0, 16),
      location: ev.location || '',
    });
    setEventModalOpen(true);
  };

  const saveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingEvent) {
        await api.put(`/calendar/events/${editingEvent.id}`, eventForm);
        showToast('Event updated.', 'success');
      } else {
        await api.post('/calendar/events', eventForm);
        showToast('Event created.', 'success');
      }
      setEventModalOpen(false);
      loadAll();
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
    }
  };

  const deleteEvent = async (id: string) => {
    try {
      await api.delete(`/calendar/events/${id}`);
      showToast('Event deleted.', 'success');
      setEventModalOpen(false);
      loadAll();
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
    }
  };

  const createTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    try {
      await api.post('/calendar/tasks', {
        title: taskTitle,
        dueDate: taskDue || null,
        priority: taskPriority,
      });
      setTaskTitle('');
      setTaskDue('');
      showToast('Task added.', 'success');
      loadAll();
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
    }
  };

  const toggleTask = async (id: string) => {
    try {
      await api.patch(`/calendar/tasks/${id}/toggle`);
      loadAll();
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
    }
  };

  const deleteTask = async (id: string) => {
    try {
      await api.delete(`/calendar/tasks/${id}`);
      loadAll();
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
    }
  };

  const createReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!remTitle.trim() || !remAt) return;
    try {
      await api.post('/calendar/reminders', {
        title: remTitle,
        remindAt: remAt,
        reminderType: 'FOLLOW_UP',
      });
      setRemTitle('');
      setRemAt('');
      showToast('Reminder scheduled.', 'success');
      loadAll();
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
    }
  };

  const deleteReminder = async (id: string) => {
    try {
      await api.delete(`/calendar/reminders/${id}`);
      loadAll();
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Calendar & Reminders
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Track interviews, assessments, deadlines, career tasks, and follow-up reminders.
          </p>
        </div>
        <button type="button" onClick={() => openCreateEvent()} className="btn-primary">
          <Plus className="w-4 h-4" /> Create Event
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Monthly Calendar */}
        <div className="xl:col-span-2 card-surface p-5">
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <CalendarIcon className="w-5 h-5 text-purple-400" />
              {cursor.toLocaleString('en-US', { month: 'long', year: 'numeric' })}
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCursor(new Date(year, month - 1, 1))}
                className="btn-secondary !p-2"
                aria-label="Previous month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setCursor(new Date())}
                className="btn-secondary !py-1.5 !px-3 text-xs"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setCursor(new Date(year, month + 1, 1))}
                className="btn-secondary !p-2"
                aria-label="Next month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-2 text-center text-xs font-semibold text-slate-500 mb-2">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-2">
            {Array.from({ length: firstDayOffset }).map((_, i) => (
              <div key={`empty-${i}`} className="min-h-[88px] rounded-xl bg-slate-100/30 dark:bg-obsidian-950/30" />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const day = idx + 1;
              const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
              const dayItems = unifiedItems.filter((item) => item.date === dateKey);
              const isToday = dateKey === new Date().toISOString().slice(0, 10);

              return (
                <div
                  key={day}
                  onClick={() => openCreateEvent(day)}
                  className={`min-h-[88px] rounded-xl border p-1.5 text-left cursor-pointer transition hover:border-purple-500/40 ${
                    isToday
                      ? 'border-cyan-500/60 bg-cyan-500/5'
                      : 'border-slate-200 dark:border-slate-800 bg-white/50 dark:bg-obsidian-950/50'
                  }`}
                >
                  <div className="text-xs font-semibold mb-1 px-1">{day}</div>
                  <div className="space-y-1">
                    {dayItems.slice(0, 3).map((item) => (
                      <div
                        key={item.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (item.editableEvent) openEditEvent(item.editableEvent);
                        }}
                        className={`text-[10px] px-1.5 py-0.5 rounded border truncate ${item.color}`}
                        title={item.title}
                      >
                        {item.title}
                      </div>
                    ))}
                    {dayItems.length > 3 && (
                      <div className="text-[10px] text-slate-400 px-1">
                        +{dayItems.length - 3} more
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Tasks & Reminders Sidebar */}
        <div className="space-y-6">
          <div className="card-surface p-5 space-y-4">
            <h2 className="text-base font-semibold">Career Tasks</h2>
            <form onSubmit={createTask} className="space-y-2.5">
              <input
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder="Add a career task..."
                className="input-field"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={taskDue}
                  onChange={(e) => setTaskDue(e.target.value)}
                  className="input-field text-xs"
                />
                <select
                  value={taskPriority}
                  onChange={(e) => setTaskPriority(e.target.value as Priority)}
                  className="input-field text-xs"
                >
                  <option value="LOW">Low</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HIGH">High</option>
                  <option value="URGENT">Urgent</option>
                </select>
              </div>
              <button type="submit" className="btn-primary w-full !py-2">
                Add Task
              </button>
            </form>

            <div className="space-y-2 max-h-60 overflow-y-auto">
              {tasks.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-sm"
                >
                  <button
                    type="button"
                    onClick={() => toggleTask(t.id)}
                    className="flex items-center gap-2.5 text-left min-w-0 flex-1"
                  >
                    {t.completed ? (
                      <CheckSquare className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : (
                      <Square className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    <span className={`truncate ${t.completed ? 'line-through text-slate-400' : ''}`}>
                      {t.title}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteTask(t.id)}
                    className="text-slate-400 hover:text-rose-400 p-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="card-surface p-5 space-y-4">
            <h2 className="text-base font-semibold flex items-center gap-2">
              <Bell className="w-4 h-4 text-cyan-400" /> Follow-up Reminders
            </h2>
            <form onSubmit={createReminder} className="space-y-2.5">
              <input
                value={remTitle}
                onChange={(e) => setRemTitle(e.target.value)}
                placeholder="Follow up with recruiter..."
                className="input-field"
              />
              <input
                type="datetime-local"
                value={remAt}
                onChange={(e) => setRemAt(e.target.value)}
                className="input-field text-xs"
              />
              <button type="submit" className="btn-secondary w-full !py-2">
                Schedule Reminder
              </button>
            </form>

            <div className="space-y-2 max-h-52 overflow-y-auto">
              {reminders.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium truncate">{r.title}</p>
                    <p className="text-slate-400">{new Date(r.remindAt).toLocaleString()}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteReminder(r.id)}
                    className="text-slate-400 hover:text-rose-400 p-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <Modal
        open={eventModalOpen}
        onClose={() => setEventModalOpen(false)}
        title={editingEvent ? 'Edit Event' : 'Create Calendar Event'}
      >
        <form onSubmit={saveEvent} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">Title *</label>
            <input
              required
              value={eventForm.title}
              onChange={(e) => setEventForm({ ...eventForm, title: e.target.value })}
              className="input-field"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Type</label>
              <select
                value={eventForm.eventType}
                onChange={(e) =>
                  setEventForm({ ...eventForm, eventType: e.target.value as EventType })
                }
                className="input-field"
              >
                <option value="INTERVIEW">Interview</option>
                <option value="ASSESSMENT">Assessment</option>
                <option value="DEADLINE">Deadline</option>
                <option value="FOLLOW_UP">Follow-up</option>
                <option value="TASK">Task</option>
                <option value="OTHER">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Date & Time *</label>
              <input
                type="datetime-local"
                required
                value={eventForm.startDate}
                onChange={(e) => setEventForm({ ...eventForm, startDate: e.target.value })}
                className="input-field"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Location / Link</label>
            <input
              value={eventForm.location}
              onChange={(e) => setEventForm({ ...eventForm, location: e.target.value })}
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Description</label>
            <textarea
              rows={3}
              value={eventForm.description}
              onChange={(e) => setEventForm({ ...eventForm, description: e.target.value })}
              className="input-field"
            />
          </div>
          <div className="flex justify-between pt-2">
            {editingEvent ? (
              <button
                type="button"
                onClick={() => deleteEvent(editingEvent.id)}
                className="btn-secondary text-rose-500"
              >
                <Trash2 className="w-4 h-4" /> Delete
              </button>
            ) : (
              <div />
            )}
            <button type="submit" className="btn-primary">
              {editingEvent ? 'Update Event' : 'Save Event'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
