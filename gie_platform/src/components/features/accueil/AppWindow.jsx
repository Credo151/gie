import React from "react";
import kpLogo from "../../../assets/kp-logo.png";

const NAV = [
  { label: "Tableau de bord", match: [""] },
  { label: "RH & paie", match: ["rh"] },
  { label: "Facturation", match: ["factures"] },
  { label: "CRM", match: ["crm"] },
  { label: "Statistiques", match: ["statistiques"] },
  { label: "Groupe", match: ["groupe"] },
];

export default function AppWindow({ path = "", screenKey, compact = false, children }) {
  const section = path.split("/")[0];
  return (
    <div className={`lp-app${compact ? " lp-app--compact" : ""}`} aria-hidden="true">
      <div className="lp-app__bar">
        <span />
        <span />
        <span />
        <p>app.gie-platform.com/{path}</p>
      </div>
      <div className="lp-app__body">
        {compact ? null : (
          <aside className="lp-app__side">
            <div className="lp-app__brand">
              <b>
                <img src={kpLogo} alt="" />
              </b>
              <span>GIE</span>
            </div>
            {NAV.map((item) => (
              <div
                key={item.label}
                className={`lp-app__nav${item.match.includes(section) ? " is-on" : ""}`}
              >
                <i />
                {item.label}
              </div>
            ))}
          </aside>
        )}
        <div className="lp-app__main" key={screenKey}>
          {children}
        </div>
      </div>
    </div>
  );
}
