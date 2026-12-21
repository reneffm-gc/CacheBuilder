import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Backpack,
  CheckCircle2,
  Compass,
  LogIn,
  MapPin,
  MessageSquare,
  Play,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UserPlus,
  Workflow,
} from 'lucide-react';
import { ApiError, authClient } from '../auth/authClient';
import { useAuth } from '../auth/AuthContext';

const FEATURES = [
  {
    icon: MapPin,
    accent: 'bg-emerald-100 text-emerald-700',
    title: 'GPS-Zonen & Radar',
    description:
      'Zeichne Kreise und freie Polygone direkt auf der OpenStreetMap-Karte. Vor Ort zeigt das Radar Distanz und Richtung zur nächsten Station.',
  },
  {
    icon: Backpack,
    accent: 'bg-amber-100 text-amber-700',
    title: 'Gegenstände, Inventar & Charaktere',
    description:
      'Voller Wherigo-Umfang: Figuren ansprechen, Gegenstände einsammeln, im Inventar verwalten und per „Benutze A mit B“ kombinieren.',
  },
  {
    icon: QrCode,
    accent: 'bg-orange-100 text-orange-700',
    title: 'QR-Codes & Druckbogen',
    description:
      'Integrierter Kamera-Scanner mit manuellem Fallback für unterwegs – und fertige QR-Plaketten zum Ausdrucken direkt aus dem Editor.',
  },
  {
    icon: MessageSquare,
    accent: 'bg-violet-100 text-violet-700',
    title: 'Dialoge, Rätsel & Timer',
    description:
      'Multiple-Choice-Fragen, Codewörter, Zahleneingaben sowie Countdown- und Intervall-Timer für spannende Stationen im Gelände.',
  },
  {
    icon: Workflow,
    accent: 'bg-blue-100 text-blue-700',
    title: 'Wenn-Falls-Dann-Logik & Medien',
    description:
      'Statt Lua-Programmierung baust du Regeln einfach per Klick – inklusive Variablen, Bedingungen, Bildern und Sound-Effekten.',
  },
  {
    icon: Play,
    accent: 'bg-teal-100 text-teal-700',
    title: 'Live-Simulator & Final-Koordinaten',
    description:
      'Teste jede Station bequem am Schreibtisch per Klick auf die Karte. Am Ziel erhalten erfolgreiche Cacher direkt die Final-Koordinaten.',
  },
];

