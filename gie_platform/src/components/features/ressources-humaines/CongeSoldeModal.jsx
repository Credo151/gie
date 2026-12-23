import React, { useEffect, useMemo, useState } from "react";
import SurfaceModal from "../../ui/SurfaceModal";
import RhSelect from "../../ui/RhSelect";
import { getConges } from "../../../services/congesService";
import { getActiveLeaveTypes } from "../../../services/leaveTypesService";
import { computeLeaveBalances, congeYear } from "../../../services/congesSolde";

function buildYearOptions(baseYear) {
  return [baseYear + 1, baseYear, baseYear - 1, baseYear - 2].map((y) => ({
    value: String(y),
    label: String(y),
  }));
}

/** Aperçu du solde de l'employé concerné par la demande, par type et par année. */
export default function CongeSoldeModal({ open, onClose, conge }) {
  const currentYear = new Date().getFullYear();
  const yearOptions = useMemo(() => buildYearOptions(currentYear), [currentYear]);
  const [annee, setAnnee] = useState(() => String(congeYear(conge, currentYear)));
  const [conges, setConges] = useState([]);
  const [types, setTypes] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (open && conge) setAnnee(String(congeYear(conge, currentYear)));
  }, [open, conge, currentYear]);

  useEffect(() => {
    if (!open || !conge?.employeId) return;
    setLoading(true);
    Promise.all([
      getConges({ employeId: conge.employeId }).catch(() => []),
      getActiveLeaveTypes().catch(() => []),
    ])
      .then(([list, leaveTypes]) => {
        setConges(list);
        setTypes(leaveTypes);
      })
      .finally(() => setLoading(false));
  }, [open, conge?.employeId]);

  const lignes = useMemo(
    () =>
      conge?.employeId
        ? computeLeaveBalances({
            types,
            conges,
            employeId: conge.employeId,
            year: Number(annee),
          })
        : [],
    [types, conges, conge?.employeId, annee],
  );

  if (!open) return null;

  const fmt = (n) => (n == null ? "—" : String(n));

  return (
    <SurfaceModal
      open={open}
      onClose={onClose}
      className="rh-conge-solde-modal"
      ariaLabel="Solde de congés"
    >
      <header className="rh-conge-solde-modal__header">
        <h3 className="rh-conge-solde-modal__title">
          Solde de congés{conge?.fullName ? ` — ${conge.fullName}` : ""}
        </h3>
        <div className="rh-conge-solde-modal__header-actions">
          <div className="rh-conge-solde-modal__filter">
            <span className="rh-conge-solde-modal__filter-label">Année :</span>
            <RhSelect
              id="rh-conge-solde-annee"
              value={annee}
              onChange={setAnnee}
              options={yearOptions}
              placeholder="Sélectionner"
            />
          </div>
          <button type="button" className="products-modal-close" onClick={onClose} aria-label="Fermer">
            ✕
          </button>
        </div>
      </header>

      <div className="rh-conge-solde-modal__table-wrap">
        {loading ? (
          <p className="rh-conge-solde-modal__empty">Chargement…</p>
        ) : (
          <table className="rh-conge-solde-modal__table">
            <thead>
              <tr>
                <th scope="col" className="rh-conge-solde-modal__th rh-conge-solde-modal__th--label" />
                <th scope="col" className="rh-conge-solde-modal__th">
                  Droit
                </th>
                <th scope="col" className="rh-conge-solde-modal__th">
                  Pris
                </th>
                <th scope="col" className="rh-conge-solde-modal__th">
                  En attente
                </th>
                <th scope="col" className="rh-conge-solde-modal__th">
                  Restant
                </th>
              </tr>
            </thead>
            <tbody>
              {lignes.map((row) => (
                <tr key={row.id ?? row.label}>
                  <th scope="row" className="rh-conge-solde-modal__row-label">
                    {row.label}
                  </th>
                  <td className="rh-conge-solde-modal__cell">
                    {row.unlimited
                      ? "Sans quota"
                      : row.carryOver > 0
                        ? `${row.available} (dont ${row.carryOver} reporté)`
                        : fmt(row.available)}
                  </td>
                  <td className="rh-conge-solde-modal__cell">{fmt(row.used)}</td>
                  <td className="rh-conge-solde-modal__cell">{fmt(row.pending)}</td>
                  <td className="rh-conge-solde-modal__cell rh-conge-solde-modal__cell--solde">
                    {fmt(row.remaining)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </SurfaceModal>
  );
}
