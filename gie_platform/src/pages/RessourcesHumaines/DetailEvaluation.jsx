import React, { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import StatusPill from "../../components/ui/StatusPill";
import RowActionsMenu from "../../components/ui/RowActionsMenu";
import ConfirmDangerModal from "../../components/ui/ConfirmDangerModal";
import SuccessFeedbackModal from "../../components/ui/SuccessFeedbackModal";
import { IconBackArrow } from "../../components/features/projects/icons/ProjectUiIcons";
import {
  deleteEvaluation,
  getEvaluationById,
} from "../../services/evaluationsService";

const STATUT_TONE = {
  Terminé: "active",
  "En attente": "inactive",
  "En cours": "busy",
  "À faire": "neutral",
};

function InfoField({ label, value, children }) {
  return (
    <div className="rh-presence-detail__field">
      <span className="rh-presence-detail__field-label">{label}</span>
      {children ?? (
        <span className="rh-presence-detail__field-value">{value ?? "—"}</span>
      )}
    </div>
  );
}

export default function DetailEvaluation() {
  const { evaluationId } = useParams();
  const navigate = useNavigate();
  const [evaluation, setEvaluation] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [successOpen, setSuccessOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const reload = useCallback(() => {
    if (!evaluationId) {
      setLoadError("missing");
      return;
    }
    setLoadError(null);
    getEvaluationById(evaluationId)
      .then((item) => {
        if (!item) {
          setEvaluation(null);
          setLoadError("notfound");
          return;
        }
        setEvaluation(item);
      })
      .catch(() => {
        setEvaluation(null);
        setLoadError("notfound");
      });
  }, [evaluationId]);

  useEffect(() => {
    reload();
  }, [reload]);

  const handleDelete = async () => {
    if (!evaluation || deleting) return;
    setDeleting(true);
    try {
      await deleteEvaluation(evaluation.id);
      setDeleteOpen(false);
      setSuccessOpen(true);
    } catch (err) {
      window.alert(err.message || "Erreur lors de la suppression");
      setDeleteOpen(false);
    } finally {
      setDeleting(false);
    }
  };

  if (loadError) {
    return (
      <div className="rh-detail-presence">
        <p className="crm-detail-notfound">Évaluation introuvable.</p>
        <button
          type="button"
          className="rh-presence-btn rh-presence-btn--outline"
          onClick={() => navigate("/admin/rh/performances")}
        >
          Retour à la liste
        </button>
      </div>
    );
  }

  if (!evaluation) {
    return (
      <div className="rh-detail-presence rh-detail-presence--loading">
        Chargement…
      </div>
    );
  }

  return (
    <div className="rh-detail-presence">
      <ConfirmDangerModal
        open={deleteOpen}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
        ariaLabel="Supprimer l'évaluation"
        subjectType="évaluation"
        message={`Supprimer l'évaluation de ${evaluation.employe} ? Cette action est irréversible.`}
      />
      <SuccessFeedbackModal
        open={successOpen}
        onClose={() => navigate("/admin/rh/performances")}
        ariaLabel="Suppression réussie"
      />

      <BreadcrumbTrail
        items={[
          { label: "Ressources Humaines", to: "/admin/rh/tableau-de-bord" },
          { label: "Performances", to: "/admin/rh/performances" },
          { label: "Détails", current: true },
        ]}
      />

      <div className="rh-presence-detail__card">
        <header className="rh-presence-detail__top">
          <div className="rh-presence-detail__title-row">
            <button
              type="button"
              className="rh-presence-detail__back"
              onClick={() => navigate("/admin/rh/performances")}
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
                navigate(`/admin/rh/performances/${evaluation.id}/modifier`);
              }
              if (key === "delete") setDeleteOpen(true);
            }}
          />
        </header>

        <div className="rh-presence-detail__banner">
          <InfoField label="Employé" value={evaluation.employe} />
          <InfoField label="Campagne" value={evaluation.campagne} />
          <InfoField label="Statut">
            <StatusPill
              status={evaluation.statut}
              toneByStatus={STATUT_TONE}
              activeWhen="Terminé"
            />
          </InfoField>
        </div>

        <div className="rh-presence-detail__grid">
          <InfoField label="Département" value={evaluation.departement} />
          <InfoField label="Score global" value={evaluation.scoreGlobal} />
          <InfoField label="Manager" value={evaluation.manager} />
          <InfoField label="Date d'évaluation" value={evaluation.dateEvaluation} />
        </div>

        {evaluation.commentaires ? (
          <div className="rh-detail-block">
            <h2 className="rh-detail-block__title">Commentaires</h2>
            <p className="rh-detail-block__text">{evaluation.commentaires}</p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
