import { API_BASE_URL, USE_MOCK_JSON } from "./dataConfig";
import { getSubsidiaryContext, subsidiaryAwareHeaders } from "./subsidiaryContext";

function authHeaders() {
  const ctx = getSubsidiaryContext();
  if (ctx?.level === "mother" && ctx.motherId) {
    return { "x-company-id": String(ctx.motherId) };
  }
  return subsidiaryAwareHeaders();
}

async function call(employeeId, path = "", { method = "GET", body } = {}) {
  if (USE_MOCK_JSON) {
    if (method === "GET") return [];
    throw new Error("Les affectations nécessitent l'API.");
  }
  const res = await fetch(`${API_BASE_URL}/rh/employes/${employeeId}/assignments${path}`, {
    method,
    credentials: "include",
    headers: {
      "X-Requested-With": "XMLHttpRequest",
      ...authHeaders(),
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.message || `Erreur API (${res.status})`);
  return data;
}

export const getEmployeeAssignments = (employeeId) => call(employeeId);
export const createEmployeeAssignment = (employeeId, payload) =>
  call(employeeId, "", { method: "POST", body: payload });
export const updateEmployeeAssignment = (employeeId, assignmentId, payload) =>
  call(employeeId, `/${assignmentId}`, { method: "PATCH", body: payload });
export const deleteEmployeeAssignment = (employeeId, assignmentId) =>
  call(employeeId, `/${assignmentId}`, { method: "DELETE" });
