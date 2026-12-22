import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Backpack,
  CheckCircle2,
  Compass,
  Gamepad2,
  GitBranch,
  Languages,
  LogIn,
  MapPin,
  MessageSquare,
  Play,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UserPlus,
  WifiOff,
} from 'lucide-react';
import { ApiError, authClient, type PowSolution } from '../auth/authClient';
import { useAuth } from '../auth/AuthContext';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { ThemeToggle } from '../components/ThemeToggle';
import { PowCaptcha } from '../components/PowCaptcha';
import { usePageSeo } from '../hooks/usePageSeo';
import { useI18n } from '../i18n/I18nContext';

export function AuthPage() {
  const { login, register, apiMode } = useAuth();
  const { locale, setLocale, t } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();
  const initialMode = location.pathname === '/register' ? 'register' : 'login';

  useEffect(() => {
    if (location.pathname === '/en' && locale !== 'en') {
      setLocale('en');
    }
  }, [location.pathname, locale, setLocale]);

  const isIndexable = location.pathname === '/' || location.pathname === '/en';
  const isEnRoute = location.pathname === '/en';

  usePageSeo({
    title: t('seo.homeTitle'),
    description: t('seo.homeDescription'),
    canonicalPath: isEnRoute ? '/en' : '/',
    robots: isIndexable ? 'index, follow' : 'noindex, follow',
    ogLocale: locale === 'en' ? 'en_US' : 'de_DE',
    ogImage:
      locale === 'en'
        ? 'https://cachebuilder.de/og-image-en.png'
        : 'https://cachebuilder.de/og-image.png',
  });

  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>(initialMode);
  const [registrationEnabled, setRegistrationEnabled] = useState(true);
  const [captchaEnabled, setCaptchaEnabled] = useState(false);
  const [captchaSolution, setCaptchaSolution] = useState<PowSolution | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);
  const [honeypot, setHoneypot] = useState('');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  const isVerifyRoute = location.pathname === '/verify-email';
  const isResetRoute = location.pathname === '/reset-password';
  const searchParams = new URLSearchParams(location.search);
  const resetToken = searchParams.get('token') || '';
  const resetEmail = searchParams.get('email') || '';

  useEffect(() => {
    if (!apiMode) return;
    let cancelled = false;
    authClient
      .getPublicSettings()
      .then((settings) => {
        if (cancelled) return;
        setRegistrationEnabled(settings.registrationEnabled);
        setCaptchaEnabled(Boolean(settings.captchaEnabled));
        if (!settings.registrationEnabled && mode === 'register') {
          setMode('login');
        }
      })
      .catch(() => {
        // Backend prüft ohnehin verbindlich
      });
    return () => {
      cancelled = true;
    };
  }, [apiMode]);

  // Automatische E-Mail-Verifizierung unter /verify-email
  useEffect(() => {
    if (!apiMode || !isVerifyRoute) return;
    const vid = searchParams.get('id');
    const hash = searchParams.get('hash');
    const expires = searchParams.get('expires');
    const signature = searchParams.get('signature');
    if (!vid || !hash || !expires || !signature) {
      setError(t('auth.verifyInvalid'));
      return;
    }
    let cancelled = false;
    setSubmitting(true);
    setError(null);
    authClient
      .verifyEmail({ id: vid, hash, expires, signature })
      .then((res) => {
        if (!cancelled) {
          setNotice(res.message || t('auth.verifySuccess'));
          setMode('login');
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof ApiError ? err.message : t('auth.verifyInvalid'));
        }
      })
      .finally(() => {
        if (!cancelled) setSubmitting(false);
      });
    return () => {
      cancelled = true;
    };
  }, [apiMode, isVerifyRoute, location.search]);

  const from = (location.state as { from?: string } | null)?.from || '/';

  const handleResendVerification = async (targetEmail: string) => {
    if (!targetEmail) return;
    setResending(true);
    setError(null);
    try {
      const res = await authClient.resendVerification(targetEmail, locale);
      setNotice(res.message);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('auth.connectionError'));
    } finally {
      setResending(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setUnverifiedEmail(null);
    setFieldErrors({});
    setSubmitting(true);

    try {
      if (isResetRoute) {
        const res = await authClient.resetPassword({
          email: resetEmail || email,
          token: resetToken,
          password,
          passwordConfirmation: passwordConfirm,
        });
        setNotice(res.message);
        setPassword('');
        setPasswordConfirm('');
        navigate('/login', { replace: true });
        return;
      }

      if (mode === 'forgot') {
        const res = await authClient.forgotPassword(email, locale);
        setNotice(res.message);
        return;
      }

      if (mode === 'login') {
        await login(email, password);
        navigate(from, { replace: true });
      } else {
        const res = await register(name, email, password, passwordConfirm, {
          captcha: captchaSolution,
          website: honeypot,
          locale,
        });
        if (res.requiresVerification) {
          setNotice(res.message || t('auth.verifyCheckInbox'));
          setUnverifiedEmail(res.email || email);
          setMode('login');
          setPassword('');
          setPasswordConfirm('');
          setCaptchaReset((c) => c + 1);
          return;
        }
        navigate(from, { replace: true });
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        if (err.code === 'email_not_verified') {
          setUnverifiedEmail(email);
        }
        if (err.fieldErrors) setFieldErrors(err.fieldErrors);
        if (mode === 'register') {
          setCaptchaReset((c) => c + 1);
        }
      } else {
        setError(t('auth.connectionError'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const firstFieldError = (key: string) => fieldErrors[key]?.[0];

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const features = [
    {
      icon: MapPin,
      accent: 'bg-emerald-100 text-emerald-700',
      title: t('landing.feature1Title'),
      description: t('landing.feature1Text'),
    },
    {
      icon: Gamepad2,
      accent: 'bg-indigo-100 text-indigo-700',
      title: t('landing.feature2Title'),
      description: t('landing.feature2Text'),
    },
    {
      icon: Compass,
      accent: 'bg-teal-100 text-teal-700',
      title: t('landing.feature3Title'),
      description: t('landing.feature3Text'),
    },
    {
      icon: MessageSquare,
      accent: 'bg-fuchsia-100 text-fuchsia-700',
      title: t('landing.feature4Title'),
      description: t('landing.feature4Text'),
    },
    {
      icon: Backpack,
      accent: 'bg-amber-100 text-amber-700',
      title: t('landing.feature5Title'),
      description: t('landing.feature5Text'),
    },
    {
      icon: QrCode,
      accent: 'bg-orange-100 text-orange-700',
      title: t('landing.feature6Title'),
      description: t('landing.feature6Text'),
    },
    {
      icon: GitBranch,
      accent: 'bg-blue-100 text-blue-700',
      title: t('landing.feature7Title'),
      description: t('landing.feature7Text'),
    },
    {
      icon: Languages,
      accent: 'bg-sky-100 text-sky-700',
      title: t('landing.feature8Title'),
      description: t('landing.feature8Text'),
    },
    {
      icon: Play,
      accent: 'bg-rose-100 text-rose-700',
      title: t('landing.feature9Title'),
      description: t('landing.feature9Text'),
    },
  ];

  const steps = [
    { number: '1', title: t('landing.step1Title'), description: t('landing.step1Text') },
    { number: '2', title: t('landing.step2Title'), description: t('landing.step2Text') },
    { number: '3', title: t('landing.step3Title'), description: t('landing.step3Text') },
  ];

  const faqs = [
    { q: t('landing.faq1Q'), a: t('landing.faq1A') },
    { q: t('landing.faq2Q'), a: t('landing.faq2A') },
    { q: t('landing.faq3Q'), a: t('landing.faq3A') },
    { q: t('landing.faq4Q'), a: t('landing.faq4A') },
    { q: t('landing.faq5Q'), a: t('landing.faq5A') },
    { q: t('landing.faq6Q'), a: t('landing.faq6A') },
  ];

  return (
    <div className="min-h-full flex flex-col bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <Link to={locale === 'en' ? '/en' : '/'} className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
              <Compass className="h-5 w-5" />
            </span>
            <div className="leading-tight">
              <span className="block text-base font-bold tracking-tight text-slate-900">
                CacheBuilder
              </span>
              <span className="hidden sm:block text-[11px] text-slate-500">cachebuilder.de</span>
            </div>
          </Link>
          <nav
            aria-label="Hauptnavigation"
            className="flex items-center gap-2 sm:gap-4 text-sm font-medium text-slate-600"
          >
            <a
              href="#funktionen"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('funktionen');
              }}
              className="hidden md:inline hover:text-emerald-700 transition-colors"
            >
              {t('landing.navFeatures')}
            </a>
            <a
              href="#ablauf"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('ablauf');
              }}
              className="hidden md:inline hover:text-emerald-700 transition-colors"
            >
              {t('landing.navHowItWorks')}
            </a>
            <a
              href="#faq"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('faq');
              }}
              className="hidden md:inline hover:text-emerald-700 transition-colors"
            >
              {t('landing.navFaq')}
            </a>
            <LanguageSwitcher />
            <ThemeToggle />
            <a
              href="#auth-card"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('auth-card');
              }}
              className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs sm:text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 transition-colors"
            >
              {t('landing.navLogin')}
            </a>
          </nav>
        </div>
      </header>

      <main className="flex-1">
      <section className="relative overflow-hidden border-b border-slate-200 bg-gradient-to-br from-emerald-50 via-white to-teal-50 dark:from-slate-900 dark:via-slate-950 dark:to-emerald-950/60">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 lg:grid-cols-12 lg:py-16">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-white px-3 py-1 text-xs font-semibold text-emerald-700 shadow-xs">
              <Sparkles className="h-3.5 w-3.5" />
              {t('landing.badge')}
            </div>

            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl lg:text-5xl leading-tight">
              {t('landing.heroTitleStart')}
              <span className="text-emerald-600">{t('landing.heroTitleHighlight')}</span>
            </h1>

            <p className="max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
              {t('landing.heroText')}
            </p>

            <ul className="space-y-2.5 text-sm text-slate-700">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                <span>
                  <strong>{t('landing.benefit1Title')}</strong> {t('landing.benefit1Text')}
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                <span>
                  <strong>{t('landing.benefit2Title')}</strong> {t('landing.benefit2Text')}
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                <span>
                  <strong>{t('landing.benefit3Title')}</strong> {t('landing.benefit3Text')}
                </span>
              </li>
            </ul>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href="#funktionen"
                onClick={(e) => {
                  e.preventDefault();
                  scrollToSection('funktionen');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-xs hover:bg-slate-50"
              >
                {t('landing.discoverFeatures')}
              </a>
              <div className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                <Smartphone className="h-4 w-4 text-emerald-600" />
                {t('landing.mobileNote')}
              </div>
            </div>
          </div>

          <div id="auth-card" className="lg:col-span-5 scroll-mt-24">
            <div className="mx-auto w-full max-w-md space-y-4">
              {!apiMode && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 space-y-2">
                  <p>
                    <strong>{t('auth.localBannerTitle')}</strong> {t('auth.localBannerText')}
                  </p>
                  <Link to="/" className="inline-block font-semibold text-amber-900 underline">
                    {t('auth.goToOverview')}
                  </Link>
                </div>
              )}

              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-lg space-y-5">
                <div className="space-y-1">
                  <h2 className="text-lg font-bold text-slate-900">{t('auth.ownerArea')}</h2>
                  <p className="text-xs text-slate-500">{t('auth.ownerNote')}</p>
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
                      {t('auth.tabLogin')}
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
                      {t('auth.tabRegister')}
                    </button>
                  </div>
                ) : (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
                    {t('auth.registrationClosed')}
                  </div>
                )}

                {notice && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800 space-y-2">
                    <p>{notice}</p>
                    {unverifiedEmail && (
                      <button
                        type="button"
                        disabled={resending}
                        onClick={() => void handleResendVerification(unverifiedEmail)}
                        className="text-xs font-semibold text-emerald-900 underline hover:opacity-80 disabled:opacity-50"
                      >
                        {resending ? t('auth.resending') : t('auth.resendVerify')}
                      </button>
                    )}
                  </div>
                )}

                {error && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700 space-y-2">
                    <p>{error}</p>
                    {unverifiedEmail && (
                      <button
                        type="button"
                        disabled={resending}
                        onClick={() => void handleResendVerification(unverifiedEmail)}
                        className="text-xs font-semibold text-red-900 underline hover:opacity-80 disabled:opacity-50"
                      >
                        {resending ? t('auth.resending') : t('auth.resendVerify')}
                      </button>
                    )}
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  {isResetRoute ? (
                    <>
                      <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-600">
                        {t('auth.resetFor', { email: resetEmail || email })}
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          {t('auth.newPasswordLabel')}
                        </label>
                        <input
                          type="password"
                          required
                          minLength={8}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder={t('auth.passwordPlaceholderNew')}
                          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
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
                          value={passwordConfirm}
                          onChange={(e) => setPasswordConfirm(e.target.value)}
                          placeholder={t('auth.passwordConfirmPlaceholder')}
                          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
                        />
                      </div>
                    </>
                  ) : (
                    <>
                  {mode === 'register' && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {t('auth.nameLabel')}
                      </label>
                      <input
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder={t('auth.namePlaceholder')}
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
                      />
                      {firstFieldError('name') && (
                        <p className="mt-1 text-xs text-red-600">{firstFieldError('name')}</p>
                      )}
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {t('auth.emailLabel')}
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={t('auth.emailPlaceholder')}
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
                    />
                    {firstFieldError('email') && (
                      <p className="mt-1 text-xs text-red-600">{firstFieldError('email')}</p>
                    )}
                  </div>

                  {mode !== 'forgot' && (
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-xs font-semibold text-slate-700">
                          {t('auth.passwordLabel')}
                        </label>
                        {mode === 'login' && (
                          <button
                            type="button"
                            onClick={() => {
                              setMode('forgot');
                              setError(null);
                              setNotice(null);
                            }}
                            className="text-[11px] font-medium text-emerald-700 hover:underline"
                          >
                            {t('auth.forgotLink')}
                          </button>
                        )}
                      </div>
                      <input
                        type="password"
                        required
                        minLength={mode === 'register' ? 8 : undefined}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={
                          mode === 'register' ? t('auth.passwordPlaceholderNew') : '••••••••'
                        }
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
                      />
                      {firstFieldError('password') && (
                        <p className="mt-1 text-xs text-red-600">{firstFieldError('password')}</p>
                      )}
                    </div>
                  )}

                  {mode === 'register' && (
                    <>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          {t('auth.passwordConfirmLabel')}
                        </label>
                        <input
                          type="password"
                          required
                          minLength={8}
                          value={passwordConfirm}
                          onChange={(e) => setPasswordConfirm(e.target.value)}
                          placeholder={t('auth.passwordConfirmPlaceholder')}
                          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
                        />
                      </div>

                      {captchaEnabled && (
                        <PowCaptcha
                          resetCounter={captchaReset}
                          honeypot={honeypot}
                          onHoneypotChange={setHoneypot}
                          onSolved={setCaptchaSolution}
                        />
                      )}
                    </>
                  )}
                    </>
                  )}

                  <button
                    type="submit"
                    disabled={
                      submitting ||
                      !apiMode ||
                      (!isResetRoute && mode === 'register' && captchaEnabled && !captchaSolution)
                    }
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {isResetRoute ? (
                      t('auth.resetSubmit')
                    ) : mode === 'forgot' ? (
                      t('auth.forgotSubmit')
                    ) : mode === 'login' ? (
                      <>
                        <LogIn className="h-4 w-4" />
                        {submitting ? t('auth.submitLoginBusy') : t('auth.submitLogin')}
                      </>
                    ) : (
                      <>
                        <UserPlus className="h-4 w-4" />
                        {submitting ? t('auth.submitRegisterBusy') : t('auth.submitRegister')}
                      </>
                    )}
                  </button>

                  {mode === 'forgot' && !isResetRoute && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode('login');
                        setError(null);
                        setNotice(null);
                      }}
                      className="w-full text-center text-xs font-medium text-slate-600 hover:underline"
                    >
                      {t('auth.backToLogin')}
                    </button>
                  )}
                </form>

                <div className="flex items-center justify-center gap-1.5 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                  {t('auth.savesLocalNote')}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="funktionen" className="mx-auto w-full max-w-6xl px-4 py-14 scroll-mt-16">
        <div className="text-center max-w-2xl mx-auto">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            {t('landing.featuresTitle')}
          </h2>
          <p className="mt-2 text-sm text-slate-600 sm:text-base">{t('landing.featuresSubtitle')}</p>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((feature) => {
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

        <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 sm:flex sm:items-center sm:justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-emerald-800">
              <WifiOff className="h-3.5 w-3.5" />
              {t('landing.offlineBadge')}
            </div>
            <h3 className="text-lg font-bold text-slate-900">{t('landing.offlineTitle')}</h3>
            <p className="text-sm leading-relaxed text-slate-700">{t('landing.offlineText')}</p>
          </div>
          <ul className="mt-4 sm:mt-0 space-y-2 text-xs font-medium text-slate-800 shrink-0">
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>{t('landing.offlinePoint1')}</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>{t('landing.offlinePoint2')}</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>{t('landing.offlinePoint3')}</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>{t('landing.offlinePoint4')}</span>
            </li>
          </ul>
        </div>
      </section>

      <section id="ablauf" className="border-t border-slate-200 bg-white scroll-mt-16">
        <div className="mx-auto max-w-6xl px-4 py-14">
          <div className="text-center max-w-2xl mx-auto">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {t('landing.howTitle')}
            </h2>
            <p className="mt-2 text-sm text-slate-600 sm:text-base">{t('landing.howSubtitle')}</p>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {steps.map((step) => (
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
            <a
              href="#auth-card"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('auth-card');
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 transition-colors"
            >
              {registrationEnabled ? t('landing.ctaRegister') : t('landing.ctaLogin')}
            </a>
          </div>
        </div>
      </section>

      <section id="faq" className="border-t border-slate-200 bg-slate-50 scroll-mt-16">
        <div className="mx-auto max-w-4xl px-4 py-14">
          <div className="text-center max-w-2xl mx-auto">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {t('landing.faqTitle')}
            </h2>
            <p className="mt-2 text-sm text-slate-600 sm:text-base">{t('landing.faqSubtitle')}</p>
          </div>

          <div className="mt-8 space-y-3">
            {faqs.map((item) => (
              <details
                key={item.q}
                className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <summary className="cursor-pointer list-none font-bold text-slate-900 text-sm sm:text-base flex items-center justify-between gap-4">
                  <span>{item.q}</span>
                  <span className="text-emerald-600 text-lg leading-none transition-transform group-open:rotate-45">
                    +
                  </span>
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-slate-600">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
      </main>

      <footer className="mt-auto border-t border-slate-200 bg-slate-50 py-6 text-center text-xs text-slate-500">
        {t('landing.footer')}
        <br />
        <Link to={locale === 'en' ? '/legal-notice' : '/impressum'} className="hover:underline">
          {t('landing.imprint')}
        </Link>{' '}
        |{' '}
        <Link to={locale === 'en' ? '/privacy' : '/datenschutz'} className="hover:underline">
          {t('landing.privacy')}
        </Link>
      </footer>
    </div>
  );
}
