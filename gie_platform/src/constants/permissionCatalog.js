import {
  ACCESS_NONE,
  ACCESS_READ,
  ACCESS_WRITE,
} from "./platformRoles";

export const PERMISSION_ACTION_LABELS = {
  consulter: "Consulter",
  creer: "Créer",
  modifier: "Modifier",
  supprimer: "Supprimer",
  gerer: "Gérer",
  valider: "Valider",
  rejeter: "Rejeter",
};

export const PERMISSION_ACTIONS = Object.keys(PERMISSION_ACTION_LABELS);

const VIEW = ["consulter"];
const CRUD = ["consulter", "creer", "modifier", "supprimer"];
const MANAGE = ["consulter", "creer", "modifier", "supprimer", "gerer"];
const FLOW = ["consulter", "modifier", "valider", "rejeter"];
const EDIT = ["consulter", "modifier"];

const MUTATING = new Set(["creer", "modifier", "supprimer", "gerer", "valider", "rejeter"]);

function sub(key, label, actions) {
  return { key, label, actions };
}

/**
 * Catalogue affiché dans le dictionnaire et coché dans l'éditeur de rôles.
 * `accessKey` est la clé de module déjà utilisée par l'accès entreprise.
 */
export const PERMISSION_CATALOG = [
  {
    key: "factures",
    accessKey: "factures",
    label: "Facturation",
    description: "Factures, codes promo, abonnements et notes de crédit.",
    submodules: [
      sub("factures", "Factures", ["consulter", "creer", "modifier", "supprimer", "valider"]),
      sub("nouvelle", "Nouvelle facture", ["consulter", "creer"]),
      sub("gerer", "Gérer les factures", ["consulter", "modifier", "supprimer", "valider"]),
      sub("codes-promo", "Codes promotionnels", CRUD),
      sub("abonnement", "Abonnement", EDIT),
      sub("note-credit", "Notes de crédit", ["consulter", "creer", "modifier", "supprimer", "valider"]),
    ],
  },
  {
    key: "produits",
    accessKey: "produits",
    label: "Gestion produits",
    description: "Catalogue, stocks, entrepôts et fournisseurs.",
    submodules: [
      sub("produits", "Produits", CRUD),
      sub("transferts", "Transferts", ["consulter", "creer", "modifier", "valider"]),
      sub("categories", "Catégories", CRUD),
      sub("entrepots", "Entrepôts", MANAGE),
      sub("bons-de-commande", "Bons de commande", ["consulter", "creer", "modifier", "supprimer", "valider"]),
      sub("rendement", "Rendement", VIEW),
      sub("fournisseurs", "Fournisseurs", CRUD),
      sub("etiquettes", "Étiquettes", ["consulter", "creer", "modifier"]),
    ],
  },
  {
    key: "crm",
    accessKey: "crm",
    label: "CRM",
    description: "Clients, groupes et tickets d'assistance.",
    submodules: [
      sub("nouveau-client", "Nouveau client", ["consulter", "creer"]),
      sub("clients", "Gérer les clients", ["consulter", "modifier", "supprimer"]),
      sub("groupes", "Groupes de clients", CRUD),
      sub("tickets", "Tickets d'assistance", ["consulter", "modifier", "gerer", "valider", "rejeter"]),
    ],
  },
  {
    key: "projets",
    accessKey: "projets",
    label: "Gestion projets",
    description: "Projets, tâches et suivi d'équipe.",
    submodules: [sub("projets", "Projets", MANAGE)],
  },
  {
    key: "finances",
    accessKey: "finances",
    label: "Gestion financière",
    description: "Comptabilité, clients, fournisseurs et états.",
    submodules: [
      sub("tableau-de-bord", "Tableau de bord", VIEW),
      sub("clients", "Clients", EDIT),
      sub("fournisseurs", "Fournisseurs", EDIT),
      sub("etats", "États", VIEW),
    ],
  },
  {
    key: "statistiques",
    accessKey: "statistiques",
    label: "Statistiques",
    description: "Indicateurs et rapports de l'entreprise.",
    submodules: [sub("statistiques", "Statistiques", VIEW)],
  },
  {
    key: "administrations",
    accessKey: "administrations",
    label: "Administrations",
    description: "Partenaires, contrats, agendas et documents internes.",
    submodules: [
      sub("clients-partenaires", "Clients et partenaires", CRUD),
      sub("gestion-contrats", "Gestion des contrats", MANAGE),
      sub("agendas-rendez-vous", "Agendas et rendez-vous", CRUD),
      sub("documents-internes", "Documents internes", ["consulter", "creer", "modifier", "supprimer"]),
    ],
  },
  {
    key: "rh",
    accessKey: "rh",
    label: "Ressources Humaines",
    description: "Personnel, paie, congés et documents RH.",
    submodules: [
      sub("tableau-de-bord", "Tableau de bord RH", VIEW),
      sub("vue-groupe", "Vue groupe", VIEW),
      sub("employes", "Employés", CRUD),
      sub("departements", "Départements", CRUD),
      sub("paie", "Paie", FLOW),
      sub("presences", "Présences", EDIT),
      sub("conges", "Congés", FLOW),
      sub("recrutement", "Recrutement", ["consulter", "creer", "modifier", "supprimer", "valider", "rejeter"]),
      sub("documents-rh", "Documents RH", ["consulter", "creer", "supprimer"]),
      sub("performances", "Performances", EDIT),
      sub("developpement", "Développement", EDIT),
    ],
  },
  {
    key: "impots",
    accessKey: "rh",
    label: "Impôts",
    description: "Charges sociales, déclarations et échéancier. L'accès suit le module RH.",
    submodules: [
      sub("impots-tableau", "Tableau de bord fiscal", VIEW),
      sub("charges-sociales", "Charges sociales", VIEW),
      sub("impots-salaires", "Impôts sur salaires", VIEW),
      sub("taxes-ventes", "Taxes sur les ventes", EDIT),
      sub("autres-impots", "Autres impôts et taxes", EDIT),
      sub("declarations", "Déclarations", ["consulter", "modifier", "valider"]),
      sub("impots-paiements", "Paiements", ["consulter", "modifier", "valider"]),
      sub("echeancier", "Échéancier", VIEW),
    ],
  },
  {
    key: "parametres",
    accessKey: "parametres",
    label: "Paramètres",
    description: "Fiche entreprise, configurations et apparence.",
    submodules: [
      sub("entreprise", "Entreprise", EDIT),
      sub("configurations-produits", "Configurations produits", EDIT),
      sub("configurations-paiements", "Configurations paiements", EDIT),
      sub("configurations-fiscales", "Configurations fiscales", EDIT),
      sub("apparence", "Apparence", EDIT),
    ],
  },
];

