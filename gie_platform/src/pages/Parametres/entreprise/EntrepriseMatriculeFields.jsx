import React, { useEffect, useState } from "react";
import {
  suggestEntrepriseMatriculePrefix,
  updateEntrepriseSettings,
} from "../../../services/entrepriseService";
import { formatMatricule } from "../../../utils/matricule";

/** Bloc matricule dans la carte Info entreprise. */
export default function EntrepriseMatriculeFields({
  companyName,
  matriculePrefix: initialPrefix = "",
  nextMatriculePreview: initialPreview = "",
  onUpdated,
  readOnly = false,
}) {
  const [matriculePrefix, setMatriculePrefix] = useState(initialPrefix);
  const [previewMatricule, setPreviewMatricule] = useState(initialPreview);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setMatriculePrefix(initialPrefix || "");
    setPreviewMatricule(initialPreview || "");
  }, [initialPrefix, initialPreview]);

  const handleSuggest = async () => {
    try {
      const { matriculePrefix: suggested } =
        await suggestEntrepriseMatriculePrefix(companyName);
      setMatriculePrefix(suggested || "");
    } catch {
      window.alert("Impossible de suggérer un préfixe.");
    }
  };

  const handleSavePrefix = async () => {
    setSaving(true);
    try {
      const updated = await updateEntrepriseSettings({ matriculePrefix });
      setMatriculePrefix(updated.matriculePrefix);
      setPreviewMatricule(updated.nextMatriculePreview);
      onUpdated?.(updated);
    } catch (err) {
      window.alert(err.message || "Erreur lors de l'enregistrement.");
    } finally {
      setSaving(false);
    }
  };

  const livePreview =
    previewMatricule ||
    formatMatricule(
      matriculePrefix,
      String(initialPreview || "").match(/-(\d+)$/)?.[1] || 1,
    );

  return (
    <div className="pe-matricule-fields">
      <div className="pe-matricule-fields__grid">
        <label className="pe-matricule-fields__field" htmlFor="pe-matricule-prefix">
          <span className="pe-matricule-fields__label">Préfixe</span>
          <input
            id="pe-matricule-prefix"
            className="pe-matricule-fields__input"
            value={matriculePrefix}
            onChange={(e) =>
              setMatriculePrefix(
                e.target.value.replace(/[^A-Za-z]/g, "").toUpperCase(),
              )
            }
            maxLength={8}
            aria-describedby="pe-matricule-hint"
            placeholder="Ex. KP"
            title="Lettres uniquement (A–Z)"
            readOnly={readOnly}
          />
        </label>

        <div className="pe-matricule-fields__preview">
          <span className="pe-matricule-fields__label">Prochain matricule</span>
          <span className="pe-matricule-fields__preview-value">{livePreview}</span>
        </div>

        {readOnly ? null : (
          <>
            <button
              type="button"
              className="pe-matricule-fields__btn pe-matricule-fields__btn--ghost"
              onClick={handleSuggest}
            >
              Suggérer
            </button>
            <button
              type="button"
              className="pe-matricule-fields__btn pe-matricule-fields__btn--primary"
              disabled={saving}
              onClick={handleSavePrefix}
            >
              {saving ? "…" : "Enregistrer"}
            </button>
          </>
        )}
      </div>

      <small id="pe-matricule-hint" className="pe-matricule-fields__hint">
        Lettres A–Z uniquement · unique dans le groupe · ex. K-POLYGONE Bénin → KPLBJ
      </small>
    </div>
  );
}