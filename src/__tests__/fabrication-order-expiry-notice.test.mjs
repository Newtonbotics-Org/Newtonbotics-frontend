import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

test('customer orders page displays 30-day unpaid order expiry notice', () => {
  const source = fs.readFileSync(path.resolve('src/app/orders/page.jsx'), 'utf8');
  const matches = source.match(/Unpaid orders are automatically expired and removed 30 days after creation\./g) || [];
  assert.equal(matches.length, 2);
});
