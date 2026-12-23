import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import bcrypt from "bcryptjs";
import { config } from "../src/config.js";
import { closeDb, initDb, tx } from "../src/db/client.js";
import { assertDestructiveSeedAllowed } from "../src/utils/destructiveSeedGuard.js";
import { replaceCompanyDocuments } from "../src/services/documentsService.js";
import { replaceCompanyDepartements } from "../src/services/departementsService.js";
import { replaceCompanyOffres } from "../src/services/offresService.js";
import { replaceCompanyPresences } from "../src/services/presencesService.js";
import { replaceCompanyEvaluations } from "../src/services/evaluationsService.js";
import { replaceCompanyFactures } from "../src/services/facturesService.js";
import { replaceCompanyCodesPromo } from "../src/services/codesPromoService.js";
import { replaceCompanyClients } from "../src/services/clientsService.js";
import { replaceCompanyClientGroups } from "../src/services/clientGroupsService.js";
import { replaceCompanyTickets } from "../src/services/supportTicketsService.js";
import { replaceCompanyProjects } from "../src/services/projectsService.js";
import { replaceCompanyProduits } from "../src/services/produitsService.js";

const DEMO_PRODUCTS = [
  {
    name: "Ordinateur Lenovo V15",
    sku: "SKU-001",
    category: "Informatique",
    stock: 10,
    price: "120 000 FCFA",
    status: "Actif",
    description:
      "Le Lenovo IdeaPad 3 combine puissance, design et confort d'utilisation.",
  },
  {
    name: "Souris Logitech MX Master 3",
    sku: "SKU-002",
    category: "Accessoires",
    stock: 25,
    price: "75 FCFA",
    status: "Actif",
    description: "Souris ergonomique haut de gamme.",
  },
  {
    name: "Clavier Razer BlackWidow",
    sku: "SKU-003",
    category: "Accessoires",
    stock: 15,
    price: "90 FCFA",
    status: "Inactif",
    description: "Clavier mécanique pour gaming.",
  },
  {
    name: 'Écran Dell UltraSharp 27"',
    sku: "SKU-004",
    category: "Informatique",
    stock: 5,
    price: "300 FCFA",
    status: "Actif",
    description: "Écran 27 pouces.",
  },
  {
    name: "Disque dur externe Seagate 2TB",
    sku: "SKU-005",
    category: "Stockage",
    stock: 20,
    price: "100 FCFA",
    status: "Actif",
    description: "Stockage externe 2TB.",
  },
  { name: "Câble HDMI 2.0", sku: "SKU-006", category: "Accessoires", stock: 50, price: "15 FCFA", status: "Actif" },
  { name: "Webcam Logitech C920", sku: "SKU-007", category: "Accessoires", stock: 30, price: "85 FCFA", status: "Inactif" },
  { name: "Imprimante HP LaserJet", sku: "SKU-008", category: "Impression", stock: 8, price: "250 FCFA", status: "Actif" },
  { name: "Tablette Samsung Galaxy Tab A", sku: "SKU-009", category: "Informatique", stock: 12, price: "150 FCFA", status: "Actif" },
  { name: "Chargeur Anker 20W", sku: "SKU-010", category: "Accessoires", stock: 40, price: "25 FCFA", status: "Actif" },
  { name: "Casque audio Sony WH-1000XM4", sku: "SKU-011", category: "Audio", stock: 20, price: "200 FCFA", status: "Inactif" },
  { name: "Routeur TP-Link AC750", sku: "SKU-012", category: "Réseau", stock: 15, price: "180 FCFA", status: "Actif" },
  { name: "SSD NVMe 1TB", sku: "SKU-013", category: "Stockage", stock: 22, price: "130 FCFA", status: "Actif" },
];

