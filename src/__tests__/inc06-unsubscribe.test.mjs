import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  classifyUnsubscribeResult,
  validateUnsubscribeEmail,
} from '../lib/newsletterUnsubscribe.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, '../..');

test('INC-06: validateUnsubscribeEmail validates query email and rejects malformed inputs', () => {
  assert.deepEqual(validateUnsubscribeEmail('  Alice@Example.COM '), {
    valid: true,
    email: 'alice@example.com',
    reason: '',
  });
  assert.equal(validateUnsubscribeEmail(null).valid, false);
  assert.equal(validateUnsubscribeEmail('').valid, false);
  assert.equal(validateUnsubscribeEmail('not-an-email').valid, false);
});

test('INC-06: classifyUnsubscribeResult distinguishes newly unsubscribed vs already unsubscribed', () => {
  assert.equal(classifyUnsubscribeResult({ message: 'Unsubscribed successfully' }), 'unsubscribed');
  assert.equal(classifyUnsubscribeResult({ message: 'Already unsubscribed' }), 'already_unsubscribed');
});

test('INC-06: frontend /newsletter/unsubscribe page exists and handles all states cleanly', () => {
  const pageSrc = fs.readFileSync(
    path.join(frontendRoot, 'src/app/newsletter/unsubscribe/page.jsx'),
    'utf8'
  );
  assert.match(pageSrc, /unsubscribeFromNewsletter/);
  assert.match(pageSrc, /validateUnsubscribeEmail/);
  assert.match(pageSrc, /Invalid unsubscribe link/);
  assert.match(pageSrc, /Already unsubscribed/);
  assert.match(pageSrc, /You have been unsubscribed/);
  assert.match(pageSrc, /Unsubscribe failed/);
});
