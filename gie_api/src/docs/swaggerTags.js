/**
 * Tags OpenAPI — nom du module uniquement (le rôle est affiché en titre de section).
 */

export const SWAGGER_ROLES = {
  commun: "COMMUN",
  superAdmin: "SUPER-ADMIN",
  rh: "RH",
  employee: "EMPLOYÉ",
};

export const SWAGGER_TAGS = {
  health: "Santé",
  auth: "Authentification",
  inscription: "Inscription",
  adminEntreprises: "Entreprises",
  adminDemandes: "Demandes",
  adminComptes: "Comptes",
  adminModules: "Modules",
  adminUtilisateursGie: "Utilisateurs GIE",
  adminJournal: "Journal d'activité",
  adminParametres: "Paramètres plateforme",
  rhEmployes: "Employés",
  rhDepartements: "Départements",
  rhConges: "Congés",
  rhPaie: "Paie",
  rhImpots: "Impôts",
  rhParametres: "Paramètres entreprise",
  rhFactures: "Factures",
  rhCrm: "CRM",
  rhProduits: "Produits",
  rhFinance: "Finance",
  rhProjets: "Projets",
  rhDocuments: "Documents RH",
  rhGroupe: "Groupe",
  empProfil: "Profil",
  empConges: "Mes congés",
  empBulletins: "Bulletins",
  empFormations: "Formations",
  quitus: "Quitus",
};

/** Mapping module → rôle (pour les bandeaux Swagger UI). */
export const TAG_ROLE_MAP = Object.fromEntries([
  ...[SWAGGER_TAGS.health, SWAGGER_TAGS.auth, SWAGGER_TAGS.inscription].map(
    (t) => [t, SWAGGER_ROLES.commun],
  ),
  ...[
    SWAGGER_TAGS.adminEntreprises,
    SWAGGER_TAGS.adminDemandes,
    SWAGGER_TAGS.adminComptes,
    SWAGGER_TAGS.adminModules,
    SWAGGER_TAGS.adminUtilisateursGie,
    SWAGGER_TAGS.adminJournal,
    SWAGGER_TAGS.adminParametres,
  ].map((t) => [t, SWAGGER_ROLES.superAdmin]),
  ...[
    SWAGGER_TAGS.rhEmployes,
    SWAGGER_TAGS.rhDepartements,
    SWAGGER_TAGS.rhConges,
    SWAGGER_TAGS.rhPaie,
    SWAGGER_TAGS.rhImpots,
    SWAGGER_TAGS.rhParametres,
    SWAGGER_TAGS.rhFactures,
    SWAGGER_TAGS.rhCrm,
    SWAGGER_TAGS.rhProduits,
    SWAGGER_TAGS.rhFinance,
    SWAGGER_TAGS.rhProjets,
    SWAGGER_TAGS.rhDocuments,
    SWAGGER_TAGS.rhGroupe,
    SWAGGER_TAGS.quitus,
  ].map((t) => [t, SWAGGER_ROLES.rh]),
  ...[
    SWAGGER_TAGS.empProfil,
    SWAGGER_TAGS.empConges,
    SWAGGER_TAGS.empBulletins,
    SWAGGER_TAGS.empFormations,
  ].map((t) => [t, SWAGGER_ROLES.employee]),
]);

