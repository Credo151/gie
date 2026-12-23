/**
 * Pièces administratives entreprise (KYC) — inscription, filiale, création admin.
 */

export const KYC_MAX_FILE_BYTES = 2 * 1024 * 1024; // 2 Mo
export const KYC_ACCEPT =
 "application/pdf,image/jpeg,image/jpg,image/png,image/webp";

/** @typedef {{ key: string, label: string, hint: string, required?: boolean }} KycDocType */

/** @type {KycDocType[]} */
export const COMPANY_KYC_DOCUMENT_TYPES = [
 {
 key: "registre_commerce",
 label: "Registre de commerce / Kbis / RCCM",
 hint: "Extrait récent justifiant l’existence légale (facultatif - peut être ajouté plus tard).",
 required: false,
 },
 {
 key: "attestation_fiscale",
 label: "Attestation fiscale / IFU / NIF",
 hint: "Document d’identification fiscale de l’entité (facultatif).",
 required: false,
 },
 {
 key: "piece_identite_dirigeant",
 label: "Pièce d’identité du dirigeant",
 hint: "CNI, passeport ou titre équivalent (facultatif - peut être ajouté plus tard).",
 required: false,
 },
 {
 key: "statuts",
 label: "Statuts de l’entreprise",
 hint: "Statuts signés ou équivalent (facultatif).",
 required: false,
 },
 {
 key: "autre",
 label: "Autre document",
 hint: "Tout justificatif complémentaire utile au contrôle (facultatif).",
 required: false,
 },
];

export function requiredKycKeys(types = COMPANY_KYC_DOCUMENT_TYPES) {
 return types.filter((t) => t.required).map((t) => t.key);
}

/**
 * Vérifie qu’au moins les pièces obligatoires sont présentes.
 * @param {Record<string, object|null|undefined>} documents
 */
export function missingRequiredKycDocuments(
 documents = {},
 types = COMPANY_KYC_DOCUMENT_TYPES,
) {
 return requiredKycKeys(types).filter((key) => !documents?.[key]?.fileName);
}
