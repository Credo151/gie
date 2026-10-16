import React, { useMemo } from "react";
import SurfaceModal from "../../ui/SurfaceModal";
import DepartementOrgChart from "./DepartementOrgChart";
import {
  buildDepartementHierarchyTree,
  countHierarchyNodes,
} from "../../../utils/departementHierarchy";

export default function DepartementHierarchyModal({
  open,
  departement,
  membres,
  onClose,
}) {
  const tree = useMemo(() => {
    if (!departement) return null;
    return buildDepartementHierarchyTree(departement, membres);
  }, [departement, membres]);

  const totalNodes = useMemo(() => countHierarchyNodes(tree), [tree]);

  if (!open || !departement) return null;

  const hasMembers = Array.isArray(membres) && membres.length > 0;

  return (
    <SurfaceModal
      open={open}
      onClose={onClose}
      className="rh-dept-hierarchy-modal rh-dept-hierarchy-modal--org"
      ariaLabel="Hiérarchie du département"
    >
      <div className="rh-dept-modal__header">
        <div>
          <h3 className="rh-dept-modal__title">Hiérarchie du département</h3>
          <p className="rh-dept-modal__subtitle">
            {departement.nom}
            {hasMembers
              ? ` — ${totalNodes} personne${totalNodes > 1 ? "s" : ""} dans l'organigramme`
              : ""}
          </p>
        </div>
        <button
          type="button"
          className="products-modal-close"
          onClick={onClose}
          aria-label="Fermer"
        >
          ✕
        </button>
      </div>

      <div className="rh-dept-hierarchy__body rh-dept-hierarchy__body--org">
        {!hasMembers && !departement.responsableName ? (
          <p className="rh-dept-modal__empty">
            Aucun employé rattaché. Associez des collaborateurs pour construire
            l&apos;organigramme.
          </p>
        ) : (
          <DepartementOrgChart tree={tree} />
        )}
      </div>

      <div className="rh-dept-modal__footer rh-dept-modal__footer--single">
        <button
          type="button"
          className="rh-dept-btn rh-dept-btn--primary"
          onClick={onClose}
        >
          Fermer
        </button>
      </div>
    </SurfaceModal>
  );
}
