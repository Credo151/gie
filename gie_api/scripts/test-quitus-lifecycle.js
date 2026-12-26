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
const quitusEmailAdminUpdates = [];
let emailAdminEndpointReady = true;
let demandesEnPanne = 0; // statut HTTP renvoyé à la place de 201, 0 = normal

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
    if (demandesEnPanne) {
      res.writeHead(demandesEnPanne, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ message: "Demande non reçue" }));
      return;
    }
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

  if (req.method === "POST" && url.pathname === "/api/plateforme/internal/gie/administrateurs/email") {
    if (!emailAdminEndpointReady) {
      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ message: "Point d'entrée pas encore déployé" }));
      return;
    }
    const nouvelEmail = String(body.nouvelEmail || "").trim().toLowerCase();
    if (takenQuitusEmails.has(nouvelEmail)) {
      res.writeHead(422, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ message: "E-mail déjà utilisé", code: "email_deja_utilise" }));
      return;
    }
    quitusEmailAdminUpdates.push(body);
    takenQuitusEmails.delete(String(body.ancienEmail || "").trim().toLowerCase());
    takenQuitusEmails.add(nouvelEmail);
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ etat: "mis_a_jour" }));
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

const { closeDb, initDb, one, run } = await import("../src/db/client.js");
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
  resendSubsidiaryCredentials,
  syncSubsidiariesFromHolding,
  updateSubsidiaryProfile,
} = await import("../src/services/groupService.js");
const { confirmSubsidiaryAdminEmailAndPassword } = await import(
  "../src/services/accountEmailService.js"
);
const { viderFileQuitus } = await import("../src/services/quitusTiersSync.js");
const { creerEntiteAutoApprouvee, emailDisponibleGie } = await import(
  "../src/services/quitusAutoApproveService.js"
);
const { approveApplication, createApplication, createApplicationFromQuitus } = await import(
  "../src/services/applicationsService.js"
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

  test("changement du login admin : contrôle Quitus, confirmation GIE, notification et file d'attente", async () => {
    const detailAvant = await updateSubsidiaryProfile(holdingId, subId, {
      name: "Horizon Lomé Filiale",
      country: "Togo",
      adminEmail: "filiale.lome@horizon.test",
    });
    assert.equal(detailAvant.adminEmail, "filiale.lome@horizon.test");

    await assert.rejects(
      updateSubsidiaryProfile(holdingId, subId, {
        name: "Horizon Lomé Filiale",
        country: "Togo",
        adminEmail: "deja.pris@quitus.test",
      }),
      { status: 422 },
      "un e-mail déjà utilisé sur Quitus est refusé avant l'envoi du lien GIE",
    );

    const nouvelEmail = "filiale.lome.corrige@horizon.test";
    emailAdminEndpointReady = false;
    const demande = await updateSubsidiaryProfile(holdingId, subId, {
      name: "Horizon Lomé Filiale",
      country: "Togo",
      adminEmail: nouvelEmail,
    });
    assert.equal(
      demande.adminEmail,
      "filiale.lome@horizon.test",
      "l'ancien login reste actif tant que la nouvelle adresse n'a pas confirmé",
    );
    assert.equal(demande.adminEmailChange?.pendingEmail, nouvelEmail);
    assert.ok(demande.adminEmailChange?.confirmationUrl, "lien de confirmation disponible hors production");

    const token = new URL(demande.adminEmailChange.confirmationUrl).searchParams.get("token");
    await confirmSubsidiaryAdminEmailAndPassword({
      token,
      newPassword: "Horizon!2026",
      confirmPassword: "Horizon!2026",
    });

    const adminApres = await one("SELECT email FROM users WHERE id = ?", [subAdminId]);
    assert.equal(adminApres.email, nouvelEmail);
    assert.equal(quitusEmailAdminUpdates.length, 0, "Quitus n'a pas encore reçu le changement");

    const enFile = await one(
      `SELECT kind, ref_id, payload_json FROM quitus_outbox
       WHERE company_id = ? AND kind = ?`,
      [subId, "email_admin_gie"],
    );
    assert.ok(enFile, "le changement est mis en file tant que Quitus répond 404");
    const payloadFile = JSON.parse(enFile.payload_json);
    assert.equal(payloadFile.ancienEmail, "filiale.lome@horizon.test");
    assert.equal(payloadFile.nouvelEmail, nouvelEmail);
    assert.equal(payloadFile.renvoyerInvitation, true);
    assert.equal(payloadFile.quitusSocieteId, "quitus-sub-2");

    emailAdminEndpointReady = true;
    const relance = await viderFileQuitus(subId);
    assert.ok(relance.envoyes >= 1, "la file relance le changement d'e-mail admin");
    assert.equal(quitusEmailAdminUpdates.length, 1);
    assert.equal(quitusEmailAdminUpdates[0].gieCompanyId, String(subId));
    assert.equal(quitusEmailAdminUpdates[0].ancienEmail, "filiale.lome@horizon.test");
    assert.equal(quitusEmailAdminUpdates[0].nouvelEmail, nouvelEmail);
    assert.equal(quitusEmailAdminUpdates[0].renvoyerInvitation, true);

    const fileVide = await one(
      `SELECT id FROM quitus_outbox WHERE company_id = ? AND kind = ?`,
      [subId, "email_admin_gie"],
    );
    assert.equal(fileVide, null, "la ligne quitte la file après acceptation Quitus");
  });

  test("demande d'inscription refusée si l'e-mail a déjà un compte GIE actif", async () => {
    const compterDemandes = async () =>
      Number((await one("SELECT COUNT(*) AS n FROM company_applications")).n);
    const inscription = (contactEmail) => ({
      companyName: "Doublon SARL",
      contactName: "Contact Doublon",
      contactEmail,
      country: "Bénin",
      companyPhone: "+2290166658681",
      requestedModules: ["rh"],
    });
    const avant = await compterDemandes();

    for (const source of ["registration", "demo"]) {
      await assert.rejects(
        createApplication(inscription("Siege@Horizon.test"), source),
        { status: 409, code: "EMAIL_ALREADY_REGISTERED" },
        `dépôt « ${source} » refusé, sans tenir compte de la casse`,
      );
    }
    await assert.rejects(
      createApplicationFromQuitus({
        ...inscription("siege@horizon.test"),
        quitusSocieteId: "quitus-doublon-1",
      }),
      { status: 422, code: "email_deja_utilise" },
    );
    assert.equal(await compterDemandes(), avant, "aucune demande enregistrée");

    const libre = await createApplication(inscription("libre@horizon.test"));
    assert.equal(libre.status, "pending");
    await assert.rejects(
      createApplication(inscription("libre@horizon.test")),
      { status: 409 },
      "une seconde demande en attente reste refusée",
    );

    // Compte désactivé : réutilisable, la demande est acceptée.
    await run("UPDATE users SET status = 'disabled' WHERE id = ?", [holdingAdminId]);
    try {
      const reprise = await createApplication(inscription("siege@horizon.test"));
      assert.equal(reprise.status, "pending");
    } finally {
      await run("UPDATE users SET status = 'active' WHERE id = ?", [holdingAdminId]);
    }
  });

  test("offre GIE + Quitus refusée si l'e-mail est déjà pris dans Quitus (dépôt et approbation)", async () => {
    const inscription = (contactEmail, withQuitus) => ({
      companyName: "Pris Quitus SARL",
      contactName: "Contact Quitus",
      contactEmail,
      country: "Bénin",
      companyPhone: "+2290166658681",
      requestedModules: ["rh"],
      withQuitus,
    });
    const refus = { status: 409, code: "QUITUS_EMAIL_TAKEN" };

    await assert.rejects(createApplication(inscription("deja.pris@quitus.test", true)), refus);
    const gieSeul = await createApplication(inscription("deja.pris@quitus.test", false));
    assert.equal(gieSeul.status, "pending", "l'offre GIE seule n'est pas concernée");

    // E-mail pris dans Quitus entre le dépôt et l'approbation : aucune entreprise créée.
    const email = "pris.entre.temps@quitus.test";
    const demande = await createApplication(inscription(email, true));
    const envoisAvant = quitusDemandes.length;
    takenQuitusEmails.add(email);
    try {
      await assert.rejects(approveApplication(demande.id, { reviewer: "Test" }), refus);
    } finally {
      takenQuitusEmails.delete(email);
    }
    assert.equal(await one("SELECT id FROM companies WHERE name = ?", ["Pris Quitus SARL"]), null);
    assert.equal(quitusDemandes.length, envoisAvant, "aucune demande envoyée à Quitus");
  });

  test("un compte de l'équipe GIE n'est jamais converti en admin d'entreprise", async () => {
    const email = "sa.test@k-polygone.fr";
    const lireCompte = () =>
      one("SELECT role, status, company_id, password_hash FROM users WHERE id = ?", [superAdminId]);
    const creer = () =>
      createCompany(
        { name: "Usurpation SARL", adminEmail: email, country: "Bénin", modules: ["rh"] },
        { actorName: "Test" },
        { sendCredentialsEmail: false },
      );

    try {
      for (const status of ["active", "disabled"]) {
        await run("UPDATE users SET status = ? WHERE id = ?", [status, superAdminId]);
        const avant = await lireCompte();

        assert.equal(await emailDisponibleGie(email), false);
        await assert.rejects(creer(), { status: 409 }, `création refusée (compte ${status})`);
        await assert.rejects(
          createApplication({
            companyName: "Usurpation SARL",
            contactName: "Test",
            contactEmail: email,
            country: "Bénin",
            companyPhone: "+2290166658681",
          }),
          { status: 409, code: "EMAIL_ALREADY_REGISTERED" },
        );

        assert.deepEqual(await lireCompte(), avant, "rôle, statut et mot de passe inchangés");
      }
    } finally {
      await run("UPDATE users SET status = 'active' WHERE id = ?", [superAdminId]);
    }
    const societe = await one("SELECT id FROM companies WHERE name = ?", ["Usurpation SARL"]);
    assert.equal(societe, null, "aucune entreprise créée");
  });

  test("création par le super-admin : Quitus reçoit la demande d'approbation", async () => {
    const { createApp } = await import("../src/app.js");
    const { default: bcrypt } = await import("bcryptjs");
    const server = await new Promise((resolve) => {
      const instance = createApp().listen(0, "127.0.0.1", () => resolve(instance));
    });
    try {
      process.env.API_BASE_URL = `http://127.0.0.1:${server.address().port}/api`;
      const { login, request } = await import("./testClient.js");
      const password = "Test@Pass2026";
      await run("UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?", [
        bcrypt.hashSync(password, 10),
        superAdminId,
      ]);
      const { session } = await login({ username: "sa.test@k-polygone.fr", password });
      const creer = (name, adminEmail, extra = {}) =>
        request("/admin/companies", {
          method: "POST",
          session,
          body: {
            name,
            adminEmail,
            adminFullName: "Admin SA",
            email: "contact@sa.test",
            country: "Bénin",
            phone: "+229 01 66 65 86 81",
            modules: ["rh"],
            withQuitus: true,
            ...extra,
          },
        });

      for (const companyType of ["standalone", "holding"]) {
        const avant = quitusDemandes.length;
        const res = await creer(`SA ${companyType}`, `${companyType}@sa.test`, { companyType });
        assert.equal(res.status, 201, JSON.stringify(res.data));
        assert.equal(res.data.quitusDemande.etat, "creee");
        assert.equal(quitusDemandes.length, avant + 1, `une demande pour ${companyType}`);
        const demande = quitusDemandes.at(-1);
        assert.equal(demande.gieCompanyId, String(res.data.company.id));
        assert.equal(demande.companyType, companyType);
        assert.equal(demande.contactEmail, `${companyType}@sa.test`, "login admin, pas l'e-mail de contact");
        assert.equal(demande.companyPhone, "+2290166658681");
        assert.ok(demande.gieModules.includes("finances"));
        assert.equal(demande.autoApprove, undefined, "Quitus doit approuver lui-même");
      }

      const envoyees = quitusDemandes.length;
      const gieSeul = await creer("SA GIE seul", "gie.seul@sa.test", { withQuitus: false });
      assert.equal(gieSeul.status, 201);
      assert.equal(gieSeul.data.quitusDemande.etat, "sans_quitus");

      const pris = await creer("SA e-mail pris", "deja.pris@quitus.test");
      assert.equal(pris.status, 409);
      assert.equal(await one("SELECT id FROM companies WHERE name = ?", ["SA e-mail pris"]), null);
      assert.equal(quitusDemandes.length, envoyees, "rien envoyé dans ces deux cas");

      // Quitus indisponible : l'entreprise est créée, la demande part plus tard.
      demandesEnPanne = 503;
      const attente = await creer("SA en attente", "attente@sa.test");
      assert.equal(attente.status, 201);
      assert.equal(attente.data.quitusDemande.etat, "file_attente");
      demandesEnPanne = 0;
      await viderFileQuitus(attente.data.company.id);
      assert.equal(quitusDemandes.length, envoyees + 1);
      assert.equal(quitusDemandes.at(-1).contactEmail, "attente@sa.test");
      assert.equal(
        (await getCompanyById(attente.data.company.id)).quitusDemande.etat,
        "creee",
        "la fiche suit l'envoi fait depuis la file",
      );

      // Fiche entreprise : envoi manuel, puis activation de l'offre.
      const relancer = (id) =>
        request(`/admin/companies/${id}/quitus-request`, { method: "POST", session });
      const changerOffre = (id, withQuitus) =>
        request(`/admin/companies/${id}/quitus-offer`, {
          method: "PUT",
          session,
          body: { withQuitus },
        });
      const enFile = (id) =>
        one("SELECT id FROM quitus_outbox WHERE company_id = ? AND kind = 'demande_quitus'", [id]);

      const id = gieSeul.data.company.id;
      let total = quitusDemandes.length;
      assert.equal((await relancer(id)).status, 409, "offre GIE seule : rien à demander");
      assert.equal((await relancer(999999)).status, 404);
      assert.equal(quitusDemandes.length, total);

      const active = await changerOffre(id, true);
      assert.equal(active.status, 200, JSON.stringify(active.data));
      assert.equal(active.data.withQuitus, true);
      assert.equal(active.data.quitusDemande.etat, "creee");
      assert.equal(quitusDemandes.length, (total += 1), "activer l'offre envoie la demande");

      const renvoi = await relancer(id);
      assert.equal(renvoi.status, 200, JSON.stringify(renvoi.data));
      assert.equal(renvoi.data.quitusDemande.etat, "creee");
      assert.equal(quitusDemandes.length, (total += 1));
      assert.equal(quitusDemandes.at(-1).gieCompanyId, String(id));
      const fiche = await getCompanyById(id);
      assert.equal(fiche.quitusDemande.etat, "creee");
      assert.ok(fiche.quitusDemande.date, "date du dernier envoi conservée");

      demandesEnPanne = 422;
      const refus = await relancer(id);
      assert.equal(refus.status, 200);
      assert.equal(refus.data.quitusDemande.etat, "erreur");
      assert.match(refus.data.quitusDemande.message, /Demande non reçue/);

      demandesEnPanne = 503;
      assert.equal((await relancer(id)).data.quitusDemande.etat, "file_attente");
      assert.ok(await enFile(id));
      await changerOffre(id, false);
      assert.ok(!(await enFile(id)), "offre retirée : la demande en file ne part plus");
      demandesEnPanne = 0;

      // Déjà reliée : aucun nouvel envoi.
      await changerOffre(id, true);
      total = quitusDemandes.length;
      await setCompanyQuitusLink(id, { societeId: "quitus-sa-1" });
      assert.equal((await relancer(id)).data.quitusDemande.etat, "deja_relie");
      assert.equal(quitusDemandes.length, total);

      // Messagerie en panne : l'échec est annoncé, le mot de passe ne sort jamais du serveur.
      const { config } = await import("../src/config.js");
      const smtp = { ...config.smtp };
      Object.assign(config.smtp, { host: "127.0.0.1", port: 1 });
      try {
        const panne = await creer("SA mail en panne", "mail.panne@sa.test", { withQuitus: false });
        assert.equal(panne.status, 201);
        assert.equal(panne.data.adminAccount.emailSent, false);
        assert.ok(panne.data.adminAccount.emailError);
        assert.equal(panne.data.adminAccount.temporaryPassword, undefined);
        const acces = await request(
          `/admin/companies/${panne.data.company.id}/resend-credentials`,
          { method: "POST", session, body: {} },
        );
        assert.equal(acces.status, 200);
        assert.equal(acces.data.emailSent, false);
        assert.equal(acces.data.temporaryPassword, undefined);
      } finally {
        Object.assign(config.smtp, smtp);
      }

      // Le siège renvoie les accès de ses entités, pas ceux d'une entreprise hors du groupe.
      const accesFiliale = await resendSubsidiaryCredentials(holdingId, motherId);
      assert.equal(accesFiliale.emailSimulated, true);
      assert.equal("temporaryPassword" in accesFiliale, false);
      await assert.rejects(resendSubsidiaryCredentials(holdingId, id), { status: 404 });
    } finally {
      demandesEnPanne = 0;
      await new Promise((resolve) => server.close(resolve));
    }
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
