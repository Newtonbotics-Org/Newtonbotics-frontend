import assert from "node:assert/strict";
import test from "node:test";
import {
  formatRoleLabel,
  formatSubroleList,
  normalizeRoleIdentifier,
} from "../lib/roleLabels.mjs";
import { formatSubroles, getPersonDisplayRole } from "../lib/publicTeam.js";

test("inventory_manager and inventory_management normalize to inventory_manager and display Inventory Manager", () => {
  assert.equal(normalizeRoleIdentifier("inventory_manager"), "inventory_manager");
  assert.equal(normalizeRoleIdentifier("inventory_management"), "inventory_manager");
  assert.equal(normalizeRoleIdentifier("Inventory Management"), "inventory_manager");

  assert.equal(formatRoleLabel("inventory_manager"), "Inventory Manager");
  assert.equal(formatRoleLabel("inventory_management"), "Inventory Manager");
  assert.notEqual(formatRoleLabel("inventory_management"), "Inventory Management");

  assert.equal(formatSubroleList(["inventory_management"]), "Inventory Manager");
  assert.equal(formatSubroles(["inventory_management"]), "Inventory Manager");
  assert.equal(
    getPersonDisplayRole({ role: "team_member", subroles: ["inventory_management"] }),
    "Inventory Manager"
  );
  assert.equal(formatRoleLabel("lab_president"), "Lab President");
  assert.equal(formatRoleLabel("lab_vice_president"), "Lab Vice President");
});
