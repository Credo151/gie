import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ADMIN_BASE } from "../../../constants/routes";
import { getEmployeeCountRequests } from "../../../services/companiesService";
import Badge from "../../../pages/SuperAdmin/dashboard/Badge";
import Panel from "../../../pages/SuperAdmin/dashboard/Panel";
import { formatNumber } from "../../../pages/SuperAdmin/dashboard/formatters";

/** Demandes de changement d'effectif déclaré à accepter ou refuser depuis la fiche entreprise. */
export default function EmployeeCountRequestsPanel({ delay = 0 }) {
  const [requests, setRequests] = useState([]);

  useEffect(() => {
    let cancelled = false;
    getEmployeeCountRequests()
      .then((list) => {
        if (!cancelled) setRequests(list);
      })
      .catch(() => {
        if (!cancelled) setRequests([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (requests.length === 0) return null;

  return (
    <Panel
      title="Demandes de changement d'effectif"
      delay={delay}
      action={<Badge ton="attention">{formatNumber(requests.length)}</Badge>}
      bodyClassName="px-0 pb-1"
    >
      <ul className="m-0 list-none p-0">
        {requests.map((request) => (
          <li key={request.companyId} className="border-t border-slate-100 first:border-t-0">
            <Link
              to={`${ADMIN_BASE}/entreprises/${request.companyId}`}
              className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 no-underline transition-colors hover:bg-slate-50"
            >
              <span className="min-w-0">
                <strong className="block truncate text-[13px] text-slate-800">
                  {request.companyName}
                </strong>
                <span className="text-[11px] text-slate-500">
                  {request.employeeCountLabel || "Non renseigné"} → {request.requestLabel} ·{" "}
                  {formatNumber(request.billableCount)} employés facturables
                  {request.requestedBy ? ` · par ${request.requestedBy}` : ""}
                </span>
              </span>
              <Badge ton="info">À traiter</Badge>
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
