import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";
import { operationalScopeHeaders } from "./subsidiaryContext";

const LS_KEY = "gie_admin_contrats";

function authHeaders() {
  return operationalScopeHeaders();
}

function readLocal() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocal(list) {
  localStorage.setItem(LS_KEY, JSON.stringify(list));
}

async function readError(res, fallback) {
  const body = await res.json().catch(() => ({}));
  throw new Error(body.message || fallback);
}

export async function listContrats() {
  if (USE_MOCK_JSON) return readLocal();
  const res = await fetch(`${API_BASE_URL}/contrats`, { headers: authHeaders() });
  if (!res.ok) await readError(res, "Impossible de charger les contrats");
  return res.json();
}

export async function createContrat(payload) {
  if (USE_MOCK_JSON) {
    const list = readLocal();
    const id = list.reduce((max, row) => Math.max(max, Number(row.id) || 0), 0) + 1;
    const contrat = {
      id,
      reference: payload.reference || `CT-${new Date().getFullYear()}-${String(id).padStart(3, "0")}`,
      type: payload.type || "Client",
      societe: String(payload.societe || "").trim(),
      montant: Number(payload.montant) || 0,
      devise: payload.devise || "FCFA",
      signeLe: payload.signeLe || "",
      expireLe: payload.expireLe || "",
      responsable: payload.responsable || "",
      statut: payload.statut || "Actif",
      notes: payload.notes || "",
      pays: payload.pays || "",
      details: payload.details && typeof payload.details === "object" ? payload.details : {},
      fichierId: payload.fichier ? id : null,
      fichierNom: payload.fichier?.nom || "",
    };
    writeLocal([contrat, ...list]);
    return contrat;
  }
  const res = await fetch(`${API_BASE_URL}/contrats`, {
    method: "POST",
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) await readError(res, "Impossible de créer le contrat");
  return res.json();
}

export async function updateContrat(id, payload) {
  if (USE_MOCK_JSON) {
    const list = readLocal();
    const next = list.map((row) =>
      String(row.id) === String(id) ? { ...row, ...payload, id: row.id } : row,
    );
    writeLocal(next);
    return next.find((row) => String(row.id) === String(id));
  }
  const res = await fetch(`${API_BASE_URL}/contrats/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) await readError(res, "Impossible de modifier le contrat");
  return res.json();
}

export async function getContratFichier(id) {
  if (USE_MOCK_JSON) return null;
  const res = await fetch(`${API_BASE_URL}/contrats/${encodeURIComponent(id)}/fichier`, {
    headers: authHeaders(),
  });
  if (!res.ok) await readError(res, "Impossible d’ouvrir le fichier");
  return res.json();
}

export async function listContratParties(type, keepPartieId = "") {
  if (USE_MOCK_JSON) return { rows: [], emptyMessage: "Aucun tiers enregistré." };
  const params = new URLSearchParams({ type: type || "Client" });
  if (keepPartieId) params.set("keepPartieId", String(keepPartieId));
  const res = await fetch(`${API_BASE_URL}/contrats/parties?${params}`, {
    headers: authHeaders(),
  });
  if (!res.ok) await readError(res, "Impossible de charger les parties");
  return res.json();
}

export async function deleteContrat(id) {
  if (USE_MOCK_JSON) {
    writeLocal(readLocal().filter((row) => String(row.id) !== String(id)));
    return { id, deleted: true };
  }
  const res = await fetch(`${API_BASE_URL}/contrats/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: authHeaders(),
  });
  if (!res.ok) await readError(res, "Impossible de supprimer le contrat");
  return res.json();
}