const STEPS = [
  {
    number: '1',
    title: 'Spiel im Editor gestalten',
    description:
      'Lege Zonen auf der Karte an, erstelle Gegenstände, Charaktere, QR-Codes und verbinde alles mit einfachen Wenn-Falls-Dann-Regeln.',
  },
  {
    number: '2',
    title: 'Im Simulator testen',
    description:
      'Bewege deine GPS-Position per Mausklick, simuliere QR-Scans, teste Dialoge und spule Timer vor – noch bevor du das Haus verlässt.',
  },
  {
    number: '3',
    title: 'Veröffentlichen & im Listing teilen',
    description:
      'Ein Klick genügt: Den fertigen Spiel-Link und den Start-QR-Code kopierst du direkt in dein Geocaching-Listing. Spieler starten ohne Login.',
  },
];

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

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="min-h-full flex flex-col bg-slate-50 text-slate-900">
      {/* Kopfzeile */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
              <Compass className="h-5 w-5" />
            </span>
            <div className="leading-tight">
              <span className="block text-base font-bold tracking-tight text-slate-900">
                CacheBuilder
              </span>
              <span className="hidden sm:block text-[11px] text-slate-500">cachebuilder.de</span>
            </div>
          </div>
          <nav className="flex items-center gap-2 sm:gap-5 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => scrollToSection('funktionen')}
              className="hidden sm:inline hover:text-emerald-700 transition-colors"
            >
              Funktionen
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('ablauf')}
              className="hidden sm:inline hover:text-emerald-700 transition-colors"
            >
              So funktioniert’s
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('auth-card')}
              className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs sm:text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 transition-colors"
            >
              Owner-Login
            </button>
          </nav>
        </div>
      </header>

      {/* Hero-Bereich mit Erklärung & Anmeldemaske */}
      <section className="relative overflow-hidden border-b border-slate-200 bg-gradient-to-br from-emerald-50 via-white to-teal-50">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 lg:grid-cols-12 lg:py-16">
          {/* Linke Spalte: Vorstellung */}
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-white px-3 py-1 text-xs font-semibold text-emerald-700 shadow-xs">
              <Sparkles className="h-3.5 w-3.5" />
              Interaktive Geocaching-Spiele im Browser
            </div>

            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl lg:text-5xl leading-tight">
              Interaktive Abenteuer für deine Geocaches –{' '}
              <span className="text-emerald-600">ohne Programmierkenntnisse</span>
            </h1>

            <p className="max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
              Mit <strong>CacheBuilder</strong> entwickelst du GPS-gestützte Spiele im Stil von
              Wherigo – erweitert um QR-Codes, Dialoge, Inventar, Timer und Medien. Deine Spieler
              öffnen einfach den Link aus dem Listing und spielen vor Ort direkt im
              Smartphone-Browser.
            </p>

            <ul className="space-y-2.5 text-sm text-slate-700">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                <span>
                  <strong>Kein App-Store &amp; kein Spieler-Login:</strong> Link öffnen oder
                  Start-QR scannen und sofort draußen losspielen.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                <span>
                  <strong>Visueller Wenn-Falls-Dann-Editor:</strong> Komplexe Stories und Rätsel
                  zusammenklicken statt Lua-Code schreiben.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                <span>
                  <strong>Integrierter GPS-Simulator:</strong> Jede Station, jeden QR-Code und
                  jeden Timer bequem vorab am PC testen.
                </span>
              </li>
            </ul>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => scrollToSection('funktionen')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-xs hover:bg-slate-50"
              >
                Funktionen entdecken
              </button>
              <div className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                <Smartphone className="h-4 w-4 text-emerald-600" />
                Optimiert für Smartphone-Browser (HTTPS, GPS &amp; Kamera)
              </div>
            </div>
          </div>

          {/* Rechte Spalte: Anmelden / Registrieren */}
          <div id="auth-card" className="lg:col-span-5 scroll-mt-24">
            <div className="mx-auto w-full max-w-md space-y-4">
              {!apiMode && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 space-y-2">
                  <p>
                    <strong>Lokal-Modus aktiv:</strong> Die Anmeldung wird erst benötigt, wenn
                    CacheBuilder mit dem Laravel-Backend (<code>VITE_STORAGE_MODE=api</code>)
                    verbunden ist.
                  </p>
                  <Link to="/" className="inline-block font-semibold text-amber-900 underline">
                    Direkt zur Übersicht wechseln
                  </Link>
                </div>
              )}

              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-lg space-y-5">
                <div className="space-y-1">
                  <h2 className="text-lg font-bold text-slate-900">Owner-Bereich</h2>
                  <p className="text-xs text-slate-500">
                    Nur Cache-Owner benötigen ein Konto. Spieler spielen ohne Anmeldung.
                  </p>
                </div>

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
                        mode === 'register'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      Registrieren
                    </button>
                  </div>
                ) : (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
                    Die öffentliche Registrierung ist derzeit deaktiviert. Bestehende Owner können
                    sich wie gewohnt anmelden.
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
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Passwort
                    </label>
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

                <div className="flex items-center justify-center gap-1.5 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                  Spielstände der Cacher bleiben lokal auf deren Gerät.
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Funktionen */}
      <section id="funktionen" className="mx-auto w-full max-w-6xl px-4 py-14 scroll-mt-16">
        <div className="text-center max-w-2xl mx-auto">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Alles, was du von Wherigo kennst – plus QR-Codes
          </h2>
          <p className="mt-2 text-sm text-slate-600 sm:text-base">
            Von der einfachen Rätselrunde bis zum aufwändigen Story-Cache mit Inventar, Figuren,
            Sound und Timer.
          </p>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <article
                key={feature.title}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-shadow hover:shadow-md"
              >
                <span
                  className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${feature.accent}`}
                >
                  <Icon className="h-5 w-5" />
                </span>
                <h3 className="mt-4 text-base font-bold text-slate-900">{feature.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  {feature.description}
                </p>
              </article>
            );
          })}
        </div>
      </section>

      {/* So funktioniert's */}
      <section id="ablauf" className="border-t border-slate-200 bg-white scroll-mt-16">
        <div className="mx-auto max-w-6xl px-4 py-14">
          <div className="text-center max-w-2xl mx-auto">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              In 3 Schritten zum fertigen Cache-Spiel
            </h2>
            <p className="mt-2 text-sm text-slate-600 sm:text-base">
              Kein Kompilieren, keine Dateiformate – alles läuft direkt im Browser.
            </p>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {STEPS.map((step) => (
              <div
                key={step.number}
                className="rounded-2xl border border-slate-200 bg-slate-50 p-6 space-y-3"
              >
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-emerald-600 text-sm font-bold text-white shadow-xs">
                  {step.number}
                </span>
                <h3 className="text-base font-bold text-slate-900">{step.title}</h3>
                <p className="text-sm leading-relaxed text-slate-600">{step.description}</p>
              </div>
            ))}
          </div>

          <div className="mt-10 text-center">
            <button
              type="button"
              onClick={() => scrollToSection('auth-card')}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 transition-colors"
            >
              {registrationEnabled ? 'Jetzt Konto erstellen & starten' : 'Zum Owner-Login'}
            </button>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto border-t border-slate-200 bg-slate-50 py-6 text-center text-xs text-slate-500">
        cachebuilder.de · Interaktive WebApps für die Geocaching-Community<br/>
        <a href="https://reneffm-gc.de/de/impressum">Impressum</a> | <a href="https://reneffm-gc.de/de/datenschutzerklaerung">Datenschutzerklärung</a>
      </footer>
    </div>
  );
}
