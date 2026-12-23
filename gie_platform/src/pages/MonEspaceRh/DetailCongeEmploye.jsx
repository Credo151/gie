import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import StatusPill from "../../components/ui/StatusPill";
import ConfirmDangerModal from "../../components/ui/ConfirmDangerModal";
import CongeDetailTimeline from "../../components/features/ressources-humaines/CongeDetailTimeline";
import CongeJustificatifRow from "../../components/features/ressources-humaines/CongeJustificatifRow";
import { IconBackArrow } from "../../components/features/projects/icons/ProjectUiIcons";
import {
  cancelCongeForEmploye,
  getCongeById,
  getCongeChronologie,
  getCongeDisplayStatut,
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
      {children ?? (
        <span className="rh-conge-detail__field-value">{value ?? "—"}</span>
      )}
    </div>
  );
}

export default function DetailCongeEmploye() {
  const { congeId } = useParams();
  const navigate = useNavigate();
  const [conge, setConge] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState("");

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
    [conge],
  );

  const displayStatut = conge ? getCongeDisplayStatut(conge.statut) : "—";
  const commentaireRh = String(conge?.commentaireRh || "").trim();
  const canCancel = conge?.statut === "En attente";
  const traiteParLabel =
    conge?.statut === "Refusé"
      ? "Refusé par"
      : conge?.statut === "Validé"
        ? "Validé par"
        : "Traité par";

  const handleCancel = async () => {
    setCancelling(true);
    setCancelError("");
    try {
      await cancelCongeForEmploye(congeId);
      setCancelOpen(false);
      navigate("/mon-espace/conges", { replace: true });
    } catch (err) {
      setCancelError(err.message || "Impossible d'annuler la demande.");
    } finally {
      setCancelling(false);
    }
  };

  if (loadError) {
    return (
      <div className="employee-page employee-page--admin">
        <p className="employee-form-error">Demande introuvable.</p>
        <button
          type="button"
          className="btn-outline"
          onClick={() => navigate("/mon-espace/conges")}
        >
          Retour à mes congés
        </button>
      </div>
    );
  }

  if (!conge) {
    return <p className="employee-page-loading">Chargement…</p>;
  }

  return (
    <div className="employee-page employee-page--admin rh-detail-conge rh-detail-conge--portal">
      <ConfirmDangerModal
        open={cancelOpen}
        title="Annuler la demande ?"
        message="Cette action supprimera définitivement votre demande de congé en attente."
        confirmLabel={cancelling ? "Annulation…" : "Confirmer l'annulation"}
        onConfirm={handleCancel}
        onCancel={() => !cancelling && setCancelOpen(false)}
      />

      <BreadcrumbTrail
        items={[
          { label: "Mon espace RH", to: "/mon-espace" },
          { label: "Mes congés", to: "/mon-espace/conges" },
          { label: conge.reference || "Détail", current: true },
        ]}
      />

      <div className="rh-conge-detail-page">
        <header className="rh-conge-detail-header-card employee-conge-detail__head">
          <div className="rh-conge-detail__title-row">
            <button
              type="button"
              className="rh-conge-detail__back"
              onClick={() => navigate("/mon-espace/conges")}
              aria-label="Retour"
            >
              <IconBackArrow />
            </button>
            <div>
              <h1 className="rh-conge-detail__page-title">Détail de la demande</h1>
              <p className="employee-conge-detail__ref">{conge.reference}</p>
            </div>
          </div>
          {canCancel ? (
            <button
              type="button"
              className="btn-outline employee-conge-detail__cancel"
              onClick={() => setCancelOpen(true)}
            >
              Annuler la demande
            </button>
          ) : null}
        </header>

        {cancelError ? (
          <p className="employee-form-error" role="alert">
            {cancelError}
          </p>
        ) : null}

        <div className="rh-conge-detail-layout">
          <section className="rh-conge-detail-info" aria-label="Informations du congé">
            <div className="rh-conge-detail__grid">
              <InfoField label="Type de congé" value={conge.typeConge} />
              <InfoField label="Date de demande" value={conge.dateDemande} />
              <InfoField
                label="Date de début"
                value={conge.dateDebutLabel || conge.dateDebut}
              />
              <InfoField
                label="Date de fin"
                value={conge.dateFinLabel || conge.dateFin}
              />
              <InfoField
                label="Durée"
                value={`${conge.nbJours} jour${conge.nbJours > 1 ? "s" : ""}`}
              />
              <InfoField label="Demi-journée" value={conge.demiJournee || "Non"} />
              {conge.deduireCongeAnnuel ? (
                <InfoField label="Congé annuel" value="Déduit du solde annuel" />
              ) : null}
              <InfoField
                label={traiteParLabel}
                value={conge.validePar && conge.validePar !== "—" ? conge.validePar : "—"}
              />
            </div>

            <InfoField label="Statut" className="rh-conge-detail__field--block">
              <StatusPill
                status={displayStatut}
                toneByStatus={STATUT_TONE}
                activeWhen="Approuvée"
              />
            </InfoField>

            <hr className="rh-conge-detail__separator" />

            <InfoField label="Votre motif" className="rh-conge-detail__field--block">
              <div className="rh-conge-detail__motif-box">{conge.motif || "—"}</div>
            </InfoField>

            <hr className="rh-conge-detail__separator" />

            <InfoField label="Justificatif" className="rh-conge-detail__field--block">
              <CongeJustificatifRow justificatif={conge.justificatif} />
            </InfoField>

            {commentaireRh || conge.statut === "Refusé" || conge.statut === "Validé" ? (
              <>
                <hr className="rh-conge-detail__separator" />
                <InfoField
                  label="Commentaire de l'administration"
                  className="rh-conge-detail__field--block"
                >
                  <div
                    className={`rh-conge-detail__motif-box employee-conge-detail__comment${
                      conge.statut === "Refusé"
                        ? " employee-conge-detail__comment--refused"
                        : ""
                    }`}
                  >
                    {commentaireRh || "Aucun commentaire laissé."}
                  </div>
                </InfoField>
              </>
            ) : null}
          </section>

          <CongeDetailTimeline events={chronologie} />
        </div>
      </div>
    </div>
  );
}
