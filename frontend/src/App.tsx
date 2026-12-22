import { useEffect, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { isApiMode } from './auth/authClient';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { useVisitTracker } from './hooks/useVisitTracker';
import { I18nProvider, useI18n } from './i18n/I18nContext';
import { flushOfflinePlayEvents } from './storage/offlineQueue';
import { ThemeProvider } from './theme/ThemeContext';
import { AuthPage } from './pages/AuthPage';
import { BookingPage } from './pages/BookingPage';
import { CalendarStagePage } from './pages/CalendarStagePage';
import { DashboardPage } from './pages/DashboardPage';
import { EditorPage } from './pages/EditorPage';
import { ImprintPage } from './pages/ImprintPage';
import { PlayerPage } from './pages/PlayerPage';
import { PrivacyPage } from './pages/PrivacyPage';

function SessionLoader() {
  const { t } = useI18n();
  return (
    <div className="min-h-full flex items-center justify-center bg-slate-50 text-sm text-slate-500">
      {t('common.checkingSession')}
    </div>
  );
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading, apiMode } = useAuth();
  const location = useLocation();

  if (!apiMode) {
    return <>{children}</>;
  }

  if (loading) {
    return <SessionLoader />;
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  return <>{children}</>;
}

function HomeRoute() {
  const { user, loading, apiMode } = useAuth();

  if (!apiMode) {
    return <DashboardPage />;
  }

  if (loading) {
    return <SessionLoader />;
  }

  if (!user) {
    return <AuthPage />;
  }

  return <DashboardPage />;
}

function PublicAuthRoute() {
  const { user, loading, apiMode } = useAuth();

  if (apiMode && loading) {
    return <SessionLoader />;
  }

  if (apiMode && user) {
    return <Navigate to="/" replace />;
  }

  return <AuthPage />;
}

function VisitTracker() {
  useVisitTracker();
  return null;
}

function OfflineSync() {
  useEffect(() => {
    if (!isApiMode()) return;
    if (typeof navigator === 'undefined' || navigator.onLine !== false) {
      void flushOfflinePlayEvents();
    }
    const handleOnline = () => {
      void flushOfflinePlayEvents();
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, []);
  return null;
}

export function App() {
  return (
    <ThemeProvider>
      <I18nProvider>
        <AuthProvider>
          <VisitTracker />
          <OfflineSync />
          <Routes>
            <Route path="/login" element={<PublicAuthRoute />} />
            <Route path="/register" element={<PublicAuthRoute />} />
            <Route path="/verify-email" element={<PublicAuthRoute />} />
            <Route path="/reset-password" element={<PublicAuthRoute />} />
            <Route path="/datenschutz" element={<PrivacyPage />} />
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route path="/impressum" element={<ImprintPage />} />
            <Route path="/legal-notice" element={<ImprintPage />} />
            <Route path="/en" element={<HomeRoute />} />
            <Route path="/" element={<HomeRoute />} />
            <Route
              path="/editor/:id"
              element={
                <RequireAuth>
                  <EditorPage />
                </RequireAuth>
              }
            />
            {/* Öffentlich ohne Login spielbar / buchbar */}
            <Route path="/play/:id" element={<PlayerPage />} />
            <Route path="/book/:slug" element={<BookingPage />} />
            <Route path="/book/:slug/stages" element={<CalendarStagePage />} />
            <Route path="/book/:slug/stage/:token" element={<CalendarStagePage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AuthProvider>
      </I18nProvider>
    </ThemeProvider>
  );
}
