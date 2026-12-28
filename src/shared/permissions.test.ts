import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getDefaultPermissions,
  normalizePermissions,
  hasAdminPermission,
  canManageTargetUser,
  createInviteKey,
  isValidEmailFormat,
  countActivePermissions,
} from './permissions';

test('Role permission presets enforce least privilege', () => {
  const owner = getDefaultPermissions('owner');
  assert.equal(countActivePermissions(owner), 9);

  const admin = getDefaultPermissions('admin');
  assert.equal(admin.manageProducts, true);
  assert.equal(admin.manageOrders, true);
  assert.equal(admin.manageTeam, false);

  const employee = getDefaultPermissions('employee');
  assert.equal(employee.manageOrders, true);
  assert.equal(employee.manageInventory, true);
  assert.equal(employee.manageProducts, false);
  assert.equal(employee.manageReports, false);
  assert.equal(employee.manageTeam, false);
});

test('hasAdminPermission requires active account and respects owner override', () => {
  const emp = getDefaultPermissions('employee');
  assert.equal(hasAdminPermission('employee', emp, true, 'manageOrders'), true);
  assert.equal(hasAdminPermission('employee', emp, true, 'manageCoupons'), false);
  assert.equal(hasAdminPermission('employee', emp, false, 'manageOrders'), false);
  assert.equal(hasAdminPermission('owner', emp, true, 'manageTeam'), true);
  assert.equal(hasAdminPermission('owner', emp, false, 'manageTeam'), false);
});

test('canManageTargetUser blocks self-modification and non-owner escalation', () => {
  assert.equal(canManageTargetUser('owner', 'u1', true, 'owner', 'u1'), false);
  assert.equal(canManageTargetUser('owner', 'u1', true, 'admin', 'u2'), true);
  assert.equal(canManageTargetUser('owner', 'u1', true, 'owner', 'u2'), true);
  assert.equal(canManageTargetUser('admin', 'u2', true, 'employee', 'u3'), true);
  assert.equal(canManageTargetUser('admin', 'u2', true, 'admin', 'u3'), false);
  assert.equal(canManageTargetUser('admin', 'u2', true, 'owner', 'u1'), false);
  assert.equal(canManageTargetUser('admin', 'u2', false, 'employee', 'u3'), false);
  assert.equal(canManageTargetUser('employee', 'u3', false, 'employee', 'u4'), false);
});

test('Invite key is deterministic lowercase SHA-256 and email format validator works', async () => {
  const k1 = await createInviteKey('  Owner@Example.COM ');
  const k2 = await createInviteKey('owner@example.com');
  const k3 = await createInviteKey('other@example.com');
  assert.equal(k1, k2);
  assert.notEqual(k1, k3);
  assert.equal(k1.length, 64);

  assert.equal(isValidEmailFormat('owner@pinkstoreeg.com'), true);
  assert.equal(isValidEmailFormat('not-an-email'), false);
  assert.equal(isValidEmailFormat(''), false);
});

test('normalizePermissions merges partial permissions while forcing all true for owner', () => {
  const merged = normalizePermissions('employee', { manageProducts: true, manageOrders: false });
  assert.equal(merged.manageProducts, true);
  assert.equal(merged.manageOrders, false);
  assert.equal(merged.manageInventory, true);

  const forcedOwner = normalizePermissions('owner', { manageProducts: false, manageTeam: false });
  assert.equal(forcedOwner.manageProducts, true);
  assert.equal(forcedOwner.manageTeam, true);
});
