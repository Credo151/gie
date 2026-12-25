/**
 * Tests de sécurité : isolation entre entreprises, portail employé cantonné,
 * anti brute-force sur le login.
 * Usage : API lancée (`npm run dev`) + base seedée (`npm run seed`), puis `npm test`.
 * L'API doit tourner avec `LOGIN_RATE_LIMIT_MAX=3` (hors prod, la limite par défaut est 50).
 *
 * Chaque exécution compte 4 échecs de connexion pour l'IP locale : au-delà de
 * 3 exécutions en 15 min, la limite par IP bloque aussi les connexions valides
 * (redémarrer l'API remet les compteurs à zéro).
 */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import {
  changePassword,
  createTestCompany,
  login,
  request as rawRequest,
} from "./testClient.js";

const ACCOUNTS = {
  superAdmin: { username: "admin.gie@k-polygone.fr", password: process.env.SEED_SUPER_ADMIN_PASSWORD || process.env.TEST_SUPER_ADMIN_PASSWORD },
  rhA: { username: "admin@gie-platform.com", password: "admin123" },
  employee: { username: "jeanne@gmail.com", password: "employe123" },
};

const NEW_PASSWORD = "Nouveau@Pass2026";

function request(path, { token, ...options } = {}) {
  return rawRequest(path, { ...options, session: token });
}

async function loginToken(account) {
  return (await login(account)).session;
}

describe("isolation entre entreprises", () => {
  const stamp = Date.now();
  let superToken;
  let tokenA;
  let tokenB;
  let companyBId;
  let employeAId;
  let employeBId;

  before(async () => {
    superToken = await loginToken(ACCOUNTS.superAdmin);
    tokenA = await loginToken(ACCOUNTS.rhA);

    const companyB = await createTestCompany(superToken, "Isolation");
    companyBId = companyB.companyId;
    const firstLogin = await loginToken(companyB.account);
    ({ session: tokenB } = await changePassword(
      firstLogin,
      companyB.account.password,
      NEW_PASSWORD,
    ));

    const listA = await request("/rh/employes", { token: tokenA });
    assert.equal(listA.status, 200);
    assert.ok(listA.data.length > 0, "l'entreprise A doit avoir des employés (seed)");
    employeAId = listA.data[0].id;

    const createdB = await request("/rh/employes", {
      method: "POST",
      token: tokenB,
      body: {
        fullName: "Employé Entreprise B",
        poste: "Test",
        formData: { personnel: { email: `emp.isolation.${stamp}@example.com` } },
      },
    });
    assert.equal(createdB.status, 201, JSON.stringify(createdB.data));
    employeBId = createdB.data.employe.id;
  });

  after(async () => {
    if (companyBId) {
      await request(`/admin/companies/${companyBId}`, {
        method: "DELETE",
        token: superToken,
      });
    }
  });

  test("B ne voit que ses propres employés, congés et bulletins", async () => {
    const employes = await request("/rh/employes", { token: tokenB });
    assert.equal(employes.status, 200);
    assert.deepEqual(
      employes.data.map((e) => e.id),
      [employeBId],
    );

    const conges = await request("/rh/conges", { token: tokenB });
    assert.equal(conges.status, 200);
    assert.equal(conges.data.length, 0);

    const now = new Date();
    const paie = await request(
      `/rh/paie?mois=${now.getMonth() + 1}&annee=${now.getFullYear()}`,
      { token: tokenB },
    );
    assert.equal(paie.status, 200);
    assert.ok(
      paie.data.every((b) => String(b.employeId) === String(employeBId)),
      "B voit des bulletins d'un autre employé",
    );
  });

  test("B ne peut ni lire, ni modifier, ni supprimer un employé de A", async () => {
    const read = await request(`/rh/employes/${employeAId}`, { token: tokenB });
    assert.equal(read.status, 404);

    const patch = await request(`/rh/employes/${employeAId}`, {
      method: "PATCH",
      token: tokenB,
      body: { poste: "Piraté" },
    });
    assert.equal(patch.status, 404);

    const del = await request(`/rh/employes/${employeAId}`, {
      method: "DELETE",
      token: tokenB,
    });
    assert.equal(del.status, 404);
  });

  test("A ne peut pas lire un employé de B", async () => {
    const read = await request(`/rh/employes/${employeBId}`, { token: tokenA });
    assert.equal(read.status, 404);
  });

  test("forcer l'entreprise cible (x-company-id / ?companyId) est refusé (403)", async () => {
    const viaHeader = await request("/rh/employes", {
      token: tokenB,
      headers: { "x-company-id": "1" },
    });
    assert.equal(
      viaHeader.status,
      403,
      "en-tête x-company-id non autorisé doit répondre 403",
    );

    const viaQuery = await request("/rh/employes?companyId=1", { token: tokenB });
    assert.equal(
      viaQuery.status,
      403,
      "paramètre companyId non autorisé doit répondre 403",
    );

    const readViaHeader = await request(`/rh/employes/${employeAId}`, {
      token: tokenB,
      headers: { "x-company-id": "1" },
    });
    assert.equal(readViaHeader.status, 403);
  });
});

