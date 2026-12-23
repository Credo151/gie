import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import StatusPill from "../../components/ui/StatusPill";
import ImagePreviewStub from "../../components/ui/ImagePreviewStub";
import CongeDetailTimeline from "../../components/features/ressources-humaines/CongeDetailTimeline";
import CongeJustificatifRow from "../../components/features/ressources-humaines/CongeJustificatifRow";
import CongeSoldeModal from "../../components/features/ressources-humaines/CongeSoldeModal";
import CongeValidationModal from "../../components/features/ressources-humaines/CongeValidationModal";
import SuccessFeedbackModal from "../../components/ui/SuccessFeedbackModal";
import { IconBackArrow } from "../../components/features/projects/icons/ProjectUiIcons";
import { IconRhPaieEye } from "../../components/icons/RhPaieIcons";
import {
  getCongeById,
  getCongeChronologie,
  getCongeDisplayStatut,
  updateCongeStatut,
} from "../../services/congesService";

const STATUT_TONE = {
  Approuvée: "active",
  "En attente": "busy",
  Refusée: "inactive",
};

function InfoField({ label, value, className = "", children }) {
  return (
    <div className={`rh-conge-detail__field ${className}`.trim()}>
      <span className="rh-conge-detail__field-label">{label}</span>
      {children ?? <span className="rh-conge-detail__field-value">{value ?? "—"}</span>}
    </div>
  );
}

