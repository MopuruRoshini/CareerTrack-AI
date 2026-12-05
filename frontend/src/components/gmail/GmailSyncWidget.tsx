import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Mail,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Unplug,
  ShieldCheck,
  Loader2,
  ArrowUpRight,
} from 'lucide-react';
import { api, getApiErrorMessage } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { GmailStatusResponse } from '../../types';

export function GmailSyncWidget({
  onSynced,
  compact = false,
}: {
  onSynced?: () => void;
  compact?: boolean;
}) {
  const { showToast } = useToast();
  const [statusData, setStatusData] = useState<GmailStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);

  const fetchStatus = useCallback(async () => {
    setLoadError(null);
    try {
      const { data } = await api.get<GmailStatusResponse>('/gmail/status');
      setStatusData(data);
    } catch (err) {
      setLoadError(getApiErrorMessage(err, 'Unable to reach Gmail status API'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  const handleConnect = async () => {
    setConnecting(true);
    try {
      const { data } = await api.get<{ url: string }>('/gmail/oauth/url');
      window.location.href = data.url;
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Could not start Google OAuth'), 'error');
      setConnecting(false);
    }
  };

  const handleSyncNow = async () => {
    setSyncing(true);
    try {
      const { data } = await api.post('/gmail/sync');
      const s = data.sync;
      showToast(
        `Synced ${s.emailsScanned} emails: ${s.applicationsCreated} created, ${s.applicationsUpdated} updated, ${s.pendingVerificationCount} pending.`,
        'success'
      );
      await fetchStatus();
      onSynced?.();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Gmail synchronization failed'), 'error');
      await fetchStatus();
    } finally {
      setSyncing(false);
    }
  };

  const handleDisconnect = async () => {
    if (!window.confirm('Disconnect Gmail and revoke read-only OAuth access?')) return;
    setDisconnecting(true);
    try {
      await api.post('/gmail/disconnect');
      showToast('Gmail disconnected and token revoked.', 'success');
      await fetchStatus();
    } catch (err) {
      showToast(getApiErrorMessage(err), 'error');
    } finally {
      setDisconnecting(false);
    }
  };

  if (loading) {
    return (
      <div className="card-surface p-5 animate-pulse h-36 flex items-center justify-center text-xs text-slate-400">
        Loading Gmail integration status...
      </div>
    );
  }

  const account = statusData?.account;
  const isConnected = account?.status === 'CONNECTED';
  const stats = statusData?.stats;
  const latestSync = statusData?.recentSyncs?.[0];

  return (
    <div className="card-surface p-5 space-y-4 border-cyan-500/25">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              isConnected
                ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                : 'bg-purple-500/15 text-purple-400 border border-purple-500/30'
            }`}
          >
            <Mail className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Gmail Integration
              </h2>
              {isConnected ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-400">
                  <CheckCircle2 className="w-3 h-3" /> Connected ({account?.email})
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-500/15 border border-slate-500/30 px-2.5 py-0.5 text-[11px] font-semibold text-slate-400">
                  {account?.status === 'EXPIRED'
                    ? 'Token Expired'
                    : account?.status === 'DISCONNECTED'
                    ? 'Disconnected'
                    : 'Not Connected'}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span>
                Read-only access (<code>gmail.readonly</code>).{' '}
                {account?.lastSyncedAt
                  ? `Last synced: ${new Date(account.lastSyncedAt).toLocaleString()}`
                  : 'Never synced yet.'}
              </span>
            </p>
            {latestSync && (
              <p className="text-[11px] text-slate-400 mt-0.5">
                Last sync ({latestSync.syncType}, {latestSync.status}): {latestSync.emailsScanned} scanned,{' '}
                {latestSync.applicationsCreated} created, {latestSync.applicationsUpdated} updated,{' '}
                {latestSync.duplicatesIgnored} duplicates ignored.
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isConnected ? (
            <>
              <button
                type="button"
                onClick={handleSyncNow}
                disabled={syncing}
                className="btn-primary !py-2 !px-3.5 text-xs"
              >
                {syncing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                {syncing ? 'Syncing...' : 'Sync Now'}
              </button>
              {!compact && (
                <button
                  type="button"
                  onClick={handleDisconnect}
                  disabled={disconnecting}
                  className="btn-secondary !py-2 !px-3.5 text-xs text-rose-400"
                >
                  <Unplug className="w-3.5 h-3.5" /> Disconnect Gmail
                </button>
              )}
            </>
          ) : (
            <button
              type="button"
              onClick={handleConnect}
              disabled={connecting}
              className="btn-primary !py-2 !px-4 text-xs"
            >
              {connecting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Mail className="w-3.5 h-3.5" />
              )}
              Connect Gmail
            </button>
          )}
        </div>
      </div>

      {loadError && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300 flex items-center justify-between gap-3">
          <span className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>Failed to load Gmail status: {loadError}</span>
          </span>
          <button
            type="button"
            onClick={fetchStatus}
            className="btn-secondary !py-1 !px-2.5 text-xs shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {!loadError && statusData && !statusData.oauthConfigured && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-300 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            Google OAuth credentials (<code>GOOGLE_CLIENT_ID</code> and{' '}
            <code>GOOGLE_CLIENT_SECRET</code>) are not configured on the backend yet.
          </span>
        </div>
      )}

      {account?.lastError && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>Last sync error: {account.lastError}</span>
        </div>
      )}

      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          <Link
            to="/gmail/activity"
            className="group rounded-xl border border-transparent bg-slate-100/80 dark:bg-obsidian-950/70 p-3 hover:border-purple-500/40 hover:bg-slate-200/70 dark:hover:bg-obsidian-900 transition cursor-pointer focus:outline-none focus:ring-2 focus:ring-purple-500/50"
          >
            <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
              <span>Emails Processed</span>
              <ArrowUpRight className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition" />
            </p>
            <p className="text-lg font-bold mt-0.5 text-slate-900 dark:text-white">
              {stats.totalProcessed}
            </p>
          </Link>

          <Link
            to="/gmail/auto-detected"
            className="group rounded-xl border border-transparent bg-slate-100/80 dark:bg-obsidian-950/70 p-3 hover:border-cyan-500/40 hover:bg-slate-200/70 dark:hover:bg-obsidian-900 transition cursor-pointer focus:outline-none focus:ring-2 focus:ring-cyan-500/50"
          >
            <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
              <span>Auto-Detected Applications</span>
              <ArrowUpRight className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition" />
            </p>
            <p className="text-lg font-bold text-cyan-500 dark:text-cyan-400 mt-0.5">
              {stats.autoDetectedApps}
            </p>
          </Link>

          <Link
            to="/applications/pending"
            className="group rounded-xl border border-transparent bg-slate-100/80 dark:bg-obsidian-950/70 p-3 hover:border-amber-500/40 hover:bg-slate-200/70 dark:hover:bg-obsidian-900 transition cursor-pointer focus:outline-none focus:ring-2 focus:ring-amber-500/50"
          >
            <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
              <span>Pending Verification</span>
              <ArrowUpRight className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition" />
            </p>
            <p className="text-lg font-bold text-amber-500 dark:text-amber-400 mt-0.5">
              {stats.pendingVerificationCount}
            </p>
          </Link>

          <Link
            to="/gmail/duplicates"
            className="group rounded-xl border border-transparent bg-slate-100/80 dark:bg-obsidian-950/70 p-3 hover:border-purple-500/40 hover:bg-slate-200/70 dark:hover:bg-obsidian-900 transition cursor-pointer focus:outline-none focus:ring-2 focus:ring-purple-500/50"
          >
            <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
              <span>Duplicates Ignored</span>
              <ArrowUpRight className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition" />
            </p>
            <p className="text-lg font-bold text-slate-700 dark:text-slate-300 mt-0.5">
              {stats.duplicatesIgnored}
            </p>
          </Link>
        </div>
      )}
    </div>
  );
}
