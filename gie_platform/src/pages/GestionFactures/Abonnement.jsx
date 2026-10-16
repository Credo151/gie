import React from "react";
import Breadcrumb from "../../components/navigation/Breadcrumb";

const breadcrumbItems = [
    { label: "Gestions factures", href: "#" },
    { label: "Abonnement", active: true },
];

export default function Abonnement() {
    return (
        <div style={{ padding: "8px 20px" }}>
            <Breadcrumb items={breadcrumbItems} />
            <h1 style={{ margin: "8px 0 24px", fontSize: "20px", fontWeight: "700", color: "#23140f" }}>
                Abonnement
            </h1>
            <div style={{ background: "#fff", borderRadius: "16px", padding: "32px", color: "#8b6b56" }}>
                Gestion des abonnements - à implémenter
            </div>
        </div>
    );
}
