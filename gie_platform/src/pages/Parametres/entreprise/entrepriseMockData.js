/** Données de démonstration — uniquement si VITE_USE_MOCK_JSON=true */

import { USE_MOCK_JSON } from "../../../services/dataConfig";

/** Profil démo GIE — pays/ville hérités du lien Quitus (plus saisis ici). */
export const DEFAULT_COMPANY_PROFILE = {
  companyName: "K-POLYGONE Multinational",
  country: "",
  city: "",
  address: "72 Rue Faubourg Saint Honoré - 75008 Paris - France",
  matriculePrefix: "KP",
};

export const MOCK_LOCATIONS = [
  {
    id: 1,
    city: "Cotonou",
    subtitle: "Cadjèhoun, festival des glace",
    manager: "AGBOSSOU Claude",
    phone: "+229 0157761210",
    status: "Actif",
  },
  {
    id: 2,
    city: "Lomé",
    subtitle: "Festival des cultures",
    manager: "KOUDAH Kossi",
    phone: "+228 0201234567",
    status: "Inactif",
  },
  {
    id: 3,
    city: "Accra",
    subtitle: "Durbar festival",
    manager: "OWUSU Kwame",
    phone: "+233 0509876543",
    status: "Actif",
  },
  {
    id: 4,
    city: "Abidjan",
    subtitle: "Fête de la musique",
    manager: "KOUADIO Mireille",
    phone: "+225 0704567890",
    status: "Inactif",
  },
  {
    id: 5,
    city: "Bamako",
    subtitle: "Festival du rire",
    manager: "DIARRA Moussa",
    phone: "+223 0801234567",
    status: "Actif",
  },
  {
    id: 6,
    city: "Ouagadougou",
    subtitle: "Semaine de la culture",
    manager: "TRAORE Aissatou",
    phone: "+226 0609876543",
    status: "Inactif",
  },
];

export const ENTREPRISE_TABS = [
  { id: "info", label: "Info entreprise" },
  { id: "localisation", label: "Localisation" },
  { id: "conges", label: "Congés" },
  { id: "modules", label: "Modules" },
  { id: "quitus", label: "Quitus" },
  { id: "utilisateurs", label: "Gestion Utilisateurs" },
  { id: "roles", label: "Rôles et permissions" },
];

/** Emplacements — vide en mode API (données réelles à brancher plus tard). */
export function getEntrepriseLocations() {
  return USE_MOCK_JSON ? MOCK_LOCATIONS : [];
}
