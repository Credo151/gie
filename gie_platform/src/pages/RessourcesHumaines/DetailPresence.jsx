import React, { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import StatusPill from "../../components/ui/StatusPill";
import RowActionsMenu from "../../components/ui/RowActionsMenu";
import { IconBackArrow, IconEdit } from "../../components/features/projects/icons/ProjectUiIcons";
import {
  deletePresence,
  getPresenceById,
  toggleValidationRh,
  updatePresence,
} from "../../services/presencesService";

const EMPLOYE_STATUT_TONE = {
  Actif: "active",
  Inactif: "inactive",
  "En congé": "busy",
};

function InfoField({ label, value, className = "" }) {
  return (
    <div className={`rh-presence-detail__field ${className}`.trim()}>
      <span className="rh-presence-detail__field-label">{label}</span>
      <span className="rh-presence-detail__field-value">{value ?? "—"}</span>
    </div>
  );
}

export default function DetailPresence() {
  const { presenceId } = useParams();
  const navigate = useNavigate();
  const [presence, setPresence] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editForm, setEditForm] = useState({
    heureEntree: "",
    heureSortie: "",
  });

  const reload = useCallback(() => {
    if (!presenceId) {
      setLoadError("missing");
      return;
    }
    setLoadError(null);
    getPresenceById(presenceId)
      .then((p) => {
        if (!p) {
          setPresence(null);
          setLoadError("notfound");
          return;
        }
        setPresence(p);
        setEditForm({
          heureEntree: p.heureEntree || "",
          heureSortie: p.heureSortie || "",
        });
        setLoadError(null);
      })
      .catch(() => {
        setPresence(null);
        setLoadError("notfound");
      });
  }, [presenceId]);

  useEffect(() => {
    reload();
  }, [reload]);

  const handleToggleValidation = async () => {
    if (!presence || saving) return;
    setSaving(true);
    try {
      const updated = await toggleValidationRh(presence.id, presence.validationRh);
      setPresence(updated);
    } catch (err) {
      window.alert(err.message || "Erreur lors de la validation RH");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!presence || saving) return;
    setSaving(true);
    try {
      const updated = await updatePresence(presence.id, {
        heureEntree: editForm.heureEntree.trim() || "—",
        heureSortie: editForm.heureSortie.trim() || "—",
      });
      setPresence(updated);
      setEditForm({
        heureEntree: updated.heureEntree || "",
        heureSortie: updated.heureSortie || "",
      });
      setEditing(false);
    } catch (err) {
      window.alert(err.message || "Erreur lors de la modification");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!presence || saving) return;
    if (!window.confirm("Supprimer cette fiche de présence ?")) return;
    setSaving(true);
    try {
      await deletePresence(presence.id);
      navigate("/admin/rh/presences");
    } catch (err) {
      window.alert(err.message || "Erreur lors de la suppression");
      setSaving(false);
    }
  };

  if (loadError) {
    return (
      <div className="rh-detail-presence">
        <p className="crm-detail-notfound">Présence introuvable.</p>
        <button
          type="button"
          className="rh-presence-btn rh-presence-btn--outline"
          onClick={() => navigate("/admin/rh/presences")}
        >
          Retour à la liste
        </button>
      </div>
    );
  }

  if (!presence) {
    return <div className="rh-detail-presence rh-detail-presence--loading">Chargement…</div>;
  }

  return (
    <div className="rh-detail-presence">
      <BreadcrumbTrail
        items={[
          { label: "Ressource humaine", to: "/admin/rh/tableau-de-bord" },
          { label: "Présences", to: "/admin/rh/presences" },
          { label: "Détails", current: true },
        ]}
      />

      <div className="rh-presence-detail__card">
        <header className="rh-presence-detail__top">
          <div className="rh-presence-detail__title-row">
            <button
              type="button"
              className="rh-presence-detail__back"
              onClick={() => navigate("/admin/rh/presences")}
              aria-label="Retour"
            >
              <IconBackArrow />
            </button>
            <h1 className="rh-presence-detail__page-title">Détails</h1>
          </div>
          <RowActionsMenu
            variant="crm"
            open={menuOpen}
            onOpenChange={setMenuOpen}
            items={[
              { key: "edit", label: "Modifier", icon: "edit" },
              { key: "delete", label: "Supprimer", icon: "trash", danger: true },
            ]}
            onAction={(key) => {
              setMenuOpen(false);
              if (key === "edit") setEditing(true);
              if (key === "delete") handleDelete();
            }}
          />
        </header>

        <section className="rh-presence-detail__banner" aria-label="Résumé employé">
          <div className="rh-presence-detail__banner-field">
            <span className="rh-presence-detail__banner-label">Nom de l&apos;employé</span>
            <span className="rh-presence-detail__banner-value">{presence.fullName}</span>
          </div>
          <div className="rh-presence-detail__banner-field">
            <span className="rh-presence-detail__banner-label">Département</span>
            <span className="rh-presence-detail__banner-value">{presence.departement}</span>
          </div>
          <div className="rh-presence-detail__banner-field rh-presence-detail__banner-field--statut">
            <span className="rh-presence-detail__banner-label">Statut</span>
            <StatusPill
              status={presence.statutEmploye || "Actif"}
              toneByStatus={EMPLOYE_STATUT_TONE}
              activeWhen="Actif"
            />
          </div>
        </section>

        <div className="rh-presence-detail__body">
          <div className="rh-presence-detail__grid">
            <InfoField label="Date" value={presence.dateLabel || presence.date} />

            {editing ? (
              <>
                <div className="rh-presence-detail__field">
                  <span className="rh-presence-detail__field-label">Heure d&apos;entrée</span>
                  <input
                    type="time"
                    className="rh-form-control"
                    value={editForm.heureEntree === "—" ? "" : editForm.heureEntree}
                    onChange={(e) =>
                      setEditForm((prev) => ({ ...prev, heureEntree: e.target.value }))
                    }
                  />
                </div>
                <div className="rh-presence-detail__modifier-slot">
                  <button
                    type="button"
                    className="rh-presence-btn rh-presence-btn--primary"
                    disabled={saving}
                    onClick={handleSaveEdit}
                  >
                    {saving ? "Enregistrement…" : "Enregistrer"}
                  </button>
                  <button
                    type="button"
                    className="rh-presence-btn rh-presence-btn--outline"
                    disabled={saving}
                    onClick={() => {
                      setEditing(false);
                      setEditForm({
                        heureEntree: presence.heureEntree || "",
                        heureSortie: presence.heureSortie || "",
                      });
                    }}
                  >
                    Annuler
                  </button>
                </div>
                <div className="rh-presence-detail__field">
                  <span className="rh-presence-detail__field-label">Heure de sortie</span>
                  <input
                    type="time"
                    className="rh-form-control"
                    value={editForm.heureSortie === "—" ? "" : editForm.heureSortie}
                    onChange={(e) =>
                      setEditForm((prev) => ({ ...prev, heureSortie: e.target.value }))
                    }
                  />
                </div>
              </>
            ) : (
              <>
                <InfoField label="Heure d'entrée" value={presence.heureEntree} />
                <div className="rh-presence-detail__modifier-slot">
                  <button
                    type="button"
                    className="rh-presence-btn rh-presence-btn--primary"
                    onClick={() => setEditing(true)}
                  >
                    <IconEdit />
                    <span>Modifier</span>
                  </button>
                </div>
                <InfoField label="Heure de sortie" value={presence.heureSortie} />
              </>
            )}

            <div className="rh-presence-detail__field">
              <span className="rh-presence-detail__field-label">Validation RH</span>
              <div className="rh-presence-detail__field-value rh-presence-detail__validation-row">
                <span>{presence.validationRh}</span>
                <button
                  type="button"
                  className="rh-presence-btn rh-presence-btn--outline rh-presence-btn--sm"
                  disabled={saving}
                  onClick={handleToggleValidation}
                >
                  {presence.validationRh === "OUI" ? "Retirer validation" : "Valider"}
                </button>
              </div>
            </div>

            {!editing && (
              <div className="rh-presence-detail__modifier-slot rh-presence-detail__modifier-slot--spacer" aria-hidden />
            )}

            <div className="rh-presence-detail__field rh-presence-detail__field--empty" aria-hidden />
            <InfoField label="Total d'heures travaillées" value={presence.heuresTravaillees} />
            <div className="rh-presence-detail__modifier-slot rh-presence-detail__modifier-slot--spacer" aria-hidden />
          </div>
        </div>
      </div>
    </div>
  );
}
