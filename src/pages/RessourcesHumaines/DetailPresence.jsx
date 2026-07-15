import React, { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import StatusPill from "../../components/ui/StatusPill";
import RowActionsMenu from "../../components/ui/RowActionsMenu";
import { IconBackArrow, IconEdit } from "../../components/features/projects/icons/ProjectUiIcons";
import { getPresenceById } from "../../services/presencesService";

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

  if (loadError) {
    return (
      <div className="rh-detail-presence">
        <p className="crm-detail-notfound">Présence introuvable.</p>
        <button
          type="button"
          className="rh-presence-btn rh-presence-btn--outline"
          onClick={() => navigate("/ressources-humaines/presences")}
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
          { label: "Ressource humaine", to: "/ressources-humaines/tableau-de-bord" },
          { label: "Présences", to: "/ressources-humaines/presences" },
          { label: "Détails", current: true },
        ]}
      />

      <div className="rh-presence-detail__card">
        <header className="rh-presence-detail__top">
          <div className="rh-presence-detail__title-row">
            <button
              type="button"
              className="rh-presence-detail__back"
              onClick={() => navigate("/ressources-humaines/presences")}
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
              if (key === "edit") {
                window.alert("Modification présence (à brancher).");
              }
              if (key === "delete") {
                window.alert("Suppression présence (à brancher).");
              }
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
            <InfoField label="Heure d'entrée" value={presence.heureEntree} />
            <div className="rh-presence-detail__modifier-slot">
              <button
                type="button"
                className="rh-presence-btn rh-presence-btn--primary"
                onClick={() => window.alert("Modification présence (à brancher).")}
              >
                <IconEdit />
                <span>Modifier</span>
              </button>
            </div>
            <InfoField label="Validation RH" value={presence.validationRh} />
            <InfoField label="Heure de sortie" value={presence.heureSortie} />
            <div className="rh-presence-detail__modifier-slot rh-presence-detail__modifier-slot--spacer" aria-hidden />
            <div className="rh-presence-detail__field rh-presence-detail__field--empty" aria-hidden />
            <InfoField label="Total d'heures travaillées" value={presence.heuresTravaillees} />
            <div className="rh-presence-detail__modifier-slot rh-presence-detail__modifier-slot--spacer" aria-hidden />
          </div>
        </div>
      </div>
    </div>
  );
}
