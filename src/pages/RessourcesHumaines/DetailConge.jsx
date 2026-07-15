import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import StatusPill from "../../components/ui/StatusPill";
import ImagePreviewStub from "../../components/ui/ImagePreviewStub";
import CongeDetailTimeline from "../../components/features/ressources-humaines/CongeDetailTimeline";
import CongeSoldeModal from "../../components/features/ressources-humaines/CongeSoldeModal";
import { IconBackArrow } from "../../components/features/projects/icons/ProjectUiIcons";
import { IconRhPaieEye } from "../../components/icons/RhPaieIcons";
import {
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
      {children ?? <span className="rh-conge-detail__field-value">{value ?? "—"}</span>}
    </div>
  );
}

function IconJustificatifLink() {
  return (
    <svg
      className="rh-conge-detail__file-icon-svg"
      xmlns="http://www.w3.org/2000/svg"
      width="15"
      height="15"
      viewBox="0 0 15 15"
      fill="none"
      aria-hidden
    >
      <path
        d="M9.70656 5.2936C9.75015 5.33713 9.78472 5.38883 9.80831 5.44573C9.8319 5.50264 9.84404 5.56364 9.84404 5.62524C9.84404 5.68684 9.8319 5.74783 9.80831 5.80474C9.78472 5.86165 9.75015 5.91334 9.70656 5.95688L5.95656 9.70688C5.91301 9.75043 5.86131 9.78498 5.80441 9.80855C5.7475 9.83212 5.68651 9.84425 5.62492 9.84425C5.56333 9.84425 5.50234 9.83212 5.44544 9.80855C5.38854 9.78498 5.33683 9.75043 5.29328 9.70688C5.24973 9.66333 5.21518 9.61162 5.19161 9.55472C5.16804 9.49782 5.15591 9.43683 5.15591 9.37524C5.15591 9.31365 5.16804 9.25266 5.19161 9.19575C5.21518 9.13885 5.24973 9.08715 5.29328 9.0436L9.04328 5.2936C9.08682 5.25001 9.13851 5.21544 9.19542 5.19185C9.25233 5.16826 9.31332 5.15612 9.37492 5.15612C9.43652 5.15612 9.49752 5.16826 9.55443 5.19185C9.61133 5.21544 9.66303 5.25001 9.70656 5.2936ZM12.6327 2.36742C12.328 2.0627 11.9663 1.82097 11.5682 1.65605C11.1701 1.49113 10.7434 1.40625 10.3124 1.40625C9.88149 1.40625 9.45479 1.49113 9.05667 1.65605C8.65854 1.82097 8.29681 2.0627 7.99211 2.36742L6.23078 4.12817C6.14283 4.21612 6.09341 4.33542 6.09341 4.45981C6.09341 4.5842 6.14283 4.70349 6.23078 4.79145C6.31874 4.8794 6.43803 4.92882 6.56242 4.92882C6.68681 4.92882 6.80611 4.8794 6.89406 4.79145L8.65539 3.03364C9.09654 2.60218 9.69003 2.3621 10.3071 2.3655C10.9241 2.3689 11.5149 2.6155 11.9513 3.05179C12.3877 3.48807 12.6344 4.07884 12.6379 4.69589C12.6414 5.31294 12.4014 5.90648 11.97 6.3477L10.2081 8.10903C10.1202 8.1969 10.0707 8.31612 10.0707 8.44046C10.0706 8.56479 10.12 8.68406 10.2078 8.77201C10.2957 8.85997 10.4149 8.90942 10.5393 8.90947C10.6636 8.90953 10.7829 8.86019 10.8708 8.77231L12.6327 7.00805C12.9375 6.70335 13.1792 6.34162 13.3441 5.94349C13.509 5.54537 13.5939 5.11866 13.5939 4.68774C13.5939 4.25681 13.509 3.8301 13.3441 3.43198C13.1792 3.03386 12.9375 2.67212 12.6327 2.36742ZM8.10578 10.2084L6.34445 11.9698C6.1277 12.1914 5.86914 12.3678 5.58374 12.4888C5.29834 12.6098 4.99177 12.673 4.68178 12.6747C4.37179 12.6764 4.06455 12.6166 3.77783 12.4988C3.49111 12.3809 3.23063 12.2073 3.01145 11.9881C2.79227 11.7689 2.61876 11.5084 2.50095 11.2217C2.38315 10.9349 2.3234 10.6277 2.32516 10.3177C2.32693 10.0077 2.39016 9.70112 2.51122 9.41574C2.63227 9.13036 2.80874 8.87183 3.03039 8.65512L4.79113 6.89438C4.87909 6.80642 4.9285 6.68713 4.9285 6.56274C4.9285 6.43835 4.87909 6.31905 4.79113 6.2311C4.70318 6.14314 4.58388 6.09373 4.45949 6.09373C4.3351 6.09373 4.21581 6.14314 4.12785 6.2311L2.36711 7.99242C1.75173 8.60781 1.40601 9.44245 1.40601 10.3127C1.40601 11.183 1.75173 12.0177 2.36711 12.633C2.9825 13.2484 3.81714 13.5942 4.68742 13.5942C5.55771 13.5942 6.39235 13.2484 7.00774 12.633L8.76906 10.8711C8.85694 10.7832 8.90628 10.6639 8.90623 10.5396C8.90617 10.4152 8.85673 10.296 8.76877 10.2081C8.68081 10.1203 8.56155 10.0709 8.43722 10.071C8.31288 10.071 8.19366 10.1205 8.10578 10.2084Z"
        fill="#771208"
      />
    </svg>
  );
}

