import React, { useEffect, useState } from "react";
import SurfaceModal from "../../../components/ui/SurfaceModal";
import {
  ARRONDI_BASE_LABELS,
  ASSIETTE_LABELS,
  NATURE_LABELS,
  normalizeCotisations,
} from "../../../utils/payroll";

const EMPTY_TRANCHES = [
  { jusqua: "", taux: "" },
  { jusqua: null, taux: "" },
];

const TYPE_OPTIONS = [
  { value: "taux", label: "Taux (% de la base)" },
  { value: "bareme", label: "Barème progressif par tranches" },
  { value: "fixe", label: "Montant fixe mensuel" },
];

const NATURE_HINTS = {
  cotisation: "Organisme social (CNSS, CNPS, Urssaf, retraite…). Déduite de la base des impôts calculés sur « brut moins cotisations ».",
  impot: "Impôt ou taxe sur salaire (ITS, IRPP, VPS, FDFP…).",
  retenue: "Autre retenue commune à tous les salariés (mutuelle, syndicat…).",
};

function parseAmount(value) {
  if (value === null || value === undefined || String(value).trim() === "") return NaN;
  return Number(String(value).replace(/\s/g, "").replace(",", "."));
}

const text = (value) => (value === null || value === undefined ? "" : String(value));

function toDraft(initial) {
  const type = ["taux", "bareme", "fixe"].includes(initial?.type) ? initial.type : "taux";
  return {
    nom: initial?.nom || "",
    nature: initial?.nature || (type === "bareme" ? "impot" : "cotisation"),
    type,
    groupe: initial?.groupe || null,
    partSalariale: text(initial?.partSalariale),
    partPatronale: text(initial?.partPatronale),
    montantSalarial: text(initial?.montantSalarial),
    montantPatronal: text(initial?.montantPatronal),
    assiette: initial?.assiette || "brut",
    tauxAssiette: text(initial?.tauxAssiette ?? 100),
    plancher: text(initial?.plancher),
    plafond: text(initial?.plafond),
    arrondiBase: initial?.arrondiBase || "aucun",
    abattementMax: text(initial?.abattementMax),
    exonerationJusqua: text(initial?.exonerationJusqua),
    brutMin: text(initial?.brutMin),
    brutMax: text(initial?.brutMax),
    tranches:
      type === "bareme" && initial?.tranches?.length
        ? initial.tranches.map((t, i, all) => ({
            jusqua: i === all.length - 1 ? null : text(t.jusqua),
            taux: text(t.taux),
          }))
        : EMPTY_TRANCHES,
    statut: initial?.statut === "Inactif" ? "Inactif" : "Actif",
  };
}

/** Rubrique validée par le moteur de paie (mêmes règles que l'API), ou message d'erreur. */
function toRubrique(draft) {
  if (!draft.nom.trim()) return { error: "Le nom de la rubrique est requis." };
  if (draft.type === "bareme") {
    const empty = draft.tranches.findIndex((t) => String(t.taux).trim() === "");
    if (empty >= 0) return { error: `Tranche ${empty + 1} : taux entre 0 et 100 attendu.` };
  }
  const raw = {
    nom: draft.nom,
    nature: draft.nature,
    type: draft.type,
    groupe: draft.groupe,
    assiette: draft.assiette,
    tauxAssiette: draft.tauxAssiette,
    plancher: draft.plancher,
    plafond: draft.plafond,
    arrondiBase: draft.arrondiBase,
    abattementMax: draft.abattementMax,
    exonerationJusqua: draft.exonerationJusqua,
    brutMin: draft.brutMin,
    brutMax: draft.brutMax,
    statut: draft.statut,
    partSalariale: draft.partSalariale,
    partPatronale: draft.partPatronale,
    montantSalarial: draft.montantSalarial,
    montantPatronal: draft.montantPatronal,
    tranches: draft.tranches.map((t, i, all) => ({
      jusqua: i === all.length - 1 ? null : parseAmount(t.jusqua),
      taux: t.taux,
    })),
  };
  try {
    const [payload] = normalizeCotisations([raw]);
    delete payload.id;
    return { payload };
  } catch (err) {
    return { error: `${err.message}.` };
  }
}

