import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

test('Inventory UI supports member status chips (Available, Low stock, Issued, Under repair) and safety badges', () => {
  const uiSrc = readFileSync(resolve(process.cwd(), 'src/components/inventory/InventoryUi.jsx'), 'utf8');
  assert.ok(uiSrc.includes('Issued: "nb-chip-blue"'));
  assert.ok(uiSrc.includes('"Under repair": "nb-chip-red"'));
  assert.ok(uiSrc.includes('export function safetyBadgeText'));
  assert.ok(uiSrc.includes('High-voltage'));
});

test('Cloudinary sign route authorizes member uploads for newtonbotics/reimbursements', () => {
  const signRoute = readFileSync(resolve(process.cwd(), 'src/app/api/cloudinary/sign/route.js'), 'utf8');
  assert.match(signRoute, /'newtonbotics\/reimbursements':\s*\{\s*resourceTypes:\s*\['image',\s*'raw'\],\s*authorization:\s*'member'\s*\}/);
});

test('Member My Activity tabs include Checkouts, Projects, Reimbursements, and mandatory original bill note', () => {
  const tabsSrc = readFileSync(resolve(process.cwd(), 'src/components/activity/MemberActivityTabs.jsx'), 'utf8');
  assert.ok(tabsSrc.includes('Keep the original bill until the request is closed.'));
  assert.ok(tabsSrc.includes('Request extension'));
  assert.ok(tabsSrc.includes('Report damage/loss'));
  assert.ok(!tabsSrc.includes('Mark returned'), 'Members must not have a Mark returned button');
  assert.ok(tabsSrc.includes('data?.items'), 'loadCheckouts must read data.items returned by /api/inventory/checkouts/my');
});

test('inventoryService exports listMyCheckouts and getMyCheckouts, and MyActivity mounts tabs in parallel', () => {
  const invSrc = readFileSync(resolve(process.cwd(), 'src/lib/inventory.js'), 'utf8');
  assert.match(invSrc, /async\s+getMyCheckouts\s*\(/);
  assert.match(invSrc, /async\s+listMyCheckouts\s*\(/);
  const myActSrc = readFileSync(resolve(process.cwd(), 'src/app/my-activity/page.jsx'), 'utf8');
  const tabsPos = myActSrc.indexOf('<MemberActivityTabs');
  const dashGatePos = myActSrc.indexOf('{!loading && !error && dashboard &&');
  assert.ok(tabsPos > 0 && dashGatePos > 0 && tabsPos < dashGatePos, 'MemberActivityTabs should mount without waiting on dashboard');
});

test('Pitch a project page includes Lab inventory BoM selector with Needs procurement flag', () => {
  const pageSrc = readFileSync(resolve(process.cwd(), 'src/app/projectRequest/page.jsx'), 'utf8');
  assert.ok(pageSrc.includes('Bill of Materials (BoM)'));
  assert.ok(pageSrc.includes('Needs procurement'));
});
