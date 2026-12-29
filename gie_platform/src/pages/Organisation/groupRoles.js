import {
  ACCESS_NONE,
  ACCESS_READ,
  ACCESS_WRITE,
} from "../../constants/platformRoles";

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
  if (catalogue?.pdg) return all;
  if (catalogue?.secondaryAdmin) return all.filter((item) => item.kind !== "secondary_admin");
  if (catalogue?.holdingId) return all.filter((item) => item.kind === "responsable");
  return [];
}

export function needsCountries(kind) {
  return ["country", "regional", "responsable", "functional", "executive"].includes(kind);
}

export function allowsMultipleCountries(kind) {
  return kind === "regional" || kind === "functional" || kind === "executive";
}

export function countrySummary(countries) {
  if (!countries?.length) return "Tout le groupe";
  if (countries.length <= 3) return countries.join(", ");
  return `${countries.slice(0, 2).join(", ")} +${countries.length - 2}`;
}

export function perimeterLabel(user) {
  if (user?.appointmentKind) return countrySummary(user.countries);
  return "Cette entreprise";
}
