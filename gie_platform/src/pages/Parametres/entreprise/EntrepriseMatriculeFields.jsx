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
      const updated = await updateEntrepriseSettings({
        companyName,
        matriculePrefix,
      });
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
      <div className="pe-matricule-fields__row">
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
          />
        </label>

        <div className="pe-matricule-fields__actions">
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
        </div>

        <div className="pe-matricule-fields__preview">
          <span className="pe-matricule-fields__label">Prochain matricule</span>
          <span className="pe-matricule-fields__preview-value">{livePreview}</span>
        </div>
      </div>

      <small id="pe-matricule-hint" className="pe-matricule-fields__hint">
        Lettres uniquement (A–Z). Ex. KPOLYGONE → KP ou KPL, SAFARI → SAF ou
        SAFR.
      </small>
    </div>
  );
}
