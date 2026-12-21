import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, KeyRound, Trash2, UserCog, X } from 'lucide-react';
import { ApiError, authClient } from '../auth/authClient';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';

interface AccountModalProps {
  onClose: () => void;
}

type AccountTab = 'profile' | 'password' | 'delete';

export function AccountModal({ onClose }: AccountModalProps) {
  const { user, setCurrentUser } = useAuth();
  const { locale, t } = useI18n();
  const navigate = useNavigate();

  const [tab, setTab] = useState<AccountTab>('profile');
  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [profilePassword, setProfilePassword] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirmed, setDeleteConfirmed] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  if (!user) return null;

  const emailChanged = email.trim().toLowerCase() !== user.email.toLowerCase();

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setBusy(true);
    try {
      const res = await authClient.updateProfile({
        name: name.trim(),
        email: email.trim(),
        currentPassword: emailChanged ? profilePassword : undefined,
        locale,
      });
      setCurrentUser(res.user);
      setProfilePassword('');
      setSuccess(
        res.verificationSent ? t('account.profileSavedVerify') : t('account.profileSaved')
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('account.errorGeneric'));
    } finally {
      setBusy(false);
    }
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setBusy(true);
    try {
      const res = await authClient.updatePassword({
        currentPassword,
        password: newPassword,
        passwordConfirmation: confirmPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSuccess(res.message || t('account.passwordSaved'));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('account.errorGeneric'));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deleteConfirmed) return;
    setError(null);
    setSuccess(null);
    setBusy(true);
    try {
      await authClient.deleteAccount(deletePassword);
      setCurrentUser(null);
      onClose();
      navigate('/login', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('account.errorGeneric'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <UserCog className="h-4 w-4 text-emerald-600" />
              {t('account.title')}
            </h2>
            <p className="text-xs text-slate-500">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-3 rounded-xl bg-slate-100 p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setTab('profile');
              setError(null);
              setSuccess(null);
            }}
            className={`rounded-lg py-1.5 transition-colors ${
              tab === 'profile' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            {t('account.tabProfile')}
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('password');
              setError(null);
              setSuccess(null);
            }}
            className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 transition-colors ${
              tab === 'password' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <KeyRound className="h-3 w-3" />
            {t('account.tabPassword')}
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('delete');
              setError(null);
              setSuccess(null);
            }}
            className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 transition-colors ${
              tab === 'delete' ? 'bg-white text-red-700 shadow-xs' : 'text-slate-600'
            }`}
          >
            <Trash2 className="h-3 w-3" />
            {t('account.tabDelete')}
          </button>
        </div>

        {success && (
          <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span>{success}</span>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
            {error}
          </div>
        )}

        {tab === 'profile' && (
          <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t('auth.nameLabel')}
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t('auth.emailLabel')}
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>

            {emailChanged && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 space-y-2">
                <p className="text-[11px] text-amber-900">{t('account.emailChangeHint')}</p>
                <input
                  type="password"
                  required
                  value={profilePassword}
                  onChange={(e) => setProfilePassword(e.target.value)}
                  placeholder={t('account.currentPasswordPlaceholder')}
                  className="w-full rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs focus:border-emerald-500 focus:outline-none"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {busy ? t('dashboard.adminSaving') : t('common.save')}
            </button>
          </form>
        )}

        {tab === 'password' && (
          <form onSubmit={(e) => void handleSavePassword(e)} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t('account.currentPasswordLabel')}
              </label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t('auth.newPasswordLabel')}
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder={t('auth.passwordPlaceholderNew')}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t('auth.passwordConfirmLabel')}
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder={t('auth.passwordConfirmPlaceholder')}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <p className="text-[11px] text-slate-500">{t('account.passwordSessionsHint')}</p>
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {busy ? t('dashboard.adminSaving') : t('account.passwordSubmit')}
            </button>
          </form>
        )}

        {tab === 'delete' && (
          <div className="space-y-3">
            {user.isSuperAdmin ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                {t('account.deleteSuperAdminBlocked')}
              </div>
            ) : (
              <form onSubmit={(e) => void handleDeleteAccount(e)} className="space-y-3">
                <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-900 space-y-1.5">
                  <div className="flex items-center gap-1.5 font-bold text-red-800">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    {t('account.deleteWarningTitle')}
                  </div>
                  <p className="leading-relaxed">{t('account.deleteWarningText')}</p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t('account.currentPasswordLabel')}
                  </label>
                  <input
                    type="password"
                    required
                    value={deletePassword}
                    onChange={(e) => setDeletePassword(e.target.value)}
                    placeholder={t('account.currentPasswordPlaceholder')}
                    className="w-full rounded-xl border border-red-300 px-3 py-2 text-sm focus:border-red-500 focus:outline-none"
                  />
                </div>

                <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={deleteConfirmed}
                    onChange={(e) => setDeleteConfirmed(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-red-600"
                  />
                  <span>{t('account.deleteConfirmCheckbox')}</span>
                </label>

                <button
                  type="submit"
                  disabled={busy || !deleteConfirmed || !deletePassword}
                  className="w-full rounded-xl bg-red-600 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                >
                  {busy ? t('account.deleting') : t('account.deleteSubmit')}
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
