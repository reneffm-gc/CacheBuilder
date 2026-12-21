import type { ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { EditorPage } from './pages/EditorPage';
import { PlayerPage } from './pages/PlayerPage';

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading, apiMode } = useAuth();
  const location = useLocation();

  if (!apiMode) {
    return <>{children}</>;
  }

  if (loading) {
    return (
      <div className="min-h-full flex items-center justify-center bg-slate-50 text-sm text-slate-500">
        Sitzung wird geprüft…
      </div>
    );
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
    return (
      <div className="min-h-full flex items-center justify-center bg-slate-50 text-sm text-slate-500">
        Sitzung wird geprüft…
      </div>
    );
  }

  if (!user) {
    return <AuthPage />;
  }

  return <DashboardPage />;
}

function PublicAuthRoute() {
  const { user, loading, apiMode } = useAuth();

  if (apiMode && loading) {
    return (
      <div className="min-h-full flex items-center justify-center bg-slate-50 text-sm text-slate-500">
        Sitzung wird geprüft…
      </div>
    );
  }

  if (apiMode && user) {
    return <Navigate to="/" replace />;
  }

  return <AuthPage />;
}

export function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<PublicAuthRoute />} />
        <Route path="/register" element={<PublicAuthRoute />} />
        <Route path="/" element={<HomeRoute />} />
        <Route
          path="/editor/:id"
          element={
            <RequireAuth>
              <EditorPage />
            </RequireAuth>
          }
        />
        {/* Öffentlich ohne Login spielbar */}
        <Route path="/play/:id" element={<PlayerPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  );
}