export function grantKey(accessKey, subKey) {
  return `${accessKey}.${subKey}`;
}

export function catalogForModules(modules) {
  const enabled = new Set(modules || []);
  return PERMISSION_CATALOG.filter((card) => enabled.has(card.accessKey));
}

/** Catalogue d'une entreprise : une filiale n'a pas de « Vue groupe ». */
export function catalogForCompany(modules, { groupView = true } = {}) {
  const cards = catalogForModules(modules);
  if (groupView) return cards;
  return cards.map((card) => ({
    ...card,
    submodules: card.submodules.filter((submodule) => submodule.key !== "vue-groupe"),
  }));
}

/** Un module que le dictionnaire enregistré ne couvre pas garde toutes ses actions. */
export function completeCatalog(overrides, coveredModules) {
  if (!overrides || !Array.isArray(coveredModules)) return overrides;
  const covered = new Set(coveredModules);
  const rest = catalogSelection(
    PERMISSION_CATALOG.filter((card) => !covered.has(card.accessKey)),
    null,
  );
  return { ...rest, ...overrides };
}

/** Catalogue complet, cases cochées = actions encore proposées dans les rôles. */
export function catalogSelection(cards, overrides) {
  const selection = {};
  for (const card of cards || []) {
    for (const submodule of card.submodules) {
      const key = grantKey(card.accessKey, submodule.key);
      const allowed = overrides ? overrides[key] || [] : submodule.actions;
      selection[key] = submodule.actions.filter((action) => allowed.includes(action));
    }
  }
  return selection;
}

export function applyCatalogOverrides(cards, overrides) {
  if (!overrides) return cards;
  return (cards || [])
    .map((card) => ({
      ...card,
      submodules: card.submodules
        .map((submodule) => {
          const allowed = overrides[grantKey(card.accessKey, submodule.key)] || [];
          return {
            ...submodule,
            actions: submodule.actions.filter((action) => allowed.includes(action)),
          };
        })
        .filter((submodule) => submodule.actions.length > 0),
    }))
    .filter((card) => card.submodules.length > 0);
}

