import React from "react";
import { SvgBenefice, SvgEmployees, SvgAlertes, SvgVentes, Arrow } from "../components/features/dashboard/Icons";

export const dashboardStatsMock = [
    {
        title: "Chiffre d'affaires global",
        value: "50 000 000 FCFA",
        subtitle: "Chiffre d'affaires global",
        Icon: null, // Placeholder for money icon
        trendIcon: <Arrow />,
        iconBgColor: "var(--Couleurs-Primaire-900, #2563EB)"
    },
    {
        title: "Bénéfice net",
        value: "30 000 000 FCFA",
        subtitle: "Chiffre d'affaires global",
        Icon: SvgBenefice,
        trendIcon: <Arrow />,
    },
    {
        title: "Employés actifs",
        value: "120",
        subtitle: "Chiffre d'affaires global",
        Icon: SvgEmployees,
        trendIcon: <Arrow />,
    },
    {
        title: "Filiales actives",
        value: "4",
        subtitle: "Bénin, Togo, Côte d'Ivoire, Sénégal",
        Icon: null, // Placeholder for branches icon
        trendIcon: <Arrow />,
    },
    {
        title: "Ventes du mois",
        value: "3 200",
        subtitle: "transactions",
        Icon: SvgVentes,
        trendIcon: <Arrow />,
    },
    {
        title: "Alertes stock",
        value: "8",
        subtitle: "produits en rupture",
        Icon: SvgAlertes,
        trendIcon: <Arrow />,
    }
];
