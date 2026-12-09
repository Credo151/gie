/**
 * Réactivation d'un compte admin désactivé / orphelin à la création d'entreprise.
 * Exécution : node --test src/services/__tests__/createAdminUserReuse.test.js
 * (nécessite la base locale gie.sqlite)
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createCompany, deleteCompany } from "../companiesService.js";
import { one, run } from "../../db/client.js";

const email = `reuse.${Date.now()}@example.com`;

describe("createAdminUser — réutilisation compte désactivé", () => {
  it("réactive un admin disabled au lieu de renvoyer 409", async () => {
    const first = await createCompany(
      {
        name: `Reuse A ${Date.now()}`,
        adminEmail: email,
        adminFullName: "Admin Reuse",
        companyType: "standalone",
        country: "BJ",
        withQuitus: false,
        modules: ["rh"],
      },
      { actorName: "test" },
    );
    assert.ok(first.company?.id);
    assert.equal(first.adminAccount?.email, email);
    assert.ok(first.adminAccount?.temporaryPassword);

    await deleteCompany(first.company.id);
    await run(`UPDATE users SET status = 'disabled' WHERE lower(email) = ?`, [
      email,
    ]);

    const second = await createCompany(
      {
        name: `Reuse B ${Date.now()}`,
        adminEmail: email,
        adminFullName: "Admin Reuse 2",
        companyType: "standalone",
        country: "TG",
        withQuitus: true,
        modules: ["rh", "factures"],
      },
      { actorName: "test" },
    );

    assert.ok(second.company?.id);
    assert.notEqual(String(second.company.id), String(first.company.id));
    assert.equal(second.adminAccount?.email, email);
    assert.ok(second.adminAccount?.temporaryPassword);
    assert.equal(second.adminAccount?.reused, true);

    const user = await one(`SELECT status, company_id FROM users WHERE lower(email) = ?`, [
      email,
    ]);
    assert.equal(user.status, "active");
    assert.equal(Number(user.company_id), Number(second.company.id));

    await deleteCompany(second.company.id);
  });
});