export function filterGrantsToCatalog(grants, cards) {
  const allowed = catalogSelection(cards, null);
  const next = {};
  for (const [key, actions] of Object.entries(normalizeGrants(grants))) {
    const kept = (allowed[key] || []).filter((action) => actions.includes(action));
    if (kept.length) next[key] = kept;
  }
  return next;
}

export function toggleCatalogAction(selection, accessKey, submodule, action, checked) {
  const key = grantKey(accessKey, submodule.key);
  const next = new Set(selection[key] || []);
  if (checked) next.add(action);
  else next.delete(action);
  return {
    ...selection,
    [key]: submodule.actions.filter((item) => next.has(item)),
  };
}

export function findSubmodule(accessKey, subKey) {
  for (const card of PERMISSION_CATALOG) {
    if (card.accessKey !== accessKey) continue;
    const found = card.submodules.find((item) => item.key === subKey);
    if (found) return found;
  }
  return null;
}

export function normalizeGrants(raw) {
  const source = raw && typeof raw === "object" ? raw : {};
  const grants = {};
  for (const [key, value] of Object.entries(source)) {
    const [accessKey, subKey] = String(key).split(".");
    const submodule = findSubmodule(accessKey, subKey);
    if (!submodule || !Array.isArray(value)) continue;
    const actions = submodule.actions.filter((action) => value.includes(action));
    if (actions.length) grants[key] = actions;
  }
  return grants;
}

export function toggleGrant(grants, accessKey, submodule, action, checked) {
  const key = grantKey(accessKey, submodule.key);
  const next = new Set(grants[key] || []);
  if (checked) {
    next.add(action);
    if (action !== "consulter" && submodule.actions.includes("consulter")) {
      next.add("consulter");
    }
  } else if (action === "consulter") {
    next.clear();
  } else {
    next.delete(action);
  }
  const copy = { ...grants };
  const ordered = submodule.actions.filter((item) => next.has(item));
  if (ordered.length) copy[key] = ordered;
  else delete copy[key];
  return copy;
}

export function deriveAccessFromGrants(grants) {
  const permissions = {};
  const normalized = normalizeGrants(grants);
  for (const [key, actions] of Object.entries(normalized)) {
    const accessKey = key.split(".")[0];
    const mutating = actions.some((action) => MUTATING.has(action));
    if (mutating) permissions[accessKey] = ACCESS_WRITE;
    else if (permissions[accessKey] !== ACCESS_WRITE) permissions[accessKey] = ACCESS_READ;
  }
  const paie = normalized["rh.paie"] || [];
  const charges = normalized["rh.charges-sociales"] || [];
  const salaires = normalized["rh.impots-salaires"] || [];
  const employes = normalized["rh.employes"] || [];
  return {
    permissions,
    actions: {
      salaires_voir: paie.length > 0 || charges.length > 0 || salaires.length > 0,
      paie_valider: paie.includes("valider"),
      employes_supprimer: employes.includes("supprimer"),
    },
    grants: normalized,
  };
}

function actionsForLegacy(submodule, level, actions) {
  if (level === ACCESS_NONE) return [];
  if (level === ACCESS_READ) {
    return submodule.actions.includes("consulter") ? ["consulter"] : [];
  }
  let allowed = [...submodule.actions];
  if (submodule.key === "paie" || submodule.key === "charges-sociales" || submodule.key === "impots-salaires") {
    if (!actions?.salaires_voir) return [];
  }
  if (submodule.key === "paie" && !actions?.paie_valider) {
    allowed = allowed.filter((action) => action !== "valider" && action !== "rejeter");
  }
  if (submodule.key === "employes" && !actions?.employes_supprimer) {
    allowed = allowed.filter((action) => action !== "supprimer");
  }
  return allowed;
}

/** Anciens rôles : un niveau par module devient des cases sur chaque sous-module. */
export function expandLegacyRole(role, modules) {
  if (role?.grants && Object.keys(role.grants).length) {
    return normalizeGrants(role.grants);
  }
  const grants = {};
  for (const card of catalogForModules(modules)) {
    const level = role?.permissions?.[card.accessKey] || ACCESS_NONE;
    for (const submodule of card.submodules) {
      const actions = actionsForLegacy(submodule, level, role?.actions);
      if (actions.length) grants[grantKey(card.accessKey, submodule.key)] = actions;
    }
  }
  return grants;
}

export function countGrantedActions(grants) {
  return Object.values(normalizeGrants(grants)).reduce((sum, actions) => sum + actions.length, 0);
}
