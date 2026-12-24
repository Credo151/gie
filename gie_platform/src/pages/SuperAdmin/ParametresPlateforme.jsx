import React, { useMemo } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { ADMIN_BASE } from "../../constants/routes";
import ListPageHeader from "../../components/ui/ListPageHeader";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import authService from "../../services/authService";
import { isStrictSuperAdmin } from "../../utils/authRedirect";
import { PASSERELLE_HEBERGEE } from "../../utils/invoicePayment";
import usePlatformSettings from "./parametres/usePlatformSettings";
import SettingsOverview from "./parametres/SettingsOverview";
import { SaveBar } from "./parametres/SettingsUi";
import {
  GeneralSection,
  InscriptionsSection,
  ModulesSection,
  PaiementSection,
  QuotasSection,
  SecuriteSection,
} from "./parametres/SettingsSections";
import {
  ALL_SECTION_IDS,
  SECTION_IDS,
  SECTION_META,
  formatDateTime,
} from "./parametres/settingsConfig";

const PARAMETRES_BASE = `${ADMIN_BASE}/parametres`;

const SECTION_FIELDS = {
  [SECTION_IDS.GENERAL]: {
    root: ["platformName", "supportEmail"],
    extras: ["supportPhone", "publicUrl", "timezone", "locale", "defaultCurrency"],
  },
  [SECTION_IDS.INSCRIPTIONS]: {
    extras: ["allowPublicRegistration", "notifyNewApplications", "notifyEmail"],
  },
  [SECTION_IDS.SECURITE]: {
    extras: ["maintenanceMode", "maintenanceMessage", "sessionTimeoutMinutes", "requireStrongPasswords"],
  },
  [SECTION_IDS.QUOTAS]: {
    extras: ["employeeQuotaTolerancePct", "employeeQuotaWarnPct"],
  },
  [SECTION_IDS.MODULES]: { root: ["defaultModules"] },
};

const SECTION_COMPONENTS = {
  [SECTION_IDS.GENERAL]: GeneralSection,
  [SECTION_IDS.INSCRIPTIONS]: InscriptionsSection,
  [SECTION_IDS.SECURITE]: SecuriteSection,
  [SECTION_IDS.QUOTAS]: QuotasSection,
  [SECTION_IDS.MODULES]: ModulesSection,
};

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function sectionIsDirty(id, current, saved) {
  const fields = SECTION_FIELDS[id];
  if (!fields) return false;
  return (
    (fields.root || []).some((k) => !same(current[k], saved[k])) ||
    (fields.extras || []).some((k) => !same(current.extras[k], saved.extras[k]))
  );
}

export default function ParametresPlateforme() {
  const canManage = isStrictSuperAdmin(authService.getUser());
  const navigate = useNavigate();
  const { section } = useParams();
  const active = section || SECTION_IDS.OVERVIEW;

  const s = usePlatformSettings();

  const dirtySections = useMemo(() => {
    const ids = Object.keys(SECTION_FIELDS).filter((id) =>
      sectionIsDirty(id, s.settings, s.savedSettings),
    );
    if (s.isKppayDirty) ids.push(SECTION_IDS.PAIEMENT);
    return ids;
  }, [s.settings, s.savedSettings, s.isKppayDirty]);

  if (!ALL_SECTION_IDS.includes(active)) {
    return <Navigate to={PARAMETRES_BASE} replace />;
  }

  const selectSection = (id) => {
    navigate(id === SECTION_IDS.OVERVIEW ? PARAMETRES_BASE : `${PARAMETRES_BASE}/${id}`);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const readOnly = !canManage;
  const SectionComponent = SECTION_COMPONENTS[active];
  const updatedMeta = s.updatedAt ? `Dernière mise à jour : ${formatDateTime(s.updatedAt)}` : null;

  let content = null;
  if (active === SECTION_IDS.OVERVIEW) {
    content = (
      <SettingsOverview
        settings={s.savedSettings}
        kppay={s.savedKppay}
        updatedAt={s.updatedAt}
        dirtySections={dirtySections}
        onOpen={selectSection}
      />
    );
  } else if (active === SECTION_IDS.PAIEMENT) {
    content = (
      <>
        <PaiementSection kppay={s.kppay} setKppayField={s.setKppayField} readOnly={readOnly} />
        <SaveBar
          canManage={canManage}
          dirty={s.isKppayDirty}
          saving={s.savingKppay}
          status={s.kppayStatus}
          onSave={s.saveKppay}
          onReset={s.resetKppay}
          label="Enregistrer KPPAY"
          disabled={
            s.kppay.hebergement === PASSERELLE_HEBERGEE && !String(s.kppay.lienBase || "").trim()
          }
        />
      </>
    );
  } else if (SectionComponent) {
    content = (
      <SectionComponent
        settings={s.settings}
        setField={s.setField}
        setExtra={s.setExtra}
        toggleModule={s.toggleModule}
        readOnly={readOnly}
      />
    );
  }

  const showPlatformSaveBar = active !== SECTION_IDS.OVERVIEW && active !== SECTION_IDS.PAIEMENT;
  const otherDirty = s.isDirty && !dirtySections.includes(active);

  return (
    <div className="admin-page admin-parametres">
      <BreadcrumbTrail
        items={[
          { label: "Administration GIE", to: ADMIN_BASE },
          { label: "Paramètres", to: PARAMETRES_BASE },
          { label: SECTION_META[active].label, current: true },
        ]}
      />
      <ListPageHeader
        className="admin-page-header"
        title={active === SECTION_IDS.OVERVIEW ? "Paramètres" : `Paramètres · ${SECTION_META[active].label}`}
      />

      {s.loading ? (
        <p className="admin-loading">Chargement…</p>
      ) : s.loadError ? (
        <p className="admin-error">{s.loadError}</p>
      ) : (
        <div className="admin-settings-layout">
          <div className="admin-settings-content">
            {content}
            {showPlatformSaveBar ? (
              <SaveBar
                canManage={canManage}
                dirty={s.isDirty}
                saving={s.saving}
                status={
                  s.status ||
                  (otherDirty
                    ? { type: "info", text: "D’autres sections ont aussi des modifications non enregistrées." }
                    : null)
                }
                onSave={s.save}
                onReset={s.reset}
                meta={updatedMeta}
                disabled={!s.settings.platformName.trim()}
              />
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
