/**
 * Complète le seed pour une base de DÉMONSTRATION (présentation commerciale) :
 * entreprise de démo au Bénin, salaires fictifs pour les employés qui n'en ont pas,
 * modèle fiscal Bénin enregistré, bulletins payés des deux derniers mois et
 * bulletins « En attente » du mois en cours, factures émises et reçues de ces
 * mêmes mois (pour un chiffre d'affaires et un bénéfice cohérents au tableau de bord).
 *
 *   npm run demo:reset
 *   # ou : npm run seed && npm run demo:prepare
 *
 * Jamais sur la base de production : le seed efface les données de l'entreprise.
 */
import path from "path";
import { fileURLToPath } from "url";
import { closeDb, initDb, many, one, run } from "../src/db/client.js";
import { assertDestructiveSeedAllowed } from "../src/utils/destructiveSeedGuard.js";
import { createFacture } from "../src/services/facturesService.js";
import { getFiscalSettings, saveFiscalSettings } from "../src/services/fiscalConfigService.js";
import { generateBulletinsForMonth } from "../src/services/paieService.js";
import { importFacturesRecues } from "../src/services/tvaControlService.js";

const DEMO_COMPANY_ID = 1;
const DEMO_COUNTRY = "Bénin";

const TRANSPORT = { type: "indemnite", libelle: "Indemnité de transport", montant: 25000, soumis: false };
const RESPONSABILITE = { type: "prime", libelle: "Prime de responsabilité", montant: 60000, soumis: true };

/** Rémunérations fictives (FCFA) des employés de démo qui n'ont pas de salaire de base. */
const DEMO_REMUNERATIONS = {
  Comptable: { salaireBase: 420000, elements: [TRANSPORT] },
  "UX Designer": { salaireBase: 480000, elements: [TRANSPORT] },
  "Responsable RH": { salaireBase: 750000, elements: [RESPONSABILITE, TRANSPORT] },
  "Développeur full-stack": { salaireBase: 650000, elements: [TRANSPORT] },
  "Chargée de communication": { salaireBase: 380000, elements: [TRANSPORT] },
  "Technicien maintenance": { salaireBase: 300000, elements: [TRANSPORT] },
  "Assistante de direction": { salaireBase: 350000, elements: [TRANSPORT] },
  "Commercial terrain": { salaireBase: 320000, elements: [{ ...TRANSPORT, montant: 40000 }] },
  "Contrôleur de gestion": { salaireBase: 600000, elements: [TRANSPORT] },
  "Stagiaire juridique": { salaireBase: 120000, elements: [] },
  "Chef comptable": { salaireBase: 820000, elements: [RESPONSABILITE, TRANSPORT] },
  "Data analyst": { salaireBase: 560000, elements: [TRANSPORT] },
};
const DEFAULT_REMUNERATION = { salaireBase: 350000, elements: [TRANSPORT] };

async function fillMissingSalaries(companyId) {
  const employes = await many(
    "SELECT id, poste, form_data FROM employes WHERE company_id = ? AND deleted_at IS NULL",
    [companyId],
  );
  let filled = 0;
  for (const emp of employes) {
    const formData = emp.form_data ? JSON.parse(emp.form_data) : {};
    if (Number(formData.financier?.salaireBase) > 0) continue;
    const { salaireBase, elements } = DEMO_REMUNERATIONS[emp.poste] || DEFAULT_REMUNERATION;
    formData.financier = {
      devise: "FCFA",
      modePaiement: "Virement bancaire",
      ...formData.financier,
      salaireBase: String(salaireBase),
      elementsRemuneration: elements,
    };
    await run("UPDATE employes SET form_data = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", [
      JSON.stringify(formData),
      emp.id,
    ]);
    filled += 1;
  }
  return filled;
}

/** Ventes mensuelles fictives (HT, TVA 18 %) : de quoi couvrir la masse salariale de démo. */
const DEMO_VENTES = [
  {
    jour: 3,
    client: "Atlantique Logistique SARL",
    lignes: [
      ["Licence plateforme GIE (mensuelle)", 1, 2500000],
      ["Accompagnement RH et paie (jours)", 10, 300000],
    ],
  },
  {
    jour: 8,
    client: "Hôtel Les Cocotiers",
    lignes: [
      ["Paramétrage facturation et CRM", 1, 1800000],
      ["Formation des utilisateurs (jours)", 4, 425000],
    ],
  },
  {
    jour: 12,
    client: "Coopérative AgroSud",
    lignes: [["Audit et conseil organisationnel (jours)", 5, 400000]],
  },
];

