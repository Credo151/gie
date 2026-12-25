/**
 * Socle plateforme : staff GIE, paramètres, demande approuvée, équipe d'entreprise
 * (rôles + gestionnaires), vue groupe, factures et lien de paiement public.
 * Usage : API lancée (`npm run dev`), SMTP non configuré, puis `npm test`.
 */
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { after, before, describe, test } from "node:test";
import { changePassword, login, request as rawRequest } from "./testClient.js";

const SUPER_ADMIN = { username: "admin.gie@k-polygone.fr", password: process.env.SEED_SUPER_ADMIN_PASSWORD || process.env.TEST_SUPER_ADMIN_PASSWORD };
const WEBHOOK_SECRET = process.env.KPPAY_WEBHOOK_SECRET || "";
const NEW_PASSWORD = "Nouveau@Pass2026";

function request(path, { token, ...options } = {}) {
  return rawRequest(path, { ...options, session: token });
}

async function firstLogin(account) {
  const { session } = await login(account);
  return (await changePassword(session, account.password, NEW_PASSWORD)).session;
}

describe("socle plateforme (staff GIE, équipe, groupe, factures)", () => {
  const stamp = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const createdCompanyIds = [];
  let superToken;
  let superUserId;
  let holdingId;
  let adminToken;

  before(async () => {
    const session = await login(SUPER_ADMIN);
    superToken = session.session;
    superUserId = session.user.id;
  });

  after(async () => {
    for (const id of createdCompanyIds.reverse()) {
      await request(`/admin/companies/${id}`, { method: "DELETE", token: superToken });
    }
  });

  test("super-admin : paramètres, modules, journal, KPPAY", async () => {
    const settings = await request("/admin/platform/settings", { token: superToken });
    assert.equal(settings.status, 200);
    assert.ok(Array.isArray(settings.data.defaultModules));

    const saved = await request("/admin/platform/settings", {
      method: "PUT",
      token: superToken,
      body: settings.data,
    });
    assert.equal(saved.status, 200, JSON.stringify(saved.data));
    assert.equal(saved.data.platformName, settings.data.platformName);
    assert.deepEqual(saved.data.defaultModules, settings.data.defaultModules);

    const modules = await request("/admin/platform/modules", { token: superToken });
    assert.equal(modules.status, 200);
    assert.equal(typeof modules.data.companiesCount, "number");
    assert.ok(modules.data.modules.some((m) => m.moduleKey === "rh"));

    const activity = await request("/admin/platform/activity?limit=5", { token: superToken });
    assert.equal(activity.status, 200);
    assert.ok(activity.data.length <= 5);

    const kppay = await request("/paiement/kppay", { token: superToken });
    assert.equal(kppay.status, 200);
    assert.equal(kppay.data.nom, "KPPAY");
  });

  test("staff GIE : création, doublon, modification, désactivation, suppression", async () => {
    const email = `support.${stamp}@example.com`;
    const created = await request("/admin/platform/gie-users", {
      method: "POST",
      token: superToken,
      body: { fullName: "Support Test", email, role: "gie_support" },
    });
    assert.equal(created.status, 201, JSON.stringify(created.data));
    assert.ok(created.data.account.temporaryPassword);
    const userId = created.data.user.id;

    const duplicate = await request("/admin/platform/gie-users", {
      method: "POST",
      token: superToken,
      body: { fullName: "Autre", email, role: "gie_support" },
    });
    assert.equal(duplicate.status, 409);

    const list = await request("/admin/platform/gie-users", { token: superToken });
    assert.ok(list.data.some((u) => u.id === userId));

    const renamed = await request(`/admin/platform/gie-users/${userId}`, {
      method: "PATCH",
      token: superToken,
      body: { fullName: "Support Renommé" },
    });
    assert.equal(renamed.status, 200, JSON.stringify(renamed.data));
    assert.equal(renamed.data.fullName, "Support Renommé");

    const disabled = await request(`/admin/platform/gie-users/${userId}/status`, {
      method: "PATCH",
      token: superToken,
      body: { status: "disabled" },
    });
    assert.equal(disabled.data.status, "disabled");

    const selfDisable = await request(`/admin/platform/gie-users/${superUserId}/status`, {
      method: "PATCH",
      token: superToken,
      body: { status: "disabled" },
    });
    assert.equal(selfDisable.status, 400, "on ne peut pas désactiver son propre compte");

    const removed = await request(`/admin/platform/gie-users/${userId}`, {
      method: "DELETE",
      token: superToken,
    });
    assert.equal(removed.status, 200);
    const gone = await request(`/admin/platform/gie-users/${userId}`, { token: superToken });
    assert.equal(gone.status, 404);
  });

  test("demande approuvée → siège créé avec compte administrateur", async () => {
    const submitted = await request("/public/applications", {
      method: "POST",
      body: {
        source: "registration",
        companyName: `Siège Core ${stamp}`,
        companyType: "holding",
        country: "Côte d'Ivoire",
        companyPhone: "+225 07 00 00 00",
        contactName: "Kofi Mensah",
        contactEmail: `kofi.${stamp}@example.com`,
        requestedModules: ["rh"],
      },
    });
    assert.equal(submitted.status, 201, JSON.stringify(submitted.data));

    const approvePath = `/admin/applications/${submitted.data.id}/approve`;
    const approved = await request(approvePath, {
      method: "POST",
      token: superToken,
      body: { modules: ["rh", "factures"], note: "Test automatique" },
    });
    assert.equal(approved.status, 201, JSON.stringify(approved.data));
    assert.equal(approved.data.application.status, "approved");
    holdingId = approved.data.company.id;
    createdCompanyIds.push(holdingId);
    assert.equal(approved.data.application.companyId, holdingId);
    assert.equal(approved.data.company.companyType, "holding");
    assert.ok(approved.data.adminAccount.temporaryPassword, "SMTP absent : mot de passe renvoyé");

    const again = await request(approvePath, { method: "POST", token: superToken, body: {} });
    assert.equal(again.status, 400, "une demande déjà traitée ne se réapprouve pas");

    adminToken = await firstLogin({
      username: approved.data.adminAccount.email,
      password: approved.data.adminAccount.temporaryPassword,
    });
    const me = await request("/auth/me", { token: adminToken });
    assert.deepEqual([...me.data.user.modules].sort(), ["factures", "rh"]);
    assert.equal(me.data.user.hasGroupView, true);
  });

  test("équipe : rôles, gestionnaire et droits effectifs", async () => {
    assert.ok(adminToken, "dépend du test précédent");
    const roles = await request("/settings/roles", { token: adminToken });
    assert.equal(roles.status, 200);
    assert.deepEqual([...roles.data.modules].sort(), ["factures", "parametres", "rh"]);

    const empty = await request("/settings/roles", {
      method: "POST",
      token: adminToken,
      body: { name: "Vide", permissions: { crm: "write" } },
    });
    assert.equal(empty.status, 400, "un module non activé ne compte pas comme accès");

    const role = await request("/settings/roles", {
      method: "POST",
      token: adminToken,
      body: { name: "Comptable", permissions: { factures: "write", crm: "write" } },
    });
    assert.equal(role.status, 201, JSON.stringify(role.data));
    assert.equal(role.data.permissions.factures, "write");
    assert.equal(role.data.permissions.crm, "none");

    const dupRole = await request("/settings/roles", {
      method: "POST",
      token: adminToken,
      body: { name: "comptable", permissions: { factures: "read" } },
    });
    assert.equal(dupRole.status, 409);

    const member = await request("/settings/users", {
      method: "POST",
      token: adminToken,
      body: { fullName: "Ama Compta", email: `ama.${stamp}@example.com`, roleId: role.data.id },
    });
    assert.equal(member.status, 201, JSON.stringify(member.data));
    assert.ok(member.data.account.temporaryPassword);

    const memberToken = await firstLogin({
      username: member.data.account.email,
      password: member.data.account.temporaryPassword,
    });
    assert.equal((await request("/factures", { token: memberToken })).status, 200);
    assert.equal((await request("/rh/employes", { token: memberToken })).status, 403);

    const busyRole = await request(`/settings/roles/${role.data.id}`, {
      method: "DELETE",
      token: adminToken,
    });
    assert.equal(busyRole.status, 409, "rôle encore attribué");

    const off = await request(`/settings/users/${member.data.user.id}/status`, {
      method: "PATCH",
      token: adminToken,
      body: { status: "disabled" },
    });
    assert.equal(off.data.status, "disabled");
    assert.equal((await request("/factures", { token: memberToken })).status, 401);

    const delUser = await request(`/settings/users/${member.data.user.id}`, {
      method: "DELETE",
      token: adminToken,
    });
    assert.equal(delUser.status, 204);
    const delRole = await request(`/settings/roles/${role.data.id}`, {
      method: "DELETE",
      token: adminToken,
    });
    assert.equal(delRole.status, 204);
  });

  test("groupe : filiale créée par le siège, vue consolidée, suspension", async () => {
    assert.ok(adminToken, "dépend du test d'approbation");
    const sub = await request("/group/subsidiaries", {
      method: "POST",
      token: adminToken,
      body: {
        name: `Filiale Core ${stamp}`,
        country: "Sénégal",
        adminEmail: `filiale.${stamp}@example.com`,
        modules: ["rh"],
        attachTo: "group",
      },
    });
    assert.equal(sub.status, 201, JSON.stringify(sub.data));
    const subId = sub.data.company.id;
    createdCompanyIds.push(subId);
    assert.equal(sub.data.company.parentId, holdingId);

    const overview = await request("/group/overview", { token: adminToken });
    assert.equal(overview.status, 200);
    assert.equal(overview.data.summary.subsidiariesTotal, 1);
    assert.equal(overview.data.summary.subsidiariesActive, 1);

    const dashboard = await request("/dashboard/stats", { token: adminToken });
    const filiales = dashboard.data.find((card) => card.title === "Nombre de filiales");
    assert.equal(filiales.value, "1");
    assert.equal(filiales.subtitle, "Sénégal");

    const suspended = await request(`/group/subsidiaries/${subId}/status`, {
      method: "PATCH",
      token: adminToken,
      body: { status: "suspended" },
    });
    assert.equal(suspended.status, 200, JSON.stringify(suspended.data));
    const afterSuspend = await request("/group/overview", { token: adminToken });
    assert.equal(afterSuspend.data.summary.subsidiariesActive, 0);

    const foreign = await request("/group/subsidiaries/1/status", {
      method: "PATCH",
      token: adminToken,
      body: { status: "suspended" },
    });
    assert.equal(foreign.status, 404, "une entreprise hors du groupe n'est pas gérable");
  });

  test("factures : brouillon sans numéro, émission, total serveur, verrouillage", async () => {
    assert.ok(adminToken, "dépend du test d'approbation");
    const lignes = [{ nom: "Prestation", quantite: "2", prixUnitaire: "1000", tva: "18" }];

    const draft = await request("/factures", {
      method: "POST",
      token: adminToken,
      body: { client: "Client Core", devise: "XOF", statut: "Brouillon", lignes, total: "1 FCFA" },
    });
    assert.equal(draft.status, 201, JSON.stringify(draft.data));
    assert.equal(draft.data.facture, "", "un brouillon ne consomme pas de numéro");
    assert.equal(draft.data.montantDu, 2360, "le total envoyé par le client est ignoré");

    const edited = await request(`/factures/${draft.data.id}`, {
      method: "PATCH",
      token: adminToken,
      body: { lignes: [...lignes, { nom: "Déplacement", quantite: "1", prixUnitaire: "300", tva: "0" }] },
    });
    assert.equal(edited.status, 200, JSON.stringify(edited.data));
    assert.equal(edited.data.lignes.length, 2);
    assert.equal(edited.data.montantDu, 2660);

    const issued = await request(`/factures/${draft.data.id}`, {
      method: "PATCH",
      token: adminToken,
      body: { statut: "En attente" },
    });
    assert.equal(issued.status, 200, JSON.stringify(issued.data));
    assert.equal(issued.data.facture, "1001");
    assert.equal(issued.data.nom, "Facture1001");

    const second = await request("/factures", {
      method: "POST",
      token: adminToken,
      body: { client: "Client Core 2", lignes: [{ nom: "Audit", quantite: "1", prixUnitaire: "500" }] },
    });
    assert.equal(second.data.facture, "1002");

    const locked = await request(`/factures/${draft.data.id}`, {
      method: "PATCH",
      token: adminToken,
      body: { lignes },
    });
    assert.equal(locked.status, 409, "une facture émise ne se modifie plus");

    const sameContent = await request(`/factures/${draft.data.id}`, {
      method: "PATCH",
      token: adminToken,
      body: { lignes: edited.data.lignes, paiement: { modeNom: "Virement" } },
    });
    assert.equal(sameContent.status, 200, JSON.stringify(sameContent.data));

    const backToDraft = await request(`/factures/${draft.data.id}`, {
      method: "PATCH",
      token: adminToken,
      body: { statut: "Brouillon" },
    });
    assert.equal(backToDraft.status, 409);

    const removeIssued = await request(`/factures/${second.data.id}`, {
      method: "DELETE",
      token: adminToken,
    });
    assert.equal(removeIssued.status, 409, "une facture émise ne se supprime pas");

    const duplicate = await request("/factures", {
      method: "POST",
      token: adminToken,
      body: { client: "Import", facture: "1001", lignes },
    });
    assert.equal(duplicate.status, 409, "un numéro existant n'est pas réattribué");

    const otherDraft = await request("/factures", {
      method: "POST",
      token: adminToken,
      body: { client: "Brouillon jetable", statut: "Brouillon", lignes },
    });
    const removed = await request(`/factures/${otherDraft.data.id}`, {
      method: "DELETE",
      token: adminToken,
    });
    assert.equal(removed.status, 200);
    assert.equal((await request(`/factures/${otherDraft.data.id}`, { token: adminToken })).status, 404);
  });

  test("factures : paiement public déclaré puis validé par l'entreprise", async () => {
    assert.ok(adminToken, "dépend du test d'approbation");
    const payToken = `tok-${stamp}`;
    const created = await request("/factures", {
      method: "POST",
      token: adminToken,
      body: {
        client: "Client Paiement",
        devise: "XOF",
        lignes: [{ nom: "Prestation", quantite: "1", prixUnitaire: "1000", tva: "0" }],
        paiement: { payToken, modeNom: "Mobile Money" },
      },
    });
    assert.equal(created.status, 201, JSON.stringify(created.data));
    const token = created.data.paiement.payToken;
    assert.notEqual(token, payToken, "le jeton public est attribué par l'API");

    const publicView = await request(`/public/paiement/${token}`);
    assert.equal(publicView.status, 200);
    assert.equal(publicView.data.client, "Client Paiement");

    const noRef = await request(`/public/paiement/${token}/confirmer`, { method: "POST" });
    assert.equal(noRef.status, 400);

    const declared = await request(`/public/paiement/${token}/confirmer`, {
      method: "POST",
      body: { reference: "MM-123456" },
    });
    assert.equal(declared.status, 200, JSON.stringify(declared.data));
    assert.equal(declared.data.statut, "En attente", "une déclaration ne solde pas la facture");
    assert.equal(declared.data.enVerification, true);

    const again = await request(`/public/paiement/${token}/confirmer`, {
      method: "POST",
      body: { reference: "MM-999999" },
    });
    assert.equal(again.status, 409);

    const fakeSession = await request(`/public/paiement/${token}/confirmer`, {
      method: "POST",
      body: { sessionId: "ses-inventee" },
    });
    assert.equal(fakeSession.data.statut, "En attente", "un retour de passerelle ne confirme rien");

    const encaissements = await request(`/factures/${created.data.id}/encaissements`, { token: adminToken });
    assert.equal(encaissements.status, 200);
    const pending = encaissements.data.find((enc) => enc.statut === "déclaré");
    assert.ok(pending);

    const validated = await request(
      `/factures/${created.data.id}/encaissements/${pending.id}/valider`,
      { method: "POST", token: adminToken },
    );
    assert.equal(validated.status, 200, JSON.stringify(validated.data));
    assert.equal(validated.data.facture.statut, "Payé");

    const unsigned = await request("/public/paiement/webhook/kppay", {
      method: "POST",
      body: { session: "ses-inventee", status: "success" },
    });
    assert.ok([401, 503].includes(unsigned.status), "webhook non signé refusé");
  });

  test(
    "factures : passerelle hébergée confirmée uniquement par webhook signé",
    { skip: !WEBHOOK_SECRET && "KPPAY_WEBHOOK_SECRET non défini (API et test)" },
    async () => {
      assert.ok(adminToken, "dépend du test d'approbation");
      const created = await request("/factures", {
        method: "POST",
        token: adminToken,
        body: {
          client: "Client Passerelle",
          devise: "XOF",
          lignes: [{ nom: "Abonnement", quantite: "1", prixUnitaire: "5000", tva: "0" }],
          paiement: {
            passerelleType: "Hébergée",
            passerelleNom: "KPPAY",
            lienPaiement: "https://pay.kppay.ci/checkout",
            lienPublic: "http://localhost:5173/paiement/retour",
          },
        },
      });
      assert.equal(created.status, 201, JSON.stringify(created.data));
      const token = created.data.paiement.payToken;

      const session = await request(`/public/paiement/${token}/session`, { method: "POST" });
      assert.equal(session.status, 201, JSON.stringify(session.data));
      const { sessionId } = session.data;

      const back = await request(`/public/paiement/${token}/confirmer`, {
        method: "POST",
        body: { sessionId },
      });
      assert.equal(back.data.statut, "En attente");
      assert.equal(back.data.sessionStatut, "en_attente");

      const send = (payload, signature) => {
        const rawBody = JSON.stringify(payload);
        const sig = signature ?? crypto.createHmac("sha256", WEBHOOK_SECRET).update(rawBody).digest("hex");
        return request("/public/paiement/webhook/kppay", {
          method: "POST",
          rawBody,
          csrf: false,
          headers: { "X-Kppay-Signature": sig },
        });
      };
      const event = { session: sessionId, status: "success", amount: 5000, currency: "XOF" };

      assert.equal((await send(event, "00".repeat(32))).status, 401, "signature fausse refusée");

      const confirmed = await send(event);
      assert.equal(confirmed.status, 200, JSON.stringify(confirmed.data));
      assert.equal(confirmed.data.statut, "confirmé");

      const replay = await send(event);
      assert.equal(replay.data.statut, "confirmé", "rejeu idempotent");

      const facture = await request(`/factures/${created.data.id}`, { token: adminToken });
      assert.equal(facture.data.statut, "Payé");
      assert.equal(facture.data.totalEncaisse, 5000);
    },
  );

  test("factures : dates ISO, échéance, montants typés, retard et filtres", async () => {
    assert.ok(adminToken, "dépend du test d'approbation");

    const badDate = await request("/factures", {
      method: "POST",
      token: adminToken,
      body: {
        client: "Client Date KO",
        date: "31-02-2026",
        lignes: [{ nom: "Test", quantite: "1", prixUnitaire: "1000" }],
      },
    });
    assert.equal(badDate.status, 400);

    const badDue = await request("/factures", {
      method: "POST",
      token: adminToken,
      body: {
        client: "Client Echeance KO",
        dateIso: "2025-05-10",
        dateEcheance: "2025-05-01",
        lignes: [{ nom: "Test", quantite: "1", prixUnitaire: "1000" }],
      },
    });
    assert.equal(badDue.status, 400);

    const overdue = await request("/factures", {
      method: "POST",
      token: adminToken,
      body: {
        client: "Client Échu",
        devise: "XOF",
        date: "15-01-2025",
        rabaisFcfa: "100",
        paiement: { conditionDelai: "30 jours", conditionNom: "Net 30" },
        lignes: [
          {
            nom: "Maintenance",
            quantite: "2",
            prixUnitaire: "1000",
            tva: "18",
            taxId: "tax-tva-18",
            taxNom: "TVA",
          },
        ],
      },
    });
    assert.equal(overdue.status, 201, JSON.stringify(overdue.data));
    assert.equal(overdue.data.dateIso, "2025-01-15");
    assert.equal(overdue.data.date, "15-01-2025");
    assert.equal(overdue.data.dateEcheance, "2025-02-14");
    assert.equal(overdue.data.dateEcheanceAffiche, "14-02-2025");
    assert.equal(overdue.data.montantHt, 2000);
    assert.equal(overdue.data.montantTva, 360);
    assert.equal(overdue.data.rabaisMontant, 100);
    assert.equal(overdue.data.montantTtc, 2260);
    assert.equal(overdue.data.enRetard, true);
    assert.ok(overdue.data.joursRetard > 0);
    assert.equal(overdue.data.lignes[0].taxId, "tax-tva-18");
    assert.equal(overdue.data.lignes[0].taxNom, "TVA");
    assert.equal(overdue.data.lignes[0].quantiteNum, 2);
    assert.equal(overdue.data.lignes[0].montantHt, 2000);

    const lateList = await request("/factures?enRetard=1", { token: adminToken });
    assert.equal(lateList.status, 200);
    assert.ok(lateList.data.some((f) => f.id === overdue.data.id));

    const janList = await request("/factures?du=2025-01-01&au=2025-01-31", { token: adminToken });
    assert.equal(janList.status, 200);
    assert.equal(janList.data.length, 1);
    assert.equal(janList.data[0].id, overdue.data.id);

    const paid = await request(`/factures/${overdue.data.id}/encaissements`, {
      method: "POST",
      token: adminToken,
      body: { montant: 2260, mode: "Virement", reference: "VIR-2025-01" },
    });
    assert.equal(paid.status, 201, JSON.stringify(paid.data));
    assert.equal(paid.data.facture.statut, "Payé");
    assert.equal(paid.data.facture.enRetard, false);
    assert.equal(paid.data.facture.joursRetard, 0);
  });

  test("factures : codes promo (vérification, calcul serveur, plafond), abonnements et relances", async () => {
    assert.ok(adminToken, "dépend du test d'approbation");

    // --- 1. Codes promo ---
    const promo = await request("/factures/codes-promo", {
      method: "POST",
      token: adminToken,
      body: {
        code: `promo10-${stamp}`,
        type: "%",
        valeur: "10",
        conditions: "Min 1000",
        expireAt: "2099-12-31",
        utilisationsMax: 1,
      },
    });
    assert.equal(promo.status, 201, JSON.stringify(promo.data));

    const expiredPromo = await request("/factures/codes-promo", {
      method: "POST",
      token: adminToken,
      body: {
        code: `exp-${stamp}`,
        type: "FCFA",
        valeur: "500",
        expireAt: "2020-01-01",
        utilisationsMax: 5,
      },
    });
    assert.equal(expiredPromo.status, 201);
    assert.equal(expiredPromo.data.statut, "Expiré");

    const checkOk = await request("/factures/codes-promo/verifier", {
      method: "POST",
      token: adminToken,
      body: { code: promo.data.code, montantBrut: 5000 },
    });
    assert.equal(checkOk.status, 200, JSON.stringify(checkOk.data));
    assert.equal(checkOk.data.rabaisMontant, 500);

    const checkTooLow = await request("/factures/codes-promo/verifier", {
      method: "POST",
      token: adminToken,
      body: { code: promo.data.code, montantBrut: 500 },
    });
    assert.equal(checkTooLow.status, 400, "minimum d'achat non atteint");

    const checkExpired = await request("/factures/codes-promo/verifier", {
      method: "POST",
      token: adminToken,
      body: { code: expiredPromo.data.code, montantBrut: 5000 },
    });
    assert.equal(checkExpired.status, 400, "code expiré refusé");

    const draftPromo = await request("/factures", {
      method: "POST",
      token: adminToken,
      body: {
        client: "Client Promo",
        devise: "XOF",
        statut: "Brouillon",
        codePromo: promo.data.code.toLowerCase(),
        rabaisFcfa: "999999",
        lignes: [{ nom: "Pack", quantite: "2", prixUnitaire: "1000", tva: "0" }],
      },
    });
    assert.equal(draftPromo.status, 201, JSON.stringify(draftPromo.data));
    assert.equal(draftPromo.data.rabaisMontant, 200, "rabais recalculé par le serveur (10% de 2000)");
    assert.equal(draftPromo.data.montantTtc, 1800);

    const promoBeforeIssue = await request(`/factures/codes-promo/${promo.data.id}`, {
      token: adminToken,
    });
    assert.equal(promoBeforeIssue.data.utilisationsCount, 0, "brouillon ne consomme pas le quota");

    const issuedPromo = await request(`/factures/${draftPromo.data.id}`, {
      method: "PATCH",
      token: adminToken,
      body: { statut: "En attente" },
    });
    assert.equal(issuedPromo.status, 200, JSON.stringify(issuedPromo.data));
    assert.equal(issuedPromo.data.montantTtc, 1800);

    const promoAfterIssue = await request(`/factures/codes-promo/${promo.data.id}`, {
      token: adminToken,
    });
    assert.equal(promoAfterIssue.data.utilisationsCount, 1);
    assert.equal(promoAfterIssue.data.statut, "Expiré", "quota atteint -> Expiré");

    const overQuota = await request("/factures", {
      method: "POST",
      token: adminToken,
      body: {
        client: "Client Trop Tard",
        codePromo: promo.data.code,
        lignes: [{ nom: "Pack", quantite: "2", prixUnitaire: "1000", tva: "0" }],
      },
    });
    assert.equal(overQuota.status, 400, "code épuisé refusé");

    // --- 2. Abonnements automatisés ---
    const todayIso = new Date().toISOString().slice(0, 10);
    const aboDue = await request("/factures/abonnements", {
      method: "POST",
      token: adminToken,
      body: {
        client: "Client Abonné",
        libelle: "Infogérance mensuelle",
        montant: "10000",
        tva: "18",
        devise: "XOF",
        periodicite: "Mensuel",
        dateDebut: todayIso,
        prochaineEcheance: todayIso,
      },
    });
    assert.equal(aboDue.status, 201, JSON.stringify(aboDue.data));
    assert.equal(aboDue.data.echeanceDue, true);

    const aboFuture = await request("/factures/abonnements", {
      method: "POST",
      token: adminToken,
      body: {
        client: "Client Futur",
        libelle: "Licence annuelle",
        montant: "50000",
        tva: "0",
        devise: "XOF",
        periodicite: "Annuel",
        dateDebut: "2099-01-01",
        prochaineEcheance: "2099-01-01",
      },
    });
    assert.equal(aboFuture.status, 201);
    assert.equal(aboFuture.data.echeanceDue, false);

    const batch1 = await request("/factures/abonnements/generer-echeances", {
      method: "POST",
      token: adminToken,
    });
    assert.equal(batch1.status, 200, JSON.stringify(batch1.data));
    assert.equal(batch1.data.emisesCount, 1);
    assert.equal(batch1.data.factures[0].abonnementId, aboDue.data.id);
    assert.equal(batch1.data.factures[0].montantHt, 10000);
    assert.equal(batch1.data.factures[0].montantTva, 1800);
    assert.equal(batch1.data.factures[0].montantTtc, 11800);
    assert.equal(batch1.data.abonnements[0].facturesEmises, 1);
    assert.ok(batch1.data.abonnements[0].prochaineEcheance > todayIso);

    const batch2 = await request("/factures/abonnements/generer-echeances", {
      method: "POST",
      token: adminToken,
    });
    assert.equal(batch2.status, 200);
    assert.equal(batch2.data.emisesCount, 0, "idempotent une fois l'échéance avancée");

    // --- 3. Relances enrichies & groupées ---
    const clientBody = {
      nom: `Client Relance ${stamp}`,
      email: `relance-${stamp}@client.test`,
      telephone: "+22890112233",
    };
    const crmOff = await request("/clients", { method: "POST", token: adminToken, body: clientBody });
    assert.equal(crmOff.status, 403, "module CRM non activé : écriture refusée");
    assert.equal((await request("/clients", { token: adminToken })).status, 200, "lecture ouverte à la facturation");
    const crmOn = await request(`/admin/companies/${holdingId}/modules`, {
      method: "PUT",
      token: superToken,
      body: { modules: ["rh", "factures", "crm"] },
    });
    assert.equal(crmOn.status, 200, JSON.stringify(crmOn.data));

    const clientRelance = await request("/clients", {
      method: "POST",
      token: adminToken,
      body: clientBody,
    });
    assert.equal(clientRelance.status, 201, JSON.stringify(clientRelance.data));

    const lateInv = await request("/factures", {
      method: "POST",
      token: adminToken,
      body: {
        client: clientRelance.data.nom,
        clientId: clientRelance.data.id,
        devise: "XOF",
        dateIso: "2025-03-01",
        dateEcheance: "2025-03-15",
        lignes: [{ nom: "Audit", quantite: "1", prixUnitaire: "15000", tva: "0" }],
      },
    });
    assert.equal(lateInv.status, 201, JSON.stringify(lateInv.data));
    assert.equal(lateInv.data.enRetard, true);

    const bulk1 = await request("/factures/relancer-retards", {
      method: "POST",
      token: adminToken,
      body: { message: "Merci de régulariser sous 48h." },
    });
    assert.equal(bulk1.status, 200, JSON.stringify(bulk1.data));
    assert.ok(bulk1.data.envoyeesCount >= 1);

    const bulk2 = await request("/factures/relancer-retards", {
      method: "POST",
      token: adminToken,
    });
    assert.equal(bulk2.status, 200);
    assert.equal(bulk2.data.envoyeesCount, 0, "pas de double relance automatique le même jour");
    assert.ok(bulk2.data.dejaRelanceesAujourdhui >= 1);

    const smsRelance = await request(`/factures/${lateInv.data.id}/relances`, {
      method: "POST",
      token: adminToken,
      body: { canal: "sms", message: "Rappel SMS facture échue" },
    });
    assert.equal(smsRelance.status, 201, JSON.stringify(smsRelance.data));
    assert.equal(smsRelance.data.facture.relancesCount, 2);

    const history = await request(`/factures/${lateInv.data.id}/relances`, {
      token: adminToken,
    });
    assert.equal(history.status, 200);
    assert.equal(history.data.length, 2);
    assert.equal(history.data[0].canal, "sms");
    assert.equal(history.data[1].canal, "mail");

    const draftNoRelance = await request("/factures", {
      method: "POST",
      token: adminToken,
      body: {
        client: clientRelance.data.nom,
        statut: "Brouillon",
        lignes: [{ nom: "Test", quantite: "1", prixUnitaire: "1000", tva: "0" }],
      },
    });
    const relanceDraft = await request(`/factures/${draftNoRelance.data.id}/relances`, {
      method: "POST",
      token: adminToken,
      body: { canal: "mail", to: "a@b.test" },
    });
    assert.equal(relanceDraft.status, 400, "un brouillon ne se relance pas");
  });

  test("factures : entrepôt, client figé à l'émission, produits du catalogue, configuration des paiements", async () => {
    assert.ok(adminToken, "dépend du test d'approbation");
    const setModules = (modules) =>
      request(`/admin/companies/${holdingId}/modules`, { method: "PUT", token: superToken, body: { modules } });
    assert.equal((await setModules(["rh", "factures", "crm", "produits"])).status, 200);

    const vides = await request("/entrepots", { token: adminToken });
    assert.equal(vides.status, 200, JSON.stringify(vides.data));
    assert.deepEqual(vides.data, [], "aucun entrepôt fictif sans entrepôt renseigné");

    const creerEntrepot = async (nom) => {
      const res = await request("/produits/entrepots", { method: "POST", token: adminToken, body: { nom } });
      assert.equal(res.status, 201, JSON.stringify(res.data));
      return String(res.data.id);
    };
    const togo = await creerEntrepot("Togo");
    const benin = await creerEntrepot("Bénin");
    const senegal = await creerEntrepot("Sénégal");
    const entrepots = await request("/entrepots", { token: adminToken });
    assert.deepEqual(
      entrepots.data.map((e) => e.id).sort(),
      [togo, benin, senegal].sort(),
      "les entrepôts réels de l'entreprise sont proposés",
    );

    const client = await request("/clients", {
      method: "POST",
      token: adminToken,
      body: {
        nom: `Client Entrepôt ${stamp}`,
        email: `entrepot-${stamp}@client.test`,
        adresse: "Rue 1, Lomé",
        entrepotId: togo,
      },
    });
    assert.equal(client.status, 201, JSON.stringify(client.data));
    const produit = await request("/produits", {
      method: "POST",
      token: adminToken,
      body: { name: `Produit ${stamp}`, price: "5 000 FCFA", status: "Actif", stock: 3 },
    });
    assert.equal(produit.status, 201, JSON.stringify(produit.data));

    const draft = await request("/factures", {
      method: "POST",
      token: adminToken,
      body: {
        client: client.data.nom,
        clientId: client.data.id,
        statut: "Brouillon",
        lignes: [
          { produitId: produit.data.id, nom: produit.data.name, quantite: "2", prixUnitaire: "5000", tva: "0" },
          { produitId: 99999999, nom: "Ligne libre", quantite: "1", prixUnitaire: "100", tva: "0" },
        ],
      },
    });
    assert.equal(draft.status, 201, JSON.stringify(draft.data));
    assert.equal(draft.data.entrepotId, togo, "entrepôt du client par défaut");
    assert.equal(draft.data.entrepotNom, "Togo");
    assert.equal(draft.data.clientSnapshot.adresse, "Rue 1, Lomé");
    assert.equal(draft.data.lignes[0].produitId, produit.data.id);
    assert.equal(draft.data.lignes[1].produitId, null, "produit inconnu de l'entreprise ignoré");

    const autreEntrepot = await request(`/factures/${draft.data.id}`, {
      method: "PATCH",
      token: adminToken,
      body: { entrepotId: benin },
    });
    assert.equal(autreEntrepot.status, 200, JSON.stringify(autreEntrepot.data));
    assert.equal(autreEntrepot.data.entrepotNom, "Bénin");
    assert.equal(
      (await request(`/clients/${client.data.id}`, { token: adminToken })).data.entrepotId,
      togo,
      "la fiche client n'est pas modifiée",
    );

    const issued = await request(`/factures/${draft.data.id}`, {
      method: "PATCH",
      token: adminToken,
      body: { statut: "En attente" },
    });
    assert.equal(issued.status, 200, JSON.stringify(issued.data));

    const moved = await request(`/clients/${client.data.id}`, {
      method: "PATCH",
      token: adminToken,
      body: { adresse: "Nouvelle adresse, Cotonou" },
    });
    assert.equal(moved.status, 200, JSON.stringify(moved.data));
    const frozen = await request(`/factures/${draft.data.id}`, { token: adminToken });
    assert.equal(frozen.data.clientSnapshot.adresse, "Rue 1, Lomé", "facture émise : coordonnées figées");
    assert.equal(frozen.data.entrepotId, benin);

    const lockedEntrepot = await request(`/factures/${draft.data.id}`, {
      method: "PATCH",
      token: adminToken,
      body: { entrepotId: senegal },
    });
    assert.equal(lockedEntrepot.status, 409, "entrepôt verrouillé après émission");

    const empty = await request("/settings/paiement", { token: adminToken });
    assert.equal(empty.status, 200, JSON.stringify(empty.data));
    assert.equal(empty.data.configured, false);
    const saved = await request("/settings/paiement", {
      method: "PUT",
      token: adminToken,
      body: {
        modes: [{ id: "mode-virement", nom: "Virement", categorie: "Bancaire", statut: "Actif", piege: { x: 1 } }],
        comptes: [{ id: "bank-1", banque: "Ecobank", numero: "CI12 0000 1111", statut: "Actif" }, { nom: "sans id" }],
        conditions: [{ id: "cond-30", nom: "Net 30", delai: "30 jours", statut: "Actif" }],
        securite: { masquerIban: true, inconnu: true },
      },
    });
    assert.equal(saved.status, 200, JSON.stringify(saved.data));
    assert.equal(saved.data.configured, true);
    assert.equal(saved.data.config.comptes.length, 1, "élément sans id écarté");
    assert.equal(saved.data.config.modes[0].piege, undefined, "valeurs non scalaires écartées");
    assert.deepEqual(Object.keys(saved.data.config.securite).sort(), [
      "confirmationPin",
      "doubleValidationVirement",
      "journalTentatives",
      "masquerIban",
    ]);
    const reread = await request("/settings/paiement", { token: adminToken });
    assert.equal(reread.data.config.comptes[0].numero, "CI12 0000 1111");
    const invalid = await request("/settings/paiement", {
      method: "PUT",
      token: adminToken,
      body: { modes: "pas une liste" },
    });
    assert.equal(invalid.status, 400);

    assert.equal((await setModules(["rh", "factures", "crm"])).status, 200);
  });

  test("CRM : validation, import en lot dédoublonné, groupes, tickets, module désactivé", async () => {
    assert.ok(adminToken, "dépend du test d'approbation");
    const post = (path, body) => request(path, { method: "POST", token: adminToken, body });
    const groupeDe = async (id) =>
      (await request(`/clients/${id}`, { token: adminToken })).data.crmExtended?.other?.groupeClient;

    // --- 1. Validation d'une fiche ---
    const indicatifSeul = await post("/clients", { nom: "Sans numéro", telephone: "+229" });
    assert.equal(indicatifSeul.status, 400, "un indicatif seul n'est pas un téléphone");
    const mauvaisMail = await post("/clients", { nom: "Mail KO", email: "pas-un-mail" });
    assert.equal(mauvaisMail.status, 400);

    const alpha = await post("/clients", {
      nom: `Alpha ${stamp}`,
      email: `alpha-${stamp}@crm.test`,
      telephone: "+229 01 97 11 22 33",
    });
    assert.equal(alpha.status, 201, JSON.stringify(alpha.data));

    // --- 2. Import en lot ---
    const lot = await post("/clients/batch", {
      clients: [
        { nom: "Alpha bis", email: `ALPHA-${stamp}@crm.test` },
        { nom: "Alpha tel", telephone: "0197112233" },
        { nom: `Beta ${stamp}`, email: `beta-${stamp}@crm.test`, telephone: "+228 90 00 11 22" },
        { nom: "Beta encore", telephone: "90001122" },
        { nom: "", email: "vide@crm.test" },
        { nom: "Mail cassé", email: "x@y" },
      ],
    });
    assert.equal(lot.status, 201, JSON.stringify(lot.data));
    assert.equal(lot.data.created.length, 1);
    assert.equal(lot.data.created[0].nom, `Beta ${stamp}`);
    assert.deepEqual(lot.data.duplicates.map((d) => d.ligne), [1, 2, 4]);
    assert.deepEqual(lot.data.invalid.map((d) => d.ligne), [5, 6]);
    const beta = lot.data.created[0];

    const reimport = await post("/clients/batch", {
      clients: [{ nom: `Beta ${stamp}`, email: `beta-${stamp}@crm.test` }],
    });
    assert.equal(reimport.status, 201);
    assert.equal(reimport.data.created.length, 0, "réimporter le même fichier ne duplique rien");
    assert.equal(reimport.data.duplicates.length, 1);

    const tropGros = await post("/clients/batch", {
      clients: Array.from({ length: 2001 }, (_, i) => ({ nom: `C${i}`, telephone: `9000${String(i).padStart(4, "0")}` })),
    });
    assert.equal(tropGros.status, 413);

    // --- 3. Groupes ---
    const vip = await post("/client-groups", { name: `VIP ${stamp}` });
    assert.equal(vip.status, 201, JSON.stringify(vip.data));
    const membres = await post(`/client-groups/${vip.data.id}/members`, { clientIds: [alpha.data.id, beta.id] });
    assert.equal(membres.status, 201, JSON.stringify(membres.data));
    const countOf = async (id) =>
      (await request("/client-groups", { token: adminToken })).data.find((g) => g.id === id)?.clientCount;
    assert.equal(await countOf(vip.data.id), 2);

    const renomme = await request(`/client-groups/${vip.data.id}`, {
      method: "PATCH",
      token: adminToken,
      body: { slug: `gold-${stamp}` },
    });
    assert.equal(renomme.status, 200, JSON.stringify(renomme.data));
    assert.equal(await countOf(vip.data.id), 2, "les membres suivent le changement de slug");
    assert.equal(await groupeDe(alpha.data.id), `gold-${stamp}`);

    const supprime = await request(`/client-groups/${vip.data.id}`, { method: "DELETE", token: adminToken });
    assert.equal(supprime.status, 200);
    assert.equal(supprime.data.detachedCount, 2);
    assert.equal(await groupeDe(alpha.data.id), undefined, "plus de groupe orphelin sur le client");

    const recree = await post("/client-groups", { name: `VIP ${stamp}`, slug: `gold-${stamp}` });
    assert.equal(recree.status, 201, "un slug de groupe supprimé ne bloque pas la création");
    assert.notEqual(recree.data.slug, `gold-${stamp}`, "ni n'est recyclé");
    assert.equal(await countOf(recree.data.id), 0);

    // --- 4. Tickets ---
    const ticket = await post("/support-tickets", { subject: "Panne", clientId: alpha.data.id, clientName: "Faux nom" });
    assert.equal(ticket.status, 201, JSON.stringify(ticket.data));
    assert.equal(ticket.data.clientName, `Alpha ${stamp}`, "le nom vient de la fiche client");
    const ticketEtranger = await post("/support-tickets", { subject: "Intrus", clientId: 99999999 });
    assert.equal(ticketEtranger.status, 400, "client d'une autre entreprise refusé");

    // --- 5. Module désactivé ---
    const off = await request(`/admin/companies/${holdingId}/modules`, {
      method: "PUT",
      token: superToken,
      body: { modules: ["rh", "factures"] },
    });
    assert.equal(off.status, 200);
    assert.equal((await post("/client-groups", { name: "Interdit" })).status, 403);
    assert.equal((await request("/support-tickets", { token: adminToken })).status, 403);
    assert.equal((await request("/clients", { token: adminToken })).status, 200, "la facturation lit toujours les clients");
  });
});
