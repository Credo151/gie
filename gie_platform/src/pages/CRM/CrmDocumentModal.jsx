import React, { useEffect, useState } from "react";
import SurfaceModal from "../../components/ui/SurfaceModal";

const DOC_TYPES = [
  "Pièce d'identité",
  "Justificatif d'entreprise",
  "Coordonnées bancaires",
  "Preuve de paiement",
  "Contrat",
  "Autre",
];

function todayLabel() {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Lecture du fichier impossible"));
    reader.readAsDataURL(file);
  });
}

/**
 * Ajout d'un document CRM (métadonnées + fichier optionnel en data URL).
 */
export default function CrmDocumentModal({
  open,
  onClose,
  onSave,
  title = "Ajouter un document",
  memberOptions = null,
}) {
  const [name, setName] = useState("");
  const [type, setType] = useState(DOC_TYPES[0]);
  const [memberId, setMemberId] = useState("");
  const [file, setFile] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName("");
    setType(DOC_TYPES[0]);
    setMemberId(memberOptions?.[0]?.id != null ? String(memberOptions[0].id) : "");
    setFile(null);
    setError("");
  }, [open, memberOptions]);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = String(name || "").trim() || (file ? file.name : "");
    if (!trimmed) {
      setError("Le nom du document est requis.");
      return;
    }
    if (memberOptions?.length && !memberId && memberId !== "group") {
      // memberId "" with options — if group option exists as "group"
    }
    setSaving(true);
    setError("");
    try {
      let fileDataUrl = null;
      if (file) {
        if (file.size > 4 * 1024 * 1024) {
          throw new Error("Fichier trop volumineux (max 4 Mo).");
        }
        fileDataUrl = await readFileAsDataUrl(file);
      }
      await onSave({
        id: `doc-${Date.now()}`,
        name: trimmed,
        type,
        date: todayLabel(),
        fileDataUrl,
        memberId: memberId || null,
      });
      onClose();
    } catch (err) {
      setError(err?.message || "Enregistrement impossible.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <SurfaceModal open={open} onClose={onClose} ariaLabel={title}>
      <div className="products-modal-header">
        <h3 className="products-modal-title">{title}</h3>
        <button type="button" className="products-modal-close" onClick={onClose} aria-label="Fermer">
          ✕
        </button>
      </div>
      <form className="product-edit-form" onSubmit={handleSubmit}>
        <div className="product-edit-fields">
          {Array.isArray(memberOptions) && memberOptions.length > 0 ? (
            <label className="product-edit-field product-edit-field--full">
              <span>Rattacher à</span>
              <select
                className="crm-select"
                value={memberId}
                onChange={(e) => setMemberId(e.target.value)}
              >
                {memberOptions.map((m) => (
                  <option key={String(m.id)} value={String(m.id)}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label className="product-edit-field product-edit-field--full">
            <span>Nom du document</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex. CNI_Client.pdf"
              autoFocus
            />
          </label>
          <label className="product-edit-field">
            <span>Type</span>
            <select className="crm-select" value={type} onChange={(e) => setType(e.target.value)}>
              {DOC_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          <label className="product-edit-field product-edit-field--full">
            <span>Fichier (optionnel, max 4 Mo)</span>
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
          </label>
        </div>
        {error ? (
          <p className="admin-feedback" style={{ color: "#ed3c14" }}>
            {error}
          </p>
        ) : null}
        <div className="product-edit-actions">
          <button type="button" className="btn-outline" onClick={onClose} disabled={saving}>
            Annuler
          </button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? "Enregistrement…" : "Ajouter"}
          </button>
        </div>
      </form>
    </SurfaceModal>
  );
}
