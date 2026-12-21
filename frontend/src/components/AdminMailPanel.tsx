import { useEffect, useState } from 'react';
import { CheckCircle2, Mail, Save, Send } from 'lucide-react';
import { ApiError, authClient } from '../auth/authClient';
import { useI18n } from '../i18n/I18nContext';

interface AdminMailPanelProps {
  currentUserEmail: string;
  onToast: (message: string) => void;
}

export function AdminMailPanel({ currentUserEmail, onToast }: AdminMailPanelProps) {
  const { t } = useI18n();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  const [mailer, setMailer] = useState<'smtp' | 'log'>('log');
  const [host, setHost] = useState('');
  const [port, setPort] = useState(587);
  const [encryption, setEncryption] = useState<'tls' | 'ssl' | ''>('tls');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [hasPassword, setHasPassword] = useState(false);
  const [clearPassword, setClearPassword] = useState(false);
  const [fromAddress, setFromAddress] = useState('noreply@cachebuilder.de');
  const [fromName, setFromName] = useState('CacheBuilder');
  const [requireEmailVerification, setRequireEmailVerification] = useState(false);
  const [testEmail, setTestEmail] = useState(currentUserEmail);

  useEffect(() => {
    setLoading(true);
    authClient
      .getAdminMailSettings()
      .then((cfg) => {
        setMailer(cfg.mailer === 'smtp' ? 'smtp' : 'log');
        setHost(cfg.host || '');
        setPort(cfg.port || 587);
        setEncryption(cfg.encryption === 'ssl' ? 'ssl' : cfg.encryption === 'tls' ? 'tls' : '');
        setUsername(cfg.username || '');
        setHasPassword(cfg.hasPassword);
        setFromAddress(cfg.fromAddress || 'noreply@cachebuilder.de');
        setFromName(cfg.fromName || 'CacheBuilder');
        setRequireEmailVerification(cfg.requireEmailVerification);
      })
      .catch((err) => {
        setError(err instanceof ApiError ? err.message : t('admin.mail.loadError'));
      })
      .finally(() => setLoading(false));
  }, [t]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const saved = await authClient.updateAdminMailSettings({
        mailer,
        host: host.trim(),
        port: Number(port) || 587,
        encryption,
        username: username.trim(),
        password: password || undefined,
        clearPassword,
        fromAddress: fromAddress.trim(),
        fromName: fromName.trim(),
        requireEmailVerification,
      });
      setHasPassword(saved.hasPassword);
      setPassword('');
      setClearPassword(false);
      onToast(t('admin.mail.savedToast'));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('admin.mail.saveError'));
    } finally {
      setSaving(false);
    }
  };

  const handleSendTest = async () => {
    setTestResult(null);
    setSendingTest(true);
    try {
      const res = await authClient.sendTestMail(testEmail.trim());
      setTestResult({ ok: true, message: res.message });
    } catch (err) {
      setTestResult({
        ok: false,
        message: err instanceof ApiError ? err.message : t('admin.mail.testError'),
      });
    } finally {
      setSendingTest(false);
    }
  };

  if (loading) {
    return (
      <div className="mt-4 border-t border-amber-200 pt-4 text-center text-xs text-slate-500">
        {t('common.loading')}
      </div>
    );
  }

  return (
    <div className="mt-4 space-y-4 border-t border-amber-200 pt-4">
      <form
        onSubmit={(e) => void handleSave(e)}
        className="rounded-xl border border-amber-200 bg-white p-4 space-y-3"
      >
        <div className="flex items-center gap-2">
          <Mail className="h-4 w-4 text-amber-600" />
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800">
            {t('admin.mail.title')}
          </h3>
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              {t('admin.mail.mailer')}
            </label>
            <select
              value={mailer}
              onChange={(e) => setMailer(e.target.value as 'smtp' | 'log')}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="smtp">SMTP</option>
              <option value="log">{t('admin.mail.mailerLog')}</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              {t('admin.mail.host')}
            </label>
            <input
              type="text"
              required={mailer === 'smtp'}
              value={host}
              onChange={(e) => setHost(e.target.value)}
              placeholder="smtp.example.de"
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              {t('admin.mail.port')}
            </label>
            <input
              type="number"
              min={1}
              max={65535}
              value={port}
              onChange={(e) => setPort(Number(e.target.value) || 587)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              {t('admin.mail.encryption')}
            </label>
            <select
              value={encryption}
              onChange={(e) => setEncryption(e.target.value as 'tls' | 'ssl' | '')}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="tls">STARTTLS (587)</option>
              <option value="ssl">SSL / TLS (465)</option>
              <option value="">{t('admin.mail.encNone')}</option>
            </select>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              {t('admin.mail.username')}
            </label>
            <input
              type="text"
              autoComplete="off"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="noreply@cachebuilder.de"
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              {t('admin.mail.password')}{' '}
              {hasPassword && (
                <span className="font-normal text-emerald-700">
                  ({t('admin.mail.passwordStored')})
                </span>
              )}
            </label>
            <input
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (e.target.value) setClearPassword(false);
              }}
              placeholder={hasPassword ? '••••••••' : ''}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            {hasPassword && (
              <label className="mt-1 inline-flex items-center gap-1 text-[10px] text-slate-500 cursor-pointer">
                <input
                  type="checkbox"
                  checked={clearPassword}
                  onChange={(e) => setClearPassword(e.target.checked)}
                />
                {t('admin.mail.clearPassword')}
              </label>
            )}
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              {t('admin.mail.fromAddress')}
            </label>
            <input
              type="email"
              value={fromAddress}
              onChange={(e) => setFromAddress(e.target.value)}
              placeholder="noreply@cachebuilder.de"
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              {t('admin.mail.fromName')}
            </label>
            <input
              type="text"
              value={fromName}
              onChange={(e) => setFromName(e.target.value)}
              placeholder="CacheBuilder"
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
          </div>
        </div>

        <label className="flex items-start gap-2 rounded-lg bg-amber-50/60 border border-amber-100 px-3 py-2 text-xs text-slate-800 cursor-pointer">
          <input
            type="checkbox"
            checked={requireEmailVerification}
            onChange={(e) => setRequireEmailVerification(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-emerald-600"
          />
          <span>
            <strong>{t('admin.mail.requireVerifyLabel')}</strong>{' '}
            <span className="text-slate-600">{t('admin.mail.requireVerifyHint')}</span>
          </span>
        </label>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? t('dashboard.adminSaving') : t('common.save')}
          </button>
        </div>
      </form>

      <div className="rounded-xl border border-amber-200 bg-white p-4 space-y-2.5">
        <div className="text-xs font-bold uppercase tracking-wide text-slate-700">
          {t('admin.mail.testTitle')}
        </div>
        <p className="text-[11px] text-slate-500">{t('admin.mail.testHint')}</p>
        <div className="flex flex-wrap gap-2">
          <input
            type="email"
            value={testEmail}
            onChange={(e) => setTestEmail(e.target.value)}
            placeholder={currentUserEmail}
            className="flex-1 min-w-[200px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
          />
          <button
            type="button"
            disabled={sendingTest || !testEmail.trim()}
            onClick={() => void handleSendTest()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            {sendingTest ? t('admin.mail.sending') : t('admin.mail.sendTestBtn')}
          </button>
        </div>
        {testResult && (
          <div
            className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${
              testResult.ok
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-red-200 bg-red-50 text-red-700'
            }`}
          >
            {testResult.ok && <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
            <span>{testResult.message}</span>
          </div>
        )}
      </div>
    </div>
  );
}
