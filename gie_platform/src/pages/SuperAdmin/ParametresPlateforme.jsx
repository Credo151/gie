import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  Boxes,
  Building2,
  FileClock,
  Shield,
  Users,
} from "lucide-react";
import { ADMIN_BASE, ALL_MODULE_KEYS, MODULE_LABELS } from "../../constants/routes";
import ListPageHeader from "../../components/ui/ListPageHeader";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import GatewayBrandLogo from "../Parametres/paiements/GatewayBrandLogo";
import {
  getPlatformSettings,
  updatePlatformSettings,
} from "../../services/adminPlatformService";
import {
  DEFAULT_KPPAY,
  getKppayConfig,
  updateKppayConfig,
} from "../../services/kppayService";
import authService from "../../services/authService";
import { isStrictSuperAdmin } from "../../utils/authRedirect";
import { PASSERELLE_HEBERGEE, PASSERELLE_INTEGREE } from "../../utils/invoicePayment";

const DEFAULT_EXTRAS = {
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

const TIMEZONES = [
  { value: "Africa/Abidjan", label: "Abidjan (GMT)" },
  { value: "Africa/Dakar", label: "Dakar (GMT)" },
  { value: "Africa/Douala", label: "Douala (GMT+1)" },
  { value: "Africa/Kinshasa", label: "Kinshasa (GMT+1)" },
  { value: "Africa/Libreville", label: "Libreville (GMT+1)" },
  { value: "Africa/Lome", label: "Lomé (GMT)" },
  { value: "Europe/Paris", label: "Paris (GMT+1/+2)" },
  { value: "UTC", label: "UTC" },
];

const LOCALES = [
  { value: "fr-FR", label: "Français (France)" },
  { value: "fr-CI", label: "Français (Côte d'Ivoire)" },
  { value: "fr-SN", label: "Français (Sénégal)" },
  { value: "en-US", label: "English (US)" },
];

const CURRENCIES = ["XOF", "XAF", "EUR", "USD", "CDF", "GNF"];

const SHORTCUTS = [
  {
    to: `${ADMIN_BASE}/modules`,
    label: "Modules",
    hint: "Adoption et défauts",
    Icon: Boxes,
  },
  {
    to: `${ADMIN_BASE}/utilisateurs-gie`,
    label: "Utilisateurs GIE",
    hint: "Équipe plateforme",
    Icon: Users,
  },
  {
    to: `${ADMIN_BASE}/journal`,
    label: "Journal d'activité",
    hint: "Audit des actions",
    Icon: Activity,
  },
  {
    to: `${ADMIN_BASE}/demandes`,
    label: "Demandes",
    hint: "Inscriptions en cours",
    Icon: FileClock,
  },
  {
    to: `${ADMIN_BASE}/entreprises`,
    label: "Entreprises",
    hint: "Comptes clients",
    Icon: Building2,
  },
];

function formatDateTime(value) {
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

function mergeExtras(raw) {
  return { ...DEFAULT_EXTRAS, ...(raw && typeof raw === "object" ? raw : {}) };
}

export default function ParametresPlateforme() {
  const canManage = isStrictSuperAdmin(authService.getUser());
  const [platformName, setPlatformName] = useState("");
  const [supportEmail, setSupportEmail] = useState("");
  const [defaultModules, setDefaultModules] = useState(["rh"]);
  const [extras, setExtras] = useState(DEFAULT_EXTRAS);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [kppay, setKppay] = useState(DEFAULT_KPPAY);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingKppay, setSavingKppay] = useState(false);
  const [message, setMessage] = useState("");
  const [kppayMessage, setKppayMessage] = useState("");
  const [error, setError] = useState("");
  const [kppayError, setKppayError] = useState("");

  useEffect(() => {
    Promise.all([
      getPlatformSettings(),
      getKppayConfig().catch(() => null),
    ])
      .then(([data, gateway]) => {
        setPlatformName(data.platformName || "");
        setSupportEmail(data.supportEmail || "");
        setDefaultModules(
          Array.isArray(data.defaultModules) && data.defaultModules.length
            ? data.defaultModules
            : ["rh"],
        );
        setExtras(mergeExtras(data.extras));
        setUpdatedAt(data.updatedAt);
        setKppay(data.kppay || gateway || DEFAULT_KPPAY);
      })
      .catch(() => setError("Impossible de charger les paramètres."))
      .finally(() => setLoading(false));
  }, []);

  const updateExtra = (key, value) => {
    setExtras((prev) => ({ ...prev, [key]: value }));
  };

  const toggleModule = (key) => {
    setDefaultModules((prev) => {
      if (prev.includes(key)) {
        if (prev.length <= 1) return prev;
        return prev.filter((m) => m !== key);
      }
      return [...prev, key];
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canManage) return;
    setSaving(true);
    setMessage("");
    setError("");
    try {
      const updated = await updatePlatformSettings({
        platformName,
        supportEmail,
        defaultModules,
        extras,
      });
      setPlatformName(updated.platformName || platformName);
      setSupportEmail(updated.supportEmail || supportEmail);
      setDefaultModules(
        Array.isArray(updated.defaultModules) && updated.defaultModules.length
          ? updated.defaultModules
          : defaultModules,
      );
      setExtras(mergeExtras(updated.extras));
      setUpdatedAt(updated.updatedAt);
      setMessage("Paramètres enregistrés.");
    } catch (err) {
      setError(err.message || "Erreur lors de l'enregistrement.");
    } finally {
      setSaving(false);
    }
  };

  const handleKppaySubmit = async (e) => {
    e.preventDefault();
    if (!canManage) return;
    setSavingKppay(true);
    setKppayMessage("");
    setKppayError("");
    try {
      const saved = await updateKppayConfig(kppay);
      setKppay(saved);
      setKppayMessage("Passerelle KPPAY enregistrée.");
    } catch (err) {
      setKppayError(err.message || "Impossible d’enregistrer KPPAY.");
    } finally {
      setSavingKppay(false);
    }
  };

  const updateKppayField = (key, value) => {
    setKppay((prev) => {
      const next = { ...prev, [key]: value };
      if (
        key === "hebergement" &&
        value === PASSERELLE_HEBERGEE &&
        !String(prev.lienBase || "").trim()
      ) {
        next.lienBase = DEFAULT_KPPAY.lienBase;
      }
      return next;
    });
  };

  return (
    <div className="admin-page admin-parametres">
      <BreadcrumbTrail
        items={[
          { label: "Administration GIE", to: ADMIN_BASE },
          { label: "Paramètres", current: true },
        ]}
      />
      <ListPageHeader className="admin-page-header" title="Paramètres" />
      <p className="admin-param-intro">
        Identité, localisation, inscriptions, sécurité et passerelle de paiement.
      </p>

      {loading ? (
        <p className="admin-loading">Chargement…</p>
      ) : (
        <>
          <nav className="admin-param-shortcuts" aria-label="Raccourcis administration">
            {SHORTCUTS.map(({ to, label, hint, Icon }) => (
              <Link key={to} to={to} className="admin-param-shortcut">
                <span className="admin-param-shortcut__icon" aria-hidden>
                  <Icon size={18} />
                </span>
                <span>
                  <strong>{label}</strong>
                  <em>{hint}</em>
                </span>
              </Link>
            ))}
          </nav>

          <form className="admin-form-card" onSubmit={handleSubmit}>
            {error && <p className="admin-error">{error}</p>}

            <section className="admin-param-section">
              <header className="admin-param-section__head">
                <h2>Identité plateforme</h2>
                <p>Nom affiché et coordonnées de support visibles côté clients.</p>
              </header>
              <div className="admin-form-grid">
                <label className="admin-field">
                  <span>Nom de la plateforme</span>
                  <input
                    type="text"
                    className="crm-input"
                    value={platformName}
                    onChange={(e) => setPlatformName(e.target.value)}
                    required
                    disabled={!canManage}
                  />
                </label>
                <label className="admin-field">
                  <span>E-mail support</span>
                  <input
                    type="email"
                    className="crm-input"
                    value={supportEmail}
                    onChange={(e) => setSupportEmail(e.target.value)}
                    placeholder="support@gie-platform.com"
                    disabled={!canManage}
                  />
                </label>
                <label className="admin-field">
                  <span>Téléphone support</span>
                  <input
                    type="tel"
                    className="crm-input"
                    value={extras.supportPhone}
                    onChange={(e) => updateExtra("supportPhone", e.target.value)}
                    placeholder="+225 XX XX XX XX XX"
                    disabled={!canManage}
                  />
                </label>
                <label className="admin-field">
                  <span>URL publique</span>
                  <input
                    type="url"
                    className="crm-input"
                    value={extras.publicUrl}
                    onChange={(e) => updateExtra("publicUrl", e.target.value)}
                    placeholder="https://app.gie-platform.com"
                    disabled={!canManage}
                  />
                </label>
              </div>
            </section>

            <section className="admin-param-section">
              <header className="admin-param-section__head">
                <h2>Localisation</h2>
                <p>Fuseau, langue et devise de référence pour la plateforme.</p>
              </header>
              <div className="admin-form-grid admin-form-grid--row-3">
                <label className="admin-field">
                  <span>Fuseau horaire</span>
                  <select
                    className="crm-select"
                    value={extras.timezone}
                    onChange={(e) => updateExtra("timezone", e.target.value)}
                    disabled={!canManage}
                  >
                    {TIMEZONES.map((tz) => (
                      <option key={tz.value} value={tz.value}>
                        {tz.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="admin-field">
                  <span>Langue</span>
                  <select
                    className="crm-select"
                    value={extras.locale}
                    onChange={(e) => updateExtra("locale", e.target.value)}
                    disabled={!canManage}
                  >
                    {LOCALES.map((loc) => (
                      <option key={loc.value} value={loc.value}>
                        {loc.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="admin-field">
                  <span>Devise par défaut</span>
                  <select
                    className="crm-select"
                    value={extras.defaultCurrency}
                    onChange={(e) => updateExtra("defaultCurrency", e.target.value)}
                    disabled={!canManage}
                  >
                    {CURRENCIES.map((code) => (
                      <option key={code} value={code}>
                        {code}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </section>

            <section className="admin-param-section">
              <header className="admin-param-section__head">
                <h2>Inscriptions</h2>
                <p>Contrôle des demandes publiques et des alertes associées.</p>
              </header>
              <div className="admin-param-toggles">
                <label className="admin-param-toggle">
                  <input
                    type="checkbox"
                    checked={extras.allowPublicRegistration}
                    onChange={(e) =>
                      updateExtra("allowPublicRegistration", e.target.checked)
                    }
                    disabled={!canManage}
                  />
                  <span>
                    <strong>Inscription publique</strong>
                    <em>Autoriser les entreprises à déposer une demande en ligne.</em>
                  </span>
                </label>
                <label className="admin-param-toggle">
                  <input
                    type="checkbox"
                    checked={extras.notifyNewApplications}
                    onChange={(e) =>
                      updateExtra("notifyNewApplications", e.target.checked)
                    }
                    disabled={!canManage}
                  />
                  <span>
                    <strong>Notifier les nouvelles demandes</strong>
                    <em>Alerter l’équipe plateforme à chaque dossier reçu.</em>
                  </span>
                </label>
              </div>
              <div className="admin-form-grid">
                <label className="admin-field">
                  <span>E-mail de notification (optionnel)</span>
                  <input
                    type="email"
                    className="crm-input"
                    value={extras.notifyEmail}
                    onChange={(e) => updateExtra("notifyEmail", e.target.value)}
                    placeholder={supportEmail || "ops@gie-platform.com"}
                    disabled={!canManage || !extras.notifyNewApplications}
                  />
                </label>
              </div>
            </section>

            <section className="admin-param-section">
              <header className="admin-param-section__head">
                <h2>
                  <Shield size={16} aria-hidden /> Sécurité & exploitation
                </h2>
                <p>Maintenance, durée de session et exigences de mots de passe.</p>
              </header>
              <div className="admin-param-toggles">
                <label className="admin-param-toggle">
                  <input
                    type="checkbox"
                    checked={extras.maintenanceMode}
                    onChange={(e) =>
                      updateExtra("maintenanceMode", e.target.checked)
                    }
                    disabled={!canManage}
                  />
                  <span>
                    <strong>Mode maintenance</strong>
                    <em>Bloque l’accès clients hors équipe plateforme.</em>
                  </span>
                </label>
                <label className="admin-param-toggle">
                  <input
                    type="checkbox"
                    checked={extras.requireStrongPasswords}
                    onChange={(e) =>
                      updateExtra("requireStrongPasswords", e.target.checked)
                    }
                    disabled={!canManage}
                  />
                  <span>
                    <strong>Mots de passe renforcés</strong>
                    <em>Exiger longueur, majuscule, chiffre et caractère spécial.</em>
                  </span>
                </label>
              </div>
              <div className="admin-form-grid">
                <label className="admin-field admin-field--full">
                  <span>Message de maintenance</span>
                  <textarea
                    className="crm-input admin-param-textarea"
                    rows={3}
                    value={extras.maintenanceMessage}
                    onChange={(e) =>
                      updateExtra("maintenanceMessage", e.target.value)
                    }
                    disabled={!canManage}
                  />
                </label>
                <label className="admin-field">
                  <span>Délai d’expiration de session (minutes)</span>
                  <input
                    type="number"
                    min={15}
                    max={10080}
                    step={15}
                    className="crm-input"
                    value={extras.sessionTimeoutMinutes}
                    onChange={(e) =>
                      updateExtra(
                        "sessionTimeoutMinutes",
                        Number(e.target.value) || 480,
                      )
                    }
                    disabled={!canManage}
                  />
                </label>
                <label className="admin-field">
                  <span>Tolérance de dépassement du quota d’employés (%)</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    className="crm-input"
                    value={extras.employeeQuotaTolerancePct}
                    onChange={(e) =>
                      updateExtra(
                        "employeeQuotaTolerancePct",
                        Math.min(100, Math.max(0, Math.round(Number(e.target.value) || 0))),
                      )
                    }
                    disabled={!canManage}
                  />
                </label>
                <label className="admin-field">
                  <span>Alerte « proche du plafond » à partir de (% du quota)</span>
                  <input
                    type="number"
                    min={1}
                    max={99}
                    step={1}
                    className="crm-input"
                    value={extras.employeeQuotaWarnPct}
                    onChange={(e) =>
                      updateExtra(
                        "employeeQuotaWarnPct",
                        Math.min(99, Math.max(1, Math.round(Number(e.target.value) || 80))),
                      )
                    }
                    disabled={!canManage}
                  />
                </label>
              </div>
            </section>

            <section className="admin-param-section">
              <header className="admin-param-section__head">
                <h2>Modules par défaut</h2>
                <p>
                  Activés à la création d’une entreprise. Gestion détaillée sur{" "}
                  <Link to={`${ADMIN_BASE}/modules`}>Modules</Link>.
                </p>
              </header>
              <div className="admin-modules-grid">
                {ALL_MODULE_KEYS.map((key) => {
                  const checked = defaultModules.includes(key);
                  return (
                    <label
                      key={key}
                      className={`admin-module-tile${checked ? " is-on" : ""}`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleModule(key)}
                        disabled={!canManage}
                      />
                      <span className="admin-module-tile__label">
                        {MODULE_LABELS[key] || key}
                      </span>
                    </label>
                  );
                })}
              </div>
            </section>

            <div className="admin-form-actions">
              {updatedAt ? (
                <p className="admin-form-meta">
                  Dernière mise à jour : {formatDateTime(updatedAt)}
                </p>
              ) : (
                <span />
              )}
              {canManage ? (
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={saving || !platformName.trim()}
                >
                  {saving ? "Enregistrement…" : "Enregistrer"}
                </button>
              ) : (
                <p className="admin-empty-inline">
                  Seul un super-admin peut modifier ces paramètres.
                </p>
              )}
            </div>

            {message && <p className="admin-feedback">{message}</p>}
          </form>

          <form className="admin-form-card admin-kppay-card" onSubmit={handleKppaySubmit}>
            <div className="admin-kppay-card__head">
              <GatewayBrandLogo name="KPPAY" />
              <div>
                <h2>Passerelle KPPAY</h2>
                <p>Configuration de la passerelle de paiement en ligne.</p>
              </div>
            </div>

            {kppayError ? <p className="admin-error">{kppayError}</p> : null}

            <div className="admin-form-grid admin-form-grid--row-3">
              <label className="admin-field">
                <span>Statut</span>
                <select
                  className="crm-select"
                  value={kppay.statut}
                  onChange={(e) => updateKppayField("statut", e.target.value)}
                  disabled={!canManage}
                >
                  <option value="Actif">Actif</option>
                  <option value="Inactif">Inactif</option>
                </select>
              </label>
              <label className="admin-field">
                <span>Type</span>
                <select
                  className="crm-select"
                  value={kppay.hebergement}
                  onChange={(e) => updateKppayField("hebergement", e.target.value)}
                  disabled={!canManage}
                >
                  <option value={PASSERELLE_INTEGREE}>{PASSERELLE_INTEGREE}</option>
                  <option value={PASSERELLE_HEBERGEE}>{PASSERELLE_HEBERGEE}</option>
                </select>
              </label>
              <label className="admin-field">
                <span>Devises</span>
                <input
                  type="text"
                  className="crm-input"
                  value={kppay.devises}
                  onChange={(e) => updateKppayField("devises", e.target.value)}
                  placeholder="USD, EUR, XOF"
                  disabled={!canManage}
                />
              </label>
              {kppay.hebergement === PASSERELLE_HEBERGEE ? (
                <label className="admin-field admin-field--full">
                  <span>URL hébergée</span>
                  <input
                    type="url"
                    className="crm-input"
                    value={kppay.lienBase}
                    onChange={(e) => updateKppayField("lienBase", e.target.value)}
                    placeholder="https://pay.kppay.ci/checkout"
                    required
                    disabled={!canManage}
                  />
                </label>
              ) : null}
            </div>

            {canManage ? (
              <div className="admin-form-actions">
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={savingKppay}
                >
                  {savingKppay ? "Enregistrement…" : "Enregistrer KPPAY"}
                </button>
              </div>
            ) : (
              <p className="admin-empty-inline">
                Seul un super-admin peut modifier KPPAY.
              </p>
            )}

            {kppayMessage ? <p className="admin-feedback">{kppayMessage}</p> : null}
          </form>
        </>
      )}
    </div>
  );
}
