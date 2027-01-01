'use client';

const DEDUP_WINDOW_MS = 60_000;
const recentFingerprints = new Map();

function sanitizeMessage(raw) {
  return String(raw || 'Unknown client error')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/(token|secret|password|apikey|api_key)=[^&\s]+/gi, '$1=[REDACTED]')
    .slice(0, 400);
}

function parseSentryDsn(dsn) {
  try {
    const url = new URL(dsn);
    const projectId = url.pathname.replace(/^\/+/, '');
    const publicKey = url.username;
    if (!projectId || !publicKey) return null;
    return {
      envelopeUrl: `${url.protocol}//${url.host}/api/${projectId}/envelope/`,
      authHeader: `Sentry sentry_version=7, sentry_key=${publicKey}, sentry_client=newtonbotics-frontend/1.0`,
    };
  } catch {
    return null;
  }
}

export async function captureClientError(error, context = {}) {
  const errObj = error instanceof Error ? error : new Error(String(error || 'Unknown error'));
  const message = sanitizeMessage(errObj.message);
  const fp = `${errObj.name}:${message}:${context.route || ''}`;
  const now = Date.now();
  for (const [k, exp] of recentFingerprints.entries()) {
    if (exp <= now) recentFingerprints.delete(k);
  }
  const existing = recentFingerprints.get(fp);
  if (existing && existing > now) {
    return { reported: false, deduplicated: true };
  }
  if (recentFingerprints.size >= 100) {
    const oldest = recentFingerprints.keys().next().value;
    if (oldest) recentFingerprints.delete(oldest);
  }
  recentFingerprints.set(fp, now + DEDUP_WINDOW_MS);

  const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN?.trim();
  if (!dsn) return { reported: false };
  const parsed = parseSentryDsn(dsn);
  if (!parsed) return { reported: false };

  const timestamp = new Date().toISOString();
  const envelopeHeader = JSON.stringify({ sent_at: timestamp });
  const itemHeader = JSON.stringify({ type: 'event' });
  const itemPayload = JSON.stringify({
    level: 'error',
    platform: 'javascript',
    environment: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT || process.env.NODE_ENV || 'development',
    release: process.env.NEXT_PUBLIC_SENTRY_RELEASE || 'local',
    message: `${errObj.name}: ${message}`,
    tags: {
      service: 'newtonbotics-frontend',
      source: context.source || 'error-boundary',
      ...(context.digest ? { digest: context.digest } : {}),
    },
  });

  try {
    await fetch(parsed.envelopeUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-sentry-envelope',
        'X-Sentry-Auth': parsed.authHeader,
      },
      body: `${envelopeHeader}\n${itemHeader}\n${itemPayload}`,
      signal: AbortSignal.timeout(3000),
    });
    return { reported: true };
  } catch {
    return { reported: false };
  }
}
