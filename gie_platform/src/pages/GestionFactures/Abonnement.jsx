import React from "react";
import Breadcrumb from "../../components/navigation/Breadcrumb";
import ComingSoonNotice from "../../components/ui/ComingSoonNotice";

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
            <ComingSoonNotice title="Abonnements">
                Ce module est en cours de développement.
            </ComingSoonNotice>
        </div>
    );
}