describe("portail employé cantonné à /api/employee", () => {
  let token;

  before(async () => {
    token = await loginToken(ACCOUNTS.employee);
  });

  const forbiddenCalls = [
    ["GET", "/rh/employes"],
    ["GET", "/rh/employes/2"],
    ["POST", "/rh/employes", { fullName: "Intrus" }],
    ["GET", "/rh/conges"],
    ["PATCH", "/rh/conges/1/statut", { statut: "Validé" }],
    ["GET", "/rh/paie"],
    ["POST", "/rh/paie/generate", {}],
    ["GET", "/rh/departements"],
    ["GET", "/rh/documents/dossiers"],
    ["GET", "/rh/presences"],
    ["GET", "/rh/evaluations"],
    ["GET", "/rh/offres"],
  ];

  for (const [method, path, body] of forbiddenCalls) {
    test(`${method} ${path} → 403`, async () => {
      const res = await request(path, { method, token, body });
      assert.equal(res.status, 403, `${method} ${path} → ${res.status}`);
    });
  }

  test("ses propres données restent accessibles", async () => {
    const me = await request("/employee/me", { token });
    assert.equal(me.status, 200);
  });
});

describe("session par cookie HttpOnly", () => {
  test("le login pose un cookie HttpOnly, SameSite, limité à /api", async () => {
    const { setCookie, session } = await login(ACCOUNTS.rhA);
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /SameSite=Lax/i);
    assert.match(setCookie, /Path=\/api/i);

    const me = await request("/auth/me", { token: session });
    assert.equal(me.status, 200);
    assert.equal(me.data.user.username, "admin");
  });

  test("sans cookie → 401 ; cookie falsifié → 401", async () => {
    assert.equal((await request("/auth/me")).status, 401);
    assert.equal((await request("/auth/me", { token: "faux.jeton.signe" })).status, 401);
  });

  test("écriture avec cookie mais sans en-tête anti-CSRF → 403", async () => {
    const session = await loginToken(ACCOUNTS.rhA);
    const res = await request("/rh/documents/dossiers/new", {
      method: "POST",
      token: session,
      csrf: false,
      body: { nom: "CSRF" },
    });
    assert.equal(res.status, 403);
    assert.match(res.data?.message || "", /CSRF/);
  });

  test("la déconnexion efface le cookie", async () => {
    const session = await loginToken(ACCOUNTS.rhA);
    const res = await request("/auth/logout", { method: "POST", token: session });
    assert.equal(res.status, 200);
    assert.match(res.setCookie || "", /gie_session=;/);
    assert.match(res.setCookie || "", /Expires=Thu, 01 Jan 1970/i);
  });
});

