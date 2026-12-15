import React, { useId, useRef, useState } from "react";
import { FileText, Trash2, Upload } from "lucide-react";
import {
 COMPANY_KYC_DOCUMENT_TYPES,
 KYC_ACCEPT,
 KYC_MAX_FILE_BYTES,
} from "../../../constants/companyKycDocuments";
import {
 fileToKycDocument,
 formatKycFileSize,
} from "../../../utils/companyKycFiles";

/**
 * Zone d’upload des pièces administratives (KYC).
 * @param {{
 * value?: Record<string, object>,
 * onChange: (next: Record<string, object>) => void,
 * types?: typeof COMPANY_KYC_DOCUMENT_TYPES,
 * className?: string,
 * dense?: boolean,
 * }} props
 */
export default function CompanyKycDocumentsField({
 value = {},
 onChange,
 types = COMPANY_KYC_DOCUMENT_TYPES,
 className = "",
 dense = false,
}) {
 const baseId = useId();
 const inputRefs = useRef({});
 const [busyKey, setBusyKey] = useState("");
 const [localError, setLocalError] = useState("");

 const handlePick = async (docKey, fileList) => {
 const file = fileList?.[0];
 if (!file) return;
 setLocalError("");
 setBusyKey(docKey);
 try {
 const doc = await fileToKycDocument(file, docKey);
 onChange({ ...value, [docKey]: doc });
 } catch (err) {
 setLocalError(err.message || "Fichier invalide");
 } finally {
 setBusyKey("");
 if (inputRefs.current[docKey]) inputRefs.current[docKey].value = "";
 }
 };

 const removeDoc = (docKey) => {
 const next = { ...value };
 delete next[docKey];
 onChange(next);
 setLocalError("");
 };

 return (
 <div className={`kyc-docs ${dense ? "kyc-docs--dense" : ""} ${className}`.trim()}>
      <p className="kyc-docs__intro">
 Ces pièces KYC sont facultatives : vous pouvez les joindre maintenant ou
 les ajouter plus tard. Formats PDF ou image —{" "}
 {formatKycFileSize(KYC_MAX_FILE_BYTES)} max. par fichier.
 </p>

 <ul className="kyc-docs__list">
 {types.map((type) => {
 const current = value[type.key];
 const inputId = `${baseId}-${type.key}`;
 return (
 <li key={type.key} className="kyc-docs__item">
 <div className="kyc-docs__copy">
 <p className="kyc-docs__label">
 {type.label}
 {type.required ? (
 <em aria-hidden className="kyc-docs__req">
 *
 </em>
 ) : null}
 </p>
 <p className="kyc-docs__hint">{type.hint}</p>
 {current?.fileName ? (
 <p className="kyc-docs__file">
 <FileText size={14} aria-hidden />
 <span className="kyc-docs__file-name">{current.fileName}</span>
 <span className="kyc-docs__file-size">
 {formatKycFileSize(current.size)}
 </span>
 </p>
 ) : (
 <p className="kyc-docs__empty">Aucun fichier</p>
 )}
 </div>

 <div className="kyc-docs__actions">
 <input
 id={inputId}
 ref={(el) => {
 inputRefs.current[type.key] = el;
 }}
 type="file"
 accept={KYC_ACCEPT}
 className="sr-only"
 onChange={(e) => handlePick(type.key, e.target.files)}
 />
 <button
 type="button"
 className="kyc-docs__btn kyc-docs__btn--primary"
 disabled={busyKey === type.key}
 onClick={() => inputRefs.current[type.key]?.click()}
 >
 <Upload size={14} aria-hidden />
 {busyKey === type.key
 ? "…"
 : current
 ? "Remplacer"
 : "Ajouter"}
 </button>
 {current ? (
 <button
 type="button"
 className="kyc-docs__btn kyc-docs__btn--danger"
 onClick={() => removeDoc(type.key)}
 aria-label={`Retirer ${type.label}`}
 >
 <Trash2 size={14} aria-hidden />
 </button>
 ) : null}
 </div>
 </li>
 );
 })}
 </ul>

 {localError ? <p className="kyc-docs__error">{localError}</p> : null}
 </div>
 );
}
