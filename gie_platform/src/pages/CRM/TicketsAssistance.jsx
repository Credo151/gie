import React from "react";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";

export default function TicketsAssistance() {
  return (
    <div className="crm-page-body">
      <BreadcrumbTrail
        items={[
          { label: "CRM", to: "/crm/clients" },
          { label: "Tickets d'assistance", current: true },
        ]}
      />
      <h3 style={{ margin: "8px 0 12px", color: "#23140f" }}>Tickets d'assistance</h3>
      <p style={{ color: "#5c534d", maxWidth: 560 }}>
        Cette section sera branchée sur le flux de tickets (création, suivi, affectation). Pour l’instant, aucun backend n’est connecté.
      </p>
    </div>
  );
}
