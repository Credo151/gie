import { PARAMETRES_SUBMENU } from "../../../constants/adminMenu";

export const DEFAULT_EXTRAS = {
  supportPhone: "",
  publicUrl: "",
  timezone: "Africa/Abidjan",
  locale: "fr-FR",
  defaultCurrency: "XOF",
  allowPublicRegistration: true,
  notifyNewApplications: true,
  notifyEmail: "",
  maintenanceMode: false,
  maintenanceMessage:
    "La plateforme est temporairement en maintenance. Réessayez plus tard.",
  sessionTimeoutMinutes: 480,
  requireStrongPasswords: true,
  employeeQuotaTolerancePct: 10,
  employeeQuotaWarnPct: 80,
};

export const TIMEZONES = [
  { value: "Africa/Abidjan", label: "Abidjan (GMT)" },
  { value: "Africa/Dakar", label: "Dakar (GMT)" },
  { value: "Africa/Douala", label: "Douala (GMT+1)" },
  { value: "Africa/Kinshasa", label: "Kinshasa (GMT+1)" },
  { value: "Africa/Libreville", label: "Libreville (GMT+1)" },
  { value: "Africa/Lome", label: "Lomé (GMT)" },
  { value: "Europe/Paris", label: "Paris (GMT+1/+2)" },
  { value: "UTC", label: "UTC" },
];

export const LOCALES = [
  { value: "fr-FR", label: "Français (France)" },
  { value: "fr-CI", label: "Français (Côte d'Ivoire)" },
  { value: "fr-SN", label: "Français (Sénégal)" },
  { value: "en-US", label: "English (US)" },
];

export const CURRENCIES = ["XOF", "XAF", "EUR", "USD", "CDF", "GNF"];

export const SECTION_IDS = {
  OVERVIEW: "apercu",
  GENERAL: "general",
  INSCRIPTIONS: "inscriptions",
  SECURITE: "securite",
  QUOTAS: "quotas",
  MODULES: "modules",
  PAIEMENT: "paiement",
};

const toSectionId = (to) => (to === "." ? SECTION_IDS.OVERVIEW : to);

export const SECTION_META = Object.fromEntries(
  PARAMETRES_SUBMENU.map(({ to, label, icon }) => [
    toSectionId(to),
    { id: toSectionId(to), label, Icon: icon },
  ]),
);

export const ALL_SECTION_IDS = Object.keys(SECTION_META);

export function mergeExtras(raw) {
  return { ...DEFAULT_EXTRAS, ...(raw && typeof raw === "object" ? raw : {}) };
}

export function labelOf(options, value) {
  return options.find((o) => o.value === value)?.label || value;
}

export function formatDateTime(value) {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString("fr-FR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDuration(minutes) {
  const m = Number(minutes) || 0;
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h} h ${rest}` : `${h} h`;
}
