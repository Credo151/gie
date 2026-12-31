/**
 * Apparence de l'entreprise (Paramètres › Apparence) : couleur de la plateforme et
 * couleur des documents, communes à tous ses utilisateurs. null = couleurs d'origine.
 * Appliquée par variables CSS sur <html> ; copie locale pour éviter un flash au
 * chargement (lue aussi par le script de index.html).
 */
import authService from "./authService";
import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";
import { getEntrepriseProfile } from "./entrepriseService";
import { operationalScopeHeaders } from "./subsidiaryContext";
import { isEmployee } from "../utils/authRedirect";
import { documentColorVars } from "../utils/documentColors";
import { platformColorVars } from "../utils/platformColors";
import { isHexColor } from "../utils/color";

export const APPEARANCE_EVENT = "gie:appearance-changed";
export const DEFAULT_APPEARANCE = { plateforme: null, documents: null };

const STORAGE_KEY = "gie_appearance";
const APPEARANCE_URL = `${API_BASE_URL}/settings/apparence`;

let saved = null;
let applied = DEFAULT_APPEARANCE;

const normalize = (raw) => ({
  plateforme: isHexColor(raw?.plateforme) ? raw.plateforme.toLowerCase() : null,
  documents: isHexColor(raw?.documents) ? raw.documents.toLowerCase() : null,
});

const userCompanyId = () => String(authService.getUser()?.companyId || "");

function readStored() {
  try {
    const entry = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    return entry && entry.companyId === userCompanyId() ? normalize(entry) : DEFAULT_APPEARANCE;
  } catch {
    return DEFAULT_APPEARANCE;
  }
}

const appearanceVars = ({ plateforme, documents }) => ({
  ...platformColorVars(plateforme),
  ...documentColorVars(documents),
});

function store(appearance) {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...appearance, companyId: userCompanyId(), vars: appearanceVars(appearance) }),
    );
  } catch {
    /* stockage indisponible */
  }
}

/** Applique des couleurs à la page sans les enregistrer (aperçu en direct). */
export function applyAppearance(appearance) {
  const root = document.documentElement;
  const next = appearanceVars(appearance);
  const names = [...root.style].filter((name) => name.startsWith("--"));
  names.filter((name) => !(name in next)).forEach((name) => root.style.removeProperty(name));
  Object.entries(next).forEach(([name, value]) => root.style.setProperty(name, value));
  applied = appearance;
  window.dispatchEvent(new CustomEvent(APPEARANCE_EVENT, { detail: appearance }));
}

/** Couleurs affichées en ce moment. */
export const getAppliedAppearance = () => applied;

/** Dernières couleurs enregistrées connues. */
export const getSavedAppearance = () => saved || readStored();

function remember(raw) {
  saved = normalize(raw);
  store(saved);
  applyAppearance(saved);
  return saved;
}

async function parseResponse(res, fallbackMessage) {
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.message || fallbackMessage);
  return data;
}

/** Charge et applique les couleurs de l'entreprise affichée. */
export async function syncAppearance() {
  const user = authService.getUser();
  if (!user?.companyId) return DEFAULT_APPEARANCE;
  if (USE_MOCK_JSON) return remember(readStored());
  if (isEmployee(user)) return remember((await getEntrepriseProfile())?.apparence);
  const res = await fetch(APPEARANCE_URL, { headers: operationalScopeHeaders() });
  return remember(await parseResponse(res, "Apparence indisponible"));
}

export async function saveAppearance(appearance) {
  if (USE_MOCK_JSON) return remember(appearance);
  const res = await fetch(APPEARANCE_URL, {
    method: "PUT",
    headers: operationalScopeHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(appearance),
  });
  return remember(await parseResponse(res, "Enregistrement de l'apparence impossible"));
}

/** Retour aux couleurs d'origine hors de l'espace entreprise (connexion, super-admin). */
export function resetAppliedAppearance() {
  saved = null;
  applyAppearance(DEFAULT_APPEARANCE);
}
