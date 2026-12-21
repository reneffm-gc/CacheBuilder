import { useLocation, useNavigate } from 'react-router-dom';
import { useI18n } from '../i18n/I18nContext';
import type { Locale } from '../i18n/translations';

interface LanguageSwitcherProps {
  compact?: boolean;
}

export function LanguageSwitcher({ compact = false }: LanguageSwitcherProps) {
  const { locale, setLocale, t } = useI18n();
  const location = useLocation();
  const navigate = useNavigate();

  const handleSelect = (code: Locale) => {
    setLocale(code);
    if (location.pathname === '/' && code === 'en') {
      navigate('/en', { replace: true });
    } else if (location.pathname === '/en' && code === 'de') {
      navigate('/', { replace: true });
    } else if (location.pathname === '/datenschutz' && code === 'en') {
      navigate('/privacy', { replace: true });
    } else if (location.pathname === '/privacy' && code === 'de') {
      navigate('/datenschutz', { replace: true });
    } else if (location.pathname === '/impressum' && code === 'en') {
      navigate('/legal-notice', { replace: true });
    } else if (location.pathname === '/legal-notice' && code === 'de') {
      navigate('/impressum', { replace: true });
    }
  };

  const btn = (code: Locale, label: string) => {
    const active = locale === code;
    return (
      <button
        type="button"
        onClick={() => handleSelect(code)}
        aria-pressed={active}
        className={`rounded-md font-semibold transition-colors ${
          compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-1 text-[11px]'
        } ${
          active
            ? 'bg-emerald-600 text-white shadow-xs'
            : 'text-slate-600 hover:bg-slate-200 hover:text-slate-900'
        }`}
      >
        {label}
      </button>
    );
  };

  return (
    <div
      role="group"
      aria-label={t('common.languageSwitch')}
      className={`inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 shrink-0 ${
        compact ? 'p-0.5 gap-0.5' : 'p-0.5 gap-0.5'
      }`}
    >
      {btn('de', 'DE')}
      {btn('en', 'EN')}
    </div>
  );
}
