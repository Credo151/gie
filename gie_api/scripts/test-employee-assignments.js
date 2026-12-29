/**
 * Affectations employé : création, notification, statut côté employé.
 * Base SQLite jetable : DATABASE_PATH=/tmp/gie-assignments.sqlite node --test scripts/test-employee-assignments.js
 */
import assert from "node:assert/strict";
import { after, before, test } from "node:test";

process.env.DATABASE_PATH ||= `/tmp/gie-assignments-${process.pid}.sqlite`;
process.env.DATABASE_URL = "";

const { initDb, closeDb, run, one } = await import("../src/db/client.js");
const { createCompany } = await import("../src/services/companiesService.js");
const { createEmployeeUserAccount } = await import("../src/services/usersService.js");
const {
  createEmployeeAssignment,
  listEmployeeAssignments,
  updateEmployeeAssignment,
  deleteEmployeeAssignment,
} = await import("../src/services/employeeAssignmentService.js");

let companyId;
let employeeId;

before(async () => {
  await initDb();
  const created = await createCompany({
    name: `Siege ${Date.now()}`,
    adminEmail: `pdg.${Date.now()}@example.com`,
    adminFullName: "PDG Test",
    companyType: "holding",
    country: "France",
    modules: ["rh"],
  });
  companyId = created.company.id;
  const inserted = await run(
    `INSERT INTO employes (company_id, matricule, full_name, poste, statut)
     VALUES (?, 'EMP-TEST', 'Awa Mensah', 'Comptable', 'Actif')`,
    [companyId],
  );
  employeeId = inserted.id;
  await createEmployeeUserAccount(
    { run, one },
    {
      employeId: employeeId,
      email: `awa.${Date.now()}@example.com`,
      fullName: "Awa Mensah",
      companyId,
    },
  );
});

after(async () => {
  await closeDb();
});

test("l'administration assigne une mission et l'employé est notifié", async () => {
  const created = await createEmployeeAssignment(
    companyId,
    employeeId,
    { kind: "mission", title: "Clôturer le dossier paie", dueDate: "2026-12-31" },
    { actorId: 1, actorName: "PDG Test" },
  );
  assert.equal(created.kind, "mission");
  assert.equal(created.status, "todo");
  const listed = await listEmployeeAssignments(companyId, employeeId);
  assert.equal(listed.length, 1);
  const note = await one(
    `SELECT title, href FROM notifications WHERE href = '/mon-espace/missions' ORDER BY id DESC`,
  );
  assert.equal(note.title, "Mission assignée");
});

test("l'employé ne change que le statut", async () => {
  const [item] = await listEmployeeAssignments(companyId, employeeId);
  const updated = await updateEmployeeAssignment(
    companyId,
    employeeId,
    item.id,
    { status: "doing", title: "Titre pirate" },
    { employeeOnlyStatus: true },
  );
  assert.equal(updated.status, "doing");
  assert.equal(updated.title, "Clôturer le dossier paie");
});

test("une affectation peut être retirée", async () => {
  const [item] = await listEmployeeAssignments(companyId, employeeId);
  await deleteEmployeeAssignment(companyId, employeeId, item.id, { actorName: "PDG Test" });
  const listed = await listEmployeeAssignments(companyId, employeeId);
  assert.equal(listed.length, 0);
});
