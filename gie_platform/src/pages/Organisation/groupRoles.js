import {
  ACCESS_NONE,
  ACCESS_READ,
  ACCESS_WRITE,
} from "../../constants/platformRoles";
import { countryDisplayLabel } from "../../utils/countryFlag";

export const NIVEAUX = [
  { value: ACCESS_NONE, label: "Aucun" },
  { value: ACCESS_READ, label: "Consultation" },
  { value: ACCESS_WRITE, label: "Modification" },
];

export const KIND_HINTS = {
  secondary_admin: "Mêmes droits que le PDG, hors droits sensibles.",
  assistant: "Prépare et agit, surtout sur les documents.",
  executive: "Sans pays : tout le groupe. Avec des pays : ce périmètre.",
  regional: "Plusieurs pays. Crée les responsables de ces pays.",
  country: "Un seul pays. Crée les responsables de ce pays.",
  functional: "Un domaine, sur les pays assignés.",
  responsable: "Fonctions limitées dans le pays où il est créé.",
};

export const KIND_PERIMETERS = {
  secondary_admin: "Tout le groupe",
  assistant: "Tout le groupe",
  executive: "Tout le groupe, ou les pays choisis",
  regional: "Plusieurs pays",
  country: "Un pays",
  functional: "Un domaine, sur les pays assignés",
  responsable: "Un pays",
};

export function permissionsFor(catalogue, kind, domain) {
  if (kind === "functional") {
    return { ...(catalogue?.functionalDefaults?.[domain] || catalogue?.defaults?.functional || {}) };
  }
  return { ...(catalogue?.defaults?.[kind] || {}) };
}

export function groupKindsFor(catalogue) {
  const all = catalogue?.kinds || [];
  if (catalogue?.pdg) return all.filter((item) => item.kind !== "responsable");
  if (catalogue?.secondaryAdmin) {
    return all.filter((item) => item.kind !== "secondary_admin" && item.kind !== "responsable");
  }
  if (catalogue?.holdingId) return all.filter((item) => item.kind === "responsable");
  return [];
}

const GROUP_RANK = {
  secondary_admin: 10,
  assistant: 20,
  executive: 30,
  regional: 40,
  country: 50,
  functional: 60,
  responsable: 80,
};

const LOCAL_RANK = {
  "responsable rh": 90,
  comptable: 100,
  "chef de projet": 110,
  commercial: 120,
  "gestionnaire de stock": 130,
  "assistant rh": 140,
  "support client": 150,
};

/** Rôle de groupe encodé dans la liste unique : kind, et domaine pour un directeur de fonction. */
export function parseGroupRoleKey(roleKey) {
  if (!String(roleKey || "").startsWith("group:")) return null;
  const rest = roleKey.slice(6);
  if (rest.startsWith("functional:")) {
    return { kind: "functional", domain: rest.slice("functional:".length) };
  }
  return { kind: rest, domain: null };
}

export function groupRoleKey(kind, domain) {
  if (kind === "functional" && domain) return `group:functional:${domain}`;
  return `group:${kind}`;
}

/**
 * Choix de rôles d'une famille de comptes, du poste le plus élevé au plus opérationnel.
 * Au siège, le rôle local « Directeur » est retiré : les directions y sont les postes du groupe.
 */
export function orderedRoleChoices({
  roles = [],
  groupKinds = [],
  catalogue,
  canUseLocalRoles,
  keepRoleId,
  hideLocalDirector = false,
} = {}) {
  const items = [];
  for (const item of groupKinds) {
    if (item.kind === "functional") {
      for (const domain of catalogue?.domains || []) {
        items.push({
          key: groupRoleKey("functional", domain.id),
          label: domain.title || `Directeur ${String(domain.label || "").toLowerCase()}`,
          rank: domain.rank || GROUP_RANK.functional,
        });
      }
      continue;
    }
    items.push({
      key: groupRoleKey(item.kind),
      label: item.label,
      rank: GROUP_RANK[item.kind] ?? 70,
    });
  }
  if (canUseLocalRoles) {
    for (const role of roles) {
      const name = String(role.name || "").trim();
      if (
        hideLocalDirector &&
        name.toLowerCase() === "directeur" &&
        String(role.id) !== String(keepRoleId || "")
      ) {
        continue;
      }
      items.push({
        key: `local:${role.id}`,
        label: name,
        rank: LOCAL_RANK[name.toLowerCase()] ?? 200,
      });
    }
  }
  return items.sort((a, b) => a.rank - b.rank || a.label.localeCompare(b.label, "fr"));
}

export function needsCountries(kind) {
  return ["country", "regional", "responsable", "functional", "executive"].includes(kind);
}

export function allowsMultipleCountries(kind) {
  return kind === "regional" || kind === "functional" || kind === "executive";
}

export function countrySummary(countries) {
  if (!countries?.length) return "Tout le groupe";
  const libelles = countries.map(
    (pays) => countryDisplayLabel(pays) || pays,
  );
  if (libelles.length <= 3) return libelles.join(", ");
  return `${libelles.slice(0, 2).join(", ")} +${libelles.length - 2}`;
}

export function perimeterLabel(user, companyName) {
  if (user?.appointmentKind) return countrySummary(user.countries);
  return companyName || "Cette entreprise";
}