describe("changement de mot de passe obligatoire à la 1re connexion", () => {
  let superToken;
  let companyId;
  let account;

  before(async () => {
    superToken = await loginToken(ACCOUNTS.superAdmin);
    ({ companyId, account } = await createTestCompany(superToken, "MotDePasse"));
  });

  after(async () => {
    if (companyId) {
      await request(`/admin/companies/${companyId}`, {
        method: "DELETE",
        token: superToken,
      });
    }
  });

  test("tout est bloqué tant que le mot de passe temporaire n'est pas changé", async () => {
    const { session, user } = await login(account);
    assert.equal(user.mustChangePassword, true);

    const blocked = await request("/rh/employes", { token: session });
    assert.equal(blocked.status, 403);
    assert.equal(blocked.data?.code, "PASSWORD_CHANGE_REQUIRED");

    const me = await request("/auth/me", { token: session });
    assert.equal(me.status, 200);
    assert.equal(me.data.user.mustChangePassword, true);
  });

  test("règles : mot de passe actuel, confirmation, robustesse", async () => {
    const { session } = await login(account);
    const attempt = (body) =>
      request("/auth/change-password", { method: "POST", token: session, body });

    const wrongCurrent = await attempt({
      currentPassword: "pas-le-bon",
      newPassword: NEW_PASSWORD,
      confirmPassword: NEW_PASSWORD,
    });
    assert.equal(wrongCurrent.status, 400);
    assert.equal(wrongCurrent.data?.code, "INVALID_CURRENT_PASSWORD");

    const mismatch = await attempt({
      currentPassword: account.password,
      newPassword: NEW_PASSWORD,
      confirmPassword: `${NEW_PASSWORD}x`,
    });
    assert.equal(mismatch.status, 400);
    assert.match(mismatch.data?.message || "", /confirmation/i);

    const weak = await attempt({
      currentPassword: account.password,
      newPassword: "motdepasse",
      confirmPassword: "motdepasse",
    });
    assert.equal(weak.status, 400);
  });

  test("après changement : accès ouvert, anciennes sessions révoquées, nouveau mot de passe actif", async () => {
    const { session: oldSession } = await login(account);
    const { session: newSession, user } = await changePassword(
      oldSession,
      account.password,
      NEW_PASSWORD,
    );
    assert.equal(user.mustChangePassword, false);

    assert.equal((await request("/rh/employes", { token: newSession })).status, 200);
    assert.equal((await request("/auth/me", { token: oldSession })).status, 401);

    const relogin = await login({ username: account.username, password: NEW_PASSWORD });
    assert.equal(relogin.user.mustChangePassword, false);
  });
});

describe("documents RH : formats, taille et liens contrôlés", () => {
  const PDF = `data:application/pdf;base64,${Buffer.from("%PDF-1.4\n%test\n").toString("base64")}`;
  const PNG_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
  let token;
  let dossierId;

  before(async () => {
    token = await loginToken(ACCOUNTS.rhA);
    const created = await request("/rh/documents/dossiers/new", {
      method: "POST",
      token,
      body: { nom: `Contrôle fichiers ${Date.now()}` },
    });
    assert.equal(created.status, 201);
    dossierId = created.data.id;
  });

  after(async () => {
    if (dossierId) {
      await request(`/rh/documents/dossiers/${dossierId}`, { method: "DELETE", token });
    }
  });

  const upload = (fichiers) =>
    request(`/rh/documents/dossiers/${dossierId}/fichiers/new`, {
      method: "POST",
      token,
      body: { fichiers },
    });

  test("un vrai PDF est accepté", async () => {
    const res = await upload([{ nom: "contrat.pdf", mimeType: "application/pdf", url: PDF }]);
    assert.equal(res.status, 201, JSON.stringify(res.data));
    assert.equal(res.data[0].mimeType, "application/pdf");
  });

  test("liens dangereux refusés (javascript:, http:, data:text/html)", async () => {
    for (const url of [
      "javascript:alert(1)",
      "http://exemple.com/fichier.pdf",
      `data:text/html;base64,${Buffer.from("<script>alert(1)</script>").toString("base64")}`,
    ]) {
      const res = await upload([{ nom: "piege.pdf", url }]);
      assert.ok([400, 415].includes(res.status), `${url.slice(0, 20)} → ${res.status}`);
    }
  });

  test("contenu qui ne correspond pas au format annoncé → 415", async () => {
    const fakePdf = `data:application/pdf;base64,${PNG_BYTES.toString("base64")}`;
    const res = await upload([{ nom: "faux.pdf", mimeType: "application/pdf", url: fakePdf }]);
    assert.equal(res.status, 415);
  });

  test("extension incohérente → 415", async () => {
    const res = await upload([{ nom: "script.exe", mimeType: "application/pdf", url: PDF }]);
    assert.equal(res.status, 415);
  });

  test("fichier de plus de 5 Mo → 413", async () => {
    const big = Buffer.alloc(5 * 1024 * 1024 + 10, 0x20);
    Buffer.from("%PDF-1.4").copy(big);
    const res = await upload([
      { nom: "gros.pdf", mimeType: "application/pdf", url: `data:application/pdf;base64,${big.toString("base64")}` },
    ]);
    assert.equal(res.status, 413);
  });

  test("plus de 5 fichiers par envoi → 400", async () => {
    const files = Array.from({ length: 6 }, (_, i) => ({
      nom: `f${i}.pdf`,
      mimeType: "application/pdf",
      url: PDF,
    }));
    assert.equal((await upload(files)).status, 400);
  });
});

