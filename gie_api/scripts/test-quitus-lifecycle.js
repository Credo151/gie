/**
 * Cycle de vie Quitus ↔ GIE sur une base SQLite temporaire + serveur Quitus simulé :
 * - demandes automatiques Quitus pour mères et filiales + vérification e-mail préalable ;
 * - création auto depuis Quitus (`autoApprove: true`) ;
 * - suppression côté Quitus : l'entité reste active dans GIE, perd l'offre Quitus et le module
 *   Finances, bloque les redemandes automatiques jusqu'à réactivation explicite, et notifie
 *   l'admin de l'entité, l'admin du siège et le super-admin GIE ;
 * - suppression côté GIE : cascade mère → filiales uniquement dans GIE, notification envoyée
 *   à Quitus et notifications in-app à l'admin du siège et au super-admin GIE.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { after, before, describe, test } from "node:test";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gie-quitus-lifecycle-"));
const SECRET = "test-quitus-ingest-secret";

const takenQuitusEmails = new Set(["deja.pris@quitus.test"]);
const quitusDemandes = [];
const quitusNotifications = [];

const mockQuitusServer = http.createServer(async (req, res) => {
  const secret = req.headers["x-gie-quitus-ingest-secret"];
  if (secret !== SECRET) {
    res.writeHead(401, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ message: "Secret invalide" }));
    return;
  }

  const url = new URL(req.url, "http://127.0.0.1");
  if (req.method === "GET" && url.pathname === "/api/plateforme/internal/gie/email-disponible") {
    const email = String(url.searchParams.get("email") || "").trim().toLowerCase();
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ email, disponible: !takenQuitusEmails.has(email) }));
    return;
  }

  let raw = "";
  for await (const chunk of req) raw += chunk;
  const body = raw ? JSON.parse(raw) : {};

  if (req.method === "POST" && url.pathname === "/api/plateforme/internal/gie/demandes") {
    quitusDemandes.push(body);
    res.writeHead(201, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ etat: "creee", demandeId: `dem-${quitusDemandes.length}` }));
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/plateforme/internal/gie/notifications") {
    quitusNotifications.push(body);
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ etat: "recu", notificationId: body.notificationId }));
    return;
  }

  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ message: "Route Quitus simulée inconnue" }));
});

await new Promise((resolve) => mockQuitusServer.listen(0, "127.0.0.1", resolve));
const { port: mockPort } = mockQuitusServer.address();

process.env.DATABASE_PATH = path.join(dir, "test.sqlite");
process.env.DATABASE_URL = "";
process.env.QUITUS_API_URL = `http://127.0.0.1:${mockPort}`;
process.env.QUITUS_INGEST_SECRET = SECRET;
process.env.QUITUS_EMAIL = "";
process.env.QUITUS_PASSWORD = "";
process.env.MAIL_PROVIDER = "";
process.env.RESEND_API_KEY = "";
process.env.SMTP_HOST = "";
process.env.CREDENTIALS_EMAIL_DELAY_MS = "0";

const { closeDb, initDb, run } = await import("../src/db/client.js");
const { SUPER_ADMIN } = await import("../src/constants/roles.js");
const { HOLDING } = await import("../src/constants/companyTypes.js");
const {
  archiveCompaniesByQuitusIds,
  createCompany,
  getCompanyById,
  getEnabledModuleKeys,
  setCompanyQuitusLink,
} = await import("../src/services/companiesService.js");
const {
  createSubsidiaryForHolding,
  deleteSubsidiaryForHolding,
  getSubsidiaryDeletionImpact,
  requestSubsidiaryQuitus,
  syncSubsidiariesFromHolding,
} = await import("../src/services/groupService.js");
const { creerEntiteAutoApprouvee, emailDisponibleGie } = await import(
  "../src/services/quitusAutoApproveService.js"
);
const { listUserNotifications } = await import("../src/services/adminNotificationsService.js");
const { listNotificationsForUser } = await import("../src/services/employeeNotificationsService.js");

let superAdminId;

before(async () => {
  await initDb();
  const inserted = await run(
    `INSERT INTO users (username, email, password_hash, role, full_name, status)
     VALUES ('sa-test', 'sa.test@k-polygone.fr', 'x', ?, 'Super Admin Test', 'active')`,
    [SUPER_ADMIN],
  );
  superAdminId = inserted.id;
});

after(async () => {
  await closeDb?.();
  await new Promise((resolve) => mockQuitusServer.close(resolve));
  fs.rmSync(dir, { recursive: true, force: true });
});

describe("cycle Quitus ↔ GIE (mères, filiales, suppressions et notifications)", () => {
  let holdingId;
  let holdingAdminId;
  let motherId;
  let subId;
  let subAdminId;

  test("création siège + mère + filiale : contrôle e-mail Quitus et demandes automatiques", async () => {
    const holdingCreated = await createCompany(
      {
        name: "Groupe Horizon",
        companyType: HOLDING,
        adminEmail: "siege@horizon.test",
        adminFullName: "Admin Siège",
        country: "Bénin",
        modules: ["rh", "finances", "factures"],
        withQuitus: true,
      },
      { actorName: "Test" },
      { sendCredentialsEmail: false },
    );
    holdingId = holdingCreated.company.id;
    holdingAdminId = holdingCreated.adminAccount.id;

    await setCompanyQuitusLink(holdingId, {
      societeId: "quitus-holding-1",
      legalName: "Groupe Horizon",
      countryCode: "BJ",
    });

    await assert.rejects(
      createSubsidiaryForHolding(holdingId, {
        kind: "mother",
        name: "Mère Refusée",
        country: "Togo",
        adminEmail: "deja.pris@quitus.test",
        modules: ["rh", "finances"],
      }),
      { status: 422 },
      "un e-mail déjà utilisé sur Quitus est refusé avant création",
    );

    const motherCreated = await createSubsidiaryForHolding(holdingId, {
      kind: "mother",
      name: "Horizon Togo Mère",
      country: "Togo",
      adminEmail: "mere.togo@horizon.test",
      adminFullName: "Admin Mère",
      modules: ["rh", "finances"],
    });
    motherId = motherCreated.company.id;
    assert.equal(motherCreated.company.withQuitus, true);
    assert.equal(quitusDemandes.length, 1, "demande Quitus envoyée pour la mère");
    assert.equal(quitusDemandes[0].parentQuitusSocieteId, "quitus-holding-1");

    await setCompanyQuitusLink(motherId, {
      societeId: "quitus-mother-1",
      legalName: "Horizon Togo Mère",
      countryCode: "TG",
    });

    const subCreated = await createSubsidiaryForHolding(holdingId, {
      motherId,
      name: "Horizon Lomé Filiale",
      country: "Togo",
      adminEmail: "filiale.lome@horizon.test",
      adminFullName: "Admin Filiale",
      modules: ["rh", "finances"],
    });
    subId = subCreated.company.id;
    subAdminId = subCreated.adminAccount.id;
    assert.equal(quitusDemandes.length, 2, "demande Quitus envoyée pour la filiale");
    assert.equal(quitusDemandes[1].parentQuitusSocieteId, "quitus-mother-1");
    assert.ok((await getEnabledModuleKeys(subId)).includes("finances"));

    await setCompanyQuitusLink(subId, {
      societeId: "quitus-sub-1",
      legalName: "Horizon Lomé Filiale",
      countryCode: "TG",
    });
  });

  test("suppression côté Quitus : entité conservée dans GIE, Finances retiré, 3 admins notifiés, réactivation explicite", async () => {
    const res = await archiveCompaniesByQuitusIds(["quitus-sub-1"], { actorName: "Quitus" });
    assert.equal(res.etat, "offre_quitus_retiree");
    assert.deepEqual(
      res.archived.map((item) => item.companyId),
      [subId],
    );

    const subAfter = await getCompanyById(subId);
    assert.ok(subAfter, "la filiale n'est pas supprimée dans GIE");
    assert.equal(subAfter.status, "active");
    assert.equal(subAfter.withQuitus, false);
    assert.ok(subAfter.quitusArchivedAt, "marqueur quitus_archived_at posé");
    assert.equal(
      (await getEnabledModuleKeys(subId)).includes("finances"),
      false,
      "le module Finances disparaît quand la société Quitus est supprimée",
    );

    await syncSubsidiariesFromHolding(holdingId);
    assert.equal(
      (await getCompanyById(subId)).withQuitus,
      false,
      "la synchro du siège ne réactive pas automatiquement une entité supprimée côté Quitus",
    );

    const blocked = await requestSubsidiaryQuitus(holdingId, subId);
    assert.equal(blocked.etat, "supprimee_cote_quitus");

    const notifSub = await listNotificationsForUser(subId, subAdminId);
    const notifSiege = await listNotificationsForUser(holdingId, holdingAdminId);
    const notifSa = await listUserNotifications(superAdminId);
    assert.ok(notifSub.some((n) => n.title === "Société Quitus supprimée"), "admin filiale notifié");
    assert.ok(notifSiege.some((n) => n.title === "Société Quitus supprimée"), "admin siège notifié");
    assert.ok(notifSa.some((n) => n.title === "Société Quitus supprimée"), "super-admin GIE notifié");

    const demandesAvant = quitusDemandes.length;
    const reactivated = await requestSubsidiaryQuitus(holdingId, subId, {}, { reactiver: true });
    assert.notEqual(reactivated.etat, "supprimee_cote_quitus");
    assert.equal(quitusDemandes.length, demandesAvant + 1, "nouvelle demande Quitus envoyée après réactivation");
    const subRestored = await getCompanyById(subId);
    assert.equal(subRestored.withQuitus, true);
    assert.equal(subRestored.quitusArchivedAt, null);

    await setCompanyQuitusLink(subId, {
      societeId: "quitus-sub-2",
      legalName: "Horizon Lomé Filiale",
      countryCode: "TG",
    });
  });

  test("création auto depuis Quitus (`autoApprove: true`) et disponibilité e-mail GIE", async () => {
    assert.equal(await emailDisponibleGie("filiale.lome@horizon.test"), false);
    assert.equal(await emailDisponibleGie("nouvelle.filiale@horizon.test"), true);

    const created = await creerEntiteAutoApprouvee({
      autoApprove: true,
      companyType: "subsidiary",
      quitusSocieteId: "quitus-sub-auto-1",
      parentQuitusSocieteId: "quitus-mother-1",
      companyName: "Horizon Kara Filiale",
      contactName: "Admin Kara",
      contactEmail: "nouvelle.filiale@horizon.test",
      country: "Togo",
      modules: ["rh", "finances"],
    });
    assert.equal(created.etat, "creee");
    const autoSub = await getCompanyById(created.companyId);
    assert.equal(autoSub.parentId, motherId);
    assert.equal(autoSub.withQuitus, true);
  });

  test("suppression côté GIE d'une mère : cascade sur ses filiales, notification Quitus et notifications in-app", async () => {
    const impact = await getSubsidiaryDeletionImpact(holdingId, motherId);
    assert.equal(impact.descendants, 2, "les 2 filiales de la mère sont comptées");

    const del = await deleteSubsidiaryForHolding(holdingId, motherId, { actorName: "Admin Siège" });
    assert.equal(del.deleted, true);
    assert.equal(del.deletedIds.length, 3, "la mère et ses 2 filiales sont supprimées dans GIE");
    assert.equal(await getCompanyById(motherId), null);
    assert.equal(await getCompanyById(subId), null);

    assert.equal(quitusNotifications.length, 1, "Quitus reçoit la notification de suppression GIE");
    assert.equal(quitusNotifications[0].evenement, "entite_supprimee_gie");
    assert.equal(quitusNotifications[0].quitusSocieteId, "quitus-mother-1");
    assert.equal(quitusNotifications[0].cascade.length, 2);

    const notifSiege = await listNotificationsForUser(holdingId, holdingAdminId);
    const notifSa = await listUserNotifications(superAdminId);
    assert.ok(
      notifSiege.some((n) => n.title === "Entreprise mère supprimée" && n.body.includes("2 entités rattachées")),
      "admin du siège notifié de la suppression en cascade",
    );
    assert.ok(
      notifSa.some((n) => n.title === "Entreprise mère supprimée"),
      "super-admin GIE notifié de la suppression",
    );
  });
});
