import React from "react";
import { Link } from "react-router-dom";
import { ADMIN_BASE, ALL_MODULE_KEYS, MODULE_LABELS } from "../../../constants/routes";
import GatewayBrandLogo from "../../Parametres/paiements/GatewayBrandLogo";
import { PASSERELLE_HEBERGEE, PASSERELLE_INTEGREE } from "../../../utils/invoicePayment";
import { CURRENCIES, LOCALES, TIMEZONES } from "./settingsConfig";
import {
  SettingsField,
  SettingsGroup,
  SettingsNumber,
  SettingsPanel,
  SettingsSelect,
  SettingsToggle,
  StatusPill,
} from "./SettingsUi";

export function GeneralSection({ settings, setField, setExtra, readOnly }) {
  const { platformName, supportEmail, extras } = settings;
  return (
    <SettingsPanel
      title="Général"
      description="Identité affichée aux clients et paramètres régionaux de référence."
    >
      <SettingsGroup title="Identité">
        <div className="admin-form-grid">
          <SettingsField label="Nom de la plateforme *">
            <input
              type="text"
              className="crm-input"
              value={platformName}
              onChange={(e) => setField("platformName", e.target.value)}
              required
              disabled={readOnly}
            />
          </SettingsField>
          <SettingsField label="URL publique">
            <input
              type="url"
              className="crm-input"
              value={extras.publicUrl}
              onChange={(e) => setExtra("publicUrl", e.target.value)}
              placeholder="https://app.gie-platform.com"
              disabled={readOnly}
            />
          </SettingsField>
          <SettingsField label="E-mail support">
            <input
              type="email"
              className="crm-input"
              value={supportEmail}
              onChange={(e) => setField("supportEmail", e.target.value)}
              placeholder="support@gie-platform.com"
              disabled={readOnly}
            />
          </SettingsField>
          <SettingsField label="Téléphone support">
            <input
              type="tel"
              className="crm-input"
              value={extras.supportPhone}
              onChange={(e) => setExtra("supportPhone", e.target.value)}
              placeholder="+225 XX XX XX XX XX"
              disabled={readOnly}
            />
          </SettingsField>
        </div>
      </SettingsGroup>

      <SettingsGroup title="Localisation">
        <div className="admin-form-grid admin-form-grid--row-3">
          <SettingsField label="Fuseau horaire">
            <SettingsSelect
              value={extras.timezone}
              onChange={(v) => setExtra("timezone", v)}
              options={TIMEZONES}
              disabled={readOnly}
            />
          </SettingsField>
          <SettingsField label="Langue">
            <SettingsSelect
              value={extras.locale}
              onChange={(v) => setExtra("locale", v)}
              options={LOCALES}
              disabled={readOnly}
            />
          </SettingsField>
          <SettingsField label="Devise par défaut">
            <SettingsSelect
              value={extras.defaultCurrency}
              onChange={(v) => setExtra("defaultCurrency", v)}
              options={CURRENCIES}
              disabled={readOnly}
            />
          </SettingsField>
        </div>
      </SettingsGroup>
    </SettingsPanel>
  );
}

export function InscriptionsSection({ settings, setExtra, readOnly }) {
  const { supportEmail, extras } = settings;
  return (
    <SettingsPanel
      title="Inscriptions"
      description="Ouverture des demandes publiques et alertes envoyées à l’équipe plateforme."
    >
      <div className="admin-param-toggles">
        <SettingsToggle
          checked={extras.allowPublicRegistration}
          onChange={(v) => setExtra("allowPublicRegistration", v)}
          label="Inscription publique"
          hint="Les entreprises peuvent déposer une demande en ligne."
          disabled={readOnly}
        />
        <SettingsToggle
          checked={extras.notifyNewApplications}
          onChange={(v) => setExtra("notifyNewApplications", v)}
          label="Notifier les nouvelles demandes"
          hint="Un e-mail est envoyé à chaque dossier reçu."
          disabled={readOnly}
        />
      </div>
      {extras.notifyNewApplications ? (
        <div className="admin-form-grid">
          <SettingsField
            label="E-mail de notification"
            help={`Vide : envoi à l’e-mail support${supportEmail ? ` (${supportEmail})` : ""}.`}
          >
            <input
              type="email"
              className="crm-input"
              value={extras.notifyEmail}
              onChange={(e) => setExtra("notifyEmail", e.target.value)}
              placeholder={supportEmail || "ops@gie-platform.com"}
              disabled={readOnly}
            />
          </SettingsField>
        </div>
      ) : null}
    </SettingsPanel>
  );
}

