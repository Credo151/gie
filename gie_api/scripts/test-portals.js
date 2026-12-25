/**
 * Contrat API ↔ frontend : login + routes d'accueil des 3 portails.
 * Usage : API déjà lancée (`npm run dev`) puis `npm test`.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { login as openSession, request as rawRequest } from "./testClient.js";

const ACCOUNTS = {
  superAdmin: {
    username: "admin.gie@k-polygone.fr",
    password: process.env.SEED_SUPER_ADMIN_PASSWORD || process.env.TEST_SUPER_ADMIN_PASSWORD,
    role: "super_admin",
  },
  rh: { username: "admin@gie-platform.com", password: "admin123", role: "company_admin" },
  employee: { username: "jeanne@gmail.com", password: "employe123", role: "employee" },
};

function request(path, { token, ...options } = {}) {
  return rawRequest(path, { ...options, session: token });
}

async function login(account) {
  const { session, user } = await openSession(account);
  assert.equal(user?.role, account.role);
  return { token: session, user };
}

test("santé API", async () => {
  const { status, data } = await request("/health");
  assert.equal(status, 200);
  assert.equal(data.status, "ok");
});

test("super-admin : login + accueil admin", async () => {
  const { token, user } = await login(ACCOUNTS.superAdmin);
  assert.equal(user.companyId, undefined);

  const stats = await request("/admin/companies/stats", { token });
  assert.equal(stats.status, 200);
  assert.ok(stats.data && typeof stats.data.companies === "number");

  const companies = await request("/admin/companies", { token });
  assert.equal(companies.status, 200);
  assert.ok(Array.isArray(companies.data));

  const topLevel = await request("/admin/companies?topLevel=1", { token });
  assert.equal(topLevel.status, 200);
  assert.ok(topLevel.data.every((c) => c.companyType !== "subsidiary"));
  assert.equal(stats.data.companies, topLevel.data.length);
  assert.equal(
    stats.data.activeCompanies,
    topLevel.data.filter((c) => c.status === "active").length,
  );

  const accounts = await request("/admin/platform/accounts", { token });
  assert.equal(accounts.status, 200);

  const forbidden = await request("/rh/employes", { token });
  assert.equal(forbidden.status, 403);

  const applications = await request("/admin/applications", { token });
  assert.equal(applications.status, 200);
  assert.ok(Array.isArray(applications.data));
});

test("inscription publique + examen super-admin", async () => {
  const stamp = Date.now();
  const created = await request("/public/applications", {
    method: "POST",
    body: {
      source: "registration",
      companyName: `Société test ${stamp}`,
      companyType: "standalone",
      country: "Bénin",
      city: "Cotonou",
      companyPhone: "+229 01 00 00 00",
      contactName: "Awa Diop",
      contactRole: "Direction",
      contactEmail: `awa.${stamp}@example.com`,
      requestedModules: ["rh", "crm"],
      message: "Nous souhaitons piloter la RH.",
    },
  });
  assert.equal(created.status, 201);
  assert.equal(created.data?.status, "pending");

  const sansTelephone = await request("/public/applications", {
    method: "POST",
    body: {
      source: "registration",
      companyName: `Sans téléphone ${stamp}`,
      country: "Bénin",
      contactName: "Awa Diop",
      contactEmail: `sans.tel.${stamp}@example.com`,
    },
  });
  assert.equal(sansTelephone.status, 400, "un dossier sans téléphone doit être refusé");

  const { token } = await login(ACCOUNTS.superAdmin);
  const list = await request("/admin/applications?status=pending", { token });
  assert.equal(list.status, 200);
  const found = (list.data || []).find((row) => row.id === created.data.id);
  assert.ok(found, "la demande créée n'apparaît pas côté admin");

  const rejectPath = `/admin/applications/${created.data.id}/reject`;
  const noReason = await request(rejectPath, { method: "POST", token, body: {} });
  assert.equal(noReason.status, 400, "un refus sans motif doit être refusé");

  const otherWithoutMessage = await request(rejectPath, {
    method: "POST",
    token,
    body: { reasons: ["other"] },
  });
  assert.equal(otherWithoutMessage.status, 400, "« Autre » exige un message au candidat");

  const rejected = await request(rejectPath, {
    method: "POST",
    token,
    body: {
      reasons: ["missing_documents", "outdated_file", "inconnu"],
      message: "Merci de joindre le RCCM à jour.",
      note: "Test automatique",
    },
  });
  assert.equal(rejected.status, 200, JSON.stringify(rejected.data));
  assert.equal(rejected.data.status, "rejected");
  assert.deepEqual(rejected.data.rejectionReasons, ["missing_documents", "outdated_file"]);
  assert.equal(rejected.data.candidateMessage, "Merci de joindre le RCCM à jour.");
  assert.equal(typeof rejected.data.emailSent, "boolean");
});

test("super-admin : contrôle TVA + import des factures reçues", async () => {
  const { token } = await login(ACCOUNTS.superAdmin);
  const companyId = 1;
  const stamp = Date.now();

  const invalid = await request(`/admin/companies/${companyId}/factures-recues/import`, {
    method: "POST",
    token,
    body: { rows: [{ line: 2, date: "31/02/2026", emetteur: "", numero: "X", montant: "100", tva: "200" }] },
  });
  assert.equal(invalid.status, 400);
  assert.equal(invalid.data.errors?.[0]?.line, 2);

  const rows = [
    { line: 2, date: "15/03/2026", emetteur: `Fournisseur ${stamp}`, numero: "F-1", montant: "118 000", tva: "18 000", devise: "FCFA" },
    { line: 3, date: "2026-03-20", emetteur: `Fournisseur ${stamp}`, numero: "F-2", montant: "1 200,50", tva: "200,08", devise: "EUR" },
    { line: 4, date: "20/03/2026", emetteur: `fournisseur ${stamp}`, numero: "f-1", montant: "50", tva: "0", devise: "XOF" },
  ];
  const imported = await request(`/admin/companies/${companyId}/factures-recues/import`, {
    method: "POST",
    token,
    body: { rows },
  });
  assert.equal(imported.status, 200, JSON.stringify(imported.data));
  assert.equal(imported.data.imported, 2);
  assert.equal(imported.data.skipped.length, 1, "le doublon émetteur + numéro doit être ignoré");

  const control = await request(
    `/admin/companies/${companyId}/tva?periode=mois&annee=2026&mois=3`,
    { token },
  );
  assert.equal(control.status, 200);
  assert.equal(control.data.period.label, "Mars 2026");
  const mine = control.data.recues.rows.filter((row) => row.tiers === `Fournisseur ${stamp}`);
  assert.equal(mine.length, 2);
  assert.ok(control.data.totals.payee.XOF >= 18000);
  assert.ok(control.data.totals.payee.EUR >= 200.08);
  assert.equal(
    control.data.totals.solde.EUR,
    Math.round(((control.data.totals.collectee.EUR || 0) - control.data.totals.payee.EUR) * 100) / 100,
  );

  const pdfDataUrl = `data:application/pdf;base64,${Buffer.from("%PDF-1.4\n%test\n").toString("base64")}`;
  const fakePdf = await request(`/admin/companies/${companyId}/factures-recues/import`, {
    method: "POST",
    token,
    body: {
      rows: [{
        line: 1, date: "22/03/2026", emetteur: `Fournisseur ${stamp}`, numero: "F-PDF-X", montant: "100", tva: "18",
        fichier: { name: "facture.pdf", type: "application/pdf", dataUrl: "data:application/pdf;base64,aGVsbG8=" },
      }],
    },
  });
  assert.equal(fakePdf.status, 400, "un faux PDF doit être refusé");
  assert.match(fakePdf.data.errors?.[0]?.message || "", /justificatif/);

  const withPdf = await request(`/admin/companies/${companyId}/factures-recues/import`, {
    method: "POST",
    token,
    body: {
      rows: [{
        line: 1, date: "22/03/2026", emetteur: `Fournisseur ${stamp}`, numero: "F-PDF", montant: "59 000", tva: "9 000",
        devise: "XOF", fichier: { name: "facture-f-pdf.pdf", type: "application/pdf", dataUrl: pdfDataUrl },
      }],
    },
  });
  assert.equal(withPdf.status, 200, JSON.stringify(withPdf.data));
  assert.equal(withPdf.data.imported, 1);

  const afterPdf = await request(
    `/admin/companies/${companyId}/tva?periode=mois&annee=2026&mois=3`,
    { token },
  );
  const pdfRow = afterPdf.data.recues.rows.find((row) => row.numero === "F-PDF" && row.tiers === `Fournisseur ${stamp}`);
  assert.ok(pdfRow?.hasFile, "la facture PDF doit garder son justificatif");
  assert.equal(pdfRow.source, "saisie");
  assert.equal(mine.find((row) => row.numero === "F-1").hasFile, false);
  mine.push(pdfRow);

  const file = await request(`/admin/companies/${companyId}/factures-recues/${pdfRow.id}/fichier`, { token });
  assert.equal(file.status, 200);
  assert.equal(file.data.url, pdfDataUrl);
  assert.equal(file.data.name, "facture-f-pdf.pdf");
  const noFile = await request(`/admin/companies/${companyId}/factures-recues/${mine[0].id}/fichier`, { token });
  assert.equal(noFile.status, 404);

  const { token: rhToken } = await login(ACCOUNTS.rh);
  const forbidden = await request(`/admin/companies/${companyId}/tva`, { token: rhToken });
  assert.equal(forbidden.status, 403);
  const forbiddenFile = await request(`/admin/companies/${companyId}/factures-recues/${pdfRow.id}/fichier`, {
    token: rhToken,
  });
  assert.equal(forbiddenFile.status, 403);

  for (const row of mine) {
    const removed = await request(`/admin/companies/${companyId}/factures-recues/${row.id}`, {
      method: "DELETE",
      token,
    });
    assert.equal(removed.status, 200);
  }
});

test("RH : login + tableau de bord RH", async () => {
  const { token, user } = await login(ACCOUNTS.rh);
  assert.equal(user.companyId, 1);
  assert.equal(user.companyType, "holding");

  const employes = await request("/rh/employes", { token });
  assert.equal(employes.status, 200);
  assert.ok(Array.isArray(employes.data) && employes.data.length > 0);

  const conges = await request("/rh/conges", { token });
  assert.equal(conges.status, 200);
  assert.ok(Array.isArray(conges.data));

  const now = new Date();
  const paie = await request(
    `/rh/paie?mois=${now.getMonth() + 1}&annee=${now.getFullYear()}`,
    { token },
  );
  assert.equal(paie.status, 200);
  assert.ok(Array.isArray(paie.data));

  const settings = await request("/settings/entreprise", { token });
  assert.equal(settings.status, 200);

  const group = await request("/group/overview", { token });
  assert.equal(group.status, 200);

  const documents = await request("/rh/documents/dossiers", { token });
  assert.equal(documents.status, 200);
  assert.ok(Array.isArray(documents.data) && documents.data.length > 0);
  const firstDossier = documents.data[0];
  const files = await request(
    `/rh/documents/dossiers/${firstDossier.id}/fichiers`,
    { token },
  );
  assert.equal(files.status, 200);
  assert.ok(Array.isArray(files.data));

  const created = await request("/rh/documents/dossiers/new", {
    method: "POST",
    token,
    body: { nom: "Dossier test /new" },
  });
  assert.equal(created.status, 201);
  assert.equal(created.data?.nom, "Dossier test /new");
  const removed = await request(`/rh/documents/dossiers/${created.data.id}`, {
    method: "DELETE",
    token,
  });
  assert.equal(removed.status, 200);

  if (files.data[0]) {
    const renamed = await request(
      `/rh/documents/dossiers/${firstDossier.id}/fichiers/${files.data[0].id}`,
      { method: "PATCH", token, body: { nom: files.data[0].nom } },
    );
    assert.equal(renamed.status, 200);
  }

  const adminBlocked = await request("/admin/companies", { token });
  assert.equal(adminBlocked.status, 403);

  const portalBlocked = await request("/employee/me", { token });
  assert.equal(portalBlocked.status, 403);
});

test("RH : CRUD départements, offres, présences, évaluations, codes promo", async () => {
  const { token } = await login(ACCOUNTS.rh);
  const stamp = Date.now();

  const employes = await request("/rh/employes", { token });
  const employe = employes.data[0];
  assert.ok(employe?.id);

  const dashboard = await request("/dashboard/stats", { token });
  assert.equal(dashboard.status, 200);
  const employesCard = dashboard.data.find((c) => c.title === "Employés actifs");
  assert.ok(Number(employesCard?.value) > 0);

  const resources = [
    {
      path: "/rh/departements",
      create: { nom: `Dept test ${stamp}` },
      update: { nom: `Dept test ${stamp} bis` },
      check: (item, expected) => assert.equal(item.nom, expected.nom),
    },
    {
      path: "/rh/offres",
      create: { titrePoste: `Poste test ${stamp}` },
      update: { titrePoste: `Poste test ${stamp} bis` },
      check: (item, expected) =>
        assert.equal(item.titrePoste, expected.titrePoste),
    },
    {
      path: "/rh/presences",
      create: {
        date: "2026-01-15",
        employeId: employe.id,
        fullName: employe.fullName || "Employé test",
        heureEntree: "08:00",
        heureSortie: "17:00",
      },
      update: { heureSortie: "18:00" },
      check: (item, expected) => {
        if (expected.heureSortie) {
          assert.equal(item.heureSortie, expected.heureSortie);
        }
      },
    },
    {
      path: "/rh/evaluations",
      create: {
        employeId: employe.id,
        employe: employe.fullName || "Employé test",
        campagne: `Campagne ${stamp}`,
      },
      update: { campagne: `Campagne ${stamp} bis` },
      check: (item, expected) => assert.equal(item.campagne, expected.campagne),
    },
    {
      path: "/factures/codes-promo",
      create: { code: `TEST${stamp}` },
      update: { code: `TEST${stamp}B` },
      check: (item, expected) => assert.equal(item.code, expected.code),
    },
  ];

  for (const { path, create, update, check } of resources) {
    const created = await request(path, { method: "POST", token, body: create });
    assert.equal(created.status, 201, `${path} POST → ${JSON.stringify(created.data)}`);
    const id = created.data.id;
    check(created.data, create);

    const list = await request(path, { token });
    assert.equal(list.status, 200, `${path} GET`);
    assert.ok(list.data.some((item) => item.id === id), `${path} : créé absent de la liste`);

    const updated = await request(`${path}/${id}`, {
      method: "PATCH",
      token,
      body: update,
    });
    assert.equal(updated.status, 200, `${path} PATCH → ${JSON.stringify(updated.data)}`);
    check(updated.data, update);

    const fetched = await request(`${path}/${id}`, { token });
    assert.equal(fetched.status, 200, `${path} GET /:id`);

    const removed = await request(`${path}/${id}`, { method: "DELETE", token });
    assert.equal(removed.status, 200, `${path} DELETE`);

    const gone = await request(`${path}/${id}`, { token });
    assert.equal(gone.status, 404, `${path} : toujours visible après suppression`);
  }

  const invalid = await request("/rh/departements", {
    method: "POST",
    token,
    body: {},
  });
  assert.equal(invalid.status, 400);
});

test("employé : login + mon espace", async () => {
  const { token, user } = await login(ACCOUNTS.employee);
  assert.equal(user.employeeId, 2);
  assert.equal(user.role, "employee");

  const me = await request("/employee/me", { token });
  assert.equal(me.status, 200);
  assert.equal(me.data.id, 2);

  const conges = await request("/employee/conges", { token });
  assert.equal(conges.status, 200);
  assert.ok(Array.isArray(conges.data));

  const bulletins = await request("/employee/bulletins", { token });
  assert.equal(bulletins.status, 200);
  assert.ok(Array.isArray(bulletins.data));

  const rhBlocked = await request("/rh/employes", { token });
  assert.equal(rhBlocked.status, 403);

  const docsBlocked = await request("/rh/documents/dossiers", { token });
  assert.equal(docsBlocked.status, 403);

  const adminBlocked = await request("/admin/companies", { token });
  assert.equal(adminBlocked.status, 403);
});

test("login par e-mail sans mot de passe désactivé", async () => {
  const { status, data } = await request("/auth/login-email", {
    method: "POST",
    body: { email: "jeanne@gmail.com" },
  });
  assert.equal(status, 404);
  assert.equal(data?.token, undefined);
});

test("inscription : withQuitus filtre Finance, Factures/Produits restent en GIE seul", async () => {
  const stamp = Date.now();
  const solo = await request("/public/applications", {
    method: "POST",
    body: {
      source: "registration",
      companyName: `Solo ${stamp}`,
      companyType: "standalone",
      country: "Bénin",
      companyPhone: "+229 01 00 00 00",
      contactName: "Solo Test",
      contactEmail: `solo.${stamp}@example.com`,
      withQuitus: false,
      requestedModules: ["rh", "factures", "produits", "finances", "crm"],
    },
  });
  assert.equal(solo.status, 201, JSON.stringify(solo.data));
  assert.equal(solo.data.withQuitus, false);
  assert.ok(solo.data.requestedModules?.includes("factures"));
  assert.ok(solo.data.requestedModules?.includes("produits"));
  assert.ok(!solo.data.requestedModules?.includes("finances"));
  assert.ok(solo.data.requestedModules?.includes("crm"));

  const withQ = await request("/public/applications", {
    method: "POST",
    body: {
      source: "registration",
      companyName: `Avec Quitus ${stamp}`,
      companyType: "standalone",
      country: "Bénin",
      companyPhone: "+229 01 00 00 00",
      contactName: "Quitus Test",
      contactEmail: `quitus.${stamp}@example.com`,
      withQuitus: true,
      requestedModules: ["rh", "factures", "produits", "finances"],
    },
  });
  assert.equal(withQ.status, 201, JSON.stringify(withQ.data));
  assert.equal(withQ.data.withQuitus, true);
  assert.ok(withQ.data.requestedModules?.includes("factures"));
  assert.ok(withQ.data.requestedModules?.includes("produits"));
  assert.ok(withQ.data.requestedModules?.includes("finances"));
});

test("RH : produits CRUD (offre Quitus) + finance lien", async () => {
  const { token, user } = await login(ACCOUNTS.rh);
  assert.equal(user.withQuitus, true);

  const list = await request("/produits", { token });
  assert.equal(list.status, 200, JSON.stringify(list.data));
  assert.ok(Array.isArray(list.data));

  const stamp = Date.now();
  const created = await request("/produits", {
    method: "POST",
    token,
    body: {
      name: `Produit test ${stamp}`,
      sku: `T-${stamp}`,
      category: "Tests",
      stock: 3,
      price: "1 000 FCFA",
      status: "Actif",
    },
  });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  assert.equal(created.data.name, `Produit test ${stamp}`);

  const patched = await request(`/produits/${created.data.id}`, {
    method: "PATCH",
    token,
    body: { stock: 5, status: "Inactif" },
  });
  assert.equal(patched.status, 200);
  assert.equal(patched.data.stock, 5);
  assert.equal(patched.data.status, "Inactif");

  const categories = await request("/produits/categories", { token });
  assert.equal(categories.status, 200);
  assert.ok(Array.isArray(categories.data));

  const removed = await request(`/produits/${created.data.id}`, {
    method: "DELETE",
    token,
  });
  assert.equal(removed.status, 200);

  const lien = await request("/finances/lien", { token });
  assert.equal(lien.status, 200);
  assert.equal(lien.data.withQuitus, true);

  const resumeSansLien = await request("/finances/resume", { token });
  assert.ok(
    [409, 502].includes(resumeSansLien.status),
    `attendu 409 (pas de société liée) ou 502 Quitus, reçu ${resumeSansLien.status}`,
  );
});