export default function DetailConge() {
  const { congeId } = useParams();
  const navigate = useNavigate();
  const [conge, setConge] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [soldeOpen, setSoldeOpen] = useState(false);
  const [validationOpen, setValidationOpen] = useState(false);
  const [validating, setValidating] = useState(false);
  const [validationError, setValidationError] = useState("");
  const [successOpen, setSuccessOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const reload = useCallback(() => {
    if (!congeId) {
      setLoadError("missing");
      return;
    }
    setLoadError(null);
    getCongeById(congeId)
      .then((c) => {
        if (!c) {
          setConge(null);
          setLoadError("notfound");
          return;
        }
        setConge(c);
        setLoadError(null);
      })
      .catch(() => {
        setConge(null);
        setLoadError("notfound");
      });
  }, [congeId]);

  useEffect(() => {
    reload();
  }, [reload]);

  const chronologie = useMemo(
    () => (conge ? getCongeChronologie(conge) : []),
    [conge]
  );

  const displayStatut = conge ? getCongeDisplayStatut(conge.statut) : "—";
  const canValidate = conge?.statut === "En attente";

  const handleValidation = async (payload) => {
    if (!conge || validating) return;
    setValidating(true);
    setValidationError("");
    try {
      const updated = await updateCongeStatut(conge.id, payload);
      if (!updated) {
        setValidationError("Impossible de mettre à jour cette demande.");
        return;
      }
      setConge(updated);
      setSuccessMessage(
        payload.statut === "Validé" ? "Demande validée avec succès" : "Demande refusée",
      );
      setSuccessOpen(true);
    } catch (err) {
      setValidationError(err.message || "Impossible de traiter la demande.");
    } finally {
      setValidating(false);
    }
  };

  if (loadError) {
    return (
      <div className="rh-detail-conge">
        <p className="crm-detail-notfound">Demande introuvable.</p>
        <button
          type="button"
          className="rh-conge-btn rh-conge-btn--outline"
          onClick={() => navigate("/admin/rh/conges")}
        >
          Retour à la liste
        </button>
      </div>
    );
  }

  if (!conge) {
    return <div className="rh-detail-conge rh-detail-conge--loading">Chargement…</div>;
  }

  return (
    <div className="rh-detail-conge">
      <CongeSoldeModal open={soldeOpen} onClose={() => setSoldeOpen(false)} conge={conge} />
      <CongeValidationModal
        open={validationOpen}
        conge={conge}
        onClose={() => !validating && setValidationOpen(false)}
        onConfirm={handleValidation}
      />
      <SuccessFeedbackModal
        open={successOpen}
        onClose={() => setSuccessOpen(false)}
        title={successMessage}
        buttonLabel="Fermer"
        ariaLabel="Traitement réussi"
      />
      <BreadcrumbTrail
        items={[
          { label: "Ressource humaine", to: "/admin/rh/tableau-de-bord" },
          { label: "Congés", to: "/admin/rh/conges" },
          { label: "Détails du congé", current: true },
        ]}
      />

      <div className="rh-conge-detail-page">
        <header className="rh-conge-detail-header-card">
          <div className="rh-conge-detail__title-row">
            <button
              type="button"
              className="rh-conge-detail__back"
              onClick={() => navigate("/admin/rh/conges")}
              aria-label="Retour"
            >
              <IconBackArrow />
            </button>
            <h1 className="rh-conge-detail__page-title">Détails du congé</h1>
          </div>
          <div className="rh-conge-detail-header-card__actions">
            <button
              type="button"
              className="rh-conge-btn rh-conge-btn--outline rh-conge-btn--with-icon"
              onClick={() => setSoldeOpen(true)}
            >
              <IconRhPaieEye />
              <span>Aperçu du solde</span>
            </button>
            <button
              type="button"
              className="rh-conge-btn rh-conge-btn--primary"
              onClick={() => window.alert("Demande mise en brouillon (à brancher).")}
            >
              Mettre en brouillon
            </button>
            {canValidate ? (
              <button
                type="button"
                className="rh-conge-btn rh-conge-btn--primary"
                disabled={validating}
                onClick={() => {
                  setValidationError("");
                  setValidationOpen(true);
                }}
              >
                {validating ? "Validation…" : "Valider"}
              </button>
            ) : null}
          </div>
          {validationError ? (
            <p className="rh-conge-detail__error" role="alert">
              {validationError}
            </p>
          ) : null}
        </header>

        <div className="rh-conge-detail-layout">
          <section className="rh-conge-detail-info" aria-label="Informations du congé">
            <div className="rh-conge-detail__grid">
              <InfoField label="Nom de l'employé">
                <div className="rh-conge-detail__employe">
                  <ImagePreviewStub
                    name={conge.fullName}
                    src={conge.avatarUrl}
                    className="rh-conge-detail__avatar"
                  />
                  <span className="rh-conge-detail__field-value">{conge.fullName}</span>
                </div>
              </InfoField>
              <InfoField label="Département" value={conge.departement} />
              <InfoField label="Type de congé" value={conge.typeConge} />
              <InfoField label="Date de demande" value={conge.dateDemande} />
              <InfoField label="Date de début" value={conge.dateDebutLabel || conge.dateDebut} />
              <InfoField label="Date de fin" value={conge.dateFinLabel || conge.dateFin} />
              <InfoField
                label="Nombre de jours"
                value={`${conge.nbJours} jour${conge.nbJours > 1 ? "s" : ""}`}
              />
              <InfoField label="Demi-journée" value={conge.demiJournee || "Non"} />
              {conge.deduireCongeAnnuel ? (
                <InfoField label="Congé annuel" value="Déduit du solde annuel" />
              ) : null}
            </div>

            <InfoField label="Statut" className="rh-conge-detail__field--block">
              <StatusPill
                status={displayStatut}
                toneByStatus={STATUT_TONE}
                activeWhen="Approuvée"
              />
            </InfoField>

            <hr className="rh-conge-detail__separator" />

            <InfoField label="Motif de congé" className="rh-conge-detail__field--block">
              <div className="rh-conge-detail__motif-box">{conge.motif || "—"}</div>
            </InfoField>

            <hr className="rh-conge-detail__separator" />

            <InfoField label="Justificatif" className="rh-conge-detail__field--block">
              <CongeJustificatifRow justificatif={conge.justificatif} />
            </InfoField>
          </section>

          <CongeDetailTimeline events={chronologie} />
        </div>
      </div>
    </div>
  );
}