describe("gestionnaires délégués (rôles de l'entreprise)", () => {
  let superToken;
  let adminToken;
  let otherAdminToken;
  let companyId;
  let stamp;
  let readRoleId;
  let settingsRoleId;
  let readUser;
  let readUserToken;
  let settingsUserToken;

  async function createMember(fullName, roleId) {
    const created = await request("/settings/users", {
      method: "POST",
      token: adminToken,
      body: { fullName, email: `${fullName.toLowerCase().replace(/\W+/g, ".")}.${stamp}@example.com`, roleId },
    });
    assert.equal(created.status, 201, JSON.stringify(created.data));
    assert.ok(created.data.account.temporaryPassword, "sans SMTP, le mot de passe temporaire est renvoyé");
    const account = {
      username: created.data.account.email,
      password: created.data.account.temporaryPassword,
    };
    const firstLogin = await loginToken(account);
    const { session } = await changePassword(firstLogin, account.password, NEW_PASSWORD);
    return { user: created.data.user, account, session };
  }

  before(async () => {
    superToken = await loginToken(ACCOUNTS.superAdmin);
    otherAdminToken = await loginToken(ACCOUNTS.rhA);
    const company = await createTestCompany(superToken, "Equipe");
    ({ companyId, stamp } = company);
    const firstLogin = await loginToken(company.account);
    ({ session: adminToken } = await changePassword(
      firstLogin,
      company.account.password,
      NEW_PASSWORD,
    ));

    const readRole = await request("/settings/roles", {
      method: "POST",
      token: adminToken,
      body: { name: "Assistant RH", permissions: { rh: "read" } },
    });
    assert.equal(readRole.status, 201, JSON.stringify(readRole.data));
    readRoleId = readRole.data.id;

    const settingsRole = await request("/settings/roles", {
      method: "POST",
      token: adminToken,
      body: { name: "Paramétrage", permissions: { parametres: "write" } },
    });
    assert.equal(settingsRole.status, 201, JSON.stringify(settingsRole.data));
    settingsRoleId = settingsRole.data.id;

    const member = await createMember("Lecteur RH", readRoleId);
    readUser = member.user;
    readUserToken = member.session;
    ({ session: settingsUserToken } = await createMember("Gestion Parametres", settingsRoleId));
  });

  after(async () => {
    if (companyId) {
      await request(`/admin/companies/${companyId}`, { method: "DELETE", token: superToken });
    }
  });

  test("un rôle ne peut ouvrir que des modules activés pour l'entreprise", async () => {
    const res = await request("/settings/roles", {
      method: "POST",
      token: adminToken,
      body: { name: "Finance", permissions: { factures: "write" } },
    });
    assert.equal(res.status, 400);

    const list = await request("/settings/roles", { token: adminToken });
    assert.equal(list.status, 200);
    assert.deepEqual(list.data.modules, ["rh", "parametres"]);
  });

  test("le profil du gestionnaire ne liste que les modules de son rôle", async () => {
    const me = await request("/auth/me", { token: readUserToken });
    assert.equal(me.status, 200);
    assert.equal(me.data.user.role, "company_user");
    assert.deepEqual(me.data.user.modules, ["rh"]);
    assert.equal(me.data.user.companyPermissions.rh, "read");
    assert.equal(me.data.user.companyRole.name, "Assistant RH");
  });

  test("lecture seule : consulter oui, modifier non ; sans accès : 403", async () => {
    const list = await request("/rh/employes", { token: readUserToken });
    assert.equal(list.status, 200);

    const create = await request("/rh/employes", {
      method: "POST",
      token: readUserToken,
      body: { fullName: "Refusé", poste: "Test" },
    });
    assert.equal(create.status, 403);

    const noAccess = await request("/rh/employes", { token: settingsUserToken });
    assert.equal(noAccess.status, 403);
  });

  test("un gestionnaire ne gère ni les rôles ni les comptes, même avec « Paramètres »", async () => {
    for (const token of [readUserToken, settingsUserToken]) {
      assert.equal((await request("/settings/users", { token })).status, 403);
      const role = await request("/settings/roles", {
        method: "POST",
        token,
        body: { name: "Escalade", permissions: { rh: "write" } },
      });
      assert.equal(role.status, 403);
    }
  });

  test("un autre administrateur ne voit ni ne touche les comptes et rôles de l'entreprise", async () => {
    const users = await request("/settings/users", { token: otherAdminToken });
    assert.equal(users.status, 200);
    assert.ok(users.data.every((u) => u.id !== readUser.id));

    const patch = await request(`/settings/users/${readUser.id}`, {
      method: "PATCH",
      token: otherAdminToken,
      body: { roleId: readRoleId },
    });
    assert.equal(patch.status, 404);

    const del = await request(`/settings/roles/${readRoleId}`, {
      method: "DELETE",
      token: otherAdminToken,
    });
    assert.equal(del.status, 404);
  });

  test("changer de rôle s'applique tout de suite ; rôle attribué non supprimable", async () => {
    const del = await request(`/settings/roles/${readRoleId}`, {
      method: "DELETE",
      token: adminToken,
    });
    assert.equal(del.status, 409);

    const patch = await request(`/settings/users/${readUser.id}`, {
      method: "PATCH",
      token: adminToken,
      body: { roleId: settingsRoleId },
    });
    assert.equal(patch.status, 200, JSON.stringify(patch.data));
    assert.equal((await request("/rh/employes", { token: readUserToken })).status, 403);

    const back = await request(`/settings/users/${readUser.id}`, {
      method: "PATCH",
      token: adminToken,
      body: { roleId: readRoleId },
    });
    assert.equal(back.status, 200);
  });

  test("désactivation → sessions coupées ; réinitialisation → nouveau mot de passe temporaire", async () => {
    const disabled = await request(`/settings/users/${readUser.id}/status`, {
      method: "PATCH",
      token: adminToken,
      body: { status: "disabled" },
    });
    assert.equal(disabled.status, 200);
    assert.equal((await request("/auth/me", { token: readUserToken })).status, 401);

    await request(`/settings/users/${readUser.id}/status`, {
      method: "PATCH",
      token: adminToken,
      body: { status: "active" },
    });
    const reset = await request(`/settings/users/${readUser.id}/reset-password`, {
      method: "POST",
      token: adminToken,
    });
    assert.equal(reset.status, 200);
    const relog = await login({
      username: reset.data.account.email,
      password: reset.data.account.temporaryPassword,
    });
    assert.equal(relog.user.mustChangePassword, true);

    const del = await request(`/settings/users/${readUser.id}`, {
      method: "DELETE",
      token: adminToken,
    });
    assert.equal(del.status, 204);
  });

  test("les comptes administrateur ne sont pas modifiables via cette gestion", async () => {
    const users = await request("/settings/users", { token: adminToken });
    const admin = users.data.find((u) => u.role === "company_admin");
    assert.ok(admin && admin.editable === false);
    const del = await request(`/settings/users/${admin.id}`, {
      method: "DELETE",
      token: adminToken,
    });
    assert.equal(del.status, 404);
  });
});

