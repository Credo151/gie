import React from "react";
import Breadcrumb from "../../components/navigation/Breadcrumb";

const breadcrumbItems = [
    { label: "Gestions factures", href: "#" },
    { label: "Note de crédit", active: true },
];

export default function CreditNote() {
    return (
        <div style={{ padding: "8px 20px" }}>
            <Breadcrumb items={breadcrumbItems} />
            <h1 style={{ margin: "8px 0 24px", fontSize: "20px", fontWeight: "700", color: "#23140f" }}>
                Note de crédit
            </h1>
            <div style={{ background: "#fff", borderRadius: "16px", padding: "32px", color: "#8b6b56" }}>
                Gestion des notes de crédit - à implémenter
            </div>
        </div>
    );
}
