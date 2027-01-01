'use client';

import { useEffect } from 'react';

export function useListStateRestoration({ storageKey, queryParams, onHydrate }) {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (onHydrate) {
      onHydrate(new URLSearchParams(window.location.search));
    }

    try {
      const saved = sessionStorage.getItem(storageKey);
      if (saved) {
        const y = Number(saved);
        if (Number.isFinite(y) && y > 0) {
          requestAnimationFrame(() => window.scrollTo(0, y));
        }
      }
    } catch {
      // ignore storage errors
    }

    const onScroll = () => {
      try {
        sessionStorage.setItem(storageKey, String(window.scrollY));
      } catch {
        // ignore storage errors
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);

  const serialized = JSON.stringify(queryParams || {});
  useEffect(() => {
    if (typeof window === 'undefined' || !queryParams) return;
    const params = new URLSearchParams(window.location.search);
    for (const [k, v] of Object.entries(queryParams)) {
      if (v === undefined || v === null || v === '' || (k === 'page' && Number(v) <= 1)) {
        params.delete(k);
      } else {
        params.set(k, String(v));
      }
    }
    const qs = params.toString();
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, '', nextUrl);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serialized]);
}