describe("taux de change", () => {
  test("réservés aux utilisateurs connectés, base EUR, parité XOF fixe", async () => {
    assert.equal((await request("/exchange-rates")).status, 401);

    const token = await loginToken(ACCOUNTS.rhA);
    const res = await request("/exchange-rates", { token });
    assert.equal(res.status, 200);
    assert.equal(res.data.base, "EUR");
    assert.equal(res.data.rates.EUR, 1);
    assert.equal(res.data.rates.XOF, 655.957);
    assert.equal(typeof res.data.stale, "boolean");
  });
});

describe("erreurs serveur", () => {
  test("JSON invalide → 400 propre (pas de page d'erreur ni de trace)", async () => {
    const res = await request("/auth/login", {
      method: "POST",
      rawBody: "{ pas du json",
    });
    assert.equal(res.status, 400);
    assert.equal(typeof res.data, "object");
    assert.doesNotMatch(JSON.stringify(res.data), /at .*\.js/);
  });
});

describe("anti brute-force login", () => {
  test("3 échecs sur un compte → 429 à la 4ᵉ tentative, autres comptes non bloqués", async () => {
    const username = `brute-force-${Date.now()}@example.com`;
    const attempt = () =>
      request("/auth/login", {
        method: "POST",
        body: { username, password: "mauvais-mot-de-passe" },
      });

    for (let i = 1; i <= 3; i += 1) {
      const res = await attempt();
      assert.equal(res.status, 401, `tentative ${i} → ${res.status}`);
    }

    const blocked = await attempt();
    assert.equal(blocked.status, 429);
    assert.match(blocked.data?.message || "", /Trop de tentatives/);

    await loginToken(ACCOUNTS.rhA);
  });
});

