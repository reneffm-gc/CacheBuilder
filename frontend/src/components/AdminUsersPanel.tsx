import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  KeyRound,
  RefreshCw,
  Search,
  Shield,
  ShieldOff,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { ApiError, authClient, type AdminUser } from '../auth/authClient';
import { useI18n } from '../i18n/I18nContext';

interface AdminUsersPanelProps {
  currentUserId: number;
  onToast: (message: string) => void;
}

type UserFilter = 'all' | 'admins' | 'blocked';

export function AdminUsersPanel({ currentUserId, onToast }: AdminUsersPanelProps) {
  const { locale, t } = useI18n();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<UserFilter>('all');
  const [busyId, setBusyId] = useState<number | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newIsAdmin, setNewIsAdmin] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const [resetUserId, setResetUserId] = useState<number | null>(null);
  const [resetPassword, setResetPassword] = useState('');

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await authClient.listAdminUsers();
      setUsers(list);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('admin.users.loadError'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (filter === 'admins' && !u.isAdmin) return false;
      if (filter === 'blocked' && !u.isBlocked) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q)
      );
    });
  }, [users, search, filter]);

  const formatDate = (iso: string | null) => {
    if (!iso) return '—';
    try {
      return new Intl.DateTimeFormat(locale === 'de' ? 'de-DE' : 'en-US', {
        dateStyle: 'medium',
      }).format(new Date(iso));
    } catch {
      return iso.slice(0, 10);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    setCreating(true);
    try {
      const created = await authClient.createAdminUser({
        name: newName.trim(),
        email: newEmail.trim(),
        password: newPassword,
        isAdmin: newIsAdmin,
      });
      setUsers((prev) => [...prev, created]);
      setNewName('');
      setNewEmail('');
      setNewPassword('');
      setNewIsAdmin(false);
      setShowCreate(false);
      onToast(t('admin.users.createdToast', { name: created.name }));
    } catch (err) {
      setCreateError(err instanceof ApiError ? err.message : t('admin.users.actionError'));
    } finally {
      setCreating(false);
    }
  };

  const handleToggleRole = async (target: AdminUser) => {
    setBusyId(target.id);
    try {
      const updated = await authClient.updateAdminUser(target.id, {
        isAdmin: !target.isAdmin,
      });
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      onToast(
        updated.isAdmin
          ? t('admin.users.promotedToast', { name: updated.name })
          : t('admin.users.demotedToast', { name: updated.name })
      );
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : t('admin.users.actionError'));
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleBlocked = async (target: AdminUser) => {
    setBusyId(target.id);
    try {
      const updated = await authClient.updateAdminUser(target.id, {
        isBlocked: !target.isBlocked,
      });
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      onToast(
        updated.isBlocked
          ? t('admin.users.blockedToast', { name: updated.name })
          : t('admin.users.unblockedToast', { name: updated.name })
      );
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : t('admin.users.actionError'));
    } finally {
      setBusyId(null);
    }
  };

  const handleResetPassword = async (e: React.FormEvent, target: AdminUser) => {
    e.preventDefault();
    if (resetPassword.length < 8) return;
    setBusyId(target.id);
    try {
      await authClient.updateAdminUser(target.id, { password: resetPassword });
      setResetUserId(null);
      setResetPassword('');
      onToast(t('admin.users.passwordResetToast', { name: target.name }));
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : t('admin.users.actionError'));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (target: AdminUser) => {
    if (!window.confirm(t('admin.users.deleteConfirm', { name: target.name, email: target.email }))) {
      return;
    }
    setBusyId(target.id);
    try {
      await authClient.deleteAdminUser(target.id);
      setUsers((prev) => prev.filter((u) => u.id !== target.id));
      onToast(t('admin.users.deletedToast', { name: target.name }));
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : t('admin.users.actionError'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mt-4 space-y-4 border-t border-amber-200 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('admin.users.searchPlaceholder')}
              className="w-full rounded-lg border border-amber-200 bg-white pl-8 pr-2.5 py-1.5 text-xs focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div className="inline-flex rounded-lg border border-amber-200 bg-white p-0.5 text-[11px] font-semibold">
            {(
              [
                { id: 'all', label: t('admin.users.filterAll') },
                { id: 'admins', label: t('admin.users.filterAdmins') },
                { id: 'blocked', label: t('admin.users.filterBlocked') },
              ] as Array<{ id: UserFilter; label: string }>
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setFilter(pill.id)}
                className={`rounded-md px-2 py-1 transition-colors ${
                  filter === pill.id
                    ? 'bg-amber-600 text-white'
                    : 'text-slate-600 hover:bg-amber-50'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadUsers()}
            title={t('admin.users.refresh')}
            className="rounded-lg border border-amber-200 bg-white p-1.5 text-slate-600 hover:bg-amber-100"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => {
              setShowCreate((v) => !v);
              setCreateError(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <UserPlus className="h-3.5 w-3.5" />
            {t('admin.users.createBtn')}
          </button>
        </div>
      </div>

      {showCreate && (
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="rounded-xl border border-emerald-200 bg-white p-4 space-y-3"
        >
          <h3 className="text-xs font-bold uppercase tracking-wide text-emerald-800">
            {t('admin.users.createTitle')}
          </h3>
          {createError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {createError}
            </div>
          )}
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={t('auth.nameLabel')}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <input
              type="email"
              required
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder={t('auth.emailLabel')}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder={t('admin.users.passwordMin')}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <select
              value={newIsAdmin ? 'admin' : 'owner'}
              onChange={(e) => setNewIsAdmin(e.target.value === 'admin')}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="owner">{t('admin.users.roleOwner')}</option>
              <option value="admin">{t('admin.users.roleAdmin')}</option>
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={creating}
              className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {creating ? t('dashboard.adminSaving') : t('admin.users.createSubmit')}
            </button>
          </div>
        </form>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      {loading && users.length === 0 ? (
        <div className="py-4 text-center text-xs text-slate-500">{t('common.loading')}</div>
      ) : filteredUsers.length === 0 ? (
        <div className="rounded-xl border border-dashed border-amber-200 bg-white/70 p-4 text-center text-xs text-slate-500">
          {t('admin.users.empty')}
        </div>
      ) : (
        <div className="space-y-2">
          {filteredUsers.map((u) => {
            const isSelf = u.id === currentUserId;
            const isProtected = isSelf || u.isSuperAdmin;
            const isBusy = busyId === u.id;

            return (
              <div
                key={u.id}
                className={`rounded-xl border bg-white p-3 space-y-2 ${
                  u.isBlocked ? 'border-red-200 bg-red-50/40' : 'border-amber-100'
                }`}
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-sm font-bold text-slate-900">
                        {u.name}
                        {isSelf && (
                          <span className="ml-1 text-[11px] font-medium text-slate-500">
                            {t('admin.users.you')}
                          </span>
                        )}
                      </span>
                      {u.isSuperAdmin ? (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-800">
                          {t('admin.users.roleSuperAdmin')}
                        </span>
                      ) : u.isAdmin ? (
                        <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold uppercase text-indigo-800">
                          {t('admin.users.roleAdmin')}
                        </span>
                      ) : (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-600">
                          {t('admin.users.roleOwner')}
                        </span>
                      )}
                      {u.isBlocked ? (
                        <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold uppercase text-red-700">
                          {t('admin.users.statusBlocked')}
                        </span>
                      ) : (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-emerald-700">
                          {t('admin.users.statusActive')}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500">
                      <span className="truncate">{u.email}</span>
                      <span>
                        {t('admin.users.gamesCount', { count: u.gamesCount })}
                      </span>
                      <span>
                        {t('admin.users.registeredAt', { date: formatDate(u.createdAt) })}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy || isProtected}
                      title={
                        isProtected
                          ? t('admin.users.protectedHint')
                          : u.isAdmin
                          ? t('admin.users.makeOwner')
                          : t('admin.users.makeAdmin')
                      }
                      onClick={() => void handleToggleRole(u)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-indigo-50 hover:border-indigo-200 hover:text-indigo-700 disabled:opacity-40"
                    >
                      {u.isAdmin ? (
                        <>
                          <ShieldOff className="h-3 w-3" /> {t('admin.users.makeOwner')}
                        </>
                      ) : (
                        <>
                          <Shield className="h-3 w-3" /> {t('admin.users.makeAdmin')}
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={isBusy || isProtected}
                      title={
                        isProtected
                          ? t('admin.users.protectedHint')
                          : u.isBlocked
                          ? t('admin.users.unblock')
                          : t('admin.users.block')
                      }
                      onClick={() => void handleToggleBlocked(u)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold disabled:opacity-40 ${
                        u.isBlocked
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                          : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                      }`}
                    >
                      {u.isBlocked ? (
                        <>
                          <CheckCircle2 className="h-3 w-3" /> {t('admin.users.unblock')}
                        </>
                      ) : (
                        <>
                          <Ban className="h-3 w-3" /> {t('admin.users.block')}
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      title={t('admin.users.resetPassword')}
                      onClick={() => {
                        setResetUserId(resetUserId === u.id ? null : u.id);
                        setResetPassword('');
                      }}
                      className="rounded-lg border border-slate-200 bg-slate-50 p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      disabled={isBusy || isProtected}
                      title={
                        isProtected ? t('admin.users.protectedHint') : t('common.delete')
                      }
                      onClick={() => void handleDelete(u)}
                      className="rounded-lg border border-slate-200 bg-slate-50 p-1.5 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {resetUserId === u.id && (
                  <form
                    onSubmit={(e) => void handleResetPassword(e, u)}
                    className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2"
                  >
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={resetPassword}
                      onChange={(e) => setResetPassword(e.target.value)}
                      placeholder={t('admin.users.newPasswordPlaceholder')}
                      className="flex-1 min-w-[180px] rounded-lg border border-slate-300 px-2.5 py-1 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={isBusy || resetPassword.length < 8}
                      className="rounded-lg bg-slate-900 px-3 py-1 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                    >
                      {t('admin.users.savePassword')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setResetUserId(null);
                        setResetPassword('');
                      }}
                      className="text-xs text-slate-500 hover:underline"
                    >
                      {t('common.cancel')}
                    </button>
                  </form>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
