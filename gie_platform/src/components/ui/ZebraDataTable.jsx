import React from "react";

/**
 * Tableau données en colonnes (en-tête doré, lignes zébrées) — réutilisable CRM / listes.
 * @param {{ key: string, header: React.ReactNode, headerClassName?: string, cellClassName?: string, align?: "left"|"center"|"right", render: (row: object) => React.ReactNode }[]} columns
 * @param {object[]} rows
 * @param {(row: object) => string|number} getRowKey
 */
export default function ZebraDataTable({ columns = [], rows = [], getRowKey, onRowClick, highlightedId }) {
  return (
    <div className="crm-table-card">
      <div className="crm-table-scroll">
        <table className="products-table categories-table crm-data-table">
          <thead>
            <tr className="categories-thead">
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={col.headerClassName}
                  style={{ textAlign: col.align || "left" }}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => {
              const key = getRowKey(row);
              const isHighlighted = highlightedId != null && String(key) === String(highlightedId);
              return (
                <tr
                  key={key}
                  className="categories-row crm-data-table__row"
                  onClick={onRowClick ? () => onRowClick(row, index) : undefined}
                  style={{
                    ...(onRowClick ? { cursor: "pointer" } : undefined),
                    ...(isHighlighted ? { backgroundColor: "#fff6d6" } : {}),
                  }}
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={col.cellClassName}
                      style={{ textAlign: col.align || "left" }}
                    >
                      {typeof col.render === "function" ? col.render(row, index) : row[col.key]}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
