/**
 * CRM partagé : un client ou un fournisseur créé par une société du groupe
 * est visible par le siège, les mères et les filiales. Une entreprise externe
 * garde son propre carnet.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import bcrypt from "bcryptjs";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gie-crm-shared-"));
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

const server = await new Promise((resolve) => {
  const instance = createApp().listen(0, "127.0.0.1", () => resolve(instance));
});
process.env.API_BASE_URL = `http://127.0.0.1:${server.address().port}/api`;
const { request, login } = await import("./testClient.js");

const PASSWORD = "Test@Pass2026";
const MODULES = ["rh", "crm", "produits", "factures", "parametres"];

async function setKnownPassword(userId) {
  await run("UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?", [
    bcrypt.hashSync(PASSWORD, 10),
    Number(userId),
  ]);
}

describe("CRM partagé du groupe", () => {
  let holdingSession;
  let motherSession;
  let paySession;
  let childSession;
  let otherSession;
  let childId;
  let createdClientId;
  let createdSupplierId;

  before(async () => {
    await initDb();
    const holding = await createCompany(
      {
        name: "KPolygone Group Test",
        companyType: HOLDING,
        adminEmail: "siege@crm-shared.test",
        adminFullName: "Admin Siège",
        country: "France",
        modules: MODULES,
      },
      { actorName: "Test" },
      { sendCredentialsEmail: false },
    );
    await setKnownPassword(holding.adminAccount.id);

    const mother = await createSubsidiaryForHolding(holding.company.id, {
      kind: "mother",
      name: "KPolygone SAS Test",
      country: "France",
      adminEmail: "sas@crm-shared.test",
      adminFullName: "Admin SAS",
      modules: MODULES,
    });
    await setKnownPassword(mother.adminAccount.id);

    const pay = await createSubsidiaryForHolding(holding.company.id, {
      kind: "mother",
      name: "KP Pay SAS Test",
      country: "France",
      adminEmail: "pay@crm-shared.test",
      adminFullName: "Admin Pay",
      modules: MODULES,
    });
    await setKnownPassword(pay.adminAccount.id);

    const child = await createSubsidiaryForHolding(mother.company.id, {
      kind: "subsidiary",
      name: "Filiale Togo Test",
      country: "Togo",
      adminEmail: "filiale@crm-shared.test",
      adminFullName: "Admin Filiale",
      modules: MODULES,
    });
    childId = child.company.id;
    await setKnownPassword(child.adminAccount.id);

    const other = await createCompany(
      {
        name: "Externe CRM",
        companyType: STANDALONE,
        adminEmail: "externe@crm-shared.test",
        adminFullName: "Admin Externe",
        modules: MODULES,
      },
      { actorName: "Test" },
      { sendCredentialsEmail: false },
    );
    await setKnownPassword(other.adminAccount.id);

    holdingSession = (await login({ username: "siege@crm-shared.test", password: PASSWORD })).session;
    motherSession = (await login({ username: "sas@crm-shared.test", password: PASSWORD })).session;
    paySession = (await login({ username: "pay@crm-shared.test", password: PASSWORD })).session;
    childSession = (await login({ username: "filiale@crm-shared.test", password: PASSWORD })).session;
    otherSession = (await login({ username: "externe@crm-shared.test", password: PASSWORD })).session;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await closeDb?.();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  test("un client créé par la filiale est visible par tout le groupe", async () => {
    const created = await request("/clients", {
      method: "POST",
      session: childSession,
      body: {
        nom: "Client Groupe Partagé",
        email: "client.groupe@example.com",
        telephone: "+22890110001",
      },
    });
    assert.equal(created.status, 201, JSON.stringify(created.data));
    createdClientId = created.data.id;

    for (const session of [holdingSession, motherSession, paySession, childSession]) {
      const list = await request("/clients", { session });
      assert.equal(list.status, 200, JSON.stringify(list.data));
      assert.ok(
        list.data.some((row) => row.id === createdClientId),
        "le client du groupe doit apparaître",
      );
      const detail = await request(`/clients/${createdClientId}`, { session });
      assert.equal(detail.status, 200, JSON.stringify(detail.data));
    }

    const siegeOnChild = await request("/clients", {
      session: holdingSession,
      headers: { "x-company-id": String(childId) },
    });
    assert.equal(siegeOnChild.status, 200);
    assert.ok(siegeOnChild.data.some((row) => row.id === createdClientId));

    const externe = await request("/clients", { session: otherSession });
    assert.equal(externe.status, 200);
    assert.equal(
      externe.data.some((row) => row.id === createdClientId),
      false,
    );
  });

  test("un doublon de client est refusé dans tout le groupe", async () => {
    const duplicate = await request("/clients", {
      method: "POST",
      session: paySession,
      body: {
        nom: "Copie",
        email: "client.groupe@example.com",
        telephone: "+22890110099",
      },
    });
    assert.equal(duplicate.status, 409, JSON.stringify(duplicate.data));
  });

  test("une mère facture le client créé par la filiale", async () => {
    const draft = await request("/factures", {
      method: "POST",
      session: motherSession,
      body: {
        client: "Client Groupe Partagé",
        clientId: createdClientId,
        statut: "Brouillon",
        lignes: [{ nom: "Prestation", quantite: "1", prixUnitaire: "1000", tva: "0" }],
      },
    });
    assert.equal(draft.status, 201, JSON.stringify(draft.data));
    assert.equal(draft.data.clientSnapshot?.nom, "Client Groupe Partagé");
  });

  test("un fournisseur créé par KP Pay est visible par tout le groupe", async () => {
    const created = await request("/fournisseurs", {
      method: "POST",
      session: paySession,
      body: {
        nom: "Fournisseur Groupe",
        email: "fournisseur.groupe@example.com",
        telephone: "+22890110002",
      },
    });
    assert.equal(created.status, 201, JSON.stringify(created.data));
    createdSupplierId = created.data.id;

    for (const session of [holdingSession, motherSession, paySession, childSession]) {
      const list = await request("/fournisseurs", { session });
      assert.equal(list.status, 200, JSON.stringify(list.data));
      assert.ok(list.data.some((row) => row.id === createdSupplierId));
    }

    const externe = await request("/fournisseurs", { session: otherSession });
    assert.equal(externe.status, 200);
    assert.equal(
      externe.data.some((row) => row.id === createdSupplierId),
      false,
    );
  });
});
