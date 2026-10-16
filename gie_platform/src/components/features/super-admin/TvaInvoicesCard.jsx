import React from "react";
import { formatCurrency, formatTotalsByCurrency } from "../../../utils/currency";

/** « 2026-03-15 » → « 15/03/2026 ». */
function formatIsoDate(iso) {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

/**
 * Carte « Factures émises » ou « Factures reçues » : total de TVA en tête, puis une ligne par facture.
 */
export default function TvaInvoicesCard({
  title,
  tvaLabel,
  tiersLabel,
  rows,
  totalTva,
  totalMontant,
  fallbackCurrency,
  showEntity = false,
  action = null,
  note = null,
  emptyText,
  onDelete = null,
  onOpenFile = null,
}) {
  return (
    <section className="admin-tva-card">
      <header className="admin-tva-card__head">
        <div>
          <h3>{title}</h3>
          <p>
            {rows.length} facture{rows.length > 1 ? "s" : ""} ·{" "}
            {formatTotalsByCurrency(totalMontant, fallbackCurrency).join(" · ")}
          </p>
        </div>
        {action}
      </header>

      <div className="admin-tva-card__total">
        <span>{tvaLabel}</span>
        {formatTotalsByCurrency(totalTva, fallbackCurrency).map((line) => (
          <strong key={line}>{line}</strong>
        ))}
      </div>

      {note ? <p className="admin-tva-card__note">{note}</p> : null}

      {rows.length === 0 ? (
        <p className="admin-empty-inline">{emptyText}</p>
      ) : (
        <div className="admin-tva-table-wrap">
          <table className="admin-tva-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>{tiersLabel}</th>
                <th>N° facture</th>
                <th className="is-num">Montant</th>
                <th className="is-num">TVA</th>
                {onDelete ? <th aria-label="Actions" /> : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={`${row.entityId}-${row.id}`}>
                  <td className="is-nowrap">{formatIsoDate(row.date)}</td>
                  <td>
                    <span className="admin-tva-table__tiers">{row.tiers || "—"}</span>
                    {showEntity ? (
                      <span className="admin-tva-table__entity">{row.entityName}</span>
                    ) : null}
                  </td>
                  <td className="is-nowrap">
                    {row.numero || "—"}
                    {onOpenFile && row.hasFile ? (
                      <button
                        type="button"
                        className="admin-tva-table__file"
                        onClick={() => onOpenFile(row)}
                        title={`Ouvrir ${row.fileName}`}
                        aria-label={`Ouvrir le justificatif de la facture ${row.numero}`}
                      >
                        PDF
                      </button>
                    ) : null}
                  </td>
                  <td className="is-num is-nowrap">{formatCurrency(row.montant, row.devise)}</td>
                  <td className="is-num is-nowrap">
                    {row.tva == null ? (
                      <span className="admin-tva-table__na" title="Facture sans lignes détaillées">
                        —
                      </span>
                    ) : (
                      <strong>{formatCurrency(row.tva, row.devise)}</strong>
                    )}
                  </td>
                  {onDelete ? (
                    <td className="is-action">
                      <button
                        type="button"
                        className="admin-tva-table__delete"
                        onClick={() => onDelete(row)}
                        aria-label={`Supprimer la facture ${row.numero} de ${row.tiers}`}
                        title="Supprimer"
                      >
                        ×
                      </button>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
