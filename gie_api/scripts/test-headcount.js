/**
 * Effectif facturable, quota avec tolérance, pic mensuel et périmètre de groupe,
 * sur une base SQLite temporaire. Ne nécessite pas l'API lancée.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, test } from "node:test";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gie-headcount-"));
process.env.DATABASE_PATH = path.join(dir, "test.sqlite");
process.env.DATABASE_URL = "";
process.env.MAIL_PROVIDER = "";
process.env.RESEND_API_KEY = "";
process.env.SMTP_HOST = "";

const { closeDb, initDb, many, one, run } = await import("../src/db/client.js");
const { listQuotaAlerts, requestQuotaUpgrade } = await import(
  "../src/services/quotaAlertService.js"
);
const { createEmploye, deleteEmploye, updateEmploye } = await import(
  "../src/services/employesService.js"
);
const { getCompanyById, getPlatformStats } = await import("../src/services/companiesService.js");
const { getEmployeeUsage, setEmployeeQuota } = await import(
  "../src/services/headcountService.js"
);

let seq = 0;

async function insertCompany(name, companyType = "standalone", parentId = null) {
  const { id } = await run(
    "INSERT INTO companies (name, slug, company_type, parent_id) VALUES (?, ?, ?, ?)",
    [name, `${name.toLowerCase().replace(/\W+/g, "-")}-${Date.now()}-${(seq += 1)}`, companyType, parentId],
  );
  return id;
}

async function insertUser(companyId, role) {
  seq += 1;
  const { id } = await run(
    `INSERT INTO users (username, email, password_hash, role, full_name, company_id)
     VALUES (?, ?, 'x', ?, ?, ?)`,
    [`${role}-${seq}`, `${role}.${seq}@example.com`, role, `${role} ${seq}`, companyId],
  );
  return id;
}

const notificationsOf = (userId) =>
  many("SELECT title FROM notifications WHERE user_id = ? ORDER BY id", [userId]);
const alertLevelsOf = async (companyId) =>
  (
    await many(
      "SELECT level FROM employee_quota_alerts WHERE root_company_id = ? AND level != 'upgrade_request'",
      [companyId],
    )
  ).map((row) => row.level);

function hire(companyId, label) {
  seq += 1;
  return createEmploye(companyId, {
    fullName: `${label} ${seq}`,
    formData: { personnel: { email: `${label.toLowerCase()}.${seq}@example.com` } },
  });
}

before(async () => {
  await initDb();
});

after(async () => {
  await closeDb?.();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe("comptage unique des employés", () => {
  test("une fiche supprimée ne compte plus nulle part", async () => {
    const companyId = await insertCompany("Comptage");
    const { employe } = await hire(companyId, "Awa");
    await hire(companyId, "Koffi");
    const before = await getPlatformStats();

    await deleteEmploye(employe.id, companyId);

    const company = await getCompanyById(companyId);
    assert.equal(company.employesCount, 1);
    assert.equal(company.billableEmployesCount, 1);
    assert.equal((await getPlatformStats()).employes, before.employes - 1);
    assert.equal((await getEmployeeUsage(companyId)).current, 1);
  });

  test("Inactif : fiche visible mais non facturable", async () => {
    const companyId = await insertCompany("Inactif");
    const { employe } = await hire(companyId, "Sortant");
    await updateEmploye(employe.id, companyId, { statut: "Inactif" });

    const company = await getCompanyById(companyId);
    assert.equal(company.employesCount, 1);
    assert.equal(company.billableEmployesCount, 0);
  });
});

describe("quota et tolérance", () => {
  test("au-delà du quota : accepté avec avertissement, puis bloqué au plafond", async () => {
    const companyId = await insertCompany("Quota");
    await setEmployeeQuota(companyId, 10);

    for (let i = 0; i < 10; i += 1) {
      const { quota } = await hire(companyId, "Base");
      assert.equal(quota, null, "jusqu'au quota, aucun avertissement");
    }

    const inTolerance = await hire(companyId, "Marge");
    assert.equal(inTolerance.quota.status, "tolerance");
    assert.equal(inTolerance.quota.count, 11);
    assert.equal(inTolerance.quota.hardLimit, 11);

    await assert.rejects(hire(companyId, "Refus"), (err) => {
      assert.equal(err.status, 403);
      assert.equal(err.code, "EMPLOYEE_QUOTA_EXCEEDED");
      return true;
    });
    const usage = await getEmployeeUsage(companyId);
    assert.equal(usage.current, 11, "la création refusée ne laisse rien en base");
    assert.equal(usage.status, "tolerance");
    assert.equal(usage.overage, 1);
  });

  test("réactiver un employé Inactif est soumis au quota", async () => {
    const companyId = await insertCompany("Reactivation");
    const { employe } = await hire(companyId, "Pause");
    await updateEmploye(employe.id, companyId, { statut: "Inactif" });
    await setEmployeeQuota(companyId, 1);
    await hire(companyId, "Remplacant");
    await hire(companyId, "Renfort");

    await assert.rejects(
      updateEmploye(employe.id, companyId, { statut: "Actif" }),
      (err) => err.code === "EMPLOYEE_QUOTA_EXCEEDED",
    );
    const row = await one("SELECT statut FROM employes WHERE id = ?", [employe.id]);
    assert.equal(row.statut, "Inactif");
  });

  test("quota vide = illimité ; valeurs invalides refusées", async () => {
    const companyId = await insertCompany("Illimite");
    assert.equal((await setEmployeeQuota(companyId, "")).status, "unlimited");
    await assert.rejects(setEmployeeQuota(companyId, 0), (err) => err.status === 400);
    await assert.rejects(setEmployeeQuota(companyId, 2.5), (err) => err.status === 400);
  });
});

describe("pic mensuel", () => {
  test("supprimer des fiches avant la facture ne baisse pas le pic", async () => {
    const companyId = await insertCompany("Pic");
    const hired = [];
    for (let i = 0; i < 4; i += 1) hired.push((await hire(companyId, "Pic")).employe);
    await deleteEmploye(hired[0].id, companyId);
    await deleteEmploye(hired[1].id, companyId);

    const usage = await getEmployeeUsage(companyId);
    assert.equal(usage.current, 2);
    assert.equal(usage.peak, 4);
  });

  test("le mois suivant démarre à l'effectif de fin du mois précédent", async () => {
    const companyId = await insertCompany("Ouverture");
    await run(
      `INSERT INTO employee_headcount_peaks (root_company_id, period, peak_count, last_count)
       VALUES (?, '2000-01', 30, 25)`,
      [companyId],
    );
    assert.equal((await getEmployeeUsage(companyId)).peak, 25);
  });
});

describe("groupe : quota consolidé au siège", () => {
  test("mère et filiales partagent le quota du siège", async () => {
    const holdingId = await insertCompany("Siege", "holding");
    const motherId = await insertCompany("Mere", "mother", holdingId);
    const subsidiaryId = await insertCompany("Filiale", "subsidiary", motherId);
    await setEmployeeQuota(holdingId, 2);

    await hire(holdingId, "Siege");
    await hire(subsidiaryId, "Filiale");
    const third = await hire(motherId, "Mere");
    assert.equal(third.quota.status, "tolerance", "3 employés sur le groupe pour un quota de 2");

    const usage = await getEmployeeUsage(subsidiaryId);
    assert.equal(usage.rootCompanyId, holdingId);
    assert.equal(usage.entitiesCount, 3);
    assert.equal(usage.current, 3);

    await assert.rejects(
      hire(subsidiaryId, "Refus"),
      (err) => err.code === "EMPLOYEE_QUOTA_EXCEEDED",
    );
  });

  test("le quota ne se fixe pas sur une filiale", async () => {
    const holdingId = await insertCompany("Siege2", "holding");
    const subsidiaryId = await insertCompany("Filiale2", "subsidiary", holdingId);
    await assert.rejects(setEmployeeQuota(subsidiaryId, 50), (err) => err.status === 400);
  });

  test("une filiale supprimée sort du périmètre", async () => {
    const holdingId = await insertCompany("Siege3", "holding");
    const subsidiaryId = await insertCompany("Filiale3", "subsidiary", holdingId);
    await hire(subsidiaryId, "Filiale");
    await run("UPDATE companies SET deleted_at = CURRENT_TIMESTAMP WHERE id = ?", [subsidiaryId]);
    assert.equal((await getEmployeeUsage(holdingId)).current, 0);
  });
});

describe("alertes de quota", () => {
  test("l'entreprise est prévenue à 80 %, au quota puis au blocage, une seule fois par niveau", async () => {
    const companyId = await insertCompany("Alertes");
    const adminId = await insertUser(companyId, "company_admin");
    const rhId = await insertUser(companyId, "rh_manager");
    await setEmployeeQuota(companyId, 10);

    const hired = [];
    for (let i = 0; i < 7; i += 1) hired.push((await hire(companyId, "Alerte")).employe);
    assert.equal((await notificationsOf(adminId)).length, 0, "à 7/10 : rien");

    hired.push((await hire(companyId, "Alerte")).employe);
    assert.deepEqual(
      (await notificationsOf(adminId)).map((n) => n.title),
      ["Quota d'employés bientôt atteint"],
    );

    await hire(companyId, "Alerte");
    assert.equal((await notificationsOf(adminId)).length, 1, "9/10 : même niveau, pas de doublon");

    await hire(companyId, "Alerte");
    assert.equal((await notificationsOf(adminId)).length, 2, "10/10 : quota atteint");

    await deleteEmploye(hired[0].id, companyId);
    await hire(companyId, "Alerte");
    assert.equal((await notificationsOf(adminId)).length, 2, "retour à 10/10 : déjà alerté ce mois-ci");

    await hire(companyId, "Alerte");
    assert.equal((await notificationsOf(adminId)).length, 3, "11/11 : bloqué");
    assert.equal((await notificationsOf(rhId)).length, 3, "le gestionnaire RH est aussi notifié");
    assert.deepEqual((await alertLevelsOf(companyId)).sort(), ["blocked", "near", "reached"]);

    const usage = await getEmployeeUsage(companyId);
    assert.equal(usage.alertLevel, "blocked");
    assert.match(usage.alertMessage, /plafond|offre/);
  });

  test("changer le quota remet les alertes du mois à zéro", async () => {
    const companyId = await insertCompany("Remise");
    await setEmployeeQuota(companyId, 2);
    await hire(companyId, "Remise");
    await hire(companyId, "Remise");
    assert.deepEqual(await alertLevelsOf(companyId), ["reached"]);

    await setEmployeeQuota(companyId, 100);
    assert.equal((await alertLevelsOf(companyId)).length, 0);
  });

  test("sans quota : aucune alerte", async () => {
    const companyId = await insertCompany("Libre");
    const adminId = await insertUser(companyId, "company_admin");
    await hire(companyId, "Libre");
    assert.equal((await notificationsOf(adminId)).length, 0);
    assert.equal((await getEmployeeUsage(companyId)).alertLevel, "none");
  });

  test("le super-admin liste les clients concernés, les plus graves d'abord", async () => {
    const near = await insertCompany("Proche");
    await setEmployeeQuota(near, 5);
    for (let i = 0; i < 4; i += 1) await hire(near, "Proche");
    const blocked = await insertCompany("Bloque");
    await setEmployeeQuota(blocked, 1);
    await hire(blocked, "Bloque");
    await hire(blocked, "Bloque");

    const alerts = await listQuotaAlerts();
    const names = alerts.map((a) => a.name);
    assert.ok(names.indexOf("Bloque") !== -1 && names.indexOf("Proche") !== -1);
    assert.ok(names.indexOf("Bloque") < names.indexOf("Proche"));
    assert.equal(alerts.find((a) => a.name === "Proche").level, "near");
    assert.equal(alerts.find((a) => a.name === "Bloque").level, "blocked");
  });

  test("demande de changement d'offre : une par jour, journalisée, refusée sans plafond", async () => {
    const companyId = await insertCompany("Demande");
    await setEmployeeQuota(companyId, 3);
    await hire(companyId, "Demande");

    const first = await requestQuotaUpgrade(companyId, { name: "Awa" }, "Nous recrutons 20 personnes");
    assert.deepEqual(first, { requested: true });
    const second = await requestQuotaUpgrade(companyId, { name: "Awa" });
    assert.deepEqual(second, { requested: false, alreadyRequested: true });

    const logs = await many(
      "SELECT detail FROM activity_logs WHERE type = 'employee_quota_upgrade_request'",
    );
    assert.equal(logs.length, 1);
    assert.match(logs[0].detail, /recrutons 20/);

    const freeId = await insertCompany("SansPlafond");
    await assert.rejects(requestQuotaUpgrade(freeId), (err) => err.status === 400);
  });
});
