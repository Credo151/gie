/**
 * « Se connecter en tant que » : l'admin du groupe consulte le compte admin d'une filiale
 * en LECTURE SEULE (base SQLite temporaire, API démarrée en interne).
 * Couvre : ouverture de session, lecture seule côté serveur, filiale suspendue, périmètre
 * du groupe, retour au compte d'origine, révocation et journal d'activité.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import bcrypt from "bcryptjs";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gie-impersonation-"));
process.env.DATABASE_PATH = path.join(dir, "test.sqlite");
process.env.DATABASE_URL = "";
process.env.QUITUS_API_URL = "";
process.env.QUITUS_EMAIL = "";
process.env.QUITUS_PASSWORD = "";
process.env.MAIL_PROVIDER = "";
process.env.RESEND_API_KEY = "";
process.env.SMTP_HOST = "";
process.env.CREDENTIALS_EMAIL_DELAY_MS = "0";

const { closeDb, initDb, many, one, run } = await import("../src/db/client.js");
const { createApp } = await import("../src/app.js");
const { HOLDING, STANDALONE } = await import("../src/constants/companyTypes.js");
const { createCompany } = await import("../src/services/companiesService.js");
const { createSubsidiaryForHolding, updateSubsidiaryStatus } = await import(
  "../src/services/groupService.js"
);

const server = await new Promise((resolve) => {
  const instance = createApp().listen(0, "127.0.0.1", () => resolve(instance));
});
process.env.API_BASE_URL = `http://127.0.0.1:${server.address().port}/api`;
const { request, login, sessionValue } = await import("./testClient.js");

const PASSWORD = "Test@Pass2026";

async function setKnownPassword(userId) {
  await run("UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?", [
    bcrypt.hashSync(PASSWORD, 10),
    Number(userId),
  ]);
}

describe("connexion en tant que (lecture seule)", () => {
  let holdingId;
  let holdingAdmin;
  let subId;
  let subAdminId;
  let otherId;
  let otherAdmin;
  let adminSession;

  before(async () => {
    await initDb();
    const holding = await createCompany(
      {
        name: "Groupe Test",
        companyType: HOLDING,
        adminEmail: "siege@groupe-test.test",
        adminFullName: "Admin Siège",
        country: "Bénin",
        modules: ["rh", "crm"],
      },
      { actorName: "Test" },
      { sendCredentialsEmail: false },
    );
    holdingId = holding.company.id;
    holdingAdmin = { username: holding.adminAccount.email, password: PASSWORD };
    await setKnownPassword(holding.adminAccount.id);

    const sub = await createSubsidiaryForHolding(holdingId, {
      kind: "subsidiary",
      attachTo: "group",
      name: "Filiale Lomé",
      country: "Togo",
      adminEmail: "admin@filiale-lome.test",
      adminFullName: "Admin Filiale",
      modules: ["rh", "crm"],
    });
    subId = sub.company.id;
    subAdminId = sub.adminAccount.id;
    await setKnownPassword(subAdminId);

    // Entreprise indépendante : hors du groupe.
    const other = await createCompany(
      {
        name: "Entreprise Externe",
        companyType: STANDALONE,
        adminEmail: "admin@externe.test",
        adminFullName: "Admin Externe",
        modules: ["rh", "crm"],
      },
      { actorName: "Test" },
      { sendCredentialsEmail: false },
    );
    otherId = other.company.id;
    otherAdmin = { username: other.adminAccount.email, password: PASSWORD };
    await setKnownPassword(other.adminAccount.id);

    adminSession = (await login(holdingAdmin)).session;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await closeDb?.();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  test("l'admin du groupe ouvre le compte admin de la filiale, marqué lecture seule", async () => {
    const res = await request(`/auth/impersonate/companies/${subId}`, {
      method: "POST",
      session: adminSession,
    });
    assert.equal(res.status, 200, JSON.stringify(res.data));
    assert.equal(res.data.user.email, "admin@filiale-lome.test");
    assert.equal(res.data.user.companyId, subId);
    assert.equal(res.data.user.impersonation.readOnly, true);
    assert.equal(res.data.user.impersonation.byEmail, holdingAdmin.username);
    assert.equal(res.data.user.mustChangePassword, false);

    const session = sessionValue(res.setCookie);
    assert.ok(session, "un cookie de session de consultation est posé");

    const me = await request("/auth/me", { session });
    assert.equal(me.status, 200);
    assert.equal(me.data.user.email, "admin@filiale-lome.test");
    assert.equal(me.data.user.impersonation.readOnly, true);
  });

  test("la consultation est en lecture seule : lecture OK, toute modification refusée (403)", async () => {
    const start = await request(`/auth/impersonate/companies/${subId}`, {
      method: "POST",
      session: adminSession,
    });
    const session = sessionValue(start.setCookie);

    const read = await request("/rh/employes", { session });
    assert.equal(read.status, 200, "la lecture des données de la filiale fonctionne");

    for (const [method, url, body] of [
      ["POST", "/clients", { name: "Client interdit" }],
      ["PATCH", "/settings/entreprise/profile", { city: "Piraté" }],
      ["DELETE", "/rh/employes/1", undefined],
      ["POST", "/auth/change-password", { currentPassword: PASSWORD, newPassword: "X", confirmPassword: "X" }],
    ]) {
      const res = await request(url, { method, session, body });
      assert.equal(res.status, 403, `${method} ${url} doit être refusé`);
      assert.equal(res.data.code, "IMPERSONATION_READ_ONLY", `${method} ${url}`);
    }

    const clients = await many("SELECT id FROM clients WHERE company_id = ?", [subId]);
    assert.equal(clients.length, 0, "aucune donnée n'a été créée dans la filiale");
  });

  test("filiale suspendue : la consultation reste possible, la connexion normale non", async () => {
    await updateSubsidiaryStatus(holdingId, subId, "suspended");
    try {
      const direct = await request("/auth/login", {
        method: "POST",
        body: { username: "admin@filiale-lome.test", password: PASSWORD },
      });
      assert.equal(direct.status, 403, "un utilisateur de la filiale ne peut pas se connecter");

      const start = await request(`/auth/impersonate/companies/${subId}`, {
        method: "POST",
        session: adminSession,
      });
      assert.equal(start.status, 200, JSON.stringify(start.data));
      const session = sessionValue(start.setCookie);

      const read = await request("/rh/employes", { session });
      assert.equal(read.status, 200, "lecture autorisée malgré la suspension");
    } finally {
      await updateSubsidiaryStatus(holdingId, subId, "active");
    }
  });

  test("hors groupe, soi-même, filiale vers siège et compte sans droits : refusés", async () => {
    const outside = await request(`/auth/impersonate/companies/${otherId}`, {
      method: "POST",
      session: adminSession,
    });
    assert.equal(outside.status, 403, "entreprise hors du groupe");

    const self = await request(`/auth/impersonate/companies/${holdingId}`, {
      method: "POST",
      session: adminSession,
    });
    assert.equal(self.status, 400, "son propre compte");

    const missing = await request("/auth/impersonate/companies/999999", {
      method: "POST",
      session: adminSession,
    });
    assert.equal(missing.status, 403, "entreprise inconnue : pas dans le groupe");

    const subSession = (await login({ username: "admin@filiale-lome.test", password: PASSWORD }))
      .session;
    const fromSub = await request(`/auth/impersonate/companies/${holdingId}`, {
      method: "POST",
      session: subSession,
    });
    assert.equal(fromSub.status, 403, "une filiale ne peut pas consulter son siège");

    const externalSession = (await login(otherAdmin)).session;
    const fromExternal = await request(`/auth/impersonate/companies/${subId}`, {
      method: "POST",
      session: externalSession,
    });
    assert.equal(fromExternal.status, 403, "une entreprise indépendante n'a pas cette vue");

    const anonymous = await request(`/auth/impersonate/companies/${subId}`, { method: "POST" });
    assert.equal(anonymous.status, 401);
  });

  test("seul l'admin du siège peut le faire : responsable RH et gestionnaire du siège refusés", async () => {
    for (const [role, email] of [
      ["rh_manager", "rh@groupe-test.test"],
      ["company_user", "gestionnaire@groupe-test.test"],
    ]) {
      const created = await run(
        `INSERT INTO users (username, email, password_hash, role, company_id, full_name, status)
         VALUES (?, ?, 'x', ?, ?, ?, 'active')`,
        [email, email, role, holdingId, `Compte ${role}`],
      );
      await setKnownPassword(created.id);
      const session = (await login({ username: email, password: PASSWORD })).session;
      const res = await request(`/auth/impersonate/companies/${subId}`, {
        method: "POST",
        session,
      });
      assert.equal(res.status, 403, `${role} ne doit pas pouvoir se connecter en tant que`);
    }
  });

  test("pas d'enchaînement : depuis une consultation, impossible d'en ouvrir une autre", async () => {
    const start = await request(`/auth/impersonate/companies/${subId}`, {
      method: "POST",
      session: adminSession,
    });
    const session = sessionValue(start.setCookie);
    const again = await request(`/auth/impersonate/companies/${subId}`, {
      method: "POST",
      session,
    });
    assert.equal(again.status, 403);
  });

  test("retour à son compte : session d'origine rouverte, consultation fermée", async () => {
    const start = await request(`/auth/impersonate/companies/${subId}`, {
      method: "POST",
      session: adminSession,
    });
    const session = sessionValue(start.setCookie);

    const stop = await request("/auth/impersonate/stop", { method: "POST", session });
    assert.equal(stop.status, 200, JSON.stringify(stop.data));
    assert.equal(stop.data.user.email, holdingAdmin.username);
    assert.equal(stop.data.user.impersonation, undefined);
    const restored = sessionValue(stop.setCookie);
    assert.ok(restored);

    const me = await request("/auth/me", { session: restored });
    assert.equal(me.data.user.email, holdingAdmin.username);

    // Le retour n'est valable que pendant une consultation.
    const notImpersonating = await request("/auth/impersonate/stop", {
      method: "POST",
      session: restored,
    });
    assert.equal(notImpersonating.status, 400);

    // Et l'admin du groupe peut écrire de nouveau avec sa propre session.
    const write = await request("/clients", {
      method: "POST",
      session: restored,
      body: { name: "Client du siège", email: "client@siege.test" },
    });
    assert.notEqual(write.status, 403, JSON.stringify(write.data));
  });

  test("la consultation s'arrête si l'admin d'origine est révoqué", async () => {
    const start = await request(`/auth/impersonate/companies/${subId}`, {
      method: "POST",
      session: adminSession,
    });
    const session = sessionValue(start.setCookie);
    assert.equal((await request("/rh/employes", { session })).status, 200);

    await run("UPDATE users SET token_version = token_version + 1 WHERE email = ?", [
      holdingAdmin.username,
    ]);
    const after = await request("/rh/employes", { session });
    assert.equal(after.status, 401, "session de consultation invalidée avec celle de l'admin");
  });

  test("le journal d'activité garde le début et la fin de la consultation", async () => {
    const rows = await many(
      "SELECT type, label, detail FROM activity_logs WHERE type LIKE 'impersonation_%' ORDER BY id",
    );
    assert.ok(rows.some((r) => r.type === "impersonation_started"));
    assert.ok(rows.some((r) => r.type === "impersonation_stopped"));
    const started = rows.find((r) => r.type === "impersonation_started");
    assert.match(started.detail, /Filiale Lomé/);
    assert.ok(await one("SELECT id FROM users WHERE id = ?", [subAdminId]));
  });
});
