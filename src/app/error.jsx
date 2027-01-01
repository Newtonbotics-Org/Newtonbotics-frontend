'use client';

import { useEffect } from 'react';
import { captureClientError } from '@/lib/clientErrorReporter';

export default function FrontendError({ error, reset }) {
  useEffect(() => {
    void captureClientError(error, { digest: error?.digest, source: 'frontend-error-boundary' });
  }, [error]);
  return (
    <main className="flex min-h-[60vh] flex-col items-center justify-center px-4 py-12 text-center">
      <div className="max-w-md rounded-xl border border-line bg-surface p-6 shadow-sm">
        <h1 className="text-lg font-semibold text-ink">Something went wrong</h1>
        <p className="mt-2 text-sm text-ink-muted">
          {error?.message ? 'We hit an unexpected error loading this page.' : 'Please try again.'}
        </p>
        <button
          type="button"
          onClick={() => reset()}
          className="nb-btn nb-btn-primary mt-4"
        >
          Try again
        </button>
      </div>
    </main>
  );
}
