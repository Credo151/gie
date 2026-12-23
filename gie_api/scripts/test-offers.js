/**
 * Effectif déclaré (demande validée par l'équipe GIE) et offres de la page des tarifs,
 * sur une base SQLite temporaire. Ne nécessite pas l'API lancée.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, test } from "node:test";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gie-offers-"));
process.env.DATABASE_PATH = path.join(dir, "test.sqlite");
process.env.DATABASE_URL = "";
process.env.MAIL_PROVIDER = "";
process.env.RESEND_API_KEY = "";
process.env.SMTP_HOST = "";

const { closeDb, initDb, many, one, run } = await import("../src/db/client.js");
const { COMPANY_ADMIN } = await import("../src/constants/roles.js");
const { updateCompanyProfile } = await import("../src/services/companySettingsService.js");
const {
  getDeclaredHeadcount,
  listEmployeeCountRequests,
  rejectEmployeeCountRequest,
  requestEmployeeCountChange,
  setDeclaredHeadcount,
} = await import("../src/services/employeeCountService.js");
const {
  createPricingPlan,
  deletePricingPlan,
  listPricingPlans,
  listPublishedPricingPlans,
  reorderPricingPlans,
  updatePricingPlan,
} = await import("../src/services/pricingPlansService.js");

let seq = 0;

async function insertCompany(name, employeeCount) {
  seq += 1;
  const { id } = await run(
    "INSERT INTO companies (name, slug, company_type) VALUES (?, ?, 'standalone')",
    [name, `${name.toLowerCase()}-${Date.now()}-${seq}`],
  );
  await run(
    `INSERT INTO company_settings (company_id, company_name, country, city, address, matricule_prefix, matricule_next_seq, employee_count)
     VALUES (?, ?, '', '', '', ?, 1, ?)`,
    [id, name, `T${seq}`, employeeCount],
  );
  return id;
}

async function insertAdmin(companyId) {
  seq += 1;
  const { id } = await run(
    `INSERT INTO users (username, email, password_hash, role, full_name, company_id, status)
     VALUES (?, ?, 'x', ?, ?, ?, 'active')`,
    [`admin-${seq}`, `admin.${seq}@example.com`, COMPANY_ADMIN, `Admin ${seq}`, companyId],
  );
  return id;
}

async function insertEmployees(companyId, count) {
  for (let i = 0; i < count; i += 1) {
    seq += 1;
    await run(
      "INSERT INTO employes (company_id, matricule, full_name, statut) VALUES (?, ?, ?, 'Actif')",
      [companyId, `M-${seq}`, `Employé ${seq}`],
    );
  }
}

const titlesOf = async (userId) =>
  (await many("SELECT title FROM notifications WHERE user_id = ? ORDER BY id", [userId])).map(
    (row) => row.title,
  );

before(async () => {
  await initDb();
});

after(async () => {
  await closeDb?.();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe("effectif déclaré", () => {
  test("l'entreprise ne peut plus le modifier depuis sa fiche", async () => {
    const companyId = await insertCompany("Verrou", "200+");
    await updateCompanyProfile(companyId, { employeeCount: "11-50", city: "Abidjan" });
    const declared = await getDeclaredHeadcount(companyId);
    assert.equal(declared.employeeCount, "200+");
    const row = await one("SELECT city FROM company_settings WHERE company_id = ?", [companyId]);
    assert.equal(row.city, "Abidjan");
  });

  test("écart entre la tranche déclarée et les employés facturables", async () => {
    const companyId = await insertCompany("Ecart", "200+");
    await insertEmployees(companyId, 12);
    const declared = await getDeclaredHeadcount(companyId);
    assert.equal(declared.billableCount, 12);
    assert.equal(declared.actualBand, "11-50");
    assert.equal(declared.mismatch, true);
  });

  test("demande, puis acceptation par le super-admin avec notification", async () => {
    const companyId = await insertCompany("Demande", "200+");
    const adminId = await insertAdmin(companyId);

    const pending = await requestEmployeeCountChange(companyId, "11-50", "Restructuration", {
      actorName: "Admin Demande",
    });
    assert.equal(pending.employeeCount, "200+");
    assert.equal(pending.request.value, "11-50");
    assert.equal(pending.request.requestedBy, "Admin Demande");

    const listed = await listEmployeeCountRequests();
    assert.ok(listed.some((item) => item.companyId === companyId && item.requestLabel === "11 à 50"));

    await assert.rejects(requestEmployeeCountChange(companyId, "11-50"), { status: 409 });
    await assert.rejects(requestEmployeeCountChange(companyId, "200+"), { status: 400 });
    await assert.rejects(requestEmployeeCountChange(companyId, "12"), { status: 400 });

    const accepted = await setDeclaredHeadcount(companyId, "11-50");
    assert.equal(accepted.employeeCount, "11-50");
    assert.equal(accepted.request, null);
    assert.deepEqual(await titlesOf(adminId), ["Changement d'effectif accepté"]);

    const log = await one(
      "SELECT label FROM activity_logs WHERE type = 'employee_count_request' ORDER BY id DESC LIMIT 1",
    );
    assert.equal(log.label, "Demande de changement d'effectif");
  });

  test("refus : l'effectif ne change pas et l'admin est prévenu", async () => {
    const companyId = await insertCompany("Refus", "51-200");
    const adminId = await insertAdmin(companyId);
    await requestEmployeeCountChange(companyId, "1-10");
    const rejected = await rejectEmployeeCountRequest(companyId);
    assert.equal(rejected.employeeCount, "51-200");
    assert.equal(rejected.request, null);
    assert.deepEqual(await titlesOf(adminId), ["Changement d'effectif refusé"]);
    await assert.rejects(rejectEmployeeCountRequest(companyId), { status: 404 });
  });
});

describe("offres de la page des tarifs", () => {
  test("trois modèles en brouillon au départ, rien de public", async () => {
    const plans = await listPricingPlans();
    assert.deepEqual(
      plans.map((plan) => plan.name),
      ["Business", "Scale", "Enterprise"],
    );
    assert.ok(plans.every((plan) => plan.status === "draft"));
    assert.deepEqual(await listPublishedPricingPlans(), []);
  });

  test("création, publication, ordre et suppression", async () => {
    const created = await createPricingPlan({
      name: "Starter",
      priceMonthly: "50 000",
      features: ["RH", "  ", "Congés"],
      status: "draft",
    });
    assert.equal(created.priceMonthly, 50000);
    assert.deepEqual(created.features, ["RH", "Congés"]);
    assert.equal(created.sortOrder, 4);

    await updatePricingPlan(created.id, { ...created, status: "published" });
    const published = await listPublishedPricingPlans();
    assert.deepEqual(published.map((plan) => plan.name), ["Starter"]);
    assert.equal(published[0].status, undefined);

    const ids = (await listPricingPlans()).map((plan) => plan.id);
    const reordered = await reorderPricingPlans([created.id, ...ids.filter((id) => id !== created.id)]);
    assert.equal(reordered[0].name, "Starter");
    await assert.rejects(reorderPricingPlans([created.id]), { status: 400 });

    await deletePricingPlan(created.id);
    assert.equal((await listPricingPlans()).some((plan) => plan.id === created.id), false);
  });

  test("validation : nom et prix ou libellé obligatoires, lien sûr", async () => {
    await assert.rejects(createPricingPlan({ priceMonthly: 10 }), { status: 400 });
    await assert.rejects(createPricingPlan({ name: "Vide" }), { status: 400 });
    await assert.rejects(
      createPricingPlan({ name: "Lien", priceLabel: "Sur devis", ctaUrl: "javascript:alert(1)" }),
      { status: 400 },
    );
    const quote = await createPricingPlan({ name: "Devis", priceLabel: "Sur devis" });
    assert.equal(quote.priceMonthly, null);
    await deletePricingPlan(quote.id);
  });
});
