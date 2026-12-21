import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Compass, LogIn, UserPlus } from 'lucide-react';
import { ApiError, authClient } from '../auth/authClient';
import { useAuth } from '../auth/AuthContext';

export function AuthPage() {
  const { login, register, apiMode } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const initialMode = location.pathname === '/register' ? 'register' : 'login';

  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [registrationEnabled, setRegistrationEnabled] = useState(true);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  useEffect(() => {
    if (!apiMode) return;
    let cancelled = false;
    authClient
      .getPublicSettings()
      .then((settings) => {
        if (cancelled) return;
        setRegistrationEnabled(settings.registrationEnabled);
        if (!settings.registrationEnabled) {
          setMode('login');
        }
      })
      .catch(() => {
        // Bei Netzwerkfehler Standard (true) belassen; Backend prüft ohnehin verbindlich
      });
    return () => {
      cancelled = true;
    };
  }, [apiMode]);

  const from = (location.state as { from?: string } | null)?.from || '/';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setSubmitting(true);

    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await register(name, email, password, passwordConfirm);
      }
      navigate(from, { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        if (err.fieldErrors) setFieldErrors(err.fieldErrors);
      } else {
        setError('Verbindung zum Server fehlgeschlagen.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const firstFieldError = (key: string) => fieldErrors[key]?.[0];

  return (
    <div className="min-h-full flex flex-col items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-sm">
            <Compass className="h-7 w-7" />
          </div>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">CacheBuilder</h1>
          <p className="mt-1 text-sm text-slate-600">
            Konto für Cache-Owner – Spieler spielen weiterhin ohne Anmeldung.
          </p>
        </div>

        {!apiMode && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 space-y-2">
            <p>
              <strong>Lokal-Modus aktiv:</strong> Die Anmeldung wird erst benötigt, wenn
              CacheBuilder mit dem Laravel-Backend (<code>VITE_STORAGE_MODE=api</code>) verbunden ist.
            </p>
            <Link to="/" className="inline-block font-semibold text-amber-900 underline">
              Direkt zur Übersicht wechseln
            </Link>
          </div>
        )}

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
          {registrationEnabled ? (
            <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1 text-sm font-semibold">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                  setFieldErrors({});
                }}
                className={`rounded-lg py-2 transition-colors ${
                  mode === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Anmelden
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                  setFieldErrors({});
                }}
                className={`rounded-lg py-2 transition-colors ${
                  mode === 'register' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Registrieren
              </button>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
              Die öffentliche Registrierung ist derzeit deaktiviert. Bestehende Owner können sich
              wie gewohnt anmelden.
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Owner-Name / Benutzername
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="z. B. Waldgeist"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
                />
                {firstFieldError('name') && (
                  <p className="mt-1 text-xs text-red-600">{firstFieldError('name')}</p>
                )}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">E-Mail</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@beispiel.de"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
              />
              {firstFieldError('email') && (
                <p className="mt-1 text-xs text-red-600">{firstFieldError('email')}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Passwort</label>
              <input
                type="password"
                required
                minLength={mode === 'register' ? 8 : undefined}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'register' ? 'Mindestens 8 Zeichen' : '••••••••'}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
              />
              {firstFieldError('password') && (
                <p className="mt-1 text-xs text-red-600">{firstFieldError('password')}</p>
              )}
            </div>

            {mode === 'register' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Passwort bestätigen
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={passwordConfirm}
                  onChange={(e) => setPasswordConfirm(e.target.value)}
                  placeholder="Passwort wiederholen"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || !apiMode}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {mode === 'login' ? (
                <>
                  <LogIn className="h-4 w-4" />
                  {submitting ? 'Wird angemeldet…' : 'Anmelden'}
                </>
              ) : (
                <>
                  <UserPlus className="h-4 w-4" />
                  {submitting ? 'Konto wird erstellt…' : 'Kostenlos registrieren'}
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
