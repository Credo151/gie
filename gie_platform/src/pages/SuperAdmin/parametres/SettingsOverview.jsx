import React from "react";
import { AlertTriangle, ChevronRight } from "lucide-react";
import { MODULE_LABELS } from "../../../constants/routes";
import {
  LOCALES,
  SECTION_IDS,
  SECTION_META,
  TIMEZONES,
  formatDateTime,
  formatDuration,
  labelOf,
} from "./settingsConfig";
import { SettingsPanel, StatusPill } from "./SettingsUi";

function OverviewCard({ sectionId, onOpen, rows, dirty }) {
  const { label, Icon } = SECTION_META[sectionId];
  return (
    <button
      type="button"
      className={`admin-settings-card${dirty ? " is-dirty" : ""}`}
      onClick={() => onOpen(sectionId)}
    >
      <header className="admin-settings-card__head">
        <span className="admin-param-shortcut__icon" aria-hidden>
          <Icon size={16} />
        </span>
        <strong>{label}</strong>
        {dirty ? (
          <span className="admin-settings-pill admin-settings-pill--warn">Non enregistré</span>
        ) : null}
        <ChevronRight size={16} aria-hidden className="admin-settings-card__chevron" />
      </header>
      <dl className="admin-settings-card__rows">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v || <span className="admin-settings-muted">Non renseigné</span>}</dd>
          </div>
        ))}
      </dl>
    </button>
  );
}

export default function SettingsOverview({
  settings,
  kppay,
  updatedAt,
  dirtySections = [],
  onOpen,
}) {
  const { platformName, supportEmail, defaultModules, extras } = settings;
  const kppayOn = kppay?.statut === "Actif";
  const cardProps = (sectionId) => ({
    sectionId,
    onOpen,
    dirty: dirtySections.includes(sectionId),
  });

  return (
    <SettingsPanel
      title="Vue d'ensemble"
      description="Configuration actuellement appliquée sur la plateforme. Cliquez sur une carte pour la modifier."
      aside={
        updatedAt ? (
          <p className="admin-form-meta">Mis à jour le {formatDateTime(updatedAt)}</p>
        ) : null
      }
    >
      {extras.maintenanceMode ? (
        <div className="admin-settings-alert" role="status">
          <AlertTriangle size={16} aria-hidden />
          <span>
            <strong>Mode maintenance actif.</strong> Les clients n’ont pas accès à la plateforme.
          </span>
        </div>
      ) : null}

      <div className="admin-settings-cards">
        <OverviewCard
          {...cardProps(SECTION_IDS.GENERAL)}
          rows={[
            ["Nom", platformName],
            ["Support", supportEmail],
            ["Langue", labelOf(LOCALES, extras.locale)],
            ["Fuseau · Devise", `${labelOf(TIMEZONES, extras.timezone)} · ${extras.defaultCurrency}`],
          ]}
        />
        <OverviewCard
          {...cardProps(SECTION_IDS.INSCRIPTIONS)}
          rows={[
            ["Inscription publique", <StatusPill on={extras.allowPublicRegistration} />],
            ["Alertes demandes", <StatusPill on={extras.notifyNewApplications} />],
            [
              "Destinataire",
              extras.notifyNewApplications ? extras.notifyEmail || supportEmail : "—",
            ],
          ]}
        />
        <OverviewCard
          {...cardProps(SECTION_IDS.SECURITE)}
          rows={[
            [
              "Maintenance",
              <StatusPill on={extras.maintenanceMode} tone={extras.maintenanceMode ? "warn" : "off"} />,
            ],
            ["Mots de passe renforcés", <StatusPill on={extras.requireStrongPasswords} />],
            ["Expiration de session", formatDuration(extras.sessionTimeoutMinutes)],
          ]}
        />
        <OverviewCard
          {...cardProps(SECTION_IDS.QUOTAS)}
          rows={[
            ["Alerte à", `${extras.employeeQuotaWarnPct} % du quota`],
            ["Tolérance de dépassement", `+${extras.employeeQuotaTolerancePct} %`],
          ]}
        />
        <OverviewCard
          {...cardProps(SECTION_IDS.MODULES)}
          rows={[
            [
              `${defaultModules.length} module${defaultModules.length > 1 ? "s" : ""}`,
              defaultModules.map((k) => MODULE_LABELS[k] || k).join(", "),
            ],
          ]}
        />
        <OverviewCard
          {...cardProps(SECTION_IDS.PAIEMENT)}
          rows={[
            ["Statut", <StatusPill on={kppayOn} onLabel="Actif" offLabel="Inactif" />],
            ["Type", kppay?.hebergement],
            ["Devises", kppay?.devises],
          ]}
        />
      </div>
    </SettingsPanel>
  );
}
