import { COMPANY_TYPE_LABELS } from "../../../constants/companyTypes";
import { MODULE_LABELS } from "../../../constants/routes";
import { countryDisplayLabel } from "../../../utils/countryFlag";

const MONTH_LABELS = [
  "janv.",
  "fevr.",
  "mars",
  "avr.",
  "mai",
  "juin",
  "juil.",
  "aout",
  "sept.",
  "oct.",
  "nov.",
  "dec.",
];

function parseDate(value) {
  if (!value) {
    return null;
  }

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function startOfMonth(date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function flattenCompanies(list, output = [], seen = new Set()) {
  (Array.isArray(list) ? list : []).forEach((company) => {
    if (!company) {
      return;
    }

    const key = String(company.id ?? `${company.name}-${output.length}`);
    if (seen.has(key)) {
      return;
    }

    seen.add(key);
    output.push(company);

    if (Array.isArray(company.subsidiaries) && company.subsidiaries.length > 0) {
      flattenCompanies(company.subsidiaries, output, seen);
    }
  });

  return output;
}

function getEnabledModules(company) {
  const modules = Array.isArray(company?.modules) ? company.modules : [];

  return modules
    .map((entry) => {
      if (typeof entry === "string") {
        return entry;
      }

      if (entry?.enabled === false) {
        return null;
      }

      return entry?.moduleKey ?? null;
    })
    .filter(Boolean);
}

function countBetween(items, getDate, from, to) {
  return (Array.isArray(items) ? items : []).reduce((count, item) => {
    const date = parseDate(getDate(item));

    if (!date || date < from || date >= to) {
      return count;
    }

    return count + 1;
  }, 0);
}

function relativeVariation(currentValue, previousValue) {
  if (!Number.isFinite(currentValue) || !Number.isFinite(previousValue)) {
    return null;
  }

  if (previousValue === 0) {
    return currentValue > 0 ? 1 : 0;
  }

  return (currentValue - previousValue) / Math.abs(previousValue);
}

function buildMonthlyEvolution(companies, applications, total, now) {
  const anchor = startOfMonth(now);

  const evolution = Array.from({ length: 12 }, (_, index) => {
    const monthStart = new Date(
      anchor.getFullYear(),
      anchor.getMonth() - (11 - index),
      1,
    );
    const monthEnd = new Date(
      monthStart.getFullYear(),
      monthStart.getMonth() + 1,
      1,
    );

    const inscriptions = countBetween(
      companies,
      (company) => company.createdAt,
      monthStart,
      monthEnd,
    );
    const demandes = countBetween(
      applications,
      (application) => application.createdAt,
      monthStart,
      monthEnd,
    );
    const traitees = (Array.isArray(applications) ? applications : []).filter(
      (application) => {
        if (application?.status === "pending") {
          return false;
        }

        const processedAt = parseDate(
          application.reviewedAt ??
            application.updatedAt ??
            application.createdAt,
        );

        return processedAt && processedAt >= monthStart && processedAt < monthEnd;
      },
    ).length;

    const cumul = companies.filter((company) => {
      const createdAt = parseDate(company.createdAt);
      return createdAt && createdAt < monthEnd;
    }).length;

    return {
      mois: MONTH_LABELS[monthStart.getMonth()],
      inscriptions,
      demandes,
      traitees,
      cumul,
    };
  });

  if (evolution.length > 0 && total > evolution[evolution.length - 1].cumul) {
    evolution[evolution.length - 1].cumul = total;
  }

  return evolution;
}

function buildHealthIndicators({
  total,
  activeCompanies,
  withQuitus,
  averageModules,
  averageProcessingDelay,
}) {
  const activeRate = total > 0 ? activeCompanies / total : 0;
  const quitusRate = total > 0 ? withQuitus / total : 0;

  return [
    {
      id: "actives",
      label: "Taux d'entreprises actives",
      valeur: activeRate,
      format: "percent",
      detail: `${activeCompanies} sur ${total}`,
      ton: activeRate >= 0.9 ? "ok" : activeRate >= 0.7 ? "attention" : "danger",
    },
    {
      id: "quitus",
      label: "Offre GIE + Quitus",
      valeur: quitusRate,
      format: "percent",
      detail: `${withQuitus} entreprise${withQuitus > 1 ? "s" : ""}`,
      ton: quitusRate >= 0.4 ? "ok" : "info",
    },
    {
      id: "modules",
      label: "Modules actifs / entreprise",
      valeur: averageModules,
      format: "number",
      detail: "moyenne plateforme",
      ton: averageModules >= 3 ? "ok" : averageModules >= 1.5 ? "attention" : "danger",
    },
    {
      id: "delai",
      label: "Delai moyen de traitement",
      valeur: averageProcessingDelay,
      format: "days",
      detail:
        averageProcessingDelay == null
          ? "Pas encore de dossier traite"
          : "sur les demandes traitees",
      ton:
        averageProcessingDelay == null
          ? "neutre"
          : averageProcessingDelay <= 3
            ? "ok"
            : averageProcessingDelay <= 7
              ? "attention"
              : "danger",
    },
  ];
}

function buildAlerts({
  pendingApplications,
  stalePendingApplications,
  suspendedCompanies,
  quitusRate,
}) {
  const alerts = [];

  if (pendingApplications > 0) {
    alerts.push({
      id: "pending",
      niveau: stalePendingApplications > 0 ? "danger" : "attention",
      titre: `${pendingApplications} demande${pendingApplications > 1 ? "s" : ""} a examiner`,
      detail:
        stalePendingApplications > 0
          ? `dont ${stalePendingApplications} en attente depuis plus de 7 jours`
          : "Des dossiers attendent une reponse",
    });
  }

  if (suspendedCompanies > 0) {
    alerts.push({
      id: "suspended",
      niveau: "attention",
      titre: `${suspendedCompanies} entreprise${suspendedCompanies > 1 ? "s" : ""} suspendue${suspendedCompanies > 1 ? "s" : ""}`,
      detail: "Acces a surveiller",
    });
  }

  if (quitusRate < 0.25) {
    alerts.push({
      id: "quitus",
      niveau: "info",
      titre: "Adoption Quitus encore faible",
      detail: "Les modules finances et facturation restent peu actives",
    });
  }

  if (alerts.length === 0) {
    alerts.push({
      id: "ok",
      niveau: "ok",
      titre: "Plateforme stable",
      detail: "Aucune alerte prioritaire pour le moment",
    });
  }

  return alerts;
}

export function buildPlatformDashboard({
  companies = [],
  applications = [],
  stats = null,
  maintenant = new Date(),
} = {}) {
  const entreprises = flattenCompanies(companies);
  const demandes = Array.isArray(applications) ? applications : [];

  const total = Number.isFinite(stats?.companies) ? stats.companies : entreprises.length;
  const activeCompanies = Number.isFinite(stats?.activeCompanies)
    ? stats.activeCompanies
    : entreprises.filter((company) => company?.status === "active").length;
  const subsidiaries = Number.isFinite(stats?.subsidiaries)
    ? stats.subsidiaries
    : entreprises.filter((company) => company?.companyType === "subsidiary").length;
  const mothers = Number.isFinite(stats?.mothers)
    ? stats.mothers
    : entreprises.filter((company) => company?.companyType === "mother").length;
  const holdings = entreprises.filter(
    (company) => company?.companyType === "holding",
  ).length;
  const standalone = entreprises.filter(
    (company) => !company?.companyType || company.companyType === "standalone",
  ).length;
  const suspendedCompanies = Math.max(total - activeCompanies, 0);
  const withQuitus = entreprises.filter((company) => Boolean(company?.withQuitus)).length;

  const pendingApplications = Number.isFinite(stats?.pendingApplications)
    ? stats.pendingApplications
    : demandes.filter((application) => application?.status === "pending").length;
  const approvedApplications = demandes.filter(
    (application) => application?.status === "approved",
  ).length;
  const rejectedApplications = demandes.filter(
    (application) => application?.status === "rejected",
  ).length;

  const totalEnabledModules = entreprises.reduce(
    (sum, company) => sum + getEnabledModules(company).length,
    0,
  );
  const averageModules = total > 0 ? totalEnabledModules / total : 0;

  const now = parseDate(maintenant) ?? new Date();
  const from30Days = new Date(now);
  from30Days.setDate(from30Days.getDate() - 30);
  const from60Days = new Date(now);
  from60Days.setDate(from60Days.getDate() - 60);

  const nouvelles30 = countBetween(
    entreprises,
    (company) => company.createdAt,
    from30Days,
    now,
  );
  const nouvelles30Precedent = countBetween(
    entreprises,
    (company) => company.createdAt,
    from60Days,
    from30Days,
  );
  const demandes30 = countBetween(
    demandes,
    (application) => application.createdAt,
    from30Days,
    now,
  );
  const demandes30Precedent = countBetween(
    demandes,
    (application) => application.createdAt,
    from60Days,
    from30Days,
  );
  const traitees30 = demandes.filter((application) => {
    if (application?.status === "pending") {
      return false;
    }

    const processedAt = parseDate(
      application.reviewedAt ?? application.updatedAt ?? application.createdAt,
    );

    return processedAt && processedAt >= from30Days && processedAt < now;
  }).length;

  const processingDelays = demandes
    .filter((application) => application?.status !== "pending")
    .map((application) => {
      const createdAt = parseDate(application.createdAt);
      const processedAt = parseDate(
        application.reviewedAt ?? application.updatedAt,
      );

      if (!createdAt || !processedAt) {
        return null;
      }

      return Math.max(0, (processedAt - createdAt) / (1000 * 60 * 60 * 24));
    })
    .filter((delay) => delay != null);

  const averageProcessingDelay = processingDelays.length
    ? processingDelays.reduce((sum, delay) => sum + delay, 0) / processingDelays.length
    : null;

  const stalePendingApplications = demandes.filter((application) => {
    if (application?.status !== "pending") {
      return false;
    }

    const createdAt = parseDate(application.createdAt);
    if (!createdAt) {
      return false;
    }

    return (now - createdAt) / (1000 * 60 * 60 * 24) >= 7;
  }).length;

  const evolution = buildMonthlyEvolution(entreprises, demandes, total, now);

  const parType = [
    {
      cle: "holding",
      nom: COMPANY_TYPE_LABELS.holding,
      valeur: holdings,
    },
    {
      cle: "mother",
      nom: COMPANY_TYPE_LABELS.mother,
      valeur: mothers,
    },
    {
      cle: "subsidiary",
      nom: COMPANY_TYPE_LABELS.subsidiary,
      valeur: subsidiaries,
    },
    {
      cle: "standalone",
      nom: COMPANY_TYPE_LABELS.standalone,
      valeur: standalone,
    },
  ].filter((item) => item.valeur > 0);

  const countryMap = new Map();
  entreprises.forEach((company) => {
    const country = countryDisplayLabel(company?.country) || String(company?.country || "Non renseigne").trim() || "Non renseigne";
    countryMap.set(country, (countryMap.get(country) || 0) + 1);
  });

  const parPays = [...countryMap.entries()]
    .map(([nom, valeur]) => ({ nom, valeur }))
    .sort((left, right) => right.valeur - left.valeur)
    .slice(0, 6);

  const moduleMap = new Map();
  entreprises.forEach((company) => {
    getEnabledModules(company).forEach((moduleKey) => {
      moduleMap.set(moduleKey, (moduleMap.get(moduleKey) || 0) + 1);
    });
  });

  const parModule = Object.keys(MODULE_LABELS)
    .map((key) => ({
      cle: key,
      nom: MODULE_LABELS[key],
      valeur: moduleMap.get(key) || 0,
    }))
    .filter((item) => item.valeur > 0)
    .sort((left, right) => right.valeur - left.valeur);

  const activeRate = total > 0 ? activeCompanies / total : 0;
  const quitusRate = total > 0 ? withQuitus / total : 0;
  const scoreGestion = Math.max(
    0,
    Math.min(
      100,
      Math.round(activeRate * 40) +
        Math.round(Math.min(1, traitees30 / Math.max(demandes30 || 1, 1)) * 20) +
        Math.round(Math.max(0, 20 - stalePendingApplications * 4)) +
        Math.round(quitusRate * 10) +
        Math.round(Math.min(averageModules, 5) * 2),
    ),
  );

  const sante = buildHealthIndicators({
    total,
    activeCompanies,
    withQuitus,
    averageModules,
    averageProcessingDelay,
  });

  const alertes = buildAlerts({
    pendingApplications,
    stalePendingApplications,
    suspendedCompanies,
    quitusRate,
  });

  const kpis = [
    {
      id: "entreprises",
      label: "Entreprises",
      aide: "inscrites sur GIE",
      valeur: total,
      variation: relativeVariation(nouvelles30, nouvelles30Precedent),
      variationLabel: "creations sur 30 j",
      ton: "marque",
    },
    {
      id: "actives",
      label: "Actives",
      aide: `${Math.round(activeRate * 100)} % du parc`,
      valeur: activeCompanies,
      ton: "vert",
    },
    {
      id: "filiales",
      label: "Filiales",
      aide: `${mothers} mère${mothers > 1 ? "s" : ""} · ${subsidiaries} filiale${subsidiaries > 1 ? "s" : ""}`,
      valeur: subsidiaries,
      ton: "bleu",
    },
    {
      id: "demandes",
      label: "Demandes",
      aide: "en attente de reponse",
      valeur: pendingApplications,
      variation: relativeVariation(demandes30, demandes30Precedent),
      variationLabel: "recues sur 30 j",
      ton: "orange",
      inverse: true,
    },
  ];

  const flux = {
    nouvelles30,
    demandes30,
    traitees30,
    avecQuitus: withQuitus,
    sieges: holdings,
    meres: mothers,
    autonomes: standalone,
    suspendues: suspendedCompanies,
    scoreGestion,
  };

  const totaux = {
    entreprises: total,
    actives: activeCompanies,
    filiales: subsidiaries,
    meres: mothers,
    sieges: holdings,
    autonomes: standalone,
    suspendues: suspendedCompanies,
    avecQuitus: withQuitus,
    demandes: demandes.length,
    demandesEnAttente: pendingApplications,
    demandesApprouvees: approvedApplications,
    demandesRefusees: rejectedApplications,
  };

  return {
    kpis,
    evolution,
    parType,
    parPays,
    parModule,
    sante,
    alertes,
    flux,
    totaux,
  };
}