const DEMO_CLIENT_GROUPS = [
  { id: 1, name: "Groupe par défaut", slug: "defaut", status: "Actif" },
  { id: 2, name: "Groupe A", slug: "a", status: "Actif" },
  { id: 3, name: "Groupe B", slug: "b", status: "Inactif" },
  { id: 4, name: "Groupe C", slug: "c", status: "Actif" },
  { id: 5, name: "Groupe VIP", slug: "vip", status: "Actif" },
];

const DEMO_SUPPORT_TICKETS = [
  {
    id: 1,
    subject: "Accès portail client bloqué",
    description: "Le client ne peut plus se connecter depuis hier soir.",
    clientId: 14,
    clientName: "Romuald Wadoukpon",
    status: "Ouvert",
    priority: "Haute",
    assignee: "Support N1",
  },
  {
    id: 2,
    subject: "Facture 1014 — erreur de montant",
    description: "Le total affiché ne correspond pas au devis signé.",
    clientId: 14,
    clientName: "Romuald Wadoukpon",
    status: "En cours",
    priority: "Normale",
    assignee: "Facturation",
  },
  {
    id: 3,
    subject: "Demande de devis Groupe A",
    description: "Besoin d'un devis groupé pour 3 sites.",
    clientId: 1,
    clientName: "Sinotech",
    status: "Ouvert",
    priority: "Normale",
    assignee: "",
  },
  {
    id: 4,
    subject: "Mise à jour coordonnées bancaires",
    description: "Nouveau RIB à enregistrer dans le dossier.",
    clientId: 7,
    clientName: "Clara Brousseau",
    status: "Résolu",
    priority: "Basse",
    assignee: "Support N1",
  },
];

const DEFAULT_COMPANY_ID = 1;
const DEMO_COMPANY_NAME = "K-POLYGONE GROUP";
const DEMO_COMPANY_SLUG = "k-polygone";
const DEMO_MODULES = ["rh", "crm", "factures", "produits", "projets", "finances"];

const SUPER_ADMIN = {
  username: "admin.gie",
  email: "admin.gie@k-polygone.fr",
  role: "super_admin",
  employeeId: null,
  companyId: null,
  fullName: "Super Administrateur GIE",
};

/** Mot de passe super-admin : uniquement via env, jamais en dur dans le dépôt. */
function resolveSuperAdminPassword({ required }) {
  const password = String(process.env.SEED_SUPER_ADMIN_PASSWORD || "").trim();
  if (!password) {
    if (required) {
      throw new Error(
        "SEED_SUPER_ADMIN_PASSWORD manquant : définissez-le dans gie_api/.env (ou l'environnement) pour créer le super-admin.",
      );
    }
    return null;
  }
  return password;
}

