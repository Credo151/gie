import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ADMIN_BASE } from "../../../constants/routes";
import { getQuotaAlerts } from "../../../services/companiesService";
import Badge from "../../../pages/SuperAdmin/dashboard/Badge";
import Panel from "../../../pages/SuperAdmin/dashboard/Panel";
import { formatNumber } from "../../../pages/SuperAdmin/dashboard/formatters";

const NIVEAUX = {
  near: { ton: "info", label: "Proche du plafond" },
  reached: { ton: "attention", label: "Quota atteint" },
  tolerance: { ton: "attention", label: "Quota dépassé" },
  blocked: { ton: "danger", label: "Bloqué" },
};

/** Clients à contacter pour augmenter leur plafond ou les faire passer à l'offre supérieure. */
export default function QuotaAlertsPanel({ delay = 0 }) {
  const [alerts, setAlerts] = useState([]);

  useEffect(() => {
    let cancelled = false;
    getQuotaAlerts()
      .then((list) => {
        if (!cancelled) setAlerts(list);
      })
      .catch(() => {
        if (!cancelled) setAlerts([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (alerts.length === 0) return null;

  return (
    <Panel
      title="Clients proches de leur plafond d'employés"
      delay={delay}
      action={<Badge ton="attention">{formatNumber(alerts.length)}</Badge>}
      bodyClassName="px-0 pb-1"
    >
      <ul className="m-0 list-none p-0">
        {alerts.map((alert) => {
          const niveau = NIVEAUX[alert.level] || NIVEAUX.near;
          return (
            <li key={alert.companyId} className="border-t border-slate-100 first:border-t-0">
              <Link
                to={`${ADMIN_BASE}/entreprises/${alert.companyId}`}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 no-underline transition-colors hover:bg-slate-50"
              >
                <span className="min-w-0">
                  <strong className="block truncate text-[13px] text-slate-800">{alert.name}</strong>
                  <span className="text-[11px] text-slate-500">
                    {formatNumber(alert.current)} / {formatNumber(alert.quota)} employés ({alert.usagePct} %)
                    {alert.entitiesCount > 1 ? ` · ${alert.entitiesCount} entités` : ""}
                    {alert.overage > 0 ? ` · surplus ${formatNumber(alert.overage)}` : ""}
                  </span>
                </span>
                <Badge ton={niveau.ton}>{niveau.label}</Badge>
              </Link>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
