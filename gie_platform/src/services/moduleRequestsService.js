import { API_BASE_URL } from "./dataConfig";
import { operationalScopeHeaders } from "./subsidiaryContext";

/*
 * Demandes de modules complémentaires (entreprise GIE seule).
 * Client : /settings/entreprise/module-requests — Super-admin : /admin/module-requests.
 */

const URL_CLIENT = `${API_BASE_URL}/settings/entreprise/module-requests`;
const URL_ADMIN = `${API_BASE_URL}/admin/module-requests`;

async function lire(res) {
  const corps = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(corps.message || `Erreur ${res.status}`);
  }
  return corps;
}

function requete(url, options = {}) {
  const scoped = String(url).startsWith(URL_CLIENT);
  return fetch(url, {
    credentials: "include",
    ...options,
    headers: {
      Accept: "application/json",
      "X-Requested-With": "XMLHttpRequest",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(scoped ? operationalScopeHeaders() : {}),
      ...(options.headers || {}),
    },
  });
}

export async function getEtatDemandesModules() {
  return lire(await requete(URL_CLIENT));
}

export async function demanderModules(modules) {
  return lire(await requete(URL_CLIENT, { method: "POST", body: JSON.stringify({ modules }) }));
}

export async function listerDemandesModulesEnAttente(companyId) {
  const qs = companyId ? `?companyId=${encodeURIComponent(companyId)}` : "";
  return lire(await requete(`${URL_ADMIN}${qs}`));
}

export async function approuverDemandeModules(id) {
  return lire(await requete(`${URL_ADMIN}/${encodeURIComponent(id)}/approve`, { method: "POST", body: "{}" }));
}

export async function refuserDemandeModules(id, motif) {
  return lire(
    await requete(`${URL_ADMIN}/${encodeURIComponent(id)}/reject`, {
      method: "POST",
      body: JSON.stringify({ motif }),
    }),
  );
}
