import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { getResourceOpenUrl } from '../lib/cloudinaryMedia.js';

test('getResourceOpenUrl blocks javascript: and data: URIs while allowing http/https', () => {
  assert.equal(
    getResourceOpenUrl({ resourceType: 'link', externalUrl: 'https://newtonbotics.in/docs' }),
    'https://newtonbotics.in/docs'
  );
  assert.equal(
    getResourceOpenUrl({ resourceType: 'link', externalUrl: 'javascript:alert(1)' }),
    ''
  );
  assert.equal(
    getResourceOpenUrl({ resourceType: 'document', fileUrl: 'data:text/html,<script>alert(1)</script>' }),
    ''
  );
});

test('Public pages validate external links via getSafeExternalUrl', () => {
  for (const relPath of [
    'src/app/Events/[id]/page.jsx',
    'src/app/aboutus/page.jsx',
    'src/app/ourTeam/TeamPageClient.jsx',
  ]) {
    const src = readFileSync(resolve(process.cwd(), relPath), 'utf8');
    assert.ok(src.includes('getSafeExternalUrl'), `${relPath} must use getSafeExternalUrl`);
  }
});

test('Fabrication upload-sign route enforces rate limit and allowed_formats, and next.config sets security headers', () => {
  const uploadSignSrc = readFileSync(
    resolve(process.cwd(), 'src/app/api/fabrication-orders/upload-sign/route.js'),
    'utf8'
  );
  assert.ok(uploadSignSrc.includes('FABRICATION_ALLOWED_FORMATS'));
  assert.ok(uploadSignSrc.includes('status: 429'));

  const nextConfigSrc = readFileSync(resolve(process.cwd(), 'next.config.mjs'), 'utf8');
  assert.ok(nextConfigSrc.includes('Strict-Transport-Security'));
  assert.ok(nextConfigSrc.includes('Permissions-Policy'));
});
