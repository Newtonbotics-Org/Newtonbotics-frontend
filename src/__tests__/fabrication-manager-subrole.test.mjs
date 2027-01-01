import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  filterVisibleSubroles,
  formatRoleLabel,
  formatSubroleList,
  isHiddenSubrole,
} from '../lib/roleLabels.mjs';

test('fabrication_manager is hidden from public team subrole formatting', () => {
  assert.equal(isHiddenSubrole('fabrication_manager'), true);
  assert.equal(isHiddenSubrole('Fabrication Manager'), true);
  assert.equal(isHiddenSubrole('event_manager'), false);

  assert.equal(formatRoleLabel('fabrication_manager'), 'Fabrication Manager');
  assert.deepEqual(filterVisibleSubroles(['fabrication_manager']), []);
  assert.deepEqual(filterVisibleSubroles(['fabrication_manager', 'project_manager']), ['project_manager']);

  assert.equal(formatSubroleList(['fabrication_manager']), null);
  assert.equal(formatSubroleList(['fabrication_manager', 'event_manager']), 'Event Manager');
});
