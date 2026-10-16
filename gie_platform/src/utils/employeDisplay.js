import { normalizeElementsRemuneration } from "../constants/remunerationElements";

export function getEmployeSections(employe) {
  const fd = employe?.formData || {};
  const p = fd.personnel || {};
  const pro = fd.professionnel || {};
  const fin = fd.financier || {};
  const doc = fd.documents || {};

  const nameParts = (employe?.fullName || "").trim().split(/\s+/);
  const fallbackPrenoms = nameParts.slice(0, -1).join(" ");
  const fallbackNom = nameParts.length > 1 ? nameParts[nameParts.length - 1] : nameParts[0] || "";

  return {
    personnel: {
      nom: p.nom || fallbackNom,
      prenoms: p.prenoms || fallbackPrenoms,
      situationMatrimoniale: p.situationMatrimoniale,
      sexe: p.sexe,
      nombreEnfants: p.nombreEnfants,
      dateNaissance: p.dateNaissance,
      paysNaissance: p.paysNaissance || p.pays,
      villeResidence: p.villeResidence || p.ville,
      nationalite: p.nationalite,
      adresse: p.adresse,
      phoneCountry: p.phoneCountry || "+229",
      phone: p.phone || employe?.telephone,
      email: p.email || employe?.email,
      urgenceNom: p.urgenceNom,
      urgencePrenoms: p.urgencePrenoms,
      urgencePhoneCountry: p.urgencePhoneCountry,
      urgencePhone: p.urgencePhone,
      urgenceLien: p.urgenceLien,
    },
    professionnel: {
      matricule: pro.matricule || employe?.matricule,
      poste: pro.poste || employe?.poste,
      dateEmbauche: pro.dateEmbauche,
      statutInitial: pro.statutInitial || employe?.statut,
      departement: pro.departement || employe?.departement,
      typeContrat: pro.typeContrat || employe?.contrat,
      superieur: pro.superieur,
    },
    financier: {
      salaireBase: fin.salaireBase,
      elementsRemuneration: normalizeElementsRemuneration(fin),
      modePaiement: fin.modePaiement,
      banque: fin.banque,
      numeroCompte: fin.numeroCompte,
      devise: fin.devise || "FCFA",
    },
    documents: {
      commentaireRh: doc.commentaireRh,
      files: getEmployeDocumentList(employe).filter((f) => f.available),
    },
  };
}

/** Types de pièces du dossier d'embauche. */
export const EMPLOYE_DOC_TYPES = [
  { id: "contrat", key: "contrat", label: "Contrat de travail" },
  { id: "identite", key: "identite", label: "Pièce d'identité / passeport" },
  { id: "diplomes", key: "diplomes", label: "Diplômes / certificats" },
  {
    id: "medical",
    key: "certificatMedical",
    label: "Certificat médical",
  },
];

function fileMeta(file) {
  if (!file || typeof file !== "object") {
    if (typeof file === "string" && file.trim()) {
      return { name: file.trim(), url: "" };
    }
    return { name: "", url: "" };
  }
  const name = String(file.name || "").trim();
  const url = String(file.dataUrl || file.url || "").trim();
  return { name, url };
}

/** Liste normalisée des documents d'un employé (dossier d'embauche). */
export function getEmployeDocumentList(employe) {
  const doc = employe?.formData?.documents || {};
  return EMPLOYE_DOC_TYPES.map(({ id, key, label }) => {
    const { name, url } = fileMeta(doc[key]);
    return {
      id,
      key,
      label,
      name,
      fileName: name,
      url,
      available: Boolean(name || url),
    };
  });
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Lecture du fichier impossible"));
    reader.readAsDataURL(file);
  });
}

/** Convertit un File (ou méta déjà persistée) en objet JSON-safe. */
export async function persistEmployeDocumentFile(file) {
  if (!file) return null;

  if (typeof File !== "undefined" && file instanceof File) {
    const dataUrl = await readFileAsDataUrl(file);
    return {
      name: file.name,
      type: file.type || "",
      size: file.size || 0,
      dataUrl,
      url: dataUrl,
    };
  }

  if (typeof file === "string" && file.trim()) {
    return { name: file.trim(), type: "", size: 0, dataUrl: "", url: "" };
  }

  if (typeof file === "object") {
    const name = String(file.name || "").trim();
    const dataUrl = String(file.dataUrl || file.url || "").trim();
    if (!name && !dataUrl) return null;
    return {
      name: name || "document",
      type: file.type || "",
      size: file.size || 0,
      dataUrl,
      url: dataUrl,
    };
  }

  return null;
}

export async function persistEmployeDocuments(documents = {}) {
  const keys = ["contrat", "identite", "diplomes", "certificatMedical"];
  const next = { ...documents };
  for (const key of keys) {
    next[key] = await persistEmployeDocumentFile(documents[key]);
  }
  return next;
}

export function formatEmployePhone(country, phone) {
  const c = (country || "").trim();
  const n = (phone || "").trim();
  if (!c && !n) return "—";
  return [c, n].filter(Boolean).join(" ");
}

export function formatEmployeDate(value) {
  if (value == null || String(value).trim() === "") return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" });
}
