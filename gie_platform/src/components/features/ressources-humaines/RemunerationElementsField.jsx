import React from "react";
import {
  REMUNERATION_ELEMENT_TYPES,
  REMUNERATION_TYPE_LABELS,
} from "../../../constants/remunerationElements";

const LIBELLE_PLACEHOLDERS = {
  prime: "Ex. Prime de rendement, sursalaire…",
  indemnite: "Ex. Indemnité de logement, transport…",
  retenue: "Ex. Avance sur salaire, cagnotte…",
};

/**
 * Primes, indemnités et retenues mensuelles du salarié, reprises sur chaque bulletin.
 * Une prime ou indemnité « soumise » entre dans le brut (cotisations et impôts).
 */
export default function RemunerationElementsField({ id = "rh-remuneration", value = [], onChange }) {
  const elements = Array.isArray(value) ? value : [];

  const update = (index, patch) =>
    onChange(elements.map((e, i) => (i === index ? { ...e, ...patch } : e)));
  const remove = (index) => onChange(elements.filter((_, i) => i !== index));
  const add = () => onChange([...elements, { type: "prime", libelle: "", montant: "", soumis: true }]);

  const setType = (index, type) => {
    const { soumis, ...rest } = elements[index];
    update(index, type === "retenue" ? { ...rest, type, soumis: undefined } : { ...rest, type, soumis: soumis ?? true });
  };

  return (
    <div className="rh-form-grid__full rh-remuneration-list">
      <div className="rh-remuneration-list__header">
        <span className="rh-remuneration-list__title">Primes, indemnités et retenues</span>
        <button type="button" className="btn-outline rh-remuneration-list__add" onClick={add}>
          + Ajouter un élément
        </button>
      </div>
      {elements.length === 0 ? (
        <p className="rh-remuneration-list__empty">
          Aucun élément : le bulletin reprendra uniquement le salaire de base.
        </p>
      ) : (
        elements.map((element, index) => {
          const rowId = `${id}-${index}`;
          return (
            <div className="rh-remuneration-list__row" key={rowId}>
              <select
                className="crm-select"
                aria-label={`Type de l'élément ${index + 1}`}
                value={element.type}
                onChange={(e) => setType(index, e.target.value)}
              >
                {REMUNERATION_ELEMENT_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
              <input
                aria-label={`Libellé de l'élément ${index + 1}`}
                placeholder={LIBELLE_PLACEHOLDERS[element.type] || REMUNERATION_TYPE_LABELS[element.type]}
                value={element.libelle || ""}
                onChange={(e) => update(index, { libelle: e.target.value })}
              />
              <input
                aria-label={`Montant mensuel de l'élément ${index + 1}`}
                inputMode="decimal"
                placeholder="Montant mensuel"
                value={element.montant ?? ""}
                onChange={(e) => update(index, { montant: e.target.value })}
              />
              {element.type === "retenue" ? (
                <span className="rh-remuneration-list__hint">Déduite du net</span>
              ) : (
                <label className="rh-remuneration-list__soumis">
                  <input
                    type="checkbox"
                    checked={element.soumis !== false}
                    onChange={(e) => update(index, { soumis: e.target.checked })}
                  />
                  <span>Soumis aux cotisations et impôts</span>
                </label>
              )}
              <button
                type="button"
                className="rh-remuneration-list__remove"
                onClick={() => remove(index)}
                aria-label={`Supprimer l'élément ${index + 1}`}
              >
                ✕
              </button>
            </div>
          );
        })
      )}
    </div>
  );
}
