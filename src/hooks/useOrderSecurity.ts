'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export function useOrderSecurity(slug?: string) {
  const [formToken, setFormToken] = useState('');
  const [turnstileEnabled, setTurnstileEnabled] = useState(false);
  const [turnstileSiteKey, setTurnstileSiteKey] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');

  const lastFetchedAtRef = useRef<number>(0);
  const refreshAfterRef = useRef<number>(90 * 60 * 1000);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchToken = useCallback(async () => {
    try {
      const query = slug ? `?slug=${encodeURIComponent(slug)}` : '';
      const res = await fetch(`/api/order-token${query}`, { cache: 'no-store' });
      if (!res.ok) return;
      const json = (await res.json().catch(() => null)) as {
        token?: string;
        refreshAfterMs?: number;
        turnstileEnabled?: boolean;
        turnstileSiteKey?: string;
      } | null;
      if (!json) return;
      if (typeof json.token === 'string' && json.token) {
        setFormToken(json.token);
        lastFetchedAtRef.current = Date.now();
      }
      setTurnstileEnabled(Boolean(json.turnstileEnabled && json.turnstileSiteKey));
      setTurnstileSiteKey(typeof json.turnstileSiteKey === 'string' ? json.turnstileSiteKey : '');

      const nextRefresh = Math.max(60_000, Number(json.refreshAfterMs) || 90 * 60 * 1000);
      refreshAfterRef.current = nextRefresh;
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        void fetchToken();
      }, nextRefresh);
    } catch {
      // Fail-open: never block form interaction if token endpoint fails.
    }
  }, [slug]);

  useEffect(() => {
    void fetchToken();
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && lastFetchedAtRef.current > 0) {
        const elapsed = Date.now() - lastFetchedAtRef.current;
        if (elapsed >= refreshAfterRef.current) {
          void fetchToken();
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [fetchToken]);

  return {
    formToken,
    refreshToken: fetchToken,
    turnstileEnabled,
    turnstileSiteKey,
    turnstileToken,
    setTurnstileToken,
  };
}
