import { API_BASE_URL } from "./dataConfig";

async function apiFetch(url, options = {}) {
  return fetch(url, {
    credentials: "include",
    ...options,
    headers: {
      "X-Requested-With": "XMLHttpRequest",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {}),
    },
  });
}

async function handleResponse(res) {
  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: "Erreur API" }));
    throw new Error(error.message || "Erreur API");
  }
  return res.json();
}

/** Offres publiées, affichées sur la page publique des tarifs. */
export async function getPublishedPricingPlans() {
  const data = await handleResponse(await apiFetch(`${API_BASE_URL}/public/pricing-plans`));
  return Array.isArray(data) ? data : [];
}

/** Toutes les offres, brouillons compris (espace super-admin). */
export async function getPricingPlans() {
  const data = await handleResponse(await apiFetch(`${API_BASE_URL}/admin/platform/pricing-plans`));
  return Array.isArray(data) ? data : [];
}

export async function createPricingPlan(plan) {
  return handleResponse(
    await apiFetch(`${API_BASE_URL}/admin/platform/pricing-plans`, {
      method: "POST",
      body: JSON.stringify(plan),
    }),
  );
}

export async function updatePricingPlan(id, plan) {
  return handleResponse(
    await apiFetch(`${API_BASE_URL}/admin/platform/pricing-plans/${id}`, {
      method: "PUT",
      body: JSON.stringify(plan),
    }),
  );
}

export async function deletePricingPlan(id) {
  return handleResponse(
    await apiFetch(`${API_BASE_URL}/admin/platform/pricing-plans/${id}`, { method: "DELETE" }),
  );
}

/** `ids` : toutes les offres, dans l'ordre d'affichage voulu. */
export async function reorderPricingPlans(ids) {
  const data = await handleResponse(
    await apiFetch(`${API_BASE_URL}/admin/platform/pricing-plans/order`, {
      method: "PUT",
      body: JSON.stringify({ ids }),
    }),
  );
  return Array.isArray(data) ? data : [];
}
