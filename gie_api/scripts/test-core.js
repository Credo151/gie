/**
 * Socle plateforme : staff GIE, paramètres, demande approuvée, équipe d'entreprise
 * (rôles + gestionnaires), vue groupe, factures et lien de paiement public.
 * Usage : API lancée (`npm run dev`), SMTP non configuré, puis `npm test`.
 */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { changePassword, login, request as rawRequest } from "./testClient.js";

const SUPER_ADMIN = { username: "admin.gie@k-polygone.fr", password: process.env.SEED_SUPER_ADMIN_PASSWORD || process.env.TEST_SUPER_ADMIN_PASSWORD };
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
    assert.equal(approved.status, 200, JSON.stringify(approved.data));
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
    const filiales = dashboard.data.find((card) => card.title === "Filiales actives");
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

  test("factures : numérotation, lignes, lien de paiement public, suppression", async () => {
    assert.ok(adminToken, "dépend du test d'approbation");
    const payToken = `tok-${stamp}`;
    const first = await request("/factures", {
      method: "POST",
      token: adminToken,
      body: {
        client: "Client Core",
        devise: "XOF",
        lignes: [{ nom: "Prestation", quantite: "2", prixUnitaire: "1000", tva: "18" }],
        paiement: { payToken },
      },
    });
    assert.equal(first.status, 201, JSON.stringify(first.data));
    assert.equal(first.data.facture, "1001");
    assert.equal(first.data.lignes.length, 1);

    const second = await request("/factures", {
      method: "POST",
      token: adminToken,
      body: { client: "Client Core 2", lignes: [{ nom: "Audit", quantite: "1", prixUnitaire: "500" }] },
    });
    assert.equal(second.data.facture, "1002");

    const updated = await request(`/factures/${first.data.id}`, {
      method: "PATCH",
      token: adminToken,
      body: {
        lignes: [
          { nom: "Prestation", quantite: "2", prixUnitaire: "1000", tva: "18" },
          { nom: "Déplacement", quantite: "1", prixUnitaire: "300", tva: "0" },
        ],
      },
    });
    assert.equal(updated.status, 200, JSON.stringify(updated.data));
    assert.equal(updated.data.lignes.length, 2);
    assert.equal(updated.data.facture, "1001");

    const publicView = await request(`/public/paiement/${payToken}`);
    assert.equal(publicView.status, 200);
    assert.equal(publicView.data.client, "Client Core");

    const paid = await request(`/public/paiement/${payToken}/confirmer`, { method: "POST" });
    assert.equal(paid.status, 200, JSON.stringify(paid.data));
    assert.equal(paid.data.statut, "Payé");

    const list = await request("/factures", { token: adminToken });
    assert.equal(list.data.length, 2 - 0);

    const removed = await request(`/factures/${second.data.id}`, {
      method: "DELETE",
      token: adminToken,
    });
    assert.equal(removed.status, 200);
    assert.equal((await request(`/factures/${second.data.id}`, { token: adminToken })).status, 404);
  });
});
