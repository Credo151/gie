import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import ExporterButton from "../../components/shared/ExporterButton";
import PlusIcon from "../../components/icons/PlusIcon";
import { IconRhDeptHierarchy } from "../../components/icons/RhDeptDetailIcons";
import { IconBackArrow, IconEdit } from "../../components/features/projects/icons/ProjectUiIcons";
import ZebraDataTable from "../../components/ui/ZebraDataTable";
import RowActionsMenu from "../../components/ui/RowActionsMenu";
import ConfirmDangerModal from "../../components/ui/ConfirmDangerModal";
import AssocierEmployesDepartementModal from "../../components/features/ressources-humaines/AssocierEmployesDepartementModal";
import DepartementHierarchyModal from "../../components/features/ressources-humaines/DepartementHierarchyModal";
import { deleteDepartement, getDepartementById } from "../../services/departementsService";
import { buildDeptDetailEmployesTableColumns } from "./deptDetailEmployesTableColumns";

function formatFcfa(n) {
  const num = Number(n);
  if (!Number.isFinite(num) || num <= 0) return "—";
  return `${num.toLocaleString("fr-FR")} FCFA`;
}

export default function DetailDepartement() {
  const { departementId } = useParams();
  const navigate = useNavigate();
  const [departement, setDepartement] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const [menuOpenId, setMenuOpenId] = useState(null);
  const [associateOpen, setAssociateOpen] = useState(false);
  const [hierarchyOpen, setHierarchyOpen] = useState(false);

  const reload = useCallback(() => {
    if (!departementId) {
      setLoadError("missing");
      return;
    }
    setLoadError(null);
    getDepartementById(departementId)
      .then((d) => {
        if (!d) {
          setDepartement(null);
          setLoadError("notfound");
          return;
        }
        setDepartement(d);
        setLoadError(null);
      })
      .catch(() => {
        setDepartement(null);
        setLoadError("notfound");
      });
  }, [departementId]);

  useEffect(() => {
    reload();
  }, [reload]);

  const membres = departement?.employes || [];
  const masseLabel = formatFcfa(departement?.masseSalariale);
  const statutLabel = departement?.statut || "—";

  const exportRows = useMemo(
    () =>
      membres.map((e) => ({
        nom: e.fullName,
        poste: e.poste,
        contrat: e.contrat,
        statut: e.statut,
      })),
    [membres]
  );

  const columns = useMemo(
    () =>
      buildDeptDetailEmployesTableColumns({
        menuOpenId,
        setMenuOpenId,
        navigate,
      }),
    [menuOpenId, navigate]
  );

  if (loadError) {
    return (
      <div className="rh-detail-departement">
        <p className="crm-detail-notfound">Département introuvable.</p>
        <button
          type="button"
          className="rh-dept-btn rh-dept-btn--outline"
          onClick={() => navigate("/admin/rh/departements")}
        >
          Retour à la liste
        </button>
      </div>
    );
  }

  if (!departement) {
    return <div className="rh-detail-departement rh-detail-departement--loading">Chargement…</div>;
  }

  return (
    <div className="rh-detail-departement">
      <ConfirmDangerModal
        open={deleteOpen}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={() => {
          deleteDepartement(departement.id)
            .then(() => {
              setDeleteOpen(false);
              navigate("/admin/rh/departements");
            })
            .catch(() => {
              window.alert("Impossible de supprimer le département.");
              setDeleteOpen(false);
            });
        }}
        subjectType="departement"
        message={`Supprimer le département « ${departement.nom} » ? Cette action est irréversible.`}
        ariaLabel="Supprimer le département"
      />

      {/* En-tête : retour + Détails + actions */}
      <header className="rh-dept-detail__top">
        <div className="rh-dept-detail__title-row">
          <button
            type="button"
            className="rh-dept-detail__back"
            onClick={() => navigate("/admin/rh/departements")}
            aria-label="Retour"
          >
            <IconBackArrow />
          </button>
          <h1 className="rh-dept-detail__page-title">Détails</h1>
        </div>
        <div className="rh-dept-detail__top-actions">
          <button
            type="button"
            className="rh-dept-btn rh-dept-btn--primary"
            onClick={() =>
              navigate(`/admin/rh/departements/${departement.id}/modifier`)
            }
          >
            <IconEdit />
            <span>Modifier le département</span>
          </button>
          <RowActionsMenu
            variant="crm"
            open={headerMenuOpen}
            onOpenChange={setHeaderMenuOpen}
            items={[
              { key: "edit", label: "Modifier", icon: "edit" },
              { key: "delete", label: "Supprimer", icon: "trash", danger: true },
            ]}
            onAction={(key) => {
              setHeaderMenuOpen(false);
              if (key === "edit") {
                navigate(`/admin/rh/departements/${departement.id}/modifier`);
              }
              if (key === "delete") setDeleteOpen(true);
            }}
          />
        </div>
      </header>

      {/* Barre masse salariale + statut */}
      <div className="rh-dept-detail__metrics">
        <div className="rh-dept-detail__metric">
          <span className="rh-dept-detail__metric-label">Masse salariale</span>
          <span className="rh-dept-detail__metric-pill rh-dept-detail__metric-pill--neutral">
            {masseLabel}
          </span>
        </div>
        <div className="rh-dept-detail__metric">
          <span className="rh-dept-detail__metric-label">Statut</span>
          <span
            className={`rh-dept-detail__metric-pill${
              statutLabel === "Actif" ? " rh-dept-detail__metric-pill--actif" : ""
            }`}
          >
            {statutLabel}
          </span>
        </div>
      </div>

      {/* Carte infos département */}
      <section className="rh-dept-detail__info-card" aria-label="Informations du département">
        <div className="rh-dept-detail__info-field">
          <span className="rh-dept-detail__info-label">Nom du département</span>
          <span className="rh-dept-detail__info-value">{departement.nom}</span>
        </div>
        <div className="rh-dept-detail__info-field">
          <span className="rh-dept-detail__info-label">Responsable</span>
          <span className="rh-dept-detail__info-value">
            {departement.responsableName || "—"}
          </span>
        </div>
      </section>

      {/* Liste employés */}
      <section className="rh-dept-detail__employees">
        <div className="rh-dept-detail__employees-head">
          <h2 className="rh-dept-detail__employees-title">Liste des employés du département</h2>
          <div className="rh-dept-detail__employees-actions">
            <ExporterButton
              data={exportRows}
              filename={`employes-${departement.code || departement.id}.csv`}
              fields={["nom", "poste", "contrat", "statut"]}
              className="rh-dept-btn rh-dept-btn--outline"
            >
              Exporter
            </ExporterButton>
            <button
              type="button"
              className="rh-dept-btn rh-dept-btn--outline"
              onClick={() => setHierarchyOpen(true)}
            >
              <IconRhDeptHierarchy />
              <span>Voir la hiérarchie complète</span>
            </button>
            <button
              type="button"
              className="rh-dept-btn rh-dept-btn--primary"
              onClick={() => setAssociateOpen(true)}
            >
              <PlusIcon />
              <span>Associer un employé</span>
            </button>
          </div>
        </div>

        {membres.length === 0 ? (
          <p className="rh-dept-detail__empty">Aucun employé rattaché à ce département.</p>
        ) : (
          <ZebraDataTable columns={columns} rows={membres} getRowKey={(row) => row.id} />
        )}
      </section>

      <AssocierEmployesDepartementModal
        open={associateOpen}
        departement={departement}
        onClose={() => setAssociateOpen(false)}
        onAssociated={() => reload()}
      />

      <DepartementHierarchyModal
        open={hierarchyOpen}
        departement={departement}
        membres={membres}
        onClose={() => setHierarchyOpen(false)}
      />
    </div>
  );
}
