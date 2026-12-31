import { API_BASE_URL } from "./dataConfig";
import { operationalScopeHeaders } from "./subsidiaryContext";

function authHeaders() {
  return operationalScopeHeaders({ "Content-Type": "application/json" });
}

async function handle(res, fallback) {
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || fallback);
  }
  return res.json();
}

export async function listFournisseurs() {
  const res = await fetch(`${API_BASE_URL}/fournisseurs`, { headers: authHeaders() });
  const data = await handle(res, "Impossible de charger les fournisseurs");
  return Array.isArray(data) ? data : [];
}

export async function createFournisseur(payload) {
  const res = await fetch(`${API_BASE_URL}/fournisseurs`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  return handle(res, "Impossible de créer le fournisseur");
}

export async function updateFournisseur(id, payload) {
  const res = await fetch(`${API_BASE_URL}/fournisseurs/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  return handle(res, "Impossible de modifier le fournisseur");
}

export async function deleteFournisseur(id) {
  const res = await fetch(`${API_BASE_URL}/fournisseurs/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: operationalScopeHeaders(),
  });
  return handle(res, "Impossible de supprimer le fournisseur");
}
