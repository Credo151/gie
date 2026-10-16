import React, { useEffect, useState } from "react";
import {
  ADMIN_BASE,
  ALL_MODULE_KEYS,
  MODULE_LABELS,
} from "../../constants/routes";
import ListPageHeader from "../../components/ui/ListPageHeader";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import ZebraDataTable from "../../components/ui/ZebraDataTable";
import {
  getModulesOverview,
  getPlatformSettings,
  updateDefaultModules,
} from "../../services/adminPlatformService";

export default function ModulesAdmin() {
  const [overview, setOverview] = useState(null);
  const [defaultModules, setDefaultModules] = useState(["rh"]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    Promise.all([getModulesOverview(), getPlatformSettings()])
      .then(([modulesData, settings]) => {
        setOverview(modulesData);
        setDefaultModules(
          settings?.defaultModules?.length
            ? settings.defaultModules
            : ["rh"],
        );
      })
      .catch(() => {
        setOverview(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const toggleDefault = (key) => {
    setDefaultModules((prev) =>
      prev.includes(key) ? prev.filter((m) => m !== key) : [...prev, key],
    );
  };

  const handleSaveDefaults = async () => {
    setSaving(true);
    setMessage("");
    try {
      const updated = await updateDefaultModules(defaultModules);
      setDefaultModules(updated.defaultModules || defaultModules);
      setMessage("Modules par défaut enregistrés.");
    } catch (err) {
      setMessage(err.message || "Erreur");
    } finally {
      setSaving(false);
    }
  };

  const overviewColumns = [
    {
      key: "moduleKey",
      header: "Module",
      render: (row) => MODULE_LABELS[row.moduleKey] || row.moduleKey,
    },
    {
      key: "enabledCount",
      header: "Entreprises actives",
      render: (row) => `${row.enabledCount ?? 0} / ${row.totalAssignments ?? 0}`,
    },
  ];

  return (
    <div className="admin-page admin-modules">
      <ListPageHeader
        className="admin-page-header"
        breadcrumb={
          <BreadcrumbTrail
            items={[
              { label: "Administration GIE", to: ADMIN_BASE },
              { label: "Modules", current: true },
            ]}
          />
        }
        title="Modules plateforme"
      />

      {loading ? (
        <p className="admin-loading">Chargement…</p>
      ) : (
        <>
          <section className="admin-panel">
            <div className="admin-panel__head">
              <h2>Adoption par module</h2>
            </div>

            {overview?.modules?.length ? (
              <ZebraDataTable
                columns={overviewColumns}
                rows={overview.modules}
                getRowKey={(row) => row.moduleKey}
              />
            ) : (
              <p className="admin-empty-inline">Aucune donnée disponible.</p>
            )}
          </section>

          <section className="admin-form-card">
            <div className="admin-card__head">
              <h2>Modules par défaut</h2>
            </div>

            <fieldset className="admin-modules-fieldset">
              <legend>Modules activés par défaut</legend>
              <div className="admin-modules-grid">
                {ALL_MODULE_KEYS.map((key) => (
                  <label key={key} className="admin-module-tile">
                    <input
                      type="checkbox"
                      checked={defaultModules.includes(key)}
                      onChange={() => toggleDefault(key)}
                    />
                    <span className="admin-module-tile__label">
                      {MODULE_LABELS[key]}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="admin-form-actions">
              <button
                type="button"
                className="btn-primary"
                onClick={handleSaveDefaults}
                disabled={saving || defaultModules.length === 0}
              >
                {saving ? "Enregistrement…" : "Enregistrer"}
              </button>
            </div>

            {message && <p className="admin-feedback">{message}</p>}
          </section>
        </>
      )}
    </div>
  );
}
