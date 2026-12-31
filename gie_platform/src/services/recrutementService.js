import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";
import { operationalScopeHeaders } from "./subsidiaryContext";

const OFFRES_URL = "/data/offres-emploi.json";
const STORAGE_KEY = "gie_rh_offres_created";

export const TYPES_CONTRAT = ["CDI", "CDD", "Stage", "Alternance", "Freelance"];
export const TELETRAVAIL_OPTIONS = ["Non", "Oui", "Hybride"];
export const PAYS_OPTIONS = [
  "Bénin",
  "Togo",
  "Niger",
  "Burkina Faso",
  "Côte d'Ivoire",
  "Sénégal",
];

export const VILLES_BY_PAYS = {
  Bénin: ["Cotonou", "Porto-Novo", "Parakou"],
  Togo: ["Lomé", "Sokodé", "Kara"],
  Niger: ["Niamey", "Zinder", "Maradi"],
  "Burkina Faso": ["Ouagadougou", "Bobo-Dioulasso"],
  "Côte d'Ivoire": ["Abidjan", "Bouaké", "Yamoussoukro"],
  Sénégal: ["Dakar", "Thiès", "Saint-Louis"],
};
export const POSTES_OPTIONS = [
  "Assistant Comptable",
  "Développeur Web",
  "Chef de Projet",
  "Graphiste",
  "Responsable RH",
  "Commercial B2B",
  "Data Analyst",
  "Assistante de direction",
];

function authHeaders() {
  return operationalScopeHeaders();
}

async function handleResponse(res, fallbackMessage) {
  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: fallbackMessage }));
    throw new Error(error.message || fallbackMessage);
  }
  return res.json();
}

function readCreated() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeCreated(list) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
}

function formatDateLabel(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("fr-FR");
}

export async function getOffres() {
  if (!USE_MOCK_JSON) {
    const res = await fetch(`${API_BASE_URL}/rh/offres`, {
      headers: authHeaders(),
    });
    const data = await handleResponse(res, "Impossible de charger les offres");
    return Array.isArray(data) ? data : [];
  }

  const res = await fetch(OFFRES_URL);
  if (!res.ok) throw new Error("Impossible de charger les offres");
  const data = await res.json();
  const base = Array.isArray(data) ? data : [];
  return [...base, ...readCreated()].sort(
    (a, b) => Number(b.id) - Number(a.id),
  );
}

export async function getOffreById(id) {
  if (!USE_MOCK_JSON) {
    const res = await fetch(`${API_BASE_URL}/rh/offres/${id}`, {
      headers: authHeaders(),
    });
    if (res.status === 404) return null;
    return handleResponse(res, "Impossible de charger l'offre");
  }

  const all = await getOffres();
  return all.find((o) => String(o.id) === String(id)) || null;
}

export function offreFromForm(form) {
  const now = new Date();
  const ref =
    form.reference ||
    `OFF-${now.getFullYear()}-${String(Date.now()).slice(-3)}`;
  return {
    reference: ref,
    titrePoste: String(form.titrePoste || "").trim(),
    departement: String(form.departement || "").trim(),
    typeContrat: form.typeContrat || "CDI",
    pays: form.pays || "",
    ville: form.ville || "",
    lieu: form.ville || form.lieu || "",
    teletravail: form.teletravail || "Non",
    nbCandidats: 0,
    statut: form.statut || "Actif",
    responsableRecrutement: form.responsableRecrutement || "—",
    dateCreation: now.toISOString().slice(0, 10),
    dateCreationLabel: now.toLocaleString("fr-FR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }),
    datePublication: form.datePublication || now.toISOString().slice(0, 10),
    datePublicationLabel: formatDateLabel(
      form.datePublication || now.toISOString().slice(0, 10),
    ),
    dateExpiration: form.dateExpiration || "",
    dateExpirationLabel: formatDateLabel(form.dateExpiration),
    missions: String(form.missions || "").trim(),
    description: String(form.description || form.missions || "").trim(),
    competences: String(form.competences || "").trim(),
    avantages: String(form.avantages || "").trim(),
    exigences: String(form.exigences || "").trim(),
  };
}

export async function appendOffre(offre) {
  if (!USE_MOCK_JSON) {
    const res = await fetch(`${API_BASE_URL}/rh/offres`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...authHeaders(),
      },
      body: JSON.stringify(offre),
    });
    return handleResponse(res, "Erreur création offre");
  }

  const list = readCreated();
  const next = { ...offre, id: offre.id ?? Date.now() };
  list.push(next);
  writeCreated(list);
  return next;
}

export async function updateOffre(id, updated) {
  if (!USE_MOCK_JSON) {
    const res = await fetch(`${API_BASE_URL}/rh/offres/${id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        ...authHeaders(),
      },
      body: JSON.stringify(updated),
    });
    return handleResponse(res, "Erreur mise à jour offre");
  }

  const list = readCreated();
  const idStr = String(id);
  const idx = list.findIndex((o) => String(o.id) === idStr);
  if (idx !== -1) {
    const merged = { ...list[idx], ...updated, id: list[idx].id };
    list[idx] = merged;
    writeCreated(list);
    return merged;
  }
  const toAdd = { ...updated, id };
  list.push(toAdd);
  writeCreated(list);
  return toAdd;
}

export async function deleteOffre(id) {
  if (!USE_MOCK_JSON) {
    const res = await fetch(`${API_BASE_URL}/rh/offres/${id}`, {
      method: "DELETE",
      headers: authHeaders(),
    });
    await handleResponse(res, "Erreur suppression offre");
    return true;
  }

  const list = readCreated();
  const next = list.filter((o) => String(o.id) !== String(id));
  if (next.length === list.length) return false;
  writeCreated(next);
  return true;
}