async function ensureDemoCompany(db) {
  const existing = await db.one("SELECT id FROM companies WHERE id = ?", [DEFAULT_COMPANY_ID]);

  if (existing) {
    await db.run(
      `UPDATE companies
       SET status = 'active',
           deleted_at = NULL,
           with_quitus = 1,
           name = CASE WHEN name IS NULL OR name = '' OR name = 'Test' THEN ? ELSE name END,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [DEMO_COMPANY_NAME, DEFAULT_COMPANY_ID],
    );
  } else {
    await db.run(
      `INSERT INTO companies (id, name, slug, status, company_type, with_quitus)
       VALUES (?, ?, ?, 'active', 'holding', 1)`,
      [DEFAULT_COMPANY_ID, DEMO_COMPANY_NAME, DEMO_COMPANY_SLUG],
    );
  }

  for (const key of DEMO_MODULES) {
    await db.run(
      `INSERT INTO company_modules (company_id, module_key, enabled)
       VALUES (?, ?, 1)
       ON CONFLICT DO NOTHING`,
      [DEFAULT_COMPANY_ID, key],
    );
  }
  await db.run(`UPDATE company_modules SET enabled = 1 WHERE company_id = ?`, [
    DEFAULT_COMPANY_ID,
  ]);
}

function loadJson(path) {
  const raw = fs.readFileSync(path, "utf8");
  const data = JSON.parse(raw);
  if (!Array.isArray(data)) {
    throw new Error(`${path} must be an array`);
  }
  return data;
}

function loadDocumentsJson(path) {
  const raw = fs.readFileSync(path, "utf8");
  const data = JSON.parse(raw);
  return {
    dossiers: Array.isArray(data.dossiers) ? data.dossiers : [],
    fichiers: Array.isArray(data.fichiers) ? data.fichiers : [],
  };
}

async function seedAll(employes, conges) {
  const deleteConges = "DELETE FROM conges";
  const deleteBulletins = "DELETE FROM bulletins_paie";
  const deleteFichiers = "DELETE FROM document_fichiers";
  const deleteDossiers = "DELETE FROM document_dossiers";
  const deleteDepartements = "DELETE FROM departements";
  const deleteOffres = "DELETE FROM offres_emploi";
  const deletePresences = "DELETE FROM presences";
  const deleteEvaluations = "DELETE FROM evaluations";
  const deleteFactureLignes = "DELETE FROM facture_lignes";
  const deleteFactures = "DELETE FROM factures";
  const deleteCodesPromo = "DELETE FROM codes_promo";
  const deleteEmployes = "DELETE FROM employes";
  const deleteUsers = "DELETE FROM users WHERE role != 'super_admin'";

  const insertEmploye = `
    INSERT INTO employes (
      id, company_id, matricule, full_name, poste, departement, contrat, statut, avatar_url, form_data
    ) VALUES (
      @id, @companyId, @matricule, @fullName, @poste, @departement, @contrat, @statut, @avatarUrl, @formData
    )
  `;

  const insertConge = `
    INSERT INTO conges (
      id, company_id, reference, employe_id, full_name, departement, type_conge,
      date_debut, date_fin, date_debut_label, date_fin_label, nb_jours,
      motif, statut, date_demande, valide_par, commentaire_rh, avatar_url, extra_data
    ) VALUES (
      @id, @companyId, @reference, @employeId, @fullName, @departement, @typeConge,
      @dateDebut, @dateFin, @dateDebutLabel, @dateFinLabel, @nbJours,
      @motif, @statut, @dateDemande, @validePar, @commentaireRh, @avatarUrl, @extraData
    )
  `;

  const insertUser = `
    INSERT INTO users (username, email, password_hash, role, employee_id, company_id, full_name)
    VALUES (@username, @email, @passwordHash, @role, @employeeId, @companyId, @fullName)
  `;

  const users = [
    SUPER_ADMIN,
    {
      username: "admin",
      email: "admin@gie-platform.com",
      password: "admin123",
      role: "company_admin",
      employeeId: null,
      companyId: DEFAULT_COMPANY_ID,
      fullName: "Administrateur Entreprise",
    },
    {
      username: "employe",
      email: "jeanne@gmail.com",
      password: "employe123",
      role: "employee",
      employeeId: 2,
      companyId: DEFAULT_COMPANY_ID,
      fullName: "Jeanne Dubois",
    },
  ];

  await tx(async (db) => {
    await db.run(deleteConges);
    await db.run(deleteBulletins);
    await db.run(deleteFichiers);
    await db.run(deleteDossiers);
    await db.run(deleteDepartements);
    await db.run(deleteOffres);
    await db.run(deletePresences);
    await db.run(deleteEvaluations);
    await db.run(deleteFactureLignes);
    await db.run(deleteFactures);
    await db.run(deleteCodesPromo);
    await db.run(deleteEmployes);
    await db.run("DELETE FROM employee_headcount_peaks");
    await db.run("DELETE FROM employee_quota_alerts");
    await db.run(deleteUsers);

    const superExists = await db.one("SELECT id FROM users WHERE role = 'super_admin' LIMIT 1");
    if (!superExists) {
      const seedPassword = resolveSuperAdminPassword({ required: true });
      await db.run(insertUser, {
        username: SUPER_ADMIN.username,
        email: SUPER_ADMIN.email,
        passwordHash: bcrypt.hashSync(seedPassword, 10),
        role: SUPER_ADMIN.role,
        employeeId: null,
        companyId: null,
        fullName: SUPER_ADMIN.fullName,
      });
    } else {
      // Ne pas écraser un mot de passe déjà changé (ex. via l'UI) sauf si
      // SEED_SUPER_ADMIN_PASSWORD est explicitement fourni pour le reset.
      const seedPassword = resolveSuperAdminPassword({ required: false });
      if (seedPassword) {
        await db.run(
          `UPDATE users
           SET username = ?, email = ?, password_hash = ?, full_name = ?
           WHERE id = ?`,
          [
            SUPER_ADMIN.username,
            SUPER_ADMIN.email,
            bcrypt.hashSync(seedPassword, 10),
            SUPER_ADMIN.fullName,
            superExists.id,
          ],
        );
      } else {
        await db.run(
          `UPDATE users
           SET username = ?, email = ?, full_name = ?
           WHERE id = ?`,
          [SUPER_ADMIN.username, SUPER_ADMIN.email, SUPER_ADMIN.fullName, superExists.id],
        );
      }
    }

    for (const emp of employes) {
      await db.run(insertEmploye, {
        id: emp.id,
        companyId: DEFAULT_COMPANY_ID,
        matricule: emp.matricule,
        fullName: emp.fullName,
        poste: emp.poste || null,
        departement: emp.departement || null,
        contrat: emp.contrat || null,
        statut: emp.statut || null,
        avatarUrl: emp.avatarUrl ?? null,
        formData: emp.formData ? JSON.stringify(emp.formData) : null,
      });
    }

    for (const c of conges) {
      const extra = {};
      if (c.chronologie) extra.chronologie = c.chronologie;
      if (c.justificatif) extra.justificatif = c.justificatif;
      if (c.demiJournee) extra.demiJournee = c.demiJournee;

      await db.run(insertConge, {
        id: c.id,
        companyId: DEFAULT_COMPANY_ID,
        reference: c.reference,
        employeId: c.employeId,
        fullName: c.fullName || null,
        departement: c.departement || null,
        typeConge: c.typeConge,
        dateDebut: c.dateDebut || null,
        dateFin: c.dateFin || null,
        dateDebutLabel: c.dateDebutLabel || null,
        dateFinLabel: c.dateFinLabel || null,
        nbJours: c.nbJours,
        motif: c.motif || null,
        statut: c.statut || "En attente",
        dateDemande: c.dateDemande || null,
        validePar: c.validePar || "—",
        commentaireRh: c.commentaireRh || "",
        avatarUrl: c.avatarUrl ?? null,
        extraData: Object.keys(extra).length ? JSON.stringify(extra) : null,
      });
    }

    for (const user of users.filter((u) => u.role !== "super_admin")) {
      await db.run(insertUser, {
        username: user.username,
        email: user.email,
        passwordHash: bcrypt.hashSync(user.password, 10),
        role: user.role,
        employeeId: user.employeeId,
        companyId: user.companyId,
        fullName: user.fullName,
      });
    }
  });
}

/**
 * Charge les JSON démo et remplit la base (entreprise id=1).
 * N'ouvre/ne ferme pas la connexion : l'appelant gère `initDb` / `closeDb`
 * (sauf exécution CLI directe en bas de fichier).
 */
export async function runSeed({ init = true } = {}) {
  assertDestructiveSeedAllowed("seed");
  if (init) await initDb();
  await tx((db) => ensureDemoCompany(db));

  const employes = loadJson(config.employesJsonPath);
  const conges = loadJson(config.congesJsonPath);
  const documents = loadDocumentsJson(config.documentsJsonPath);
  const departements = loadJson(config.departementsJsonPath);
  const offres = loadJson(config.offresJsonPath);
  const presences = loadJson(config.presencesJsonPath);
  const evaluations = loadJson(config.evaluationsJsonPath);
  const factures = loadJson(config.facturesJsonPath);
  const facturesDetail = JSON.parse(
    fs.readFileSync(config.facturesDetailJsonPath, "utf8"),
  );
  const codesPromo = loadJson(config.codesPromoJsonPath);
  const clients = loadJson(config.clientsJsonPath);
  const projets = loadJson(config.projetsJsonPath);

  await seedAll(employes, conges);
  await replaceCompanyDocuments(DEFAULT_COMPANY_ID, documents);
  await replaceCompanyDepartements(DEFAULT_COMPANY_ID, departements);
  await replaceCompanyOffres(DEFAULT_COMPANY_ID, offres);
  await replaceCompanyPresences(DEFAULT_COMPANY_ID, presences);
  await replaceCompanyEvaluations(DEFAULT_COMPANY_ID, evaluations);
  await replaceCompanyFactures(DEFAULT_COMPANY_ID, factures, facturesDetail);
  await replaceCompanyCodesPromo(DEFAULT_COMPANY_ID, codesPromo);
  await replaceCompanyClientGroups(DEFAULT_COMPANY_ID, DEMO_CLIENT_GROUPS);
  await replaceCompanyClients(DEFAULT_COMPANY_ID, clients);
  await replaceCompanyTickets(DEFAULT_COMPANY_ID, DEMO_SUPPORT_TICKETS);
  await replaceCompanyProjects(DEFAULT_COMPANY_ID, projets);
  await replaceCompanyProduits(DEFAULT_COMPANY_ID, DEMO_PRODUCTS);

  console.log(`Seeded ${employes.length} employés depuis:`);
  console.log(`  ${config.employesJsonPath}`);
  console.log(`Seeded ${conges.length} congés depuis:`);
  console.log(`  ${config.congesJsonPath}`);
  console.log(
    `Seeded ${documents.dossiers.length} dossiers / ${documents.fichiers.length} fichiers RH`,
  );
  console.log(`Seeded ${departements.length} départements depuis:`);
  console.log(`  ${config.departementsJsonPath}`);
  console.log(`Seeded ${offres.length} offres d'emploi depuis:`);
  console.log(`  ${config.offresJsonPath}`);
  console.log(`Seeded ${presences.length} présences depuis:`);
  console.log(`  ${config.presencesJsonPath}`);
  console.log(`Seeded ${evaluations.length} évaluations depuis:`);
  console.log(`  ${config.evaluationsJsonPath}`);
  console.log(`Seeded ${factures.length} factures depuis:`);
  console.log(`  ${config.facturesJsonPath}`);
  console.log(`Seeded ${codesPromo.length} codes promo depuis:`);
  console.log(`  ${config.codesPromoJsonPath}`);
  console.log(`Seeded ${clients.length} clients + ${DEMO_CLIENT_GROUPS.length} groupes CRM`);
  console.log(`  ${config.clientsJsonPath}`);
  console.log(`Seeded ${DEMO_SUPPORT_TICKETS.length} tickets d'assistance CRM`);
  console.log(
    `Seeded ${projets.length} projets (+ tâches) depuis:\n  ${config.projetsJsonPath}`,
  );
  console.log(`Seeded ${DEMO_PRODUCTS.length} produits (démo Quitus)`);
  console.log("");
  console.log("Comptes :");
  console.log(`  /login        → ${SUPER_ADMIN.email} (super_admin)`);
  console.log("  /connexxionn  → admin / admin123 (entreprise)");
  console.log("  /connexxionn  → employe / employe123 (employé)");

  return {
    employes: employes.length,
    clients: clients.length,
    projets: projets.length,
    tickets: DEMO_SUPPORT_TICKETS.length,
  };
}

const isCli =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isCli) {
  try {
    await runSeed();
  } finally {
    await closeDb();
  }
}
