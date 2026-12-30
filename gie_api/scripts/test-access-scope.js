/**
 * Séparation des accès : dictionnaire du siège hérité, rôles propres à chaque entreprise.
 * Base SQLite jetable : node --test scripts/test-access-scope.js
 */
import assert from "node:assert/strict";
import { after, before, test } from "node:test";

process.env.DATABASE_PATH ||= `/tmp/gie-access-scope-${process.pid}.sqlite`;
process.env.DATABASE_URL = "";
process.env.MAIL_PROVIDER = "";
process.env.RESEND_API_KEY = "";
process.env.SMTP_HOST = "";
process.env.QUITUS_API_URL = "";

const { initDb, closeDb, one, run } = await import("../src/db/client.js");
const { createCompany } = await import("../src/services/companiesService.js");
const team = await import("../src/services/companyTeamService.js");
const { createAppointment, updateAppointment } = await import(
  "../src/services/groupAppointmentService.js"
);

const stamp = Date.now();
let holding;
let mother;
let child;
let other;

async function company(name, companyType, parentId, modules = ["rh", "crm"]) {
  const created = await createCompany({
    name: `${name} ${stamp}`,
    adminEmail: `${name}.${stamp}@example.com`,
    adminFullName: name,
    companyType,
    parentId,
    country: "Togo",
    modules,
  });
  return created.company;
}

async function adminOf(target) {
  const row = await one("SELECT id FROM users WHERE company_id = ? AND role = 'company_admin'", [
    target.id,
  ]);
  return { sub: String(row.id), role: "company_admin", companyId: target.id };
}

const FULL = {
  "rh.employes": ["consulter", "creer", "modifier", "supprimer"],
  "rh.paie": ["consulter", "modifier", "valider"],
  "crm.clients": ["consulter", "modifier"],
};

before(async () => {
  await initDb();
  holding = await company("siege", "holding");
  mother = await company("mere", "mother", holding.id);
  child = await company("filiale", "subsidiary", mother.id);
  other = await company("autre", "holding");
});

after(async () => {
  await closeDb();
});

test("mères et filiales héritent du dictionnaire du siège sans pouvoir le modifier", async () => {
  await team.savePermissionCatalog(holding.id, { catalog: FULL });
  for (const target of [mother, child]) {
    const { permissionCatalog, dictionary } = await team.getDictionary(target.id);
    assert.deepEqual(permissionCatalog, FULL);
    assert.equal(dictionary.inherited, true);
    assert.equal(dictionary.editable, false);
    assert.equal(dictionary.ownerName, holding.name);
    await assert.rejects(() => team.savePermissionCatalog(target.id, { catalog: FULL }), /siège/);
    await assert.rejects(() => team.createCustomPermission(target.id, { label: "X" }), /siège/);
  }
  assert.equal((await team.getDictionary(other.id)).permissionCatalog, null);
});

test("une action retirée par le siège cesse de s'appliquer dans les filiales", async () => {
  const role = await team.createCompanyRole(child.id, { name: "RH", grants: FULL });
  assert.equal(role.permissions.crm, "write");
  const { id } = await run(
    `INSERT INTO users (username, email, password_hash, role, company_id, company_role_id, full_name)
     VALUES (?, ?, 'x', 'company_user', ?, ?, 'Membre')`,
    [`m${stamp}`, `m${stamp}@example.com`, child.id, role.id],
  );
  await team.savePermissionCatalog(holding.id, {
    catalog: { "rh.employes": ["consulter"], "rh.paie": [], "crm.clients": [] },
  });
  const access = await team.getCompanyUserAccess(id);
  assert.equal(access.permissions.rh, "read");
  assert.equal(access.permissions.crm, "none");
  assert.equal(access.actions.salaires_voir, false);

  await assert.rejects(
    () =>
      team.createCompanyRole(child.id, {
        name: "Contournement",
        grants: { "crm.clients": ["modifier"] },
        permissions: { crm: "write" },
      }),
    /au moins un module/,
  );
  await team.savePermissionCatalog(holding.id, { catalog: FULL });
  assert.equal((await team.getCompanyUserAccess(id)).permissions.crm, "write");
});

test("les permissions personnalisées du siège sont partagées dans le groupe", async () => {
  const perm = await team.createCustomPermission(holding.id, { label: "Export" });
  assert.deepEqual((await team.listCustomPermissions(child.id)).map((p) => p.id), [perm.id]);
  const role = await team.createCompanyRole(child.id, {
    name: "Export",
    grants: FULL,
    custom: { [perm.id]: true },
  });
  assert.equal(role.custom[perm.id], true);
  await team.deleteCustomPermission(holding.id, perm.id);
  const cleaned = (await team.listCompanyRoles(child.id)).find((r) => r.id === role.id);
  assert.deepEqual(cleaned.custom, {});
});

test("un rôle ne sort pas de son entreprise", async () => {
  const role = await team.createCompanyRole(holding.id, { name: "Siège seul", grants: FULL });
  assert.equal((await team.listCompanyRoles(mother.id)).length, 0);
  await assert.rejects(
    () => team.createCompanyUser(mother.id, { fullName: "A", email: `a${stamp}@example.com`, roleId: role.id }),
    /introuvable/,
  );
});

test("un siège ne touche pas aux nominations d'un autre groupe", async () => {
  const created = await createAppointment(await adminOf(holding), {
    fullName: "Assistant",
    email: `assist${stamp}@example.com`,
    kind: "assistant",
  });
  const intruder = await adminOf(other);
  await assert.rejects(
    () => updateAppointment(intruder, created.appointment.userId, { fullName: "Pirate" }),
    /introuvable/,
  );
});