/** Création / modification d'une rubrique de paie (cotisation, impôt ou retenue). */
export default function CotisationModal({ open, title, initial, onClose, onSave }) {
  const [draft, setDraft] = useState(() => toDraft(initial));
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!open) return;
    setDraft(toDraft(initial));
    setError(null);
  }, [open, initial]);

  if (!open) return null;

  const setField = (key, value) => setDraft((prev) => ({ ...prev, [key]: value }));
  const setType = (type) =>
    setDraft((prev) => ({
      ...prev,
      type,
      nature: type === "bareme" && prev.nature === "cotisation" ? "impot" : prev.nature,
    }));
  const setTranche = (index, key, value) =>
    setDraft((prev) => ({
      ...prev,
      tranches: prev.tranches.map((t, i) => (i === index ? { ...t, [key]: value } : t)),
    }));
  const addTranche = () =>
    setDraft((prev) => {
      const tranches = [...prev.tranches];
      tranches.splice(tranches.length - 1, 0, { jusqua: "", taux: "" });
      return { ...prev, tranches };
    });
  const removeTranche = (index) =>
    setDraft((prev) => {
      const tranches = prev.tranches.filter((_, i) => i !== index);
      tranches[tranches.length - 1] = { ...tranches[tranches.length - 1], jusqua: null };
      return { ...prev, tranches };
    });

  const handleSubmit = (e) => {
    e.preventDefault();
    const { payload, error: problem } = toRubrique(draft);
    if (problem) {
      setError(problem);
      return;
    }
    onSave(payload);
  };

  const trancheStart = (index) => {
    if (index === 0) return "0";
    const previous = parseAmount(draft.tranches[index - 1].jusqua);
    return Number.isFinite(previous) ? (previous + 1).toLocaleString("fr-FR") : "…";
  };

  return (
    <SurfaceModal open={open} onClose={onClose} ariaLabel={title}>
      <div className="products-modal-header">
        <h3 className="products-modal-title">{title}</h3>
        <button type="button" className="products-modal-close" onClick={onClose} aria-label="Fermer">
          ✕
        </button>
      </div>
      <form className="product-edit-form" onSubmit={handleSubmit} noValidate>
        <div className="product-edit-fields">
          <label className="product-edit-field">
            <span>Nom de la rubrique</span>
            <input
              value={draft.nom}
              onChange={(e) => setField("nom", e.target.value)}
              placeholder="Ex. CNSS – Vieillesse, ITS…"
              required
            />
          </label>
          <label className="product-edit-field">
            <span>Nature</span>
            <select className="crm-select" value={draft.nature} onChange={(e) => setField("nature", e.target.value)}>
              {Object.entries(NATURE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <p className="fiscal-field-hint product-edit-field--full">{NATURE_HINTS[draft.nature]}</p>

          <label className="product-edit-field">
            <span>Mode de calcul</span>
            <select className="crm-select" value={draft.type} onChange={(e) => setType(e.target.value)}>
              {TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
          <label className="product-edit-field">
            <span>Statut</span>
            <select className="crm-select" value={draft.statut} onChange={(e) => setField("statut", e.target.value)}>
              <option value="Actif">Actif</option>
              <option value="Inactif">Inactif</option>
            </select>
          </label>

          {draft.type === "taux" ? (
            <>
              <label className="product-edit-field">
                <span>Part salarié (%)</span>
                <input
                  inputMode="decimal"
                  value={draft.partSalariale}
                  onChange={(e) => setField("partSalariale", e.target.value)}
                  placeholder="3.6"
                />
              </label>
              <label className="product-edit-field">
                <span>Part employeur (%)</span>
                <input
                  inputMode="decimal"
                  value={draft.partPatronale}
                  onChange={(e) => setField("partPatronale", e.target.value)}
                  placeholder="6.4"
                />
              </label>
            </>
          ) : null}

          {draft.type === "fixe" ? (
            <>
              <label className="product-edit-field">
                <span>Montant salarié (par mois)</span>
                <input
                  inputMode="decimal"
                  value={draft.montantSalarial}
                  onChange={(e) => setField("montantSalarial", e.target.value)}
                  placeholder="500"
                />
              </label>
              <label className="product-edit-field">
                <span>Montant employeur (par mois)</span>
                <input
                  inputMode="decimal"
                  value={draft.montantPatronal}
                  onChange={(e) => setField("montantPatronal", e.target.value)}
                  placeholder="500"
                />
              </label>
            </>
          ) : null}

          {draft.type !== "fixe" ? (
            <fieldset className="fiscal-base-fieldset product-edit-field--full">
              <legend>Base de calcul</legend>
              <div className="fiscal-base-grid">
                <label className="product-edit-field">
                  <span>Calculée sur</span>
                  <select
                    className="crm-select"
                    value={draft.assiette}
                    onChange={(e) => setField("assiette", e.target.value)}
                  >
                    {Object.entries(ASSIETTE_LABELS).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="product-edit-field">
                  <span>Part de la base retenue (%)</span>
                  <input
                    inputMode="decimal"
                    value={draft.tauxAssiette}
                    onChange={(e) => setField("tauxAssiette", e.target.value)}
                    placeholder="100"
                  />
                </label>
                <label className="product-edit-field">
                  <span>Plancher (optionnel)</span>
                  <input
                    inputMode="decimal"
                    value={draft.plancher}
                    onChange={(e) => setField("plancher", e.target.value)}
                    placeholder="Aucun"
                  />
                </label>
                <label className="product-edit-field">
                  <span>Plafond (optionnel)</span>
                  <input
                    inputMode="decimal"
                    value={draft.plafond}
                    onChange={(e) => setField("plafond", e.target.value)}
                    placeholder="Aucun"
                  />
                </label>
                <label className="product-edit-field">
                  <span>Arrondi de la base</span>
                  <select
                    className="crm-select"
                    value={draft.arrondiBase}
                    onChange={(e) => setField("arrondiBase", e.target.value)}
                  >
                    {Object.entries(ARRONDI_BASE_LABELS).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="product-edit-field">
                  <span>Abattement maximal (optionnel)</span>
                  <input
                    inputMode="decimal"
                    value={draft.abattementMax}
                    onChange={(e) => setField("abattementMax", e.target.value)}
                    placeholder="Aucun"
                  />
                </label>
                {draft.type === "bareme" ? (
                  <label className="product-edit-field">
                    <span>Exonéré jusqu&apos;à (optionnel)</span>
                    <input
                      inputMode="decimal"
                      value={draft.exonerationJusqua}
                      onChange={(e) => setField("exonerationJusqua", e.target.value)}
                      placeholder="Aucun"
                    />
                  </label>
                ) : null}
              </div>
              <p className="fiscal-field-hint">
                Seule la partie de la base comprise entre le plancher et le plafond est prise (ex. plafond
                CNPS, tranche 2 retraite), puis le pourcentage retenu (ex. 98,25 % pour la CSG) et l&apos;arrondi.
              </p>
            </fieldset>
          ) : null}

          <fieldset className="fiscal-base-fieldset product-edit-field--full">
            <legend>Salaires concernés</legend>
            <div className="fiscal-base-grid">
              <label className="product-edit-field">
                <span>Brut supérieur à (optionnel)</span>
                <input
                  inputMode="decimal"
                  value={draft.brutMin}
                  onChange={(e) => setField("brutMin", e.target.value)}
                  placeholder="Tous"
                />
              </label>
              <label className="product-edit-field">
                <span>Brut jusqu&apos;à (optionnel)</span>
                <input
                  inputMode="decimal"
                  value={draft.brutMax}
                  onChange={(e) => setField("brutMax", e.target.value)}
                  placeholder="Tous"
                />
              </label>
            </div>
            <p className="fiscal-field-hint">
              Hors de ces bornes, la rubrique n&apos;est pas appliquée (ex. ESI en Inde : brut jusqu&apos;à 21 000).
            </p>
          </fieldset>

          {draft.type === "bareme" ? (
            <div className="product-edit-field product-edit-field--full">
              <span>Tranches (montants mensuels)</span>
              <div className="fiscal-tranches" role="table" aria-label="Tranches du barème">
                <div className="fiscal-tranches__row fiscal-tranches__row--head" role="row">
                  <span role="columnheader">De</span>
                  <span role="columnheader">Jusqu&apos;à</span>
                  <span role="columnheader">Taux (%)</span>
                  <span aria-hidden="true" />
                </div>
                {draft.tranches.map((tranche, index) => {
                  const isLast = index === draft.tranches.length - 1;
                  return (
                    <div className="fiscal-tranches__row" role="row" key={index}>
                      <span className="fiscal-tranches__from">{trancheStart(index)}</span>
                      {isLast ? (
                        <span className="fiscal-tranches__beyond">Au-delà</span>
                      ) : (
                        <input
                          inputMode="numeric"
                          aria-label={`Plafond de la tranche ${index + 1}`}
                          value={tranche.jusqua ?? ""}
                          onChange={(e) => setTranche(index, "jusqua", e.target.value)}
                          placeholder="60000"
                        />
                      )}
                      <input
                        inputMode="decimal"
                        aria-label={`Taux de la tranche ${index + 1}`}
                        value={tranche.taux}
                        onChange={(e) => setTranche(index, "taux", e.target.value)}
                        placeholder="10"
                      />
                      <button
                        type="button"
                        className="fiscal-tranches__remove"
                        onClick={() => removeTranche(index)}
                        disabled={draft.tranches.length === 1}
                        aria-label={`Supprimer la tranche ${index + 1}`}
                      >
                        ✕
                      </button>
                    </div>
                  );
                })}
              </div>
              <button type="button" className="btn-outline fiscal-tranches__add" onClick={addTranche}>
                + Ajouter une tranche
              </button>
            </div>
          ) : null}
        </div>

        {error ? (
          <p className="fiscal-form-error" role="alert">
            {error}
          </p>
        ) : null}

        <div className="product-edit-actions">
          <button type="button" className="btn-outline" onClick={onClose}>
            Annuler
          </button>
          <button type="submit" className="btn-primary">
            Enregistrer
          </button>
        </div>
      </form>
    </SurfaceModal>
  );
}
