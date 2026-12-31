import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

process.env.NEXT_PUBLIC_API_URL = 'https://api.newtonbotics.in/api';

const require = createRequire(import.meta.url);
const nextHeaders = require('next/headers.js');
nextHeaders.cookies = async () => ({
  get: () => undefined,
});

const { POST } = await import('../app/api/auth/session/route.js');
const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

test('session route allows same-origin login when x-forwarded-host has comma-separated proxy hosts', async () => {
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        success: true,
        data: {
          user: { id: 'user-1', email: 'user@gmail.com' },
          tokens: { accessToken: 'acc-1', refreshToken: 'ref-1' },
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );

  const req = new Request('https://newtonbotics.in/api/auth/session', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      origin: 'https://newtonbotics.in',
      'x-forwarded-host': 'newtonbotics.in, newtonbotics-frontend-01.workers.dev',
    },
    body: JSON.stringify({
      action: 'login',
      credentials: { email: 'user@gmail.com', password: 'Password@1' },
    }),
  });

  const res = await POST(req);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.success, true);
});

test('AuthContext only shows deactivated message when backend 403 mentions deactivation', () => {
  const authContextPath = path.resolve('src/contexts/AuthContext.jsx');
  const source = fs.readFileSync(authContextPath, 'utf8');

  assert.match(source, /\/deactivat\/i\.test\(msg\)/);
  assert.match(source, /msg \|\| 'Access denied\. Please try again\.'/);
});

test('Auth page and navbar use registered/member email wording instead of "Sign in with your university email."', () => {
  const authPageSource = fs.readFileSync(path.resolve('src/app/auth/page.jsx'), 'utf8');
  const navbarSource = fs.readFileSync(path.resolve('src/app/components/navbar.jsx'), 'utf8');

  assert.doesNotMatch(authPageSource, /Sign in with your university email\./);
  assert.match(authPageSource, /Sign in with your registered email address\./);
  assert.doesNotMatch(navbarSource, /Join with your university email\./);
});
