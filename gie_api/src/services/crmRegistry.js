/**
 * Référentiel CRM du groupe : clients, groupes de clients et fournisseurs
 * sont visibles par le siège, les mères et toutes leurs filiales.
 * Une entreprise autonome reste sur son propre périmètre.
 */
import { many } from "../db/client.js";
import { getCompanyRecord } from "./companiesService.js";

export async function resolveCrmRegistryCompanyId(companyId) {
  let currentId = Number(companyId);
  const seen = new Set();
  while (currentId && !seen.has(currentId)) {
    seen.add(currentId);
    const row = await getCompanyRecord(currentId);
    if (!row?.parent_id) return currentId;
    currentId = Number(row.parent_id);
  }
  return Number(companyId);
}

export async function listCrmGroupCompanyIds(companyId) {
  const registryId = await resolveCrmRegistryCompanyId(companyId);
  const rows = await many(
    `SELECT id, parent_id FROM companies WHERE deleted_at IS NULL`,
  );
  const byId = new Map(rows.map((row) => [Number(row.id), row]));

  const rootOf = (id) => {
    let current = byId.get(Number(id));
    const walked = new Set();
    while (current?.parent_id && !walked.has(Number(current.id))) {
      walked.add(Number(current.id));
      const parent = byId.get(Number(current.parent_id));
      if (!parent) break;
      current = parent;
    }
    return current ? Number(current.id) : Number(id);
  };

  const ids = rows
    .map((row) => Number(row.id))
    .filter((id) => rootOf(id) === registryId);
  return ids.length ? ids : [Number(companyId)];
}

export function sqlCompanyScope(ids) {
  const list = [...new Set((ids || []).map(Number).filter((id) => id > 0))];
  if (!list.length) return { clause: "NULL", params: [] };
  return { clause: list.map(() => "?").join(", "), params: list };
}

export async function crmScope(companyId) {
  const ids = await listCrmGroupCompanyIds(companyId);
  return { ids, ...sqlCompanyScope(ids) };
}
