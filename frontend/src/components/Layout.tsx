import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Compass, LogOut, UserCog } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { AccountModal } from './AccountModal';
import { LanguageSwitcher } from './LanguageSwitcher';
import { ThemeToggle } from './ThemeToggle';

interface LayoutProps {
  title?: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
  maxWidthClass?: string;
}

export function Layout({
  title,
  subtitle,
  actions,
  children,
  maxWidthClass = 'max-w-7xl',
}: LayoutProps) {
  const { user, apiMode, logout } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [showAccount, setShowAccount] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-full flex flex-col bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className={`mx-auto flex items-center justify-between gap-2 sm:gap-4 px-3 sm:px-4 py-3 ${maxWidthClass}`}>
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to="/"
              className="flex items-center gap-2 shrink-0 font-bold text-slate-900 hover:text-emerald-700 transition-colors"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
                <Compass className="h-5 w-5" />
              </span>
              <span className="hidden sm:inline text-lg tracking-tight">CacheBuilder</span>
            </Link>
            {title && (
              <div className="min-w-0 border-l border-slate-200 pl-3">
                <h1 className="truncate text-sm sm:text-base font-semibold text-slate-900">
                  {title}
                </h1>
                {subtitle && <p className="truncate text-xs text-slate-500">{subtitle}</p>}
              </div>
            )}
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {actions}
            <LanguageSwitcher />
            <ThemeToggle />
            {apiMode && user ? (
              <div className="flex items-center gap-1.5 sm:gap-2 lg:border-l lg:border-slate-200 lg:pl-3 lg:ml-1">
                <button
                  type="button"
                  onClick={() => setShowAccount(true)}
                  title={t('account.title')}
                  aria-label={t('account.title')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2 py-1.5 sm:px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  <UserCog className="h-3.5 w-3.5 text-slate-500" />
                  <span className="hidden lg:inline truncate max-w-[120px]">{user.name}</span>
                </button>
                {user.isAdmin && (
                  <span className="hidden lg:inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800">
                    {t('common.admin')}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  title={t('common.logout')}
                  aria-label={t('common.logout')}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1.5 sm:px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <span
                title={t('common.localTooltip')}
                className="hidden lg:inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-500 ml-1"
              >
                {t('common.local')}
              </span>
            )}
          </div>
        </div>
      </header>
      <main className={`flex-1 mx-auto w-full px-4 py-6 ${maxWidthClass}`}>{children}</main>
      {showAccount && apiMode && user && (
        <AccountModal onClose={() => setShowAccount(false)} />
      )}
    </div>
  );
}
