'use client';

import { useEffect } from 'react';
import { captureClientError } from '@/lib/clientErrorReporter';

export default function GlobalErrorMonitor() {
  useEffect(() => {
    const onError = (event) => {
      void captureClientError(event.error || event.message, {
        route: window.location.pathname,
        source: 'window.onerror',
      });
    };
    const onRejection = (event) => {
      void captureClientError(event.reason, {
        route: window.location.pathname,
        source: 'window.unhandledrejection',
      });
    };
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
    };
  }, []);

  return null;
}
