/**
 * Nominations de groupe : périmètre, droits du PDG, login déjà en service.
 * Base SQLite jetable : DATABASE_PATH=/tmp/gie-appointments.sqlite node --test scripts/test-appointments.js
 */
import assert from "node:assert/strict";
import { after, before, test } from "node:test";

process.env.DATABASE_PATH ||= `/tmp/gie-appointments-${process.pid}.sqlite`;
process.env.DATABASE_URL = "";

const { initDb, closeDb, run } = await import("../src/db/client.js");
const { createCompany } = await import("../src/services/companiesService.js");
const {
  canAccessAppointedCompany,
  createAppointment,
  isPdg,
  listAccessibleCompanyIds,
  listAppointments,
  updateAppointment,
} = await import("../src/services/groupAppointmentService.js");
const { updateSubsidiaryProfile } = await import("../src/services/groupService.js");

let holding;
let togo;
let benin;
let pdg;

before(async () => {
  await initDb();
  holding = await createCompany({
    name: `Siege ${Date.now()}`,
    adminEmail: `pdg.${Date.now()}@example.com`,
    adminFullName: "PDG Test",
    companyType: "holding",
    country: "France",
    modules: ["rh", "factures", "finances"],
  });
  pdg = {
    sub: String(holding.adminAccount?.id || ""),
    role: "company_admin",
    companyId: holding.company.id,
  };
  const pdgRow = await (await import("../src/db/client.js")).one(
    "SELECT id FROM users WHERE company_id = ? AND role = 'company_admin'",
    [holding.company.id],
  );
  pdg.sub = String(pdgRow.id);

  const mk = async (name, country) => {
    const created = await createCompany({
      name: `${name} ${Date.now()}`,
      adminEmail: `${name}.${Date.now()}@example.com`,
      adminFullName: name,
      companyType: "subsidiary",
      parentId: holding.company.id,
      country,
      modules: ["rh", "factures"],
    });
    return created.company;
  };
  togo = await mk("togo", "Togo");
  benin = await mk("benin", "Bénin");
});

after(async () => {
  await closeDb();
});

test("le PDG du siège est reconnu", async () => {
  assert.equal(await isPdg(pdg), true);
});

test("un directeur de pays n'ouvre que les entités de son pays", async () => {
  const created = await createAppointment(pdg, {
    fullName: "Directrice Togo",
    email: `dir.togo.${Date.now()}@example.com`,
    kind: "country",
    countries: ["Togo"],
  });
  const user = {
    sub: String(created.appointment.userId),
    id: created.appointment.userId,
    role: "company_user",
    companyId: togo.id,
  };
  const ids = await listAccessibleCompanyIds(user);
  assert.equal(ids.includes(togo.id), true);
  assert.equal(ids.includes(benin.id), false);
  assert.equal(await canAccessAppointedCompany(user, benin.id), false);
});

test("un directeur régional ouvre plusieurs pays", async () => {
  const created = await createAppointment(pdg, {
    fullName: "Directeur régional",
    email: `dir.reg.${Date.now()}@example.com`,
    kind: "regional",
    countries: ["Togo", "Bénin"],
  });
  const user = {
    sub: String(created.appointment.userId),
    role: "company_user",
    companyId: holding.company.id,
  };
  const ids = await listAccessibleCompanyIds(user);
  assert.equal(ids.includes(togo.id), true);
  assert.equal(ids.includes(benin.id), true);
});

test("seul le PDG nomme l'admin secondaire", async () => {
  const other = { ...pdg, role: "company_user" };
  await assert.rejects(
    () =>
      createAppointment(other, {
        fullName: "DG",
        email: `dg.${Date.now()}@example.com`,
        kind: "secondary_admin",
      }),
    /PDG/,
  );
});

test("une mère ne voit pas les filiales d'une autre mère", async () => {
  const mereA = await createCompany({
    name: `Mere A ${Date.now()}`,
    adminEmail: `mere.a.${Date.now()}@example.com`,
    adminFullName: "Mère A",
    companyType: "mother",
    parentId: holding.company.id,
    country: "Togo",
    modules: ["rh"],
  });
  const mereB = await createCompany({
    name: `Mere B ${Date.now()}`,
    adminEmail: `mere.b.${Date.now()}@example.com`,
    adminFullName: "Mère B",
    companyType: "mother",
    parentId: holding.company.id,
    country: "Bénin",
    modules: ["rh"],
  });
  const filleB = await createCompany({
    name: `Fille B ${Date.now()}`,
    adminEmail: `fille.b.${Date.now()}@example.com`,
    adminFullName: "Fille B",
    companyType: "subsidiary",
    parentId: mereB.company.id,
    country: "Bénin",
    modules: ["rh"],
  });
  const adminMere = {
    sub: "0",
    role: "company_admin",
    companyId: mereA.company.id,
  };
  const ids = await listAccessibleCompanyIds(adminMere);
  assert.equal(ids.includes(mereA.company.id), true);
  assert.equal(ids.includes(filleB.company.id), false);
  assert.equal(ids.includes(mereB.company.id), false);
});

test("un directeur de pays figure dans les nominations du siège", async () => {
  const created = await createAppointment(pdg, {
    fullName: "Directrice liste",
    email: `dir.liste.${Date.now()}@example.com`,
    kind: "country",
    countries: ["Togo"],
  });
  const listed = await listAppointments(holding.company.id);
  const found = listed.find((item) => item.userId === created.appointment.userId);
  assert.equal(found?.label, "Directeur de pays");
  assert.deepEqual(found?.countries, ["Togo"]);
  assert.equal(Boolean(found?.username), true);
  const updated = await updateAppointment(pdg, created.appointment.userId, {
    fullName: "Directrice Togo mise à jour",
    countries: ["Togo"],
  });
  assert.equal(updated.fullName, "Directrice Togo mise à jour");
});

test("le login d'un administrateur déjà en service ne change plus", async () => {
  await run("UPDATE users SET must_change_password = 0 WHERE company_id = ?", [togo.id]);
  await assert.rejects(
    () =>
      updateSubsidiaryProfile(holding.company.id, togo.id, {
        name: togo.name,
        adminEmail: `nouveau.${Date.now()}@example.com`,
      }),
    /déjà en service/,
  );
});
