import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  createCsrfPair,
  verifyCsrfToken,
  isSameOriginBrowserRequest,
  CSRF_COOKIE,
} from '../lib/csrf.js';

const ROOT = path.resolve(import.meta.dirname, '../..');

test('Frontend CSRF helper verifies signed tokens and rejects cross-site origins', () => {
  const { cookieValue, token } = createCsrfPair();
  assert.equal(verifyCsrfToken(cookieValue, token), true);
  assert.equal(verifyCsrfToken(cookieValue, `${cookieValue}.bad`), false);
  assert.equal(verifyCsrfToken('different-cookie', token), false);

  const crossSite = new Request('https://newtonbotics.in/api/auth/session', {
    method: 'POST',
    headers: { 'sec-fetch-site': 'cross-site', origin: 'https://attacker.test' },
  });
  assert.equal(isSameOriginBrowserRequest(crossSite), false);
});

test('Frontend session route rejects missing or invalid CSRF token when ambient cookie is present', async () => {
  const { createRequire } = await import('node:module');
  const require = createRequire(import.meta.url);
  const nextHeaders = require('next/headers.js');
  nextHeaders.cookies = async () => ({
    get: (name) => {
      if (name === CSRF_COOKIE) return { value: 'abc123' };
      if (name === 'nb_refresh_token') return { value: 'ref-tok' };
      return undefined;
    },
  });

  const { POST } = await import('../app/api/auth/session/route.js');
  const req = new Request('https://newtonbotics.in/api/auth/session', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      origin: 'https://newtonbotics.in',
      host: 'newtonbotics.in',
      cookie: `${CSRF_COOKIE}=abc123; nb_refresh_token=ref-tok`,
    },
    body: JSON.stringify({ action: 'refresh' }),
  });

  const res = await POST(req);
  assert.equal(res.status, 403);
  const body = await res.json();
  assert.equal(body.code, 'CSRF_VALIDATION_FAILED');
});

test('Frontend button feedback, CSP report endpoint, and CSRF client wiring exist', () => {
  const css = fs.readFileSync(path.join(ROOT, 'src/app/globals.css'), 'utf8');
  const authSrc = fs.readFileSync(path.join(ROOT, 'src/lib/auth.js'), 'utf8');
  const nextCfg = fs.readFileSync(path.join(ROOT, 'next.config.mjs'), 'utf8');

  assert.match(css, /scale\(0\.98\)/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(authSrc, /X-CSRF-Token/);
  assert.match(nextCfg, /report-uri \/api\/csp-report/);
  assert.equal(fs.existsSync(path.join(ROOT, 'src/app/api/csp-report/route.js')), true);
  assert.equal(fs.existsSync(path.join(ROOT, 'src/app/api/auth/csrf/route.js')), true);
});
