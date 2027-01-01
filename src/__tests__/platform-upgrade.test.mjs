import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { dedupRequest, getInFlightCount } from '../lib/requestDedup.js';

const ROOT = path.resolve(import.meta.dirname, '../..');

test('Frontend error boundary exists and avoids exposing raw stack traces', () => {
  const errorFile = path.join(ROOT, 'src/app/error.jsx');
  assert.equal(fs.existsSync(errorFile), true);
  const src = fs.readFileSync(errorFile, 'utf8');
  assert.match(src, /'use client'/);
  assert.match(src, /reset/);
  assert.doesNotMatch(src, /error\.stack/);
});

test('Frontend layout and globals.css include skip-to-main-content and focus-visible rules', () => {
  const layoutSrc = fs.readFileSync(path.join(ROOT, 'src/app/layout.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(ROOT, 'src/app/globals.css'), 'utf8');
  assert.match(layoutSrc, /href="#main-content"/);
  assert.match(layoutSrc, /<main id="main-content"/);
  assert.match(cssSrc, /:focus-visible/);
  assert.match(cssSrc, /prefers-reduced-motion:\s*reduce/);
});

test('dedupRequest shares in-flight promises and cleans up after completion or failure', async () => {
  let calls = 0;
  const fetcher = () =>
    new Promise((resolve) => {
      calls += 1;
      setTimeout(() => resolve({ ok: true, calls }), 15);
    });

  const [a, b] = await Promise.all([
    dedupRequest('GET:/api/public/test', fetcher),
    dedupRequest('GET:/api/public/test', fetcher),
  ]);
  assert.equal(calls, 1);
  assert.deepEqual(a, b);
  assert.equal(getInFlightCount(), 0);

  await assert.rejects(
    dedupRequest('GET:/api/public/fail', async () => {
      throw new Error('boom');
    }),
    /boom/
  );
  assert.equal(getInFlightCount(), 0);
});
