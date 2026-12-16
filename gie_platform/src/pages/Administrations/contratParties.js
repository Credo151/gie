import { getClients } from "../../services/clientService";
import { listContrats } from "../../services/contratsService";
import { getEmployes } from "../../services/employesService";
import { getEmployeSections } from "../../utils/employeDisplay";
import { COUNTRIES_FOR_SELECT } from "../../utils/countryIso";

const DEVISES = new Set(["FCFA", "EUR", "USD", "GHS", "ZMW", "KES", "CDF", "CAD", "INR"]);

function matchCountry(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  const found = COUNTRIES_FOR_SELECT.find(
    (country) =>
      country.iso2.toUpperCase() === raw.toUpperCase() ||
      country.nameFr.localeCompare(raw, "fr", { sensitivity: "base" }) === 0,
  );
  return found?.nameFr || "";
}

function natureContrat(value) {
  const raw = String(value || "").toUpperCase();
  if (raw.includes("CDD")) return "CDD";
  if (raw.includes("CDI")) return "CDI";
  return "";
}

function deviseConnue(value) {
  const raw = String(value || "").trim().toUpperCase();
  if (raw === "XOF" || raw === "FCFA") return "FCFA";
  return DEVISES.has(raw) ? raw : "";
}

function fromEmploye(employe) {
  const sections = getEmployeSections(employe);
  const personnel = sections.personnel;
  const professionnel = sections.professionnel;
  const financier = sections.financier;
  const nom = [personnel.prenoms, personnel.nom].filter(Boolean).join(" ").trim()
    || String(employe.fullName || "").trim();
  const nature = natureContrat(professionnel.typeContrat);
  const salaire = financier.salaireBase;
  const montant = salaire === 0 || salaire ? String(salaire) : "";
  return {
    id: employe.id,
    source: "employe",
    nom,
    hint: [professionnel.matricule, professionnel.poste].filter(Boolean).join(" · "),
    patch: {
      societe: nom,
      montant,
      devise: deviseConnue(financier.devise),
      signeLe: String(professionnel.dateEmbauche || "").slice(0, 10),
      responsable: professionnel.superieur || "",
      pays: matchCountry(personnel.paysNaissance) || matchCountry(personnel.nationalite),
      details: {
        nature,
        fonction: professionnel.poste || "",
        lieu: personnel.villeResidence || "",
        immatriculation: professionnel.matricule || "",
        adresse: personnel.adresse || "",
        partieId: String(employe.id),
        partieSource: "employe",
      },
    },
  };
}

function fromClient(client, source) {
  const billing = client.crmExtended?.billing || {};
  const other = client.crmExtended?.other || {};
  const nom = String(billing.entreprise || client.nom || "").trim();
  const adresse = String(client.adresse || "").trim()
    || [billing.address, billing.city, billing.region].filter(Boolean).join(", ");
  return {
    id: client.id,
    source,
    nom,
    hint: [other.nif || billing.taxId, client.email].filter(Boolean).join(" · "),
    patch: {
      societe: nom,
      devise: deviseConnue(other.devise),
      pays: matchCountry(billing.country) || matchCountry(billing.countryIso2),
      details: {
        immatriculation: String(other.nif || billing.taxId || "").trim(),
        adresse,
        partieId: String(client.id),
        partieSource: source,
      },
    },
  };
}

function employesDejaContrats(contrats, keepPartieId) {
  const keep = String(keepPartieId || "");
  const pris = new Set();
  for (const contrat of contrats) {
    if (contrat.type !== "Employé") continue;
    const id = String(contrat.details?.partieId || "");
    if (id && id !== keep) pris.add(id);
  }
  return pris;
}

export async function loadContratParties(type, { keepPartieId = "" } = {}) {
  if (type === "Employé") {
    const [employes, contrats] = await Promise.all([getEmployes(), listContrats()]);
    const pris = employesDejaContrats(contrats, keepPartieId);
    const rows = employes
      .map(fromEmploye)
      .filter((row) => row.nom && !pris.has(String(row.id)));
    const emptyMessage = employes.length && !rows.length
      ? "Tous les employés ont déjà un contrat."
      : "Aucun employé enregistré.";
    return { rows, emptyMessage };
  }
  const source = type === "Fournisseur" ? "fournisseur" : "client";
  const clients = await getClients();
  return {
    rows: clients.map((client) => fromClient(client, source)).filter((row) => row.nom),
    emptyMessage: "Aucun tiers enregistré.",
  };
}

export function applyContratParty(form, party) {
  const details = { ...(form.details || {}) };
  const incoming = party.patch.details || {};
  for (const [key, value] of Object.entries(incoming)) {
    if (value) details[key] = value;
  }
  return {
    ...form,
    societe: party.patch.societe || form.societe,
    montant: party.patch.montant ? party.patch.montant : form.montant,
    devise: party.patch.devise || form.devise,
    signeLe: party.patch.signeLe || form.signeLe,
    responsable: party.patch.responsable || form.responsable,
    pays: party.patch.pays || form.pays,
    details,
  };
}