/** Charges mensuelles fictives (TTC) saisies comme factures reçues. */
const DEMO_ACHATS = [
  { jour: 2, emetteur: "SCI Les Palmiers", libelle: "LOY", montant: 1200000, tva: 0 },
  { jour: 10, emetteur: "Énergie & Eau du Littoral", libelle: "ELEC", montant: 180000, tva: 27458 },
  { jour: 11, emetteur: "FibreNet Bénin", libelle: "NET", montant: 120000, tva: 18305 },
];

function demoDate(jour, mois, annee, now = new Date()) {
  const isCurrentMonth = mois === now.getMonth() + 1 && annee === now.getFullYear();
  const day = isCurrentMonth ? Math.min(jour, now.getDate()) : jour;
  return `${String(day).padStart(2, "0")}-${String(mois).padStart(2, "0")}-${annee}`;
}

/** Factures émises et reçues des mois de paie de démo ; déjà présentes → ignorées. */
async function addDemoInvoices(companyId, months) {
  let ventes = 0;
  const achats = [];
  for (const { mois, annee, statut } of months) {
    for (const [index, vente] of DEMO_VENTES.entries()) {
      const date = demoDate(vente.jour, mois, annee);
      const exists = await one(
        "SELECT id FROM factures WHERE company_id = ? AND client = ? AND date = ? AND deleted_at IS NULL",
        [companyId, vente.client, date],
      );
      if (exists) continue;
      await createFacture(companyId, {
        client: vente.client,
        date,
        devise: "XOF",
        statut: statut === "Payé" || index === 0 ? "Payé" : "En attente",
        lignes: vente.lignes.map(([nom, quantite, prixUnitaire]) => ({
          nom,
          quantite: String(quantite),
          prixUnitaire: String(prixUnitaire),
          tva: "18",
        })),
      });
      ventes += 1;
    }
    for (const achat of DEMO_ACHATS) {
      achats.push({
        date: demoDate(achat.jour, mois, annee),
        emetteur: achat.emetteur,
        numero: `${achat.libelle}-${annee}${String(mois).padStart(2, "0")}`,
        montant: achat.montant,
        tva: achat.tva,
        devise: "XOF",
      });
    }
  }
  const { imported } = await importFacturesRecues(companyId, achats);
  return { ventes, achats: imported };
}

function previousMonths(count, from = new Date()) {
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(from.getFullYear(), from.getMonth() - count + index, 1);
    return { mois: date.getMonth() + 1, annee: date.getFullYear() };
  });
}

/**
 * Enrichit la base démo (paie, fiscalité Bénin, factures CA).
 * Prérequis : `runSeed()` déjà exécuté. L'appelant gère `initDb` / `closeDb`
 * sauf exécution CLI directe.
 */
export async function runDemoPrepare({ init = true } = {}) {
  assertDestructiveSeedAllowed("demo:prepare");
  if (init) await initDb();
  await run("UPDATE companies SET country = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", [
    DEMO_COUNTRY,
    DEMO_COMPANY_ID,
  ]);

  console.log(`Salaires de démo renseignés : ${await fillMissingSalaries(DEMO_COMPANY_ID)} employé(s)`);

  const { config } = await getFiscalSettings(DEMO_COMPANY_ID);
  const saved = await saveFiscalSettings(DEMO_COMPANY_ID, config);
  console.log(
    `Configuration fiscale ${saved.config.general.pays} : ${saved.config.cotisations.map((c) => c.nom).join(", ")}`,
  );

  const months = [
    ...previousMonths(2).map((month) => ({ ...month, statut: "Payé" })),
    { mois: new Date().getMonth() + 1, annee: new Date().getFullYear(), statut: "En attente" },
  ];
  for (const { mois, annee, statut } of months) {
    const { generated, skipped } = await generateBulletinsForMonth(DEMO_COMPANY_ID, mois, annee, {
      defaultStatut: statut,
    });
    console.log(
      `Bulletins ${String(mois).padStart(2, "0")}/${annee} : ${generated.length} générés, ${skipped.length} ignorés`,
    );
  }

  const { ventes, achats } = await addDemoInvoices(DEMO_COMPANY_ID, months);
  console.log(`Factures de démo : ${ventes} émise(s), ${achats} reçue(s) ajoutées`);
  return { ventes, achats };
}

const isCli =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isCli) {
  try {
    await runDemoPrepare();
  } finally {
    await closeDb();
  }
}
