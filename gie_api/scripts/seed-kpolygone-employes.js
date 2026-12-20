/**
 * Crée 2 employés fictifs (+ comptes users) pour :
 * - K-POLYGONE GROUP
 * - K-POLYGONE SAS
 * - KP PROPERTIES
 *
 * Usage : node scripts/seed-kpolygone-employes.js
 */
import "dotenv/config";
import { initDb, many, one, tx, closeDb } from "../src/db/client.js";
import { assertDestructiveSeedAllowed } from "../src/utils/destructiveSeedGuard.js";
import { reserveNextMatricule } from "../src/services/companySettingsService.js";
import { createEmployeeUserAccount } from "../src/services/usersService.js";

const TARGETS = [
  { match: /^K-POLYGONE GROUP$/i, key: "group" },
  { match: /^K-POLYGONE SAS$/i, key: "sas" },
  { match: /^KP PROPERTIES$/i, key: "properties" },
];

const TEMPLATES = {
  group: [
    {
      fullName: "Amélie Fontaine",
      poste: "Directrice générale",
      departement: "Direction",
      contrat: "CDI",
      email: "amelie.fontaine@demo.kpolygone.local",
    },
    {
      fullName: "Marc Ndiaye",
      poste: "Directeur financier",
      departement: "Finance",
      contrat: "CDI",
      email: "marc.ndiaye@demo.kpolygone.local",
    },
  ],
  sas: [
    {
      fullName: "Jean-Baptiste Okou",
      poste: "Directeur opérations",
      departement: "Opérations",
      contrat: "CDI",
      email: "jb.okou@demo.kpolygone-sas.local",
    },
    {
      fullName: "Fatou Diallo",
      poste: "Responsable commercial",
      departement: "Commercial",
      contrat: "CDI",
      email: "fatou.diallo@demo.kpolygone-sas.local",
    },
  ],
  properties: [
    {
      fullName: "Nadia Koffi",
      poste: "Directrice immobilière",
      departement: "Direction",
      contrat: "CDI",
      email: "nadia.koffi@demo.kp-properties.local",
    },
    {
      fullName: "Éric Dumont",
      poste: "Gestionnaire de patrimoine",
      departement: "Immobilier",
      contrat: "CDI",
      email: "eric.dumont@demo.kp-properties.local",
    },
  ],
};

function buildFormData(emp, matricule) {
  const parts = String(emp.fullName).trim().split(/\s+/);
  return {
    personnel: {
      prenom: parts[0] || "",
      nom: parts.slice(1).join(" ") || "",
      email: emp.email,
      telephone: "+33 6 12 34 56 78",
      nationalite: "Française",
    },
    professionnel: {
      matricule,
      poste: emp.poste,
      departement: emp.departement,
      typeContrat: emp.contrat,
      dateEmbauche: "2024-03-01",
      statutInitial: "Actif",
    },
    meta: { source: "seed-kpolygone-employes", fictif: true },
  };
}

async function main() {
  assertDestructiveSeedAllowed("seed-kpolygone-employes");
  await initDb();

  const companies = await many(`
    SELECT id, name, company_type
    FROM companies
    WHERE deleted_at IS NULL
    ORDER BY id
  `);

  const resolved = TARGETS.map((t) => {
    const company = companies.find((c) => t.match.test(String(c.name || "")));
    if (!company) throw new Error(`Entreprise introuvable : ${t.match}`);
    return { ...t, company };
  });

  const created = [];

  await tx(async (db) => {
    for (const { key, company } of resolved) {
      for (const emp of TEMPLATES[key]) {
        const already = await db.one(
          `SELECT id FROM employes
           WHERE company_id = ?
             AND deleted_at IS NULL
             AND form_data LIKE ?`,
          [company.id, `%${emp.email}%`],
        );
        if (already) {
          console.log(`⏭  déjà présent : ${emp.fullName} @ ${company.name}`);
          continue;
        }

        const userExists = await db.one(
          `SELECT id FROM users WHERE lower(email) = lower(?)`,
          [emp.email],
        );
        if (userExists) {
          console.log(`⏭  email users déjà pris : ${emp.email}`);
          continue;
        }

        const matricule = await reserveNextMatricule(db, company.id);
        const formData = buildFormData(emp, matricule);
        const { id: employeId } = await db.run(
          `INSERT INTO employes (
             company_id, matricule, full_name, poste, departement, contrat,
             statut, avatar_url, form_data
           ) VALUES (?, ?, ?, ?, ?, ?, 'Actif', NULL, ?)`,
          [
            company.id,
            matricule,
            emp.fullName,
            emp.poste,
            emp.departement,
            emp.contrat,
            JSON.stringify(formData),
          ],
        );

        const account = await createEmployeeUserAccount(db, {
          employeId,
          email: emp.email,
          fullName: emp.fullName,
          companyId: company.id,
        });

        created.push({
          companyName: company.name,
          companyId: company.id,
          employeId,
          matricule,
          fullName: emp.fullName,
          poste: emp.poste,
          email: account.email,
          username: account.username,
          temporaryPassword: account.temporaryPassword,
          userId: account.id,
        });
      }
    }
  });

  console.log(`\n✅ ${created.length} employé(s) + compte(s) users créés\n`);
  for (const row of created) {
    console.log(
      `[${row.companyName}] employe#${row.employeId} user#${row.userId} ${row.matricule}`,
    );
    console.log(`  ${row.fullName} — ${row.poste}`);
    console.log(
      `  login: ${row.username} / ${row.email} · mdp temporaire: ${row.temporaryPassword}`,
    );
    console.log("");
  }

  for (const { company } of resolved) {
    const empN = await one(
      `SELECT COUNT(*)::int AS n FROM employes WHERE company_id = ? AND deleted_at IS NULL`,
      [company.id],
    );
    const userN = await one(
      `SELECT COUNT(*)::int AS n FROM users WHERE company_id = ? AND role = 'employee'`,
      [company.id],
    );
    console.log(
      `Totaux @ ${company.name}: ${empN?.n ?? 0} employes · ${userN?.n ?? 0} users employee`,
    );
  }

  await closeDb();
}

main().catch(async (err) => {
  console.error(err);
  try {
    await closeDb();
  } catch {
    /* ignore */
  }
  process.exit(1);
});
