import React, { useEffect, useMemo, useState } from "react";
import SurfaceModal from "../../ui/SurfaceModal";
import ImagePreviewStub from "../../ui/ImagePreviewStub";
import { getEmployes } from "../../../services/employesService";
import {
  associateEmployesToDepartement,
  isEmployeInDepartement,
} from "../../../services/departementsService";

export default function AssocierEmployesDepartementModal({
  open,
  departement,
  onClose,
  onAssociated,
}) {
  const [employes, setEmployes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) {
      setQuery("");
      setSelectedIds(new Set());
      setError("");
      return;
    }

    setLoading(true);
    getEmployes()
      .then(setEmployes)
      .catch(() => setEmployes([]))
      .finally(() => setLoading(false));
  }, [open]);

  const availableEmployes = useMemo(() => {
    if (!departement?.nom) return [];
    return employes.filter((emp) => !isEmployeInDepartement(emp, departement.nom));
  }, [employes, departement?.nom]);

  const filteredEmployes = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return availableEmployes;
    return availableEmployes.filter((emp) => {
      const haystack = [
        emp.fullName,
        emp.poste,
        emp.matricule,
        emp.departement,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [availableEmployes, query]);

  const toggleSelection = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllVisible = () => {
    const visibleIds = filteredEmployes.map((emp) => emp.id);
    const allSelected = visibleIds.every((id) => selectedIds.has(id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        visibleIds.forEach((id) => next.delete(id));
      } else {
        visibleIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const handleConfirm = async () => {
    if (!departement || selectedIds.size === 0) return;
    setSaving(true);
    setError("");
    try {
      await associateEmployesToDepartement(
        departement,
        [...selectedIds],
        employes,
      );
      onAssociated?.([...selectedIds]);
      onClose?.();
    } catch (err) {
      setError(err.message || "Impossible d'associer les employés.");
    } finally {
      setSaving(false);
    }
  };

  if (!open || !departement) return null;

  const allVisibleSelected =
    filteredEmployes.length > 0 &&
    filteredEmployes.every((emp) => selectedIds.has(emp.id));

  return (
    <SurfaceModal
      open={open}
      onClose={onClose}
      className="rh-dept-associate-modal"
      ariaLabel="Associer des employés au département"
    >
      <div className="rh-dept-modal__header">
        <div>
          <h3 className="rh-dept-modal__title">Associer des employés</h3>
          <p className="rh-dept-modal__subtitle">
            Sélectionnez un ou plusieurs employés à rattacher au département{" "}
            <strong>{departement.nom}</strong>.
          </p>
        </div>
        <button
          type="button"
          className="products-modal-close"
          onClick={onClose}
          aria-label="Fermer"
        >
          ✕
        </button>
      </div>

      <div className="rh-dept-associate__toolbar">
        <input
          type="search"
          className="rh-dept-associate__search"
          placeholder="Rechercher par nom, poste ou matricule…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {filteredEmployes.length > 0 ? (
          <button
            type="button"
            className="rh-dept-btn rh-dept-btn--outline rh-dept-associate__toggle-all"
            onClick={toggleAllVisible}
          >
            {allVisibleSelected ? "Tout désélectionner" : "Tout sélectionner"}
          </button>
        ) : null}
      </div>

      <div className="rh-dept-associate__list" role="list">
        {loading ? (
          <p className="rh-dept-modal__empty">Chargement des employés…</p>
        ) : filteredEmployes.length === 0 ? (
          <p className="rh-dept-modal__empty">
            {availableEmployes.length === 0
              ? "Tous les employés enregistrés sont déjà rattachés à ce département."
              : "Aucun employé ne correspond à votre recherche."}
          </p>
        ) : (
          filteredEmployes.map((emp) => {
            const checked = selectedIds.has(emp.id);
            return (
              <label
                key={emp.id}
                className={`rh-dept-associate__row${checked ? " is-selected" : ""}`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleSelection(emp.id)}
                />
                <ImagePreviewStub
                  name={emp.fullName}
                  src={emp.avatarUrl}
                  className="rh-dept-emp-avatar"
                />
                <span className="rh-dept-associate__info">
                  <span className="rh-dept-associate__name">{emp.fullName}</span>
                  <span className="rh-dept-associate__meta">
                    {[emp.poste, emp.departement || "Sans département"]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
              </label>
            );
          })
        )}
      </div>

      {error ? <p className="rh-dept-modal__error">{error}</p> : null}

      <div className="rh-dept-modal__footer">
        <button
          type="button"
          className="rh-dept-btn rh-dept-btn--outline"
          onClick={onClose}
          disabled={saving}
        >
          Annuler
        </button>
        <button
          type="button"
          className="rh-dept-btn rh-dept-btn--primary"
          onClick={handleConfirm}
          disabled={saving || selectedIds.size === 0}
        >
          {saving
            ? "Association…"
            : `Associer${selectedIds.size > 0 ? ` (${selectedIds.size})` : ""}`}
        </button>
      </div>
    </SurfaceModal>
  );
}
