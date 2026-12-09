/**
 * Matrice globale des permissions — vue métier par rôle.
 * Complète la doc OpenAPI (vue opérationnelle des endpoints).
 */

export const PERMISSION_ROLES = ["super_admin", "rh", "employee"];

export const PERMISSION_ROLE_LABELS = {
  super_admin: "Super-Admin",
  rh: "RH",
  employee: "Employé",
};

/** @typedef {'yes'|'no'|'partial'} PermissionLevel */

/**
 * @type {Array<{
 *   id: string,
 *   feature: string,
 *   super_admin: PermissionLevel,
 *   rh: PermissionLevel,
 *   employee: PermissionLevel,
 *   note?: string,
 * }>}
 */
export const PERMISSIONS_MATRIX = [
  {
    id: "manage_companies",
    feature: "Gérer les entreprises",
    super_admin: "yes",
    rh: "no",
    employee: "no",
  },
  {
    id: "review_applications",
    feature: "Examiner les demandes d'inscription",
    super_admin: "yes",
    rh: "no",
    employee: "no",
  },
  {
    id: "manage_rh_accounts",
    feature: "Gérer les comptes RH",
    super_admin: "yes",
    rh: "no",
    employee: "no",
  },
  {
    id: "view_all_employees",
    feature: "Voir tous les employés",
    super_admin: "yes",
    rh: "yes",
    employee: "no",
  },
  {
    id: "create_employee",
    feature: "Créer un employé",
    super_admin: "yes",
    rh: "yes",
    employee: "no",
  },
  {
    id: "update_employee",
    feature: "Modifier un employé",
    super_admin: "yes",
    rh: "yes",
    employee: "no",
  },
  {
    id: "view_own_profile",
    feature: "Voir son profil",
    super_admin: "yes",
    rh: "yes",
    employee: "yes",
  },
  {
    id: "request_leave",
    feature: "Demander un congé",
    super_admin: "no",
    rh: "no",
    employee: "yes",
    note: "Le RH peut saisir une demande pour un employé via le back-office.",
  },
  {
    id: "approve_leave",
    feature: "Approuver un congé",
    super_admin: "no",
    rh: "yes",
    employee: "no",
  },
  {
    id: "manage_rh_departements",
    feature: "Gérer les départements",
    super_admin: "no",
    rh: "yes",
    employee: "no",
  },
  {
    id: "manage_rh_documents",
    feature: "Gérer les documents RH",
    super_admin: "no",
    rh: "yes",
    employee: "no",
  },
  {
    id: "manage_factures",
    feature: "Gérer les factures",
    super_admin: "no",
    rh: "yes",
    employee: "no",
    note: "Réservé à l'offre GIE + Quitus.",
  },
  {
    id: "manage_produits",
    feature: "Gérer les produits",
    super_admin: "no",
    rh: "yes",
    employee: "no",
    note: "Réservé à l'offre GIE + Quitus.",
  },
  {
    id: "view_finances",
    feature: "Consulter la finance (Quitus)",
    super_admin: "partial",
    rh: "yes",
    employee: "no",
    note: "Réservé à l'offre GIE + Quitus. Super-admin : vue agrégée / contrôle.",
  },
  {
    id: "view_own_trainings",
    feature: "Voir ses formations",
    super_admin: "no",
    rh: "yes",
    employee: "yes",
    note: "Endpoints formations à venir.",
  },
  {
    id: "manage_trainings",
    feature: "Gérer les formations",
    super_admin: "yes",
    rh: "yes",
    employee: "no",
    note: "Endpoints formations à venir.",
  },
  {
    id: "view_logs",
    feature: "Consulter les logs",
    super_admin: "yes",
    rh: "partial",
    employee: "no",
    note: "RH : selon droits / périmètre entreprise (à préciser).",
  },
];

const SYMBOL = { yes: "✅", no: "❌", partial: "Selon droits" };

export function formatPermissionCell(level) {
  return SYMBOL[level] ?? level;
}

export function getPermissionsMatrixResponse() {
  return {
    description:
      "Matrice globale des droits par rôle. Les sections Swagger détaillent les endpoints correspondants.",
    roles: PERMISSION_ROLES.map((key) => ({
      key,
      label: PERMISSION_ROLE_LABELS[key],
    })),
    matrix: PERMISSIONS_MATRIX.map((row) => ({
      ...row,
      cells: {
        super_admin: formatPermissionCell(row.super_admin),
        rh: formatPermissionCell(row.rh),
        employee: formatPermissionCell(row.employee),
      },
    })),
  };
}

export function buildPermissionsMatrixMarkdown() {
  const header =
    "| Fonctionnalité | Super-Admin | RH | Employé |\n|---|---|---|---|";
  const rows = PERMISSIONS_MATRIX.map(
    (r) =>
      `| ${r.feature} | ${formatPermissionCell(r.super_admin)} | ${formatPermissionCell(r.rh)} | ${formatPermissionCell(r.employee)} |`,
  );
  return `${header}\n${rows.join("\n")}`;
}
