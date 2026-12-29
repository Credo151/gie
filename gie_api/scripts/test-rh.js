/**
 * Cycle RH complet dans une entreprise de test jetable : employés et comptes
 * portail, congés (portail employé + validation RH), génération de paie.
 * Usage : API lancée (`npm run dev`), SMTP non configuré, puis `npm test`.
 */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import {
  changePassword,
  createTestCompany,
  login,
  request as rawRequest,
} from "./testClient.js";

const SUPER_ADMIN = { username: "admin.gie@k-polygone.fr", password: process.env.SEED_SUPER_ADMIN_PASSWORD || process.env.TEST_SUPER_ADMIN_PASSWORD };
const NEW_PASSWORD = "Nouveau@Pass2026";

function request(path, { token, ...options } = {}) {
  return rawRequest(path, { ...options, session: token });
}

function isoDate(offsetDays = 0) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

async function firstLogin(account) {
  const { session } = await login(account);
  return (await changePassword(session, account.password, NEW_PASSWORD)).session;
}

describe("cycle RH (employés, congés, paie)", () => {
  let superToken;
  let companyId;
  let rhToken;
  let rhFullName;
  let stamp;
  let portalEmploye;
  let portalAccount;
  let employeToken;
  let otherEmploye;

  before(async () => {
    superToken = (await login(SUPER_ADMIN)).session;
    const company = await createTestCompany(superToken, "CycleRH");
    companyId = company.companyId;
    stamp = company.stamp;
    rhFullName = "RH CycleRH";
    rhToken = await firstLogin(company.account);
  });

  after(async () => {
    if (companyId) {
      await request(`/admin/companies/${companyId}`, {
        method: "DELETE",
        token: superToken,
      });
    }
  });

  test("création d'employés : matricules distincts + compte portail", async () => {
    const create = (name, email, financier = { salaireBase: 300000 }) =>
      request("/rh/employes", {
        method: "POST",
        token: rhToken,
        body: {
          fullName: name,
          poste: "Comptable",
          departement: "Finance",
          formData: {
            personnel: { email },
            financier,
          },
        },
      });

    const first = await create("Awa Cycle", `awa.cycle.${stamp}@example.com`);
    assert.equal(first.status, 201, JSON.stringify(first.data));
    portalEmploye = first.data.employe;
    portalAccount = first.data.account;
    assert.ok(portalEmploye.matricule);
    assert.equal(portalEmploye.statut, "Actif");
    assert.ok(portalAccount.username);
    assert.ok(portalAccount.temporaryPassword, "sans SMTP, le mot de passe temporaire est renvoyé");

    const second = await create("Koffi Cycle", `koffi.cycle.${stamp}@example.com`, {
      salaireBase: 300000,
      elementsRemuneration: [
        { type: "prime", libelle: "Prime de rendement", montant: "20000" },
        { type: "indemnite", libelle: "Transport", montant: "10000", soumis: false },
        { type: "retenue", libelle: "Avance sur salaire", montant: "5000" },
      ],
    });
    assert.equal(second.status, 201, JSON.stringify(second.data));
    otherEmploye = second.data.employe;
    assert.notEqual(otherEmploye.matricule, portalEmploye.matricule);

    const duplicate = await create("Doublon", `awa.cycle.${stamp}@example.com`);
    assert.equal(duplicate.status, 409);
    const list = await request("/rh/employes", { token: rhToken });
    assert.equal(list.data.length, 2, "la création refusée ne doit rien laisser en base");
  });

  test("modification : fiche et compte portail synchronisés", async () => {
    const updated = await request(`/rh/employes/${portalEmploye.id}`, {
      method: "PATCH",
      token: rhToken,
      body: { fullName: "Awa Cycle Modifiée" },
    });
    assert.equal(updated.status, 200, JSON.stringify(updated.data));
    assert.equal(updated.data.fullName, "Awa Cycle Modifiée");
    assert.equal(updated.data.matricule, portalEmploye.matricule);

    const { session, user } = await login({
      username: portalAccount.email,
      password: portalAccount.temporaryPassword,
    });
    assert.equal(user.role, "employee");
    assert.equal(user.fullName, "Awa Cycle Modifiée");
    ({ session: employeToken } = await changePassword(
      session,
      portalAccount.temporaryPassword,
      NEW_PASSWORD,
    ));

    const me = await request("/employee/me", { token: employeToken });
    assert.equal(me.status, 200);
    assert.equal(me.data.fullName, "Awa Cycle Modifiée");
  });

  test("apparence : enregistrée par l'entreprise, validée, lue par le portail employé", async () => {
    const initial = await request("/settings/apparence", { token: rhToken });
    assert.equal(initial.status, 200, JSON.stringify(initial.data));
    assert.deepEqual(initial.data, { plateforme: null, documents: null });

    const save = (body, token = rhToken) => request("/settings/apparence", { method: "PUT", token, body });
    assert.equal((await save({ plateforme: "red" })).status, 400);
    assert.equal((await save({ plateforme: "#0f766e" }, employeToken)).status, 403);
    const saved = await save({ plateforme: "#0F766E", documents: null });
    assert.equal(saved.status, 200, JSON.stringify(saved.data));
    assert.deepEqual(saved.data, { plateforme: "#0f766e", documents: null });

    const employer = await request("/employee/entreprise", { token: employeToken });
    assert.deepEqual(employer.data.apparence, saved.data);
  });

  test("paie : cotisations configurées, génération, idempotence, statut, portail employé", async () => {
    const initial = await request("/settings/fiscal", { token: rhToken });
    assert.equal(initial.status, 200, JSON.stringify(initial.data));
    assert.equal(initial.data.configured, false);
    assert.deepEqual(initial.data.config.cotisations, [], "pays sans modèle : aucune cotisation imposée");
    const benin = initial.data.presets.find((p) => p.country === "Bénin");
    assert.ok(benin, "modèle Bénin proposé");

    const saveFiscal = (cotisations) =>
      request("/settings/fiscal", {
        method: "PUT",
        token: rhToken,
        body: { ...initial.data.config, cotisations },
      });
    const saved = await saveFiscal(benin.cotisations);
    assert.equal(saved.status, 200, JSON.stringify(saved.data));
    assert.equal(saved.data.configured, true);
    assert.equal(saved.data.config.cotisations.length, 5);

    const invalid = await saveFiscal([{ nom: "ITS", type: "bareme", tranches: [] }]);
    assert.equal(invalid.status, 400);

    const generate = () =>
      request("/rh/paie/generate", {
        method: "POST",
        token: rhToken,
        body: { mois: 1, annee: 2025 },
      });

    const first = await generate();
    assert.equal(first.status, 200, JSON.stringify(first.data));
    assert.equal(first.data.generated.length, 2);
    const bulletin = first.data.generated.find((b) => b.employeId === portalEmploye.id);
    const pending = first.data.generated.find((b) => b.employeId === otherEmploye.id);
    // Vieillesse 3,6 / 6,4 % ; ITS sur le brut au millier inférieur : 9 000 + 15 000 + 50 000 × 19 %
    assert.equal(bulletin.salaireBrut, 300000);
    assert.equal(bulletin.retenues, 10800 + 33500);
    assert.equal(bulletin.netAPayer, 255700);
    assert.equal(bulletin.chargesPatronales, 19200 + 27000 + 3000 + 12000);
    assert.equal(bulletin.coutSalarialTotal, 361200);
    assert.deepEqual(
      bulletin.fiscalSnapshot.cotisations.map((l) => [l.nom, l.montantSalarial, l.montantPatronal]),
      [
        ["CNSS – Assurance vieillesse", 10800, 19200],
        ["CNSS – Prestations familiales", 0, 27000],
        ["CNSS – Risques professionnels", 0, 3000],
        ["ITS", 33500, 0],
        ["Versement patronal sur salaire (VPS)", 0, 12000],
      ],
    );

    // Prime soumise dans le brut ; transport non soumis versé en plus ; avance retenue après.
    assert.equal(pending.salaireBrut, 320000);
    assert.equal(pending.retenues, 11520 + 37300 + 5000);
    assert.equal(pending.netAPayer, 320000 - 53820 + 10000);
    assert.deepEqual(
      pending.fiscalSnapshot.gains.map((g) => [g.libelle, g.montant, g.soumis]),
      [
        ["Prime de rendement", 20000, true],
        ["Transport", 10000, false],
      ],
    );
    assert.deepEqual(pending.fiscalSnapshot.retenuesEmploye, [
      { type: "retenue", libelle: "Avance sur salaire", montant: 5000 },
    ]);

    const again = await generate();
    assert.equal(again.data.generated.length, 0);
    assert.ok(again.data.skipped.every((s) => s.reason === "already-exists"));

    const paid = await request(`/rh/paie/${bulletin.id}/statut`, {
      method: "PATCH",
      token: rhToken,
      body: { statut: "Payé" },
    });
    assert.equal(paid.status, 200);
    assert.equal(paid.data.statut, "Payé");

    const invalidStatut = await request(`/rh/paie/${bulletin.id}/statut`, {
      method: "PATCH",
      token: rhToken,
      body: { statut: "Inconnu" },
    });
    assert.equal(invalidStatut.status, 400);

    const withoutCnss = await saveFiscal(
      benin.cotisations.map((c) => (c.id === "bj-cnss-av" ? { ...c, statut: "Inactif" } : c)),
    );
    assert.equal(withoutCnss.status, 200, JSON.stringify(withoutCnss.data));
    assert.equal(withoutCnss.data.bulletinsRecalcules, 1, "seul le bulletin en attente est recalculé");
    const frozen = await request(`/rh/paie/${bulletin.id}`, { token: rhToken });
    assert.equal(frozen.data.netAPayer, 255700, "un bulletin payé reste figé");
    const recalculated = await request(`/rh/paie/${pending.id}`, { token: rhToken });
    assert.equal(recalculated.data.retenues, 37300 + 5000, "ITS et avance, sans assurance vieillesse");
    assert.equal(recalculated.data.chargesPatronales, 28800 + 3200 + 12800);

    const mine = await request("/employee/bulletins", { token: employeToken });
    assert.equal(mine.status, 200);
    assert.deepEqual(
      mine.data.map((b) => b.id),
      [bulletin.id],
    );

    const auto = await request("/rh/paie/auto-generate", {
      method: "POST",
      token: rhToken,
    });
    assert.equal(auto.status, 200, JSON.stringify(auto.data));
    assert.equal(typeof auto.data.ran, "boolean");
  });

  test("congés : solde, annulation par l'employé, validation RH", async () => {
    const ask = (body) =>
      request("/employee/conges", { method: "POST", token: employeToken, body: { motif: "Repos", ...body } });

    const tooLong = await ask({ typeConge: "Congé annuel", nbJours: 31 });
    assert.equal(tooLong.status, 400);

    const toCancel = await ask({
      typeConge: "Congé annuel",
      nbJours: 2,
      dateDebut: isoDate(30),
      dateFin: isoDate(31),
    });
    assert.equal(toCancel.status, 201, JSON.stringify(toCancel.data));
    assert.equal(toCancel.data.statut, "En attente");

    const cancelled = await request(`/employee/conges/${toCancel.data.id}`, {
      method: "DELETE",
      token: employeToken,
    });
    assert.equal(cancelled.status, 200);
    const cancelledAgain = await request(`/employee/conges/${toCancel.data.id}`, {
      method: "DELETE",
      token: employeToken,
    });
    assert.equal(cancelledAgain.status, 404);

    const current = await ask({
      typeConge: "Congé annuel",
      nbJours: 2,
      dateDebut: isoDate(0),
      dateFin: isoDate(1),
    });
    assert.equal(current.status, 201);

    const validated = await request(`/rh/conges/${current.data.id}/statut`, {
      method: "PATCH",
      token: rhToken,
      body: { statut: "Validé" },
    });
    assert.equal(validated.status, 200, JSON.stringify(validated.data));
    assert.equal(validated.data.statut, "Validé");
    assert.equal(validated.data.validePar, rhFullName);

    const employe = await request(`/rh/employes/${portalEmploye.id}`, { token: rhToken });
    assert.equal(employe.data.statut, "En congé");

    const notCancellable = await request(`/employee/conges/${current.data.id}`, {
      method: "DELETE",
      token: employeToken,
    });
    assert.equal(notCancellable.status, 400);

    const rhList = await request(`/rh/conges?employeId=${portalEmploye.id}`, { token: rhToken });
    assert.deepEqual(
      rhList.data.map((c) => c.id),
      [current.data.id],
    );
  });

  test("suppression d'un employé", async () => {
    const removed = await request(`/rh/employes/${otherEmploye.id}`, {
      method: "DELETE",
      token: rhToken,
    });
    assert.equal(removed.status, 200);

    const gone = await request(`/rh/employes/${otherEmploye.id}`, { token: rhToken });
    assert.equal(gone.status, 404);

    const list = await request("/rh/employes", { token: rhToken });
    assert.deepEqual(
      list.data.map((e) => e.id),
      [portalEmploye.id],
    );
  });
});
