import {
  ACCESS_NONE,
  ACCESS_READ,
  ACCESS_WRITE,
  COMPANY_PERMISSION_KEYS,
} from "./roles.js";

export const APPOINTMENT_SECONDARY_ADMIN = "secondary_admin";
export const APPOINTMENT_ASSISTANT = "assistant";
export const APPOINTMENT_EXECUTIVE = "executive";
export const APPOINTMENT_REGIONAL = "regional";
export const APPOINTMENT_COUNTRY = "country";
export const APPOINTMENT_FUNCTIONAL = "functional";
export const APPOINTMENT_RESPONSABLE = "responsable";

export const APPOINTMENT_KINDS = [
  APPOINTMENT_SECONDARY_ADMIN,
  APPOINTMENT_ASSISTANT,
  APPOINTMENT_EXECUTIVE,
  APPOINTMENT_REGIONAL,
  APPOINTMENT_COUNTRY,
  APPOINTMENT_FUNCTIONAL,
  APPOINTMENT_RESPONSABLE,
];

export const APPOINTMENT_LABELS = {
  [APPOINTMENT_SECONDARY_ADMIN]: "Admin secondaire",
  [APPOINTMENT_ASSISTANT]: "Assistant du PDG",
  [APPOINTMENT_EXECUTIVE]: "Directeur exécutif",
  [APPOINTMENT_REGIONAL]: "Directeur régional",
  [APPOINTMENT_COUNTRY]: "Directeur de pays",
  [APPOINTMENT_FUNCTIONAL]: "Directeur de fonction",
  [APPOINTMENT_RESPONSABLE]: "Responsable",
};

export const FUNCTION_DOMAINS = {
  finance: {
    label: "Financier",
    modules: ["factures", "finances", "statistiques", "rh"],
  },
  operations: {
    label: "Opérations",
    modules: ["rh", "produits", "projets", "statistiques"],
  },
  programs: {
    label: "Programmes",
    modules: ["projets", "administrations", "statistiques"],
  },
  technology: {
    label: "Technologies",
    modules: ["produits", "projets", "statistiques"],
  },
  commercial: {
    label: "Commercial",
    modules: ["crm", "factures", "produits", "statistiques"],
  },
  projects: {
    label: "Projets",
    modules: ["projets", "rh", "statistiques"],
  },
  other: {
    label: "Autre",
    modules: [...COMPANY_PERMISSION_KEYS],
  },
};

/** Droits que seul le PDG du siège peut exercer. */
export const PDG_SENSITIVE_ACTIONS = [
  "secondary_admin",
  "delete_entity",
  "group_offer",
  "transfer_ownership",
];

const all = (level) =>
  Object.fromEntries(COMPANY_PERMISSION_KEYS.map((key) => [key, level]));

const withModules = (modules, level) => {
  const permissions = all(ACCESS_NONE);
  for (const key of modules) {
    if (key in permissions) permissions[key] = level;
  }
  return permissions;
};

/** Permissions par défaut d'une nomination, avant réduction éventuelle. */
export function defaultPermissionsForAppointment(kind, domain = "other") {
  if (
    kind === APPOINTMENT_SECONDARY_ADMIN ||
    kind === APPOINTMENT_EXECUTIVE ||
    kind === APPOINTMENT_REGIONAL ||
    kind === APPOINTMENT_COUNTRY
  ) {
    return all(ACCESS_WRITE);
  }
  if (kind === APPOINTMENT_ASSISTANT) {
    return { ...all(ACCESS_READ), administrations: ACCESS_WRITE };
  }
  if (kind === APPOINTMENT_FUNCTIONAL) {
    const modules = FUNCTION_DOMAINS[domain]?.modules || FUNCTION_DOMAINS.other.modules;
    return withModules(modules, ACCESS_WRITE);
  }
  return all(ACCESS_NONE);
}

export function defaultActionsForAppointment(kind) {
  const full =
    kind === APPOINTMENT_SECONDARY_ADMIN ||
    kind === APPOINTMENT_EXECUTIVE ||
    kind === APPOINTMENT_REGIONAL ||
    kind === APPOINTMENT_COUNTRY;
  return {
    salaires_voir: full || kind === APPOINTMENT_FUNCTIONAL,
    paie_valider: full,
    employes_supprimer: full,
  };
}

export function appointmentOpensGroupView(kind, countries, companyIds) {
  if (kind === APPOINTMENT_SECONDARY_ADMIN || kind === APPOINTMENT_ASSISTANT) return true;
  if (kind === APPOINTMENT_EXECUTIVE) return true;
  if (kind === APPOINTMENT_REGIONAL || kind === APPOINTMENT_COUNTRY) return true;
  if (kind === APPOINTMENT_FUNCTIONAL) {
    return (countries?.length || 0) > 0 || (companyIds?.length || 0) > 1;
  }
  return false;
}