describe("changement d'e-mail de connexion", () => {
  let superToken;
  let companyId;
  let account;
  let session;

  before(async () => {
    superToken = await loginToken(ACCOUNTS.superAdmin);
    const company = await createTestCompany(superToken, "ChangeMail");
    companyId = company.companyId;
    account = company.account;
    const first = await loginToken(account);
    ({ session } = await changePassword(first, account.password, NEW_PASSWORD));
  });

  after(async () => {
    if (companyId) {
      await request(`/admin/companies/${companyId}`, {
        method: "DELETE",
        token: superToken,
      });
    }
  });

  test("tous rôles : demande → confirmation par lien → e-mail appliqué, sessions révoquées", async () => {
    const newEmail = `nouveau.${Date.now()}@example.com`;
    const body = {
      currentPassword: NEW_PASSWORD,
      newEmail,
      confirmEmail: newEmail,
    };

    const wrong = await request("/auth/change-email", {
      method: "POST",
      token: session,
      body: { ...body, currentPassword: "Mauvais@Pass2026" },
    });
    assert.equal(wrong.status, 400);

    const mismatch = await request("/auth/change-email", {
      method: "POST",
      token: session,
      body: { ...body, confirmEmail: "autre@example.com" },
    });
    assert.equal(mismatch.status, 400);

    const asked = await request("/auth/change-email", {
      method: "POST",
      token: session,
      body,
    });
    assert.equal(asked.status, 200, JSON.stringify(asked.data));
    assert.equal(asked.data.pendingEmail, newEmail);

    // Rien n'est appliqué avant la confirmation : l'ancienne adresse reste valable.
    const me = await request("/auth/me", { token: session });
    assert.equal(me.status, 200);
    assert.equal(me.data.user.email, account.username);

    // Hors production sans messagerie, le lien est renvoyé pour les tests.
    const url = asked.data.confirmationUrl;
    if (!url) return;
    const token = new URL(url).searchParams.get("token");
    assert.ok(token);

    const bad = await request("/auth/confirm-email", {
      method: "POST",
      body: { token: `${token}x` },
    });
    assert.equal(bad.status, 400);

    const confirmed = await request("/auth/confirm-email", {
      method: "POST",
      body: { token },
    });
    assert.equal(confirmed.status, 200, JSON.stringify(confirmed.data));
    assert.equal(confirmed.data.email, newEmail);

    // Ancienne session révoquée, nouvelle adresse utilisable, lien à usage unique.
    const revoked = await request("/auth/me", { token: session });
    assert.equal(revoked.status, 401);

    const relogin = await login({ username: newEmail, password: NEW_PASSWORD });
    assert.equal(relogin.user.email, newEmail);

    const reused = await request("/auth/confirm-email", {
      method: "POST",
      body: { token },
    });
    assert.equal(reused.status, 400);
  });
});
