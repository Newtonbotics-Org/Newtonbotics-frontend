import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  classifyProjectInventoryError,
  getProjectInventoryAccessState,
} from '../lib/projectInventoryAccess.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, '../..');

const sampleProject = {
  _id: 'proj-1',
  teamLeaderId: 'leader-1',
  mentorId: 'mentor-1',
  teamMembers: [{ userId: 'member-1' }],
};

test('INC-02: rejects unauthenticated users and community role from project inventory', () => {
  assert.deepEqual(
    getProjectInventoryAccessState({ isAuthenticated: false, user: null, project: sampleProject }),
    { allowed: false, reason: 'unauthenticated' }
  );
  assert.deepEqual(
    getProjectInventoryAccessState({
      isAuthenticated: true,
      user: { id: 'member-1', role: 'community' },
      project: sampleProject,
    }),
    { allowed: false, reason: 'forbidden' }
  );
});

test('INC-02: denies unrelated student/team_member/mentor/researcher and allows project members, leader, mentor, admin, and system:admin', () => {
  for (const role of ['student', 'team_member', 'mentor', 'researcher']) {
    assert.deepEqual(
      getProjectInventoryAccessState({
        isAuthenticated: true,
        user: { id: 'outsider-1', role },
        project: sampleProject,
      }),
      { allowed: false, reason: 'forbidden' }
    );
  }

  for (const user of [
    { id: 'member-1', role: 'student' },
    { id: 'leader-1', role: 'team_member' },
    { id: 'mentor-1', role: 'mentor' },
    { id: 'outsider-1', role: 'admin' },
    { id: 'outsider-1', role: 'team_member', permissions: ['system:admin'] },
  ]) {
    assert.deepEqual(
      getProjectInventoryAccessState({ isAuthenticated: true, user, project: sampleProject }),
      { allowed: true, reason: 'authorized' }
    );
  }
});

test('INC-02: classifyProjectInventoryError distinguishes 401, 403, and generic errors', () => {
  assert.equal(classifyProjectInventoryError(Object.assign(new Error('Authentication required'), { status: 401 })), 'unauthenticated');
  assert.equal(classifyProjectInventoryError(Object.assign(new Error('Access denied'), { status: 403 })), 'forbidden');
  assert.equal(classifyProjectInventoryError(Object.assign(new Error('Server error'), { status: 500 })), 'error');
});

test('INC-02: ProjectInventoryDetail uses useAuth and renders sign-in and access-denied states', () => {
  const source = fs.readFileSync(
    path.join(frontendRoot, 'src/components/inventory/ProjectInventoryDetail.jsx'),
    'utf8'
  );
  assert.match(source, /useAuth/);
  assert.match(source, /getProjectInventoryAccessState/);
  assert.match(source, /Sign in required/);
  assert.match(source, /Access denied/);
});
