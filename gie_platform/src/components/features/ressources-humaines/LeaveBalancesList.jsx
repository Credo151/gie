import React from "react";

function plural(n, word) {
  return `${n} ${word}${Math.abs(n) > 1 ? "s" : ""}`;
}

/** Solde de chaque type de congé (quota, report, pris, en attente, restant). */
export default function LeaveBalancesList({ balances, year, title = "Mes soldes par type" }) {
  const rows = balances || [];
  if (!rows.length) return null;

  return (
    <section className="leave-balances" aria-label={title}>
      <header className="leave-balances__head">
        <h2 className="leave-balances__title">{title}</h2>
        {year ? <span className="leave-balances__year">Année {year}</span> : null}
      </header>
      <ul className="leave-balances__grid">
        {rows.map((b) => {
          const consumed = (b.used || 0) + (b.pending || 0);
          const pctUsed =
            !b.unlimited && b.available > 0 ? Math.min(100, (b.used / b.available) * 100) : 0;
          const pctPending =
            !b.unlimited && b.available > 0
              ? Math.min(100 - pctUsed, (b.pending / b.available) * 100)
              : 0;
          return (
            <li key={b.id ?? b.label} className="leave-balances__card">
              <p className="leave-balances__label">{b.label}</p>
              {b.unlimited ? (
                <>
                  <p className="leave-balances__value">
                    {consumed}
                    <span> {consumed > 1 ? "jours posés" : "jour posé"}</span>
                  </p>
                  <p className="leave-balances__meta">Sans quota annuel</p>
                </>
              ) : (
                <>
                  <p className="leave-balances__value">
                    {b.remaining}
                    <span> / {plural(b.available, "jour")} restants</span>
                  </p>
                  <div className="leave-balances__bar" aria-hidden>
                    <span
                      className="leave-balances__bar-used"
                      style={{ width: `${pctUsed}%` }}
                    />
                    <span
                      className="leave-balances__bar-pending"
                      style={{ width: `${pctPending}%` }}
                    />
                  </div>
                  <p className="leave-balances__meta">
                    {plural(b.used, "jour")} pris
                    {b.pending > 0 ? ` · ${b.pending} en attente` : ""}
                    {b.carryOver > 0 ? ` · dont ${b.carryOver} reporté(s)` : ""}
                  </p>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
