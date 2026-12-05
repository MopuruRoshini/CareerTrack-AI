import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck, Trash2, ShieldAlert } from 'lucide-react';
import { api, getApiErrorMessage } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { NotificationItem } from '../types';
import { EmptyState } from '../components/ui/EmptyState';

export function NotificationsPage() {
  const { user, setUserState } = useAuth();
  const { showToast } = useToast();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [enabled, setEnabled] = useState(user?.notificationsEnabled ?? false);

  const loadNotifications = useCallback(async () => {
    try {
      const { data } = await api.get('/notifications');
      setNotifications(data.notifications || []);
      setEnabled(Boolean(data.notificationsEnabled));
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to load notifications'), 'error');
    }
  }, [showToast]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const togglePermission = async () => {
    try {
      const next = !enabled;
      const { data } = await api.put('/profile/settings', { notificationsEnabled: next });
      setUserState(data.user);
      setEnabled(next);
      showToast(
        next ? 'Notifications enabled.' : 'Notifications paused.',
        'success'
      );
      if (next) loadNotifications();
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
    }
  };

  const markRead = async (id: string) => {
    try {
      await api.patch(`/notifications/${id}/read`);
      loadNotifications();
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
    }
  };

  const markAllRead = async () => {
    try {
      await api.patch('/notifications/read-all');
      showToast('All notifications marked as read.', 'success');
      loadNotifications();
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
    }
  };

  const deleteNotification = async (id: string) => {
    try {
      await api.delete(`/notifications/${id}`);
      loadNotifications();
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Reminders & Notifications
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Deadline alerts, interview reminders, assessment notices, and goal milestones.
          </p>
        </div>
        {notifications.length > 0 && (
          <button type="button" onClick={markAllRead} className="btn-secondary">
            <CheckCheck className="w-4 h-4" /> Mark All Read
          </button>
        )}
      </div>

      {/* Permission Control Banner */}
      <div className="card-surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-purple-500/30">
        <div className="flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-purple-400 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold">
              In-App Notifications are {enabled ? 'Enabled' : 'Disabled'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              CareerTrack AI never sends notifications without your explicit permission.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={togglePermission}
          className={enabled ? 'btn-secondary' : 'btn-primary'}
        >
          {enabled ? 'Disable Notifications' : 'Enable Notifications'}
        </button>
      </div>

      {notifications.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="No notifications yet"
          description={
            enabled
              ? 'You are all caught up! Reminders for upcoming deadlines, interviews, and goals will appear here.'
              : 'Enable notifications above to receive automatic deadline, interview, and goal alerts.'
          }
        />
      ) : (
        <div className="space-y-3">
          {notifications.map((n) => (
            <div
              key={n.id}
              className={`card-surface p-4 flex items-start justify-between gap-4 ${
                !n.isRead ? 'border-l-4 border-l-cyan-400' : 'opacity-75'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-purple-400">
                    {n.category}
                  </span>
                  {!n.isRead && (
                    <span className="w-2 h-2 rounded-full bg-cyan-400 inline-block" />
                  )}
                </div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{n.title}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{n.message}</p>
                <p className="text-[11px] text-slate-400">
                  {new Date(n.createdAt).toLocaleString()}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {n.actionUrl && (
                  <Link to={n.actionUrl} className="btn-secondary !py-1 !px-2.5 text-xs">
                    Open
                  </Link>
                )}
                {!n.isRead && (
                  <button
                    type="button"
                    onClick={() => markRead(n.id)}
                    className="btn-secondary !py-1 !px-2.5 text-xs"
                  >
                    Mark Read
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => deleteNotification(n.id)}
                  className="p-1.5 text-slate-400 hover:text-rose-400"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