export function SecuriteSection({ settings, setExtra, readOnly }) {
  const { extras } = settings;
  return (
    <SettingsPanel
      title="Sécurité"
      description="Accès à la plateforme, sessions et politique de mots de passe."
    >
      <SettingsGroup title="Accès">
        <div className="admin-param-toggles">
          <SettingsToggle
            checked={extras.maintenanceMode}
            onChange={(v) => setExtra("maintenanceMode", v)}
            label="Mode maintenance"
            hint="Bloque l’accès clients ; seule l’équipe plateforme peut se connecter."
            disabled={readOnly}
          />
          <SettingsToggle
            checked={extras.requireStrongPasswords}
            onChange={(v) => setExtra("requireStrongPasswords", v)}
            label="Mots de passe renforcés"
            hint="Longueur, majuscule, chiffre et caractère spécial requis."
            disabled={readOnly}
          />
        </div>
        {extras.maintenanceMode ? (
          <div className="admin-form-grid">
            <SettingsField label="Message affiché aux clients" full>
              <textarea
                className="crm-input admin-param-textarea"
                rows={3}
                value={extras.maintenanceMessage}
                onChange={(e) => setExtra("maintenanceMessage", e.target.value)}
                disabled={readOnly}
              />
            </SettingsField>
          </div>
        ) : null}
      </SettingsGroup>

      <SettingsGroup title="Sessions">
        <div className="admin-form-grid">
          <SettingsField
            label="Expiration de session (minutes)"
            help="Entre 15 min et 7 jours (10 080 min)."
          >
            <SettingsNumber
              min={15}
              max={10080}
              step={15}
              fallback={480}
              value={extras.sessionTimeoutMinutes}
              onChange={(v) => setExtra("sessionTimeoutMinutes", v)}
              disabled={readOnly}
            />
          </SettingsField>
        </div>
      </SettingsGroup>
    </SettingsPanel>
  );
}

export function QuotasSection({ settings, setExtra, readOnly }) {
  const { extras } = settings;
  return (
    <SettingsPanel
      title="Quotas"
      description="Comportement lorsqu’une entreprise approche ou dépasse son quota d’employés."
    >
      <div className="admin-form-grid">
        <SettingsField
          label="Seuil d’alerte (% du quota)"
          help="L’entreprise est signalée « proche du plafond » à partir de ce seuil."
        >
          <SettingsNumber
            min={1}
            max={99}
            fallback={80}
            value={extras.employeeQuotaWarnPct}
            onChange={(v) => setExtra("employeeQuotaWarnPct", v)}
            disabled={readOnly}
          />
        </SettingsField>
        <SettingsField
          label="Tolérance de dépassement (%)"
          help="Marge autorisée au-delà du quota avant blocage."
        >
          <SettingsNumber
            min={0}
            max={100}
            fallback={0}
            value={extras.employeeQuotaTolerancePct}
            onChange={(v) => setExtra("employeeQuotaTolerancePct", v)}
            disabled={readOnly}
          />
        </SettingsField>
      </div>
    </SettingsPanel>
  );
}

export function ModulesSection({ settings, toggleModule, readOnly }) {
  const { defaultModules } = settings;
  return (
    <SettingsPanel
      title="Modules par défaut"
      description={
        <>
          Activés automatiquement à la création d’une entreprise (au moins un). Gestion
          détaillée dans <Link to={`${ADMIN_BASE}/modules`}>Modules</Link>.
        </>
      }
    >
      <div className="admin-modules-grid">
        {ALL_MODULE_KEYS.map((key) => {
          const checked = defaultModules.includes(key);
          return (
            <label key={key} className={`admin-module-tile${checked ? " is-on" : ""}`}>
              <input
                type="checkbox"
                checked={checked}
                onChange={() => toggleModule(key)}
                disabled={readOnly || (checked && defaultModules.length <= 1)}
              />
              <span className="admin-module-tile__label">{MODULE_LABELS[key] || key}</span>
            </label>
          );
        })}
      </div>
    </SettingsPanel>
  );
}

export function PaiementSection({ kppay, setKppayField, readOnly }) {
  return (
    <SettingsPanel
      title="Passerelle KPPAY"
      description="Paiement en ligne des factures émises depuis la plateforme."
      aside={<StatusPill on={kppay.statut === "Actif"} onLabel="Actif" offLabel="Inactif" />}
    >
      <div className="admin-kppay-card__head">
        <GatewayBrandLogo name="KPPAY" />
      </div>
      <div className="admin-form-grid admin-form-grid--row-3">
        <SettingsField label="Statut">
          <SettingsSelect
            value={kppay.statut}
            onChange={(v) => setKppayField("statut", v)}
            options={["Actif", "Inactif"]}
            disabled={readOnly}
          />
        </SettingsField>
        <SettingsField label="Type">
          <SettingsSelect
            value={kppay.hebergement}
            onChange={(v) => setKppayField("hebergement", v)}
            options={[PASSERELLE_INTEGREE, PASSERELLE_HEBERGEE]}
            disabled={readOnly}
          />
        </SettingsField>
        <SettingsField label="Devises acceptées">
          <input
            type="text"
            className="crm-input"
            value={kppay.devises}
            onChange={(e) => setKppayField("devises", e.target.value)}
            placeholder="USD, EUR, XOF"
            disabled={readOnly}
          />
        </SettingsField>
        {kppay.hebergement === PASSERELLE_HEBERGEE ? (
          <SettingsField label="URL hébergée *" full>
            <input
              type="url"
              className="crm-input"
              value={kppay.lienBase}
              onChange={(e) => setKppayField("lienBase", e.target.value)}
              placeholder="https://pay.kppay.ci/checkout"
              required
              disabled={readOnly}
            />
          </SettingsField>
        ) : null}
      </div>
    </SettingsPanel>
  );
}
