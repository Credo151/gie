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

export async function getCompanyAccounts() {
  const res = await apiFetch(`${API_BASE_URL}/admin/platform/accounts`);
  return handleResponse(res);
}

export async function getGieUsers() {
  const res = await apiFetch(`${API_BASE_URL}/admin/platform/gie-users`);
  return handleResponse(res);
}

export async function getGieUserById(id) {
  const res = await apiFetch(`${API_BASE_URL}/admin/platform/gie-users/${id}`);
  return handleResponse(res);
}

export async function createGieUser(payload) {
  const res = await apiFetch(`${API_BASE_URL}/admin/platform/gie-users`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleResponse(res);
}

export async function updateGieUser(id, payload) {
  const res = await apiFetch(`${API_BASE_URL}/admin/platform/gie-users/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleResponse(res);
}

export async function updateGieUserStatus(id, status) {
  const res = await apiFetch(
    `${API_BASE_URL}/admin/platform/gie-users/${id}/status`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    },
  );
  return handleResponse(res);
}

export async function deleteGieUser(id) {
  const res = await apiFetch(`${API_BASE_URL}/admin/platform/gie-users/${id}`, {
    method: "DELETE",
  });
  return handleResponse(res);
}

export async function getModulesOverview() {
  const res = await apiFetch(`${API_BASE_URL}/admin/platform/modules`);
  return handleResponse(res);
}

export async function updateDefaultModules(modules) {
  const res = await apiFetch(`${API_BASE_URL}/admin/platform/modules/defaults`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ modules }),
  });
  return handleResponse(res);
}

export async function getActivityLog(limit = 50) {
  const res = await apiFetch(
    `${API_BASE_URL}/admin/platform/activity?limit=${limit}`,
  );
  return handleResponse(res);
}

export async function getPlatformSettings() {
  const res = await apiFetch(`${API_BASE_URL}/admin/platform/settings`);
  return handleResponse(res);
}

export async function updatePlatformSettings(payload) {
  const res = await apiFetch(`${API_BASE_URL}/admin/platform/settings`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleResponse(res);
}
