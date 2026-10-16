import React, { useEffect, useState } from "react";
import { ADMIN_BASE } from "../../constants/routes";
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

export default function ParametresPlateforme() {
  const canManage = isStrictSuperAdmin(authService.getUser());
  const [platformName, setPlatformName] = useState("");
  const [supportEmail, setSupportEmail] = useState("");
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
    Promise.all([getPlatformSettings(), getKppayConfig()])
      .then(([data, gateway]) => {
        setPlatformName(data.platformName || "");
        setSupportEmail(data.supportEmail || "");
        setUpdatedAt(data.updatedAt);
        setKppay(data.kppay || gateway);
      })
      .catch(() => setError("Impossible de charger les paramètres."))
      .finally(() => setLoading(false));
  }, []);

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
      });
      setPlatformName(updated.platformName || platformName);
      setSupportEmail(updated.supportEmail || supportEmail);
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
      <ListPageHeader
        className="admin-page-header"
        breadcrumb={
          <BreadcrumbTrail
            items={[
              { label: "Administration GIE", to: ADMIN_BASE },
              { label: "Paramètres", current: true },
            ]}
          />
        }
        title="Paramètres plateforme"
      />

      {loading ? (
        <p className="admin-loading">Chargement…</p>
      ) : (
        <>
          <form className="admin-form-card" onSubmit={handleSubmit}>
            {error && <p className="admin-error">{error}</p>}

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
            </div>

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
              ) : null}
            </div>

            {message && <p className="admin-feedback">{message}</p>}
          </form>

          <form className="admin-form-card admin-kppay-card" onSubmit={handleKppaySubmit}>
            <div className="admin-kppay-card__head">
              <GatewayBrandLogo name="KPPAY" />
              <div>
                <h2>Passerelle KPPAY</h2>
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
