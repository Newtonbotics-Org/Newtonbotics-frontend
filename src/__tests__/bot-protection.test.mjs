import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

function readSrc(relPath) {
  return fs.readFileSync(path.resolve(relPath), 'utf8');
}

test('frontend never references TURNSTILE_SECRET_KEY in src/', () => {
  const srcDir = path.resolve('src');
  const stack = [srcDir];
  while (stack.length > 0) {
    const current = stack.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== '__tests__') stack.push(fullPath);
      } else if (/\.(js|jsx|ts|tsx|mjs)$/.test(entry.name)) {
        const content = fs.readFileSync(fullPath, 'utf8');
        assert.doesNotMatch(content, /TURNSTILE_SECRET_KEY/);
      }
    }
  }
});

test('TurnstileWidget uses NEXT_PUBLIC_TURNSTILE_SITE_KEY and official Cloudflare script', () => {
  const widget = readSrc('src/components/TurnstileWidget.jsx');
  assert.match(widget, /NEXT_PUBLIC_TURNSTILE_SITE_KEY/);
  assert.match(widget, /https:\/\/challenges\.cloudflare\.com\/turnstile\/v0\/api\.js\?render=explicit/);
});

test('next.config.mjs permits Cloudflare Turnstile script and frame sources', () => {
  const nextConfig = readSrc('next.config.mjs');
  assert.match(nextConfig, /script-src[^"]*https:\/\/challenges\.cloudflare\.com/);
  assert.match(nextConfig, /frame-src[^"]*https:\/\/challenges\.cloudflare\.com/);
});

test('public forms integrate TurnstileWidget and honeypot fields', () => {
  const guardedFiles = [
    'src/app/contact/ContactPageClient.jsx',
    'src/app/components/footer.jsx',
    'src/app/News/page.jsx',
    'src/app/auth/page.jsx',
    'src/app/auth/forgot/page.jsx',
    'src/app/orders/page.jsx',
  ];

  for (const file of guardedFiles) {
    const source = readSrc(file);
    assert.match(source, /TurnstileWidget/, `${file} should render TurnstileWidget`);
    assert.match(source, /name="honeypot"/, `${file} should include a hidden honeypot input`);
  }
});

test('contact and newsletter API helpers handle 429 rate limits and signup enforces personal email', () => {
  const contactLib = readSrc('src/lib/contact.js');
  const newsletterLib = readSrc('src/lib/newsletter.js');
  const authPage = readSrc('src/app/auth/page.jsx');

  assert.match(contactLib, /response\.status === 429/);
  assert.match(newsletterLib, /response\.status === 429/);
  assert.match(authPage, /rishihood\.edu\.in/);
  assert.match(authPage, /Personal Email Address/);
});
