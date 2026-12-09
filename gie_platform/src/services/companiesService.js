import { API_BASE_URL } from "./dataConfig";

function authHeaders(extra = {}) {
  return {
    "X-Requested-With": "XMLHttpRequest",
    ...extra,
  };
}

async function apiFetch(url, options = {}) {
  return fetch(url, {
    credentials: "include",
    ...options,
    headers: {
      ...authHeaders(),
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

export async function getPlatformStats() {
  const res = await apiFetch(`${API_BASE_URL}/admin/companies/stats`);
  return handleResponse(res);
}

export async function getCompanies(params = {}) {
  const qs = new URLSearchParams();
  if (params.parentId != null) qs.set("parentId", String(params.parentId));
  if (params.companyType) qs.set("companyType", params.companyType);
  if (params.topLevel) qs.set("topLevel", "1");
  const query = qs.toString();
  const url = `${API_BASE_URL}/admin/companies${query ? `?${query}` : ""}`;
  const res = await apiFetch(url);
  return handleResponse(res);
}

export async function getCompanyById(id) {
  const res = await apiFetch(`${API_BASE_URL}/admin/companies/${id}`);
  return handleResponse(res);
}

export async function createCompany(payload) {
  const res = await apiFetch(`${API_BASE_URL}/admin/companies`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleResponse(res);
}

export async function updateCompanyStatus(id, status) {
  const res = await apiFetch(`${API_BASE_URL}/admin/companies/${id}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status }),
  });
  return handleResponse(res);
}

export async function updateCompanyName(id, name) {
  const res = await apiFetch(`${API_BASE_URL}/admin/companies/${id}/name`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  return handleResponse(res);
}

export async function deleteCompany(id) {
  const res = await apiFetch(`${API_BASE_URL}/admin/companies/${id}`, {
    method: "DELETE",
  });
  return handleResponse(res);
}

export async function updateCompanyModules(id, modules) {
  const res = await apiFetch(`${API_BASE_URL}/admin/companies/${id}/modules`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ modules }),
  });
  return handleResponse(res);
}

/** Active ou retire l'offre GIE + Quitus pour une entreprise. */
export async function updateCompanyQuitusOffer(id, withQuitus) {
  const res = await apiFetch(`${API_BASE_URL}/admin/companies/${id}/quitus-offer`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ withQuitus: Boolean(withQuitus) }),
  });
  return handleResponse(res);
}
