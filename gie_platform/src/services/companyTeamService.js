import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";
import { completeCatalog } from "../constants/permissionCatalog";
import { operationalScopeHeaders } from "./subsidiaryContext";

const MOCK_ERROR = "La gestion des comptes gestionnaires nécessite l'API (mode démo JSON).";

async function call(path, { method = "GET", body } = {}) {
  if (USE_MOCK_JSON) {
    if (method === "GET") return null;
    throw new Error(MOCK_ERROR);
  }
  const res = await fetch(`${API_BASE_URL}/settings${path}`, {
    method,
    headers: operationalScopeHeaders(
      body !== undefined ? { "Content-Type": "application/json" } : {},
    ),
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(data?.message || `Erreur API (${res.status})`);
  }
  return data;
}

/** @returns {Promise<{ roles: Array, modules: string[], customPermissions: Array }>} */
export async function getCompanyRoles() {
  const data = await call("/roles");
  const dictionary = data?.dictionary || null;
  const catalog =
    data?.permissionCatalog && typeof data.permissionCatalog === "object"
      ? data.permissionCatalog
      : null;
  return {
    roles: Array.isArray(data?.roles) ? data.roles : [],
    modules: Array.isArray(data?.modules) ? data.modules : [],
    customPermissions: Array.isArray(data?.customPermissions) ? data.customPermissions : [],
    permissionCatalog: completeCatalog(catalog, dictionary?.coveredModules),
    dictionary,
  };
}

export function savePermissionCatalog(catalog) {
  return call("/roles/catalog", { method: "PUT", body: { catalog } });
}

export function createCustomPermission(payload) {
  return call("/roles/permissions", { method: "POST", body: payload });
}

export function deleteCustomPermission(id) {
  return call(`/roles/permissions/${id}`, { method: "DELETE" });
}

export function createCompanyRole(payload) {
  return call("/roles", { method: "POST", body: payload });
}

export function updateCompanyRole(id, payload) {
  return call(`/roles/${id}`, { method: "PUT", body: payload });
}

export function deleteCompanyRole(id) {
  return call(`/roles/${id}`, { method: "DELETE" });
}

/** @returns {Promise<Array>} */
export async function getCompanyUsers() {
  const data = await call("/users");
  return Array.isArray(data) ? data : [];
}

/** @returns {Promise<{ user: object, account: object }>} */
export function createCompanyUser(payload) {
  return call("/users", { method: "POST", body: payload });
}

export function updateCompanyUser(id, payload) {
  return call(`/users/${id}`, { method: "PATCH", body: payload });
}

export function setCompanyUserStatus(id, status) {
  return call(`/users/${id}/status`, { method: "PATCH", body: { status } });
}

/** @returns {Promise<{ user: object, account: object }>} */
export function resetCompanyUserPassword(id) {
  return call(`/users/${id}/reset-password`, { method: "POST" });
}

export function deleteCompanyUser(id) {
  return call(`/users/${id}`, { method: "DELETE" });
}
