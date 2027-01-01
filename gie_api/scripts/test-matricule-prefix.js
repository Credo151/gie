/**
 * Préfixes matricule : une règle par entité, unicité dans le groupe,
 * réécriture des matricules déjà attribués.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import bcrypt from "bcryptjs";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gie-matricule-prefix-"));
process.env.DATABASE_PATH = path.join(dir, "test.sqlite");
process.env.DATABASE_URL = "";
process.env.QUITUS_API_URL = "";
process.env.QUITUS_EMAIL = "";
process.env.QUITUS_PASSWORD = "";
process.env.MAIL_PROVIDER = "";
process.env.RESEND_API_KEY = "";
process.env.SMTP_HOST = "";
process.env.CREDENTIALS_EMAIL_DELAY_MS = "0";

const { closeDb, initDb, one, run } = await import("../src/db/client.js");
const { createApp } = await import("../src/app.js");
const { HOLDING, MOTHER, SUBSIDIARY } = await import("../src/constants/companyTypes.js");
const { createCompany } = await import("../src/services/companiesService.js");
const { createSubsidiaryForHolding } = await import("../src/services/groupService.js");
const {
  alignEntityMatriculePrefixes,
  updateCompanySettings,
} = await import("../src/services/companySettingsService.js");
const { suggestMatriculePrefix } = await import("../src/utils/matricule.js");

const server = await new Promise((resolve) => {
  const instance = createApp().listen(0, "127.0.0.1", () => resolve(instance));
});
process.env.API_BASE_URL = `http://127.0.0.1:${server.address().port}/api`;
const { login, request } = await import("./testClient.js");

const PASSWORD = "Test@Pass2026";

async function setKnownPassword(userId) {
  await run("UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?", [
    bcrypt.hashSync(PASSWORD, 10),
    Number(userId),
  ]);
}

async function prefixOf(companyId) {
  const row = await one(
    "SELECT matricule_prefix AS prefix FROM company_settings WHERE company_id = ?",
    [companyId],
  );
  return row?.prefix;
}

describe("préfixes matricule par entité", () => {
  let holdingId;
  let motherId;
  let beninId;
  let kppayId;
  let holdingSession;

  before(async () => {
    await initDb();

    const holding = await createCompany(
      {
        name: "K-POLYGONE GROUP",
        companyType: HOLDING,
        adminEmail: "siege@matricule-test.test",
        adminFullName: "Admin Siège",
        country: "France",
        modules: ["rh", "parametres"],
      },
      { actorName: "Test" },
      { sendCredentialsEmail: false },
    );
    holdingId = holding.company.id;
    await setKnownPassword(holding.adminAccount.id);

    const mother = await createSubsidiaryForHolding(holdingId, {
      kind: "mother",
      name: "K-POLYGONE SAS",
      country: "France",
      adminEmail: "sas@matricule-test.test",
      adminFullName: "Admin SAS",
      modules: ["rh", "parametres"],
    });
    motherId = mother.company.id;

    const benin = await createSubsidiaryForHolding(holdingId, {
      kind: "subsidiary",
      name: "K-POLYGONE SARL",
      country: "Bénin",
      motherId,
      adminEmail: "benin@matricule-test.test",
      adminFullName: "Admin Bénin",
      modules: ["rh", "parametres"],
    });
    beninId = benin.company.id;

    const kppay = await createSubsidiaryForHolding(holdingId, {
      kind: "mother",
      name: "KP PAY SAS",
      country: "France",
      adminEmail: "kppay@matricule-test.test",
      adminFullName: "Admin KP PAY",
      modules: ["rh", "parametres"],
    });
    kppayId = kppay.company.id;

    holdingSession = (
      await login({ username: "siege@matricule-test.test", password: PASSWORD })
    ).session;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await closeDb();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  test("la suggestion distingue siège, mère, filiale et marque", () => {
    assert.equal(
      suggestMatriculePrefix("K-POLYGONE GROUP", { companyType: HOLDING, country: "France" }),
      "KPLG",
    );
    assert.equal(
      suggestMatriculePrefix("K-POLYGONE SAS", { companyType: MOTHER, country: "France" }),
      "KPLS",
    );
    assert.equal(
      suggestMatriculePrefix("K-POLYGONE SARL", { companyType: SUBSIDIARY, country: "Bénin" }),
      "KPLBJ",
    );
    assert.equal(
      suggestMatriculePrefix("K-POLYGONE SSD LTD", {
        companyType: SUBSIDIARY,
        country: "Sud-Soudan",
      }),
      "KPLSS",
    );
    assert.equal(
      suggestMatriculePrefix("KP PAY SAS", { companyType: MOTHER, country: "France" }),
      "KPPS",
    );
    assert.equal(
      suggestMatriculePrefix("KP PAY TOGO", { companyType: SUBSIDIARY, country: "Togo" }),
      "KPPTG",
    );
  });

  test("chaque société reçoit un préfixe unique à la création", async () => {
    assert.equal(await prefixOf(holdingId), "KPLG");
    assert.equal(await prefixOf(motherId), "KPLS");
    assert.equal(await prefixOf(beninId), "KPLBJ");
    assert.equal(await prefixOf(kppayId), "KPPS");
  });

  test("un préfixe déjà pris est refusé", async () => {
    await assert.rejects(
      () => updateCompanySettings(beninId, { matriculePrefix: "KPLS" }),
      (err) => err.status === 409 && /K-POLYGONE SAS/.test(err.message),
    );
    assert.equal(await prefixOf(beninId), "KPLBJ");
  });

  test("la suggestion API suit l'entité affichée", async () => {
    const suggested = await request("/settings/entreprise/suggest-prefix", {
      session: holdingSession,
      headers: { "x-company-id": String(beninId) },
    });
    assert.equal(suggested.status, 200, JSON.stringify(suggested.data));
    assert.equal(suggested.data.matriculePrefix, "KPLBJ");
  });

  test("l'alignement réécrit les anciens préfixes et matricules", async () => {
    await run(
      "UPDATE company_settings SET matricule_prefix = 'KP' WHERE company_id IN (?, ?)",
      [motherId, beninId],
    );
    await run(
      `INSERT INTO employes (company_id, matricule, full_name, poste, statut)
       VALUES (?, 'KP-00001', 'Awa Benin', 'RH', 'Actif')`,
      [beninId],
    );

    const updated = await alignEntityMatriculePrefixes();
    assert.ok(updated >= 2);
    assert.equal(await prefixOf(motherId), "KPLS");
    assert.equal(await prefixOf(beninId), "KPLBJ");

    const employe = await one(
      "SELECT matricule FROM employes WHERE company_id = ?",
      [beninId],
    );
    assert.equal(employe.matricule, "KPLBJ-00001");
  });
});