export const SWAGGER_TAG_DEFINITIONS = [
  { name: SWAGGER_TAGS.health, description: "Disponibilité du serveur" },
  { name: SWAGGER_TAGS.auth, description: "Connexion JWT" },
  {
    name: SWAGGER_TAGS.inscription,
    description: "Demandes publiques d'inscription ou de démonstration",
  },
  { name: SWAGGER_TAGS.adminEntreprises, description: "Gestion des entreprises clientes" },
  {
    name: SWAGGER_TAGS.adminDemandes,
    description: "Examen des dossiers d'inscription soumis depuis la vitrine",
  },
  { name: SWAGGER_TAGS.adminComptes, description: "Comptes admin et RH" },
  { name: SWAGGER_TAGS.adminModules, description: "Modules activés" },
  { name: SWAGGER_TAGS.adminUtilisateursGie, description: "Comptes super-admin GIE" },
  { name: SWAGGER_TAGS.adminJournal, description: "Historique plateforme" },
  { name: SWAGGER_TAGS.adminParametres, description: "Configuration globale" },
  { name: SWAGGER_TAGS.rhEmployes, description: "Fiches employés" },
  { name: SWAGGER_TAGS.rhDepartements, description: "Organisation interne" },
  { name: SWAGGER_TAGS.rhConges, description: "Demandes et validation" },
  { name: SWAGGER_TAGS.rhPaie, description: "Bulletins de paie et génération" },
  {
    name: SWAGGER_TAGS.rhImpots,
    description: "Charges patronales, retenues salariales, déclarations (indépendant du pays)",
  },
  { name: SWAGGER_TAGS.rhParametres, description: "Paramètres entreprise" },
  { name: SWAGGER_TAGS.rhFactures, description: "Factures et codes promo" },
  { name: SWAGGER_TAGS.rhCrm, description: "Clients, groupes et entrepôts" },
  {
    name: SWAGGER_TAGS.rhProduits,
    description: "Catalogue produits (module réservé à l'offre GIE + Quitus)",
  },
  {
    name: SWAGGER_TAGS.rhFinance,
    description:
      "Finance entreprise via Quitus lié (module réservé à l'offre GIE + Quitus)",
  },
  { name: SWAGGER_TAGS.rhProjets, description: "Projets et tâches" },
  { name: SWAGGER_TAGS.rhDocuments, description: "Dossiers et fichiers internes" },
  { name: SWAGGER_TAGS.rhGroupe, description: "Siège et filiales" },
  {
    name: SWAGGER_TAGS.quitus,
    description: "Résumé comptable Quitus (lecture seule, compte technique serveur)",
  },
  { name: SWAGGER_TAGS.empProfil, description: "Ma fiche personnelle" },
  { name: SWAGGER_TAGS.empConges, description: "Mes demandes de congé" },
  { name: SWAGGER_TAGS.empBulletins, description: "Mes bulletins de paie" },
  { name: SWAGGER_TAGS.empFormations, description: "À venir" },
];

export const SWAGGER_TAG_GROUPS = [
  {
    name: SWAGGER_ROLES.commun,
    tags: [SWAGGER_TAGS.health, SWAGGER_TAGS.auth, SWAGGER_TAGS.inscription],
  },
  {
    name: SWAGGER_ROLES.superAdmin,
    tags: [
      SWAGGER_TAGS.adminEntreprises,
      SWAGGER_TAGS.adminDemandes,
      SWAGGER_TAGS.adminComptes,
      SWAGGER_TAGS.adminModules,
      SWAGGER_TAGS.adminUtilisateursGie,
      SWAGGER_TAGS.adminJournal,
      SWAGGER_TAGS.adminParametres,
    ],
  },
  {
    name: SWAGGER_ROLES.rh,
    tags: [
      SWAGGER_TAGS.rhEmployes,
      SWAGGER_TAGS.rhDepartements,
      SWAGGER_TAGS.rhConges,
      SWAGGER_TAGS.rhPaie,
      SWAGGER_TAGS.rhImpots,
      SWAGGER_TAGS.rhParametres,
      SWAGGER_TAGS.rhFactures,
      SWAGGER_TAGS.rhCrm,
      SWAGGER_TAGS.rhProduits,
      SWAGGER_TAGS.rhFinance,
      SWAGGER_TAGS.rhProjets,
      SWAGGER_TAGS.rhDocuments,
      SWAGGER_TAGS.rhGroupe,
      SWAGGER_TAGS.quitus,
    ],
  },
  {
    name: SWAGGER_ROLES.employee,
    tags: [
      SWAGGER_TAGS.empProfil,
      SWAGGER_TAGS.empConges,
      SWAGGER_TAGS.empBulletins,
      SWAGGER_TAGS.empFormations,
    ],
  },
];
