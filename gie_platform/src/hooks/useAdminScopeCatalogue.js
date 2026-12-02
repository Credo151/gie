import { useEffect, useMemo } from "react";
import { GROUPES_QUITUS } from "../services/quitusCatalogueMock";
import { getAdminScope, setAdminScope } from "../services/adminScopeContext";
import useAdminScope from "./useAdminScope";

/** Groupes → filiales de Quitus, au format utilisé par les sélecteurs. */
const GROUPES = GROUPES_QUITUS.map((g) => ({
  id: g.id,
  name: g.libelle,
  description: g.description,
  filiales: g.filiales.map((f) => ({
    code: f.code,
    name: f.nom,
    devise: f.deviseCode,
  })),
}));

/**
 * Catalogue Quitus pour les sélecteurs de la topbar super-admin.
 * Garantit un périmètre valide : premier groupe et première filiale par défaut.
 */
export default function useAdminScopeCatalogue() {
  const scope = useAdminScope();

  useEffect(() => {
    const courant = getAdminScope();
    const groupe = GROUPES.find((g) => g.id === courant.groupId) || GROUPES[0];
    const filiale =
      groupe.filiales.find((f) => f.code === courant.filialeCode) ||
      groupe.filiales[0] ||
      null;
    if (
      courant.groupId !== groupe.id ||
      courant.filialeCode !== (filiale?.code || "")
    ) {
      setAdminScope(groupe, filiale);
    }
  }, [scope.groupId, scope.filialeCode]);

  const groupeCourant = useMemo(
    () => GROUPES.find((g) => g.id === scope.groupId) || null,
    [scope.groupId],
  );

  return {
    scope,
    groupes: GROUPES,
    filiales: groupeCourant?.filiales || [],
    chargement: false,
  };
}
