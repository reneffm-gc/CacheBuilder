import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { authClient } from '../auth/authClient';

export function useVisitTracker(): void {
  const location = useLocation();
  const lastRef = useRef<{ path: string; ts: number } | null>(null);
  const sentInitialReferrerRef = useRef(false);

  useEffect(() => {
    const path = location.pathname || '/';
    const now = Date.now();
    // Verhindert Doppelzählung durch React StrictMode beim initialen Mount
    if (lastRef.current && lastRef.current.path === path && now - lastRef.current.ts < 1500) {
      return;
    }
    lastRef.current = { path, ts: now };
    if (!sentInitialReferrerRef.current) {
      sentInitialReferrerRef.current = true;
      const referrer = typeof document !== 'undefined' ? document.referrer || '' : '';
      authClient.recordPageVisit(path, referrer);
    } else {
      authClient.recordPageVisit(path);
    }
  }, [location.pathname]);
}