function JustificatifRow({ justificatif }) {
  const filename = justificatif?.filename?.trim() || "";
  const hasFile = Boolean(filename);
  const url = justificatif?.url || "#";

  return (
    <div className="rh-conge-detail__file-row">
      <div className="rh-conge-detail__file-main">
        <span className="rh-conge-detail__file-icon" aria-hidden>
          <IconJustificatifLink />
        </span>
        <span className="rh-conge-detail__file-name">{hasFile ? filename : "Aucun document joint"}</span>
      </div>
      <button
        type="button"
        className="rh-conge-detail__file-view"
        disabled={!hasFile}
        onClick={() => hasFile && window.open(url, "_blank")}
      >
        <IconJustificatifEye />
        <span>Voir</span>
      </button>
    </div>
  );
}

function IconJustificatifEye() {
  return (
    <svg
      className="rh-conge-detail__file-view-icon"
      xmlns="http://www.w3.org/2000/svg"
      width="15"
      height="15"
      viewBox="0 0 15 15"
      fill="none"
      aria-hidden
    >
      <path
        d="M14.4908 7.3102C14.4703 7.2639 13.9739 6.1629 12.8706 5.0595C11.4006 3.5894 9.54375 2.8125 7.5 2.8125C5.45625 2.8125 3.5994 3.5894 2.1293 5.0595C1.0259 6.1629 0.5273 7.2656 0.5091 7.3102C0.4825 7.3701 0.46875 7.435 0.46875 7.5006C0.46875 7.5663 0.4825 7.6311 0.5091 7.6911C0.5296 7.7373 1.0259 8.8377 2.1293 9.9411C3.5994 11.4106 5.45625 12.1875 7.5 12.1875C9.54375 12.1875 11.4006 11.4106 12.8706 9.9411C13.9739 8.8377 14.4703 7.7373 14.4908 7.6911C14.5174 7.6311 14.5312 7.5663 14.5312 7.5006C14.5312 7.435 14.5174 7.3701 14.4908 7.3102ZM7.5 11.25C5.6958 11.25 4.1209 10.5943 2.8167 9.3019C2.2815 8.7696 1.8261 8.1627 1.4648 7.5C1.826 6.8372 2.2814 6.2304 2.8167 5.6981C4.1209 4.4057 5.6958 3.75 7.5 3.75C9.3042 3.75 10.8791 4.4057 12.1833 5.6981C12.7197 6.2302 13.1759 6.8371 13.5382 7.5C12.9531 8.2887 10.5252 11.25 7.5 11.25ZM7.5 4.6875C6.94375 4.6875 6.3999 4.8524 5.9374 5.1615C5.4749 5.4706 5.1145 5.9098 4.9016 6.4237C4.6886 6.9375 4.633 7.5042 4.7415 8.0487C4.8501 8.5931 5.1179 9.0952 5.5113 9.4886C5.9047 9.882 6.4069 10.1499 6.9513 10.2585C7.4958 10.367 8.0625 10.3114 8.5763 10.0984C9.0902 9.8855 9.5294 9.5251 9.8385 9.0626C10.1476 8.6001 10.3125 8.0563 10.3125 7.5C10.3111 6.7543 10.0144 6.0394 9.4871 5.5121C8.9598 4.9848 8.2447 4.6881 7.499 4.6875H7.5ZM7.5 9.375C7.1292 9.375 6.7666 9.265 6.4583 9.059C6.1499 8.853 5.9096 8.5601 5.7677 8.2175C5.6258 7.8749 5.5887 7.4983 5.661 7.1342C5.7334 6.7701 5.9119 6.4351 6.1742 6.1728C6.4365 5.9105 6.7715 5.732 7.1356 5.6596C7.4997 5.5873 7.8763 5.6244 8.2189 5.7663C8.5615 5.9082 8.8544 6.1485 9.0604 6.4569C9.2664 6.7652 9.3764 7.1278 9.3764 7.4986C9.3764 7.9955 9.179 8.4721 8.8258 8.8252C8.4727 9.1784 7.9961 9.3758 7.4992 9.3758L7.5 9.375Z"
        fill="#431805"
      />
    </svg>
  );
}

export default function DetailConge() {
  const { congeId } = useParams();
  const navigate = useNavigate();
  const [conge, setConge] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [soldeOpen, setSoldeOpen] = useState(false);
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

  if (loadError) {
    return (
      <div className="rh-detail-conge">
        <p className="crm-detail-notfound">Demande introuvable.</p>
        <button
          type="button"
          className="rh-conge-btn rh-conge-btn--outline"
          onClick={() => navigate("/ressources-humaines/conges")}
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
      <BreadcrumbTrail
        items={[
          { label: "Ressource humaine", to: "/ressources-humaines/tableau-de-bord" },
          { label: "Congés", to: "/ressources-humaines/conges" },
          { label: "Détails du congé", current: true },
        ]}
      />

      <div className="rh-conge-detail-page">
        <header className="rh-conge-detail-header-card">
          <div className="rh-conge-detail__title-row">
            <button
              type="button"
              className="rh-conge-detail__back"
              onClick={() => navigate("/ressources-humaines/conges")}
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
          </div>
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
              <JustificatifRow justificatif={conge.justificatif} />
            </InfoField>
          </section>

          <CongeDetailTimeline events={chronologie} />
        </div>
      </div>
    </div>
  );
}
