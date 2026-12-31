import { listContratParties } from "../../services/contratsService";

export async function loadContratParties(type, { keepPartieId = "" } = {}) {
  const data = await listContratParties(type, keepPartieId);
  return {
    rows: Array.isArray(data?.rows) ? data.rows : [],
    emptyMessage: data?.emptyMessage || "",
  };
}

export function applyContratParty(form, party) {
  const details = { ...(form.details || {}) };
  const incoming = party.patch?.details || {};
  for (const [key, value] of Object.entries(incoming)) {
    if (value) details[key] = value;
  }
  return {
    ...form,
    societe: party.patch?.societe || form.societe,
    montant: party.patch?.montant ? party.patch.montant : form.montant,
    devise: party.patch?.devise || form.devise,
    signeLe: party.patch?.signeLe || form.signeLe,
    expireLe: party.patch?.expireLe || form.expireLe,
    responsable: party.patch?.responsable || form.responsable,
    pays: form.pays || party.patch?.pays || "",
    details,
  };
}
