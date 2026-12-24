import React from "react";
import EmptyState from "./EmptyState";
import "../../styles/components.css";

/**
 * Composant Table réutilisable
 *
 * @param {Array}    headers   - [{ key, label, align?, width?, minWidth? }]
 * @param {Array}    data      - Données à afficher
 * @param {Function} renderRow - (item, index) => <td>…</td> (colonnes de la ligne)
 * @param {string}   className - Classe additionnelle sur le container
 */
export default function Table({ headers = [], data = [], renderRow, className = "" }) {
    return (
        <div className={`ui-table-container ${className}`}>
            <table className="ui-table">
                <thead>
                    <tr>
                        {headers.map((h) => (
                            <th
                                key={h.key}
                                className={`ui-table-th ui-table-cell--${h.align || "left"}`}
                                style={{
                                    ...(h.width ? { width: h.width } : {}),
                                    ...(h.minWidth ? { minWidth: h.minWidth } : {}),
                                }}
                            >
                                {h.label}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {data.length > 0 ? (
                        data.map((item, idx) => (
                            <tr key={item.id ?? idx} className="ui-table-body-row">
                                {renderRow ? (
                                    renderRow(item, idx)
                                ) : (
                                    headers.map((h) => (
                                        <td key={h.key} className={`ui-table-td ui-table-cell--${h.align || "left"}`}>
                                            {item[h.key]}
                                        </td>
                                    ))
                                )}
                            </tr>
                        ))
                    ) : (
                        <tr>
                            <td colSpan={headers.length} className="ui-table-empty">
                                <EmptyState
                                    compact
                                    icon="document"
                                    title="Aucune donnée"
                                    hint="Les éléments apparaîtront ici dès qu'ils seront enregistrés."
                                    className="ui-empty--embedded"
                                />
                            </td>
                        </tr>
                    )}
                </tbody>
            </table>
        </div>
    );
}
