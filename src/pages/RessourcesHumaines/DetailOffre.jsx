import React, { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import StatusPill from "../../components/ui/StatusPill";
import RowActionsMenu from "../../components/ui/RowActionsMenu";
import { IconBackArrow } from "../../components/features/projects/icons/ProjectUiIcons";
import { getOffreById } from "../../services/recrutementService";

const STATUT_TONE = { Actif: "active", Inactif: "inactive" };
const TABS = [
  { key: "description", label: "Description" },
  { key: "competences", label: "Compétences requises" },
  { key: "avantages", label: "Avantages" },
  { key: "exigences", label: "Exigences" },
];

function InfoField({ label, value, children }) {
  return (
    <div className="rh-offre-detail__field">
      <span className="rh-offre-detail__field-label">{label}</span>
      {children ?? <span className="rh-offre-detail__field-value">{value ?? "—"}</span>}
    </div>
  );
}

function IconDateArrow() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden className="rh-offre-detail__date-arrow">
      <path d="M4 10H14M14 10L10 6M14 10L10 14" stroke="#8e3b12" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function DetailOffre() {
  const { offreId } = useParams();
  const navigate = useNavigate();
  const [offre, setOffre] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("description");

  const reload = useCallback(() => {
    if (!offreId) {
      setLoadError("missing");
      return;
    }
    setLoadError(null);
    getOffreById(offreId)
      .then((o) => {
        if (!o) {
          setOffre(null);
          setLoadError("notfound");
          return;
        }
        setOffre(o);
        setLoadError(null);
      })
      .catch(() => {
        setOffre(null);
        setLoadError("notfound");
      });
  }, [offreId]);

  useEffect(() => {
    reload();
  }, [reload]);

  const tabContent = () => {
    if (!offre) return "";
    if (activeTab === "description") return offre.description;
    if (activeTab === "competences") return offre.competences;
    if (activeTab === "avantages") return offre.avantages;
    return offre.exigences;
  };

  if (loadError) {
    return (
      <div className="rh-detail-offre">
        <p className="crm-detail-notfound">Offre introuvable.</p>
        <button type="button" className="rh-recrut-btn rh-recrut-btn--outline" onClick={() => navigate("/ressources-humaines/recrutement")}>
          Retour à la liste
        </button>
      </div>
    );
  }

  if (!offre) {
    return <div className="rh-detail-offre rh-detail-offre--loading">Chargement…</div>;
  }

  return (
    <div className="rh-detail-offre">
      <BreadcrumbTrail
        items={[
          { label: "Ressource humaine", to: "/ressources-humaines/tableau-de-bord" },
          { label: "Recrutements", to: "/ressources-humaines/recrutement" },
          { label: "Détails", current: true },
        ]}
      />

      <div className="rh-offre-detail__card">
        <header className="rh-offre-detail__top">
          <div className="rh-offre-detail__title-row">
            <button
              type="button"
              className="rh-offre-detail__back"
              onClick={() => navigate("/ressources-humaines/recrutement")}
              aria-label="Retour"
            >
              <IconBackArrow />
            </button>
            <h1 className="rh-offre-detail__page-title">Détails</h1>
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
              if (key === "edit") navigate(`/ressources-humaines/recrutement/${offre.id}/modifier`);
              if (key === "delete") window.alert("Suppression offre (à brancher).");
            }}
          />
        </header>

        <div className="rh-offre-detail__meta">
          <span className="rh-offre-detail__ref">Réf: {offre.reference}</span>
          <span className="rh-offre-detail__created">Fait le: {offre.dateCreationLabel}</span>
        </div>

        <h2 className="rh-offre-detail__section-title">Détail de l&apos;offre</h2>

        <div className="rh-offre-detail__dates">
          <InfoField label="Publiée le" value={offre.datePublicationLabel || offre.datePublication} />
          <IconDateArrow />
          <InfoField label="Expire le" value={offre.dateExpirationLabel || offre.dateExpiration} />
        </div>

        <div className="rh-offre-detail__grid">
          <InfoField label="Titre du poste" value={offre.titrePoste} />
          <InfoField label="Département" value={offre.departement} />
          <InfoField label="Type de contrat" value={offre.typeContrat} />
          <InfoField label="Resp. du recrutement" value={offre.responsableRecrutement} />
          <InfoField label="Lieu" value={offre.lieu} />
          <InfoField label="Nombre de candidats" value={String(offre.nbCandidats ?? 0)} />
          <InfoField label="Statut">
            <StatusPill status={offre.statut} toneByStatus={STATUT_TONE} activeWhen="Actif" />
          </InfoField>
        </div>

        <div className="rh-offre-detail__tabs" role="tablist">
          {TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.key}
              className={`rh-offre-detail__tab${activeTab === tab.key ? " rh-offre-detail__tab--active" : ""}`}
              onClick={() => setActiveTab(tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="rh-offre-detail__tab-content" role="tabpanel">
          {(tabContent() || "—").split("\n").map((line, i) => (
            <p key={`${activeTab}-line-${i}`} className="rh-offre-detail__tab-line">
              {line}
            </p>
          ))}
        </div>

        <div className="rh-offre-detail__footer">
          <button type="button" className="rh-recrut-btn rh-recrut-btn--primary" onClick={() => window.alert("PDF fiche annonce (à brancher).")}>
            Fiche d&apos;annonce PDF
          </button>
          <button type="button" className="rh-recrut-btn rh-recrut-btn--primary" onClick={() => window.alert("Publication portail carrière (à brancher).")}>
            Publier sur le portail carrière
          </button>
        </div>
      </div>
    </div>
  );
}
