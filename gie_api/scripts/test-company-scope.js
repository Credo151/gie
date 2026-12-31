/**
 * Périmètre groupe : le siège lit une filiale avec x-company-id, une mère
 * ne modifie pas la fiche d'une filiale, un compte étranger reste refusé.
 * Base SQLite temporaire, API démarrée en interne.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import bcrypt from "bcryptjs";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gie-company-scope-"));
process.env.DATABASE_PATH = path.join(dir, "test.sqlite");
process.env.DATABASE_URL = "";
process.env.QUITUS_API_URL = "";
process.env.QUITUS_EMAIL = "";
process.env.QUITUS_PASSWORD = "";
process.env.MAIL_PROVIDER = "";
process.env.RESEND_API_KEY = "";
process.env.SMTP_HOST = "";
process.env.CREDENTIALS_EMAIL_DELAY_MS = "0";

const { closeDb, initDb, run } = await import("../src/db/client.js");
const { createApp } = await import("../src/app.js");
const { HOLDING, STANDALONE } = await import("../src/constants/companyTypes.js");
const { createCompany } = await import("../src/services/companiesService.js");
const { createSubsidiaryForHolding } = await import("../src/services/groupService.js");
const { createAppointment } = await import("../src/services/groupAppointmentService.js");

const server = await new Promise((resolve) => {
  const instance = createApp().listen(0, "127.0.0.1", () => resolve(instance));
});
process.env.API_BASE_URL = `http://127.0.0.1:${server.address().port}/api`;
const { request, login } = await import("./testClient.js");

const PASSWORD = "Test@Pass2026";

async function setKnownPassword(userId) {
  await run("UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?", [
    bcrypt.hashSync(PASSWORD, 10),
    Number(userId),
  ]);
}

describe("périmètre siège, mère et filiale", () => {
  let holdingId;
  let motherId;
  let childId;
  let otherId;
  let holdingSession;
  let motherSession;
  let childSession;
  let otherSession;
  let nominationSession;

  before(async () => {
    await initDb();
    const holding = await createCompany(
      {
        name: "Siège Scope",
        companyType: HOLDING,
        adminEmail: "siege@scope-test.test",
        adminFullName: "Admin Siège",
        country: "France",
        modules: ["rh", "crm", "parametres"],
      },
      { actorName: "Test" },
      { sendCredentialsEmail: false },
    );
    holdingId = holding.company.id;
    await setKnownPassword(holding.adminAccount.id);

    const mother = await createSubsidiaryForHolding(holdingId, {
      kind: "mother",
      name: "Mère Scope",
      country: "France",
      adminEmail: "mere@scope-test.test",
      adminFullName: "Admin Mère",
      modules: ["rh", "crm", "parametres"],
    });
    motherId = mother.company.id;
    await setKnownPassword(mother.adminAccount.id);

    const child = await createSubsidiaryForHolding(motherId, {
      kind: "subsidiary",
      name: "Filiale Scope",
      country: "Togo",
      adminEmail: "filiale@scope-test.test",
      adminFullName: "Admin Filiale",
      modules: ["rh", "crm", "parametres"],
    });
    childId = child.company.id;
    await setKnownPassword(child.adminAccount.id);

    const other = await createCompany(
      {
        name: "Externe Scope",
        companyType: STANDALONE,
        adminEmail: "externe@scope-test.test",
        adminFullName: "Admin Externe",
        modules: ["rh", "crm", "parametres"],
      },
      { actorName: "Test" },
      { sendCredentialsEmail: false },
    );
    otherId = other.company.id;
    await setKnownPassword(other.adminAccount.id);

    holdingSession = (await login({ username: "siege@scope-test.test", password: PASSWORD })).session;
    motherSession = (await login({ username: "mere@scope-test.test", password: PASSWORD })).session;
    childSession = (await login({ username: "filiale@scope-test.test", password: PASSWORD })).session;
    otherSession = (await login({ username: "externe@scope-test.test", password: PASSWORD })).session;

    const holdingAdmin = await import("../src/db/client.js").then(({ one }) =>
      one("SELECT id FROM users WHERE lower(email) = ?", ["siege@scope-test.test"]),
    );
    const nomination = await createAppointment(
      {
        sub: String(holdingAdmin.id),
        id: holdingAdmin.id,
        role: "company_admin",
        companyId: holdingId,
        companyType: HOLDING,
      },
      {
        fullName: "Directrice Togo",
        email: "dir.togo.scope@example.com",
        kind: "country",
        countries: ["Togo"],
      },
    );
    await setKnownPassword(nomination.appointment.userId);
    nominationSession = (
      await login({ username: "dir.togo.scope@example.com", password: PASSWORD })
    ).session;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await closeDb?.();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  test("le siège lit une filiale avec x-company-id", async () => {
    const res = await request("/settings/entreprise", {
      session: holdingSession,
      headers: { "x-company-id": String(childId) },
    });
    assert.equal(res.status, 200, JSON.stringify(res.data));
    assert.equal(Number(res.data.companyId), Number(childId));
    assert.equal(res.data.companyName, "Filiale Scope");
  });

  test("une mère consulte une filiale et ne modifie pas sa fiche", async () => {
    const read = await request("/settings/entreprise", {
      session: motherSession,
      headers: { "x-company-id": String(childId) },
    });
    assert.equal(read.status, 200, JSON.stringify(read.data));
    assert.equal(Number(read.data.companyId), Number(childId));

    const write = await request("/settings/entreprise/profile", {
      method: "PUT",
      session: motherSession,
      headers: { "x-company-id": String(childId) },
      body: { city: "Lomé" },
    });
    assert.equal(write.status, 403, JSON.stringify(write.data));

    const own = await request("/settings/entreprise/profile", {
      method: "PUT",
      session: motherSession,
      body: { city: "Paris" },
    });
    assert.equal(own.status, 200, JSON.stringify(own.data));
  });

  test("le siège peut modifier la fiche de la filiale", async () => {
    const write = await request("/settings/entreprise/profile", {
      method: "PUT",
      session: holdingSession,
      headers: { "x-company-id": String(childId) },
      body: { city: "Kara" },
    });
    assert.equal(write.status, 200, JSON.stringify(write.data));
    assert.equal(write.data.city, "Kara");
  });

  test("un compte étranger reste refusé", async () => {
    const read = await request("/settings/entreprise", {
      session: otherSession,
      headers: { "x-company-id": String(childId) },
    });
    assert.equal(read.status, 403, JSON.stringify(read.data));
  });

  test("le siège lit les rôles de la filiale, la mère ne les modifie pas", async () => {
    const roles = await request("/settings/roles", {
      session: holdingSession,
      headers: { "x-company-id": String(childId) },
    });
    assert.equal(roles.status, 200, JSON.stringify(roles.data));

    const denied = await request("/settings/roles", {
      method: "POST",
      session: motherSession,
      headers: { "x-company-id": String(childId) },
      body: { name: "Rôle interdit", permissions: {} },
    });
    assert.equal(denied.status, 403, JSON.stringify(denied.data));
  });

  test("mère et filiale consultent les rôles sans pouvoir les modifier", async () => {
    const motherRead = await request("/settings/roles", { session: motherSession });
    assert.equal(motherRead.status, 200, JSON.stringify(motherRead.data));
    const childRead = await request("/settings/roles", { session: childSession });
    assert.equal(childRead.status, 200, JSON.stringify(childRead.data));

    const motherWrite = await request("/settings/roles", {
      method: "POST",
      session: motherSession,
      body: { name: "Rôle mère", permissions: { rh: "read" } },
    });
    assert.equal(motherWrite.status, 403, JSON.stringify(motherWrite.data));

    const childWrite = await request("/settings/roles", {
      method: "POST",
      session: childSession,
      body: { name: "Rôle filiale", permissions: { rh: "read" } },
    });
    assert.equal(childWrite.status, 403, JSON.stringify(childWrite.data));
  });

  test("la mère crée un utilisateur dans la filiale, le siège y crée le rôle", async () => {
    const role = await request("/settings/roles", {
      method: "POST",
      session: holdingSession,
      headers: { "x-company-id": String(childId) },
      body: { name: "Gestion filiale", permissions: { rh: "write" } },
    });
    assert.equal(role.status, 201, JSON.stringify(role.data));

    const created = await request("/settings/users", {
      method: "POST",
      session: motherSession,
      headers: { "x-company-id": String(childId) },
      body: {
        fullName: "Awa Filiale",
        email: "awa.filiale.scope@example.com",
        roleId: role.data.id,
      },
    });
    assert.equal(created.status, 201, JSON.stringify(created.data));
  });

  test("une nomination consulte rôles et dictionnaire, et crée un utilisateur", async () => {
    const roles = await request("/settings/roles", {
      session: nominationSession,
      headers: { "x-company-id": String(childId) },
    });
    assert.equal(roles.status, 200, JSON.stringify(roles.data));
    assert.ok(Array.isArray(roles.data.roles), JSON.stringify(roles.data));

    const denied = await request("/settings/roles", {
      method: "POST",
      session: nominationSession,
      headers: { "x-company-id": String(childId) },
      body: { name: "Rôle nomination", permissions: { rh: "read" } },
    });
    assert.equal(denied.status, 403, JSON.stringify(denied.data));

    const catalogDenied = await request("/settings/roles/catalog", {
      method: "PUT",
      session: nominationSession,
      headers: { "x-company-id": String(childId) },
      body: {},
    });
    assert.equal(catalogDenied.status, 403, JSON.stringify(catalogDenied.data));

    const roleId = roles.data.roles.find((role) => role.name === "Gestion filiale")?.id;
    assert.ok(roleId, "le rôle créé par le siège doit être visible");
    const created = await request("/settings/users", {
      method: "POST",
      session: nominationSession,
      headers: { "x-company-id": String(childId) },
      body: {
        fullName: "Kofi Nomination",
        email: "kofi.nomination.scope@example.com",
        roleId,
      },
    });
    assert.equal(created.status, 201, JSON.stringify(created.data));
  });
});
