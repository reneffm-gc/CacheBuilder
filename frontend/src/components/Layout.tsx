import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';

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
  return (
    <div className="min-h-full flex flex-col bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className={`mx-auto flex items-center justify-between gap-4 px-4 py-3 ${maxWidthClass}`}>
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
                {subtitle && (
                  <p className="truncate text-xs text-slate-500">{subtitle}</p>
                )}
              </div>
            )}
          </div>
          {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
        </div>
      </header>
      <main className={`flex-1 mx-auto w-full px-4 py-6 ${maxWidthClass}`}>{children}</main>
    </div>
  );
}
