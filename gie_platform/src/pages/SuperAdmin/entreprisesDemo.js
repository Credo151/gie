import { ALL_MODULE_KEYS } from "../../constants/routes";

/** Exemples pour remplir la liste tant que peu d'entreprises sont inscrites. */
function modules(actifs) {
  return ALL_MODULE_KEYS.map((moduleKey, index) => ({
    moduleKey,
    enabled: index < actifs,
  }));
}

export function entrepriseDemoParId(id) {
  return ENTREPRISES_DEMO.find((entreprise) => String(entreprise.id) === String(id)) || null;
}

export const ENTREPRISES_DEMO = [
  {
    id: "demo-kp-services",
    demo: true,
    profil: "admin",
    name: "KP Services",
    slug: "kp-services",
    status: "active",
    companyType: "holding",
    country: "France",
    subsidiariesCount: 3,
    subsidiaries: [
      { id: "demo-nord", name: "Nord Logistique", country: "France", employesCount: 19, status: "active" },
      { id: "demo-estuaire", name: "Estuaire Conseil", country: "France", employesCount: 12, status: "active" },
      { id: "demo-lumiere", name: "Lumière Retail", country: "France", employesCount: 57, status: "active" },
    ],
    employesCount: 86,
    usersCount: 11,
    modules: modules(7),
  },
  {
    id: "demo-horizon",
    demo: true,
    profil: "admin",
    name: "Horizon Groupe",
    slug: "horizon-groupe",
    status: "suspended",
    companyType: "holding",
    country: "Côte d'Ivoire",
    subsidiariesCount: 2,
    subsidiaries: [
      { id: "demo-atlas", name: "Atlas Bâtiment", country: "Sénégal", employesCount: 42, status: "active" },
      { id: "demo-sable", name: "Sable & Co", country: "Côte d'Ivoire", employesCount: 8, status: "suspended" },
    ],
    employesCount: 34,
    usersCount: 4,
    modules: modules(3),
  },
  {
    id: "demo-atlas",
    demo: true,
    profil: "entreprise",
    name: "Atlas Bâtiment",
    slug: "atlas-batiment",
    status: "active",
    companyType: "standalone",
    subsidiariesCount: 0,
    employesCount: 42,
    usersCount: 6,
    modules: modules(5),
  },
  {
    id: "demo-nord",
    demo: true,
    profil: "entreprise",
    name: "Nord Logistique",
    slug: "nord-logistique",
    status: "active",
    companyType: "subsidiary",
    subsidiariesCount: 0,
    employesCount: 19,
    usersCount: 3,
    modules: modules(4),
  },
  {
    id: "demo-sable",
    demo: true,
    profil: "entreprise",
    name: "Sable & Co",
    slug: "sable-co",
    status: "suspended",
    companyType: "standalone",
    subsidiariesCount: 0,
    employesCount: 8,
    usersCount: 2,
    modules: modules(2),
  },
  {
    id: "demo-lumiere",
    demo: true,
    profil: "entreprise",
    name: "Lumière Retail",
    slug: "lumiere-retail",
    status: "active",
    companyType: "standalone",
    subsidiariesCount: 0,
    employesCount: 57,
    usersCount: 9,
    modules: modules(6),
  },
  {
    id: "demo-estuaire",
    demo: true,
    profil: "entreprise",
    name: "Estuaire Conseil",
    slug: "estuaire-conseil",
    status: "active",
    companyType: "subsidiary",
    subsidiariesCount: 0,
    employesCount: 12,
    usersCount: 2,
    modules: modules(3),
  },
];
