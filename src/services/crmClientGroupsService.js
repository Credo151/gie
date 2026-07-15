import { SAMPLE_CLIENT_GROUPS } from "../mocks/crmClientGroupsSample";
import {
  DEMO_GROUP_STATS,
  DEMO_GROUP_INVOICES,
  DEMO_GROUP_DOCUMENTS,
} from "../mocks/crmGroupDetailSample";
import { mergeAllClientsForInvoice, invoiceClientToCrmRow } from "./unifiedClientRegistry";

/**
 * Valeur `crmExtended.other.groupeClient` (formulaire Nouveau client) → id groupe dans SAMPLE_CLIENT_GROUPS.
 */
export const GROUPE_CLIENT_SLUG_TO_ID = Object.freeze({
  defaut: 1,
  a: 2,
  b: 3,
  vip: 5,
});

const GROUPE_ID_TO_SLUG = Object.freeze({
  1: "defaut",
  2: "a",
  3: "b",
  5: "vip",
});

function slugForGroupId(groupId) {
  return GROUPE_ID_TO_SLUG[Number(groupId)] ?? null;
}

/** Lignes liste « Groupes de clients » avec effectifs issus des fiches client. */
export async function getClientGroupsListRows() {
  const all = await mergeAllClientsForInvoice();
  const counts = { defaut: 0, a: 0, b: 0, vip: 0 };
  for (const c of all) {
    const slug = String(c.crmExtended?.other?.groupeClient || "").trim();
    if (Object.prototype.hasOwnProperty.call(counts, slug)) counts[slug] += 1;
  }
  return SAMPLE_CLIENT_GROUPS.map((g) => {
    const slug = slugForGroupId(g.id);
    const clientCount = slug ? counts[slug] : 0;
    return { ...g, clientCount };
  });
}

/**
 * Détail groupe pour la page CRM : membres = clients dont le groupe correspond (données dynamiques).
 * @param {string|number} rawId
 */
export async function getGroupDetailForPage(rawId) {
  const id = Number(rawId);
  if (Number.isNaN(id)) return null;
  const base = SAMPLE_CLIENT_GROUPS.find((g) => g.id === id);
  if (!base) return null;

  const all = await mergeAllClientsForInvoice();
  const slug = slugForGroupId(id);
  const members = slug
    ? all
        .filter((c) => String(c.crmExtended?.other?.groupeClient || "").trim() === slug)
        .map((c) => invoiceClientToCrmRow(c))
    : [];

  const displayId = id === 1 ? "32ju76" : `G-${String(id).padStart(4, "0")}`;
  const clientCount = members.length;

  return {
    ...base,
    clientCount,
    displayId,
    stats: { ...DEMO_GROUP_STATS },
    members,
    invoices: [...DEMO_GROUP_INVOICES],
    documents: [...DEMO_GROUP_DOCUMENTS],
  };
}
