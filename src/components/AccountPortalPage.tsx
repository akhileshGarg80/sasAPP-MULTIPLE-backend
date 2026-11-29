import React, { useEffect, useState } from 'react';
import { LogOut, Shield, Trash2 } from 'lucide-react';
import { platformApi } from '../lib/api.ts';
import {
  auth,
  EmailAuthProvider,
  reauthenticateWithCredential,
  sendEmailVerification,
  signOut,
  updatePassword,
} from '../lib/firebase.ts';
import type { AuditLogRecord, SessionRecord, UserProfile } from '../types/platform.ts';

interface AccountPortalPageProps {
  user: UserProfile;
  onProfileUpdated: () => Promise<void>;
  onSignedOut: () => void;
}

export const AccountPortalPage: React.FC<AccountPortalPageProps> = ({
  user,
  onProfileUpdated,
  onSignedOut,
}) => {
  const [displayName, setDisplayName] = useState(user.displayName);
  const [role, setRole] = useState<'user' | 'developer'>(
    user.role === 'developer' ? 'developer' : 'user'
  );
  const [securityAlerts, setSecurityAlerts] = useState(user.preferences.securityAlerts);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadAccountSecurity = async () => {
    try {
      const [sessRes, logRes] = await Promise.all([
        platformApi.listSessions(),
        platformApi.getAuditLogs(20),
      ]);
      setSessions(sessRes.sessions);
      setAuditLogs(logRes.logs);
    } catch {
      // Handled gracefully
    }
  };

  useEffect(() => {
    void loadAccountSecurity();
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      await platformApi.updateProfile({
        displayName,
        role,
        preferences: { securityAlerts },
      });
      await onProfileUpdated();
      setStatusMsg('Profile and security preferences updated.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update profile.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendVerification = async () => {
    if (!auth.currentUser) return;
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      await sendEmailVerification(auth.currentUser);
      setStatusMsg('Verification email sent. Check your inbox and reload once verified.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not send verification email.');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser || !auth.currentUser.email) return;
    setBusy(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const cred = EmailAuthProvider.credential(auth.currentUser.email, currentPassword);
      await reauthenticateWithCredential(auth.currentUser, cred);
      await updatePassword(auth.currentUser, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setStatusMsg('Password updated successfully.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Password update failed. Note: Google-only accounts manage passwords via Google.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    try {
      await platformApi.revokeSession(sessionId);
      setSessions((prev) => prev.filter((s) => s.sessionId !== sessionId));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to revoke session.');
    }
  };

  const handleSignOutAll = async () => {
    try {
      await platformApi.logout();
    } catch {
      // Always sign out Firebase client
    }
    await signOut(auth);
    onSignedOut();
  };

  return (
    <main className="max-w-5xl mx-auto px-6 py-10 space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Account &amp; Security</h1>
          <div className="mt-1 text-xs text-slate-500 flex items-center gap-2">
            <span className="font-mono">{user.email}</span>
            <span aria-hidden="true">·</span>
            <span>{user.emailVerified ? 'Email Verified' : 'Email Unverified'}</span>
            <span aria-hidden="true">·</span>
            <span className="capitalize">{user.role} Account</span>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {!user.emailVerified && (
            <button
              type="button"
              onClick={handleSendVerification}
              className="px-4 py-2 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-lg cursor-pointer"
            >
              Send Verification Email
            </button>
          )}
          <button
            type="button"
            onClick={handleSignOutAll}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out All Devices</span>
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg text-sm text-emerald-800">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Profile & Role */}
        <form onSubmit={handleSaveProfile} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="font-display text-lg font-semibold text-slate-900">Profile &amp; Role</h2>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Display Name</label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Platform Role</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as 'user' | 'developer')}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="developer">Developer (Access Developer Console &amp; API Keys)</option>
              <option value="user">Standard User</option>
            </select>
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={securityAlerts}
              onChange={(e) => setSecurityAlerts(e.target.checked)}
              className="rounded border-slate-300 text-blue-600"
            />
            <span>Record security &amp; sign-in alerts in audit history</span>
          </label>
          <button
            type="submit"
            disabled={busy}
            className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
          >
            Save Changes
          </button>
        </form>

        {/* Change Password */}
        <form onSubmit={handleChangePassword} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="font-display text-lg font-semibold text-slate-900">Change Password</h2>
          <p className="text-xs text-slate-500">
            Applies to Email/Password credentials managed by Firebase Authentication.
          </p>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Current Password</label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">New Password</label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="px-4 py-2 text-sm font-medium text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
          >
            Update Password
          </button>
        </form>
      </div>

      {/* Active Sessions */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-slate-900">Active Sessions</h2>
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            {sessions.length} active
          </span>
        </div>
        {sessions.length === 0 ? (
          <p className="text-sm text-slate-500">No active sessions recorded in this runtime.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2 pr-4 font-medium">Session ID</th>
                  <th className="py-2 pr-4 font-medium">Client</th>
                  <th className="py-2 pr-4 font-medium">Last Active</th>
                  <th className="py-2 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sessions.map((s) => (
                  <tr key={s.sessionId} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-4 font-mono text-xs text-slate-800">{s.sessionId}</td>
                    <td className="py-2.5 pr-4 text-xs text-slate-600">{s.clientId}</td>
                    <td className="py-2.5 pr-4 font-mono text-xs text-slate-500 tabular-nums">
                      {new Date(s.lastSeenAt).toLocaleString()}
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleRevokeSession(s.sessionId)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:text-red-700 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Revoke</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Personal Security Audit Log */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4 text-slate-600" />
          <h2 className="font-display text-lg font-semibold text-slate-900">Recent Account Events</h2>
        </div>
        {auditLogs.length === 0 ? (
          <p className="text-sm text-slate-500">No security events recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2 pr-4 font-medium">Event</th>
                  <th className="py-2 pr-4 font-medium">Outcome</th>
                  <th className="py-2 pr-4 font-medium">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.map((log) => (
                  <tr key={log.logId}>
                    <td className="py-2 pr-4 font-mono text-xs text-slate-800">{log.eventType}</td>
                    <td className="py-2 pr-4 text-xs">
                      <span
                        className={
                          log.outcome === 'success'
                            ? 'text-emerald-700 font-medium'
                            : 'text-red-700 font-medium'
                        }
                      >
                        {log.outcome === 'success' ? 'Success' : log.outcome === 'blocked' ? 'Blocked' : 'Failure'}
                      </span>
                    </td>
                    <td className="py-2 pr-4 font-mono text-xs text-slate-500 tabular-nums">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
};
